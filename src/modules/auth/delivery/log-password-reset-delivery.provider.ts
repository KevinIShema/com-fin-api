import { Injectable, Logger } from '@nestjs/common';
import type {
  PasswordResetDeliveryPayload,
  PasswordResetDeliveryProvider,
} from './password-reset-delivery.interface';

/** Dev/test fallback — logs the OTP when SMTP is not configured. */
@Injectable()
export class LogPasswordResetDeliveryProvider implements PasswordResetDeliveryProvider {
  private readonly logger = new Logger(LogPasswordResetDeliveryProvider.name);

  async sendResetCode(payload: PasswordResetDeliveryPayload): Promise<void> {
    this.logger.log(
      `[PasswordReset] Verification code for ${payload.identifier}: ${payload.code} (expires in ${payload.expiresInMinutes}m)`,
    );
  }
}
