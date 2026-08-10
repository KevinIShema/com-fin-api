import { Injectable, Inject, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { UserRepository } from './repositories/user.repository';
import { VerificationCodeRepository } from './repositories/verification-code.repository';
import { PasswordService } from './password.service';
import { InvalidOrExpiredResetCodeError } from './domain/auth.errors';
import {
  PASSWORD_RESET_DELIVERY,
  type PasswordResetDeliveryProvider,
} from './delivery/password-reset-delivery.interface';

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_TTL_MINUTES = 10;

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly userRepository: UserRepository,
    private readonly verificationCodeRepository: VerificationCodeRepository,
    private readonly passwordService: PasswordService,
    @Inject(PASSWORD_RESET_DELIVERY)
    private readonly delivery: PasswordResetDeliveryProvider,
  ) {}

  /**
   * Always succeeds from the caller's perspective regardless of whether
   * `identifier` matches an account — silently no-ops otherwise.
   */
  async forgotPassword(identifier: string): Promise<void> {
    const user = await this.userRepository.findByEmailOrPhone(identifier);
    if (!user) return;

    await this.verificationCodeRepository.invalidateActive(user.id, 'password_reset');

    const code = String(randomInt(100_000, 1_000_000));
    const codeHash = await this.passwordService.hash(code);
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    await this.verificationCodeRepository.create(user.id, 'password_reset', codeHash, expiresAt);

    try {
      await this.delivery.sendResetCode({
        identifier,
        email: user.email,
        phone: user.phone,
        code,
        expiresInMinutes: CODE_TTL_MINUTES,
        preferredLanguage: user.preferredLanguage,
      });
    } catch (err) {
      this.logger.error(`[PasswordReset] Failed to deliver code for ${identifier}`, err);
      // Still log for dev recovery if SMTP fails
      this.logger.log(
        `[PasswordReset] Fallback code for ${identifier}: ${code} (expires in ${CODE_TTL_MINUTES}m)`,
      );
    }
  }

  /** Validates the OTP without consuming it — used before the new-password step. */
  async verifyResetCode(identifier: string, code: string): Promise<void> {
    await this.assertValidCode(identifier, code);
  }

  async resetPassword(identifier: string, code: string, newPassword: string): Promise<void> {
    const active = await this.assertValidCode(identifier, code);

    const user = await this.userRepository.findByEmailOrPhone(identifier);
    if (!user) throw new InvalidOrExpiredResetCodeError();

    const passwordHash = await this.passwordService.hash(newPassword);
    await this.userRepository.updatePasswordHash(user.id, passwordHash);
    await this.verificationCodeRepository.consume(active.id);
  }

  private async assertValidCode(identifier: string, code: string): Promise<{ id: string; codeHash: string }> {
    const user = await this.userRepository.findByEmailOrPhone(identifier);
    if (!user) throw new InvalidOrExpiredResetCodeError();

    const active = await this.verificationCodeRepository.findActive(user.id, 'password_reset');
    if (!active) throw new InvalidOrExpiredResetCodeError();

    const validCode = await this.passwordService.verify(active.codeHash, code);
    if (!validCode) throw new InvalidOrExpiredResetCodeError();

    return active;
  }
}
