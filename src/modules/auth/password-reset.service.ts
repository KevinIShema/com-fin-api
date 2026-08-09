import { Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { UserRepository } from './repositories/user.repository';
import { VerificationCodeRepository } from './repositories/verification-code.repository';
import { PasswordService } from './password.service';
import { InvalidOrExpiredResetCodeError } from './domain/auth.errors';

const CODE_TTL_MS = 10 * 60 * 1000;

/**
 * Forgot-password / reset-password flow. No email/SMS provider is wired up
 * yet (Nodemailer/AfricasTalking come later) — delivery is a structured log
 * line for now, so the flow is fully testable end-to-end without one. This
 * mirrors PaymentClaim's manual-confirmation flow standing in for a payment
 * gateway: build the real state machine now, swap only the delivery
 * mechanism later without touching forgotPassword/resetPassword's contract.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly userRepository: UserRepository,
    private readonly verificationCodeRepository: VerificationCodeRepository,
    private readonly passwordService: PasswordService,
  ) {}

  /**
   * Always succeeds from the caller's perspective regardless of whether
   * `identifier` matches an account — silently no-ops otherwise. Revealing
   * account existence via this endpoint's response is exactly the
   * enumeration side channel a forgot-password flow must not open.
   */
  async forgotPassword(identifier: string): Promise<void> {
    const user = await this.userRepository.findByEmailOrPhone(identifier);
    if (!user) return;

    const code = String(randomInt(100_000, 1_000_000));
    const codeHash = await this.passwordService.hash(code);
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    await this.verificationCodeRepository.create(user.id, 'password_reset', codeHash, expiresAt);

    // Stands in for real email/SMS delivery until Nodemailer/AfricasTalike
    // are wired up. `identifier` (not the user's full record) is logged
    // deliberately — enough to correlate who requested it without dumping
    // the whole user row.
    this.logger.log(`[PasswordReset] Verification code for ${identifier}: ${code} (expires in 10m)`);
  }

  async resetPassword(identifier: string, code: string, newPassword: string): Promise<void> {
    const user = await this.userRepository.findByEmailOrPhone(identifier);
    if (!user) throw new InvalidOrExpiredResetCodeError();

    const active = await this.verificationCodeRepository.findActive(user.id, 'password_reset');
    if (!active) throw new InvalidOrExpiredResetCodeError();

    const validCode = await this.passwordService.verify(active.codeHash, code);
    if (!validCode) throw new InvalidOrExpiredResetCodeError();

    const passwordHash = await this.passwordService.hash(newPassword);
    await this.userRepository.updatePasswordHash(user.id, passwordHash);
    // Consumed only after the password update succeeds — if updatePasswordHash
    // somehow throws, the code stays valid for a retry rather than being
    // silently burned.
    await this.verificationCodeRepository.consume(active.id);
  }
}
