import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../config/configuration';
import { MailService } from '../../../common/mail/mail.service';
import type {
  PasswordResetDeliveryPayload,
  PasswordResetDeliveryProvider,
} from './password-reset-delivery.interface';

@Injectable()
export class SmtpPasswordResetDeliveryProvider implements PasswordResetDeliveryProvider {
  private readonly logger = new Logger(SmtpPasswordResetDeliveryProvider.name);

  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly mailService: MailService,
  ) {}

  async sendResetCode(payload: PasswordResetDeliveryPayload): Promise<void> {
    if (!payload.email) {
      this.logger.warn(
        `[PasswordReset] No email on account for ${payload.identifier} — OTP not sent via email (SMS not wired yet).`,
      );
      this.logger.log(
        `[PasswordReset] Verification code for ${payload.identifier}: ${payload.code} (expires in ${payload.expiresInMinutes}m)`,
      );
      return;
    }

    const adminPortalUrl = this.config.get('adminPortalUrl', { infer: true });
    const resetLink = `${adminPortalUrl}/set-password?email=${encodeURIComponent(payload.email)}&code=${encodeURIComponent(payload.code)}`;

    const result = await this.mailService.sendPasswordResetEmail({
      email: payload.email,
      code: payload.code,
      resetLink,
      expiresInMinutes: payload.expiresInMinutes,
      preferredLanguage: payload.preferredLanguage,
    });

    if (!result.success) {
      this.logger.error(`[PasswordReset] Email delivery failed for ${payload.email}: ${result.error}`);
    }
  }
}
