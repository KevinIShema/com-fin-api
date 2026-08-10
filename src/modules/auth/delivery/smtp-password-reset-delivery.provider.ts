import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { AppConfig } from '../../../config/configuration';
import type {
  PasswordResetDeliveryPayload,
  PasswordResetDeliveryProvider,
} from './password-reset-delivery.interface';

@Injectable()
export class SmtpPasswordResetDeliveryProvider implements PasswordResetDeliveryProvider {
  private readonly logger = new Logger(SmtpPasswordResetDeliveryProvider.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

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

    const mail = this.config.get('mail', { infer: true });
    if (!mail.enabled) {
      this.logger.log(
        `[PasswordReset] SMTP disabled — verification code for ${payload.identifier}: ${payload.code} (expires in ${payload.expiresInMinutes}m)`,
      );
      return;
    }

    const transporter = this.getTransporter();
    const isRw = payload.preferredLanguage === 'rw';
    const subject = isRw ? 'Kode yo gusubiramo ijambo ry\'ibanga — Com-Fin' : 'Your Com-Fin password reset code';
    const text = isRw
      ? `Muraho,\n\nKode yawe yo gusubiramo ijambo ry'ibanga ni: ${payload.code}\n\nIrangira mu minota ${payload.expiresInMinutes}. Ntuyisangize n'undi.\n\n— Com-Fin`
      : `Hello,\n\nYour password reset verification code is: ${payload.code}\n\nIt expires in ${payload.expiresInMinutes} minutes. Do not share this code.\n\n— Com-Fin`;
    const html = isRw
      ? `<p>Muraho,</p><p>Kode yawe yo gusubiramo ijambo ry'ibanga ni: <strong>${payload.code}</strong></p><p>Irangira mu minota ${payload.expiresInMinutes}. Ntuyisangize n'undi.</p><p>— Com-Fin</p>`
      : `<p>Hello,</p><p>Your password reset verification code is: <strong>${payload.code}</strong></p><p>It expires in ${payload.expiresInMinutes} minutes. Do not share this code.</p><p>— Com-Fin</p>`;

    await transporter.sendMail({
      from: mail.from,
      to: payload.email,
      subject,
      text,
      html,
    });

    this.logger.log(`[PasswordReset] Sent verification email to ${payload.email}`);
  }

  private getTransporter(): nodemailer.Transporter {
    if (this.transporter) return this.transporter;
    const mail = this.config.get('mail', { infer: true });
    this.transporter = nodemailer.createTransport({
      host: mail.host,
      port: mail.port,
      secure: mail.secure,
      auth: mail.user && mail.pass ? { user: mail.user, pass: mail.pass } : undefined,
    });
    return this.transporter;
  }
}
