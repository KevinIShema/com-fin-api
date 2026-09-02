import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { AppConfig } from '../../config/configuration';

export interface SendMailResult {
  success: boolean;
  error?: string;
}

export interface PasswordResetMailPayload {
  email: string;
  code: string;
  resetLink?: string;
  expiresInMinutes: number;
  recipientName?: string;
  preferredLanguage?: string;
}

export interface OrgAdminInviteMailPayload {
  email: string;
  adminFullName: string;
  orgName: string;
  inviteLink: string;
  code: string;
  preferredLanguage?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  private getTransporter(): nodemailer.Transporter | null {
    if (this.transporter) return this.transporter;
    const mail = this.config.get('mail', { infer: true });
    if (!mail.enabled || !mail.host) {
      return null;
    }

    if (mail.host.toLowerCase().includes('gmail') || mail.user.toLowerCase().endsWith('@gmail.com')) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: mail.user && mail.pass ? { user: mail.user, pass: mail.pass } : undefined,
      });
    } else {
      this.transporter = nodemailer.createTransport({
        host: mail.host,
        port: mail.port,
        secure: mail.secure || mail.port === 465,
        auth: mail.user && mail.pass ? { user: mail.user, pass: mail.pass } : undefined,
      });
    }

    return this.transporter;
  }

  /**
   * Sends a password reset email with both a 6-digit OTP and an immediate reset link.
   */
  async sendPasswordResetEmail(payload: PasswordResetMailPayload): Promise<SendMailResult> {
    const { email, code, resetLink, expiresInMinutes, recipientName, preferredLanguage } = payload;
    const isRw = preferredLanguage === 'rw';
    const nameGreeting = recipientName ? ` ${recipientName}` : '';

    const subject = isRw
      ? "Kode yo gusubiramo ijambo ry'ibanga — Com-Fin"
      : 'Your Com-Fin password reset verification code';

    const text = isRw
      ? `Muraho${nameGreeting},\n\nKode yawe yo gusubiramo ijambo ry'ibanga ni: ${code}\n\nIrangira mu minota ${expiresInMinutes}.\n${
          resetLink ? `Cyangwa kanda kuri iyi link kugira ngo ushyireho ijambo ry'ibanga rishya:\n${resetLink}\n\n` : ''
        }Ntuyisangize n'undi.\n\n— Ikipe ya Com-Fin`
      : `Hello${nameGreeting},\n\nYour password reset verification code is: ${code}\n\nIt expires in ${expiresInMinutes} minutes.\n${
          resetLink ? `Or click the link below to set your new password directly:\n${resetLink}\n\n` : ''
        }Do not share this code with anyone.\n\n— Com-Fin Team`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; }
    .container { max-width: 540px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: #0f172a; padding: 24px 32px; color: #ffffff; text-align: center; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.025em; }
    .content { padding: 32px; }
    .code-box { background: #f1f5f9; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 18px; text-align: center; margin: 24px 0; }
    .code { font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #0f172a; font-family: monospace; }
    .btn { display: inline-block; background-color: #2563eb; color: #ffffff !important; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 500; font-size: 15px; margin: 16px 0; text-align: center; }
    .footer { padding: 20px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Community Finance Platform</h1>
    </div>
    <div class="content">
      <p style="font-size: 16px;">${isRw ? `Muraho${nameGreeting},` : `Hello${nameGreeting},`}</p>
      <p>${
        isRw
          ? "Wakiriye iyi baruwa kuko wasabye gusubiramo ijambo ry'ibanga rya konti yawe kuri Com-Fin. Koresha iyi kode iri hasi:"
          : 'We received a request to reset the password for your Com-Fin account. Use the 6-digit verification code below:'
      }</p>
      
      <div class="code-box">
        <div class="code">${code}</div>
        <div style="font-size: 13px; color: #64748b; margin-top: 8px;">
          ${isRw ? `Irangira mu minota ${expiresInMinutes}` : `Expires in ${expiresInMinutes} minutes`}
        </div>
      </div>

      ${
        resetLink
          ? `<div style="text-align: center; margin: 24px 0;">
               <a href="${resetLink}" class="btn" target="_blank">${
              isRw ? "Kanda hano uhindure ijambo ry'ibanga" : 'Reset Password Directly'
            }</a>
             </div>`
          : ''
      }

      <p style="font-size: 13px; color: #64748b; margin-top: 24px;">
        ${
          isRw
            ? "Niba utari wowe wabisabye, ushobora kureka iyi baruwa nta cyo uhinduye. Konti yawe iratekanye."
            : 'If you did not request a password reset, you can safely ignore this email. Your account remains secure.'
        }
      </p>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Community Finance Platform (Com-Fin). All rights reserved.
    </div>
  </div>
</body>
</html>`;

    return this.sendMail({ to: email, subject, text, html });
  }

  /**
   * Sends an invitation email to a newly assigned Organisation Admin with a link to set their password.
   */
  async sendOrgAdminInvitation(payload: OrgAdminInviteMailPayload): Promise<SendMailResult> {
    const { email, adminFullName, orgName, inviteLink, code, preferredLanguage } = payload;
    const isRw = preferredLanguage === 'rw';

    const subject = isRw
      ? `Ubutumire bwo gucunga ${orgName} kuri Com-Fin`
      : `Invitation to manage ${orgName} on Com-Fin`;

    const text = isRw
      ? `Muraho ${adminFullName},\n\nWahawe inshingano zo kuyobora/gucunga organisation "${orgName}" kuri Com-Fin.\n\nKanda kuri iyi link kugira ngo ushyireho ijambo ry'ibanga ryawe:\n${inviteLink}\n\nKode yawe yo kwemeza ni: ${code}\n\nUmaze gushyiraho ijambo ry'ibanga, uzashobora kwinjira muri Com-Fin Admin Portal.\n\n— Ikipe ya Com-Fin`
      : `Hello ${adminFullName},\n\nYou have been designated as the Founding Administrator for "${orgName}" on the Community Finance Platform.\n\nPlease click the link below to set your password and activate your account:\n${inviteLink}\n\nYour 6-digit activation code is: ${code}\n\nOnce set, you will be able to log in to the Organisation Admin Portal.\n\n— Com-Fin Team`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; }
    .container { max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: #0f172a; padding: 28px 32px; color: #ffffff; text-align: center; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.025em; }
    .content { padding: 32px; }
    .org-banner { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; margin: 20px 0; text-align: center; }
    .org-name { font-size: 18px; font-weight: 700; color: #15803d; }
    .code-box { background: #f1f5f9; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 14px; text-align: center; margin: 18px 0; }
    .code { font-size: 24px; font-weight: 700; letter-spacing: 4px; color: #0f172a; font-family: monospace; }
    .btn { display: inline-block; background-color: #059669; color: #ffffff !important; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 15px; margin: 20px 0; text-align: center; }
    .footer { padding: 20px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Community Finance Platform</h1>
    </div>
    <div class="content">
      <p style="font-size: 16px;"><strong>${isRw ? `Muraho ${adminFullName},` : `Hello ${adminFullName},`}</strong></p>
      
      <p>${
        isRw
          ? "Wahawe inshingano zo kuba umuyobozi (Org Admin) w'itsinda/koperative:"
          : 'You have been registered as the Administrator for the organisation:'
      }</p>

      <div class="org-banner">
        <div class="org-name">${orgName}</div>
        <div style="font-size: 13px; color: #166534; margin-top: 4px;">Role: Organisation Admin (org_admin)</div>
      </div>

      <p>${
        isRw
          ? "Kanda kuri iyi buto iri hasi kugira ngo ushyireho ijambo ry'ibanga ryawe ryo kwinjira:"
          : 'To activate your account and access the Admin Portal, please click the button below to set your password:'
      }</p>

      <div style="text-align: center;">
        <a href="${inviteLink}" class="btn" target="_blank">${
          isRw ? "Shyiraho ijambo ry'ibanga" : 'Set Your Password & Activate'
        }</a>
      </div>

      <p style="font-size: 13px; color: #64748b; margin-top: 20px;">
        ${
          isRw
            ? 'Niba usabwe kode yo kwemeza, koresha iyi kode:'
            : 'If prompted for an activation code, use the following code:'
        }
      </p>

      <div class="code-box">
        <div class="code">${code}</div>
      </div>

      <p style="font-size: 12px; color: #94a3b8; word-break: break-all; margin-top: 24px;">
        ${isRw ? 'Link itaziguye:' : 'Direct Link:'} <a href="${inviteLink}" style="color: #059669;">${inviteLink}</a>
      </p>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Community Finance Platform. All rights reserved.
    </div>
  </div>
</body>
</html>`;

    return this.sendMail({ to: email, subject, text, html });
  }

  /**
   * Internal sender method with error handling and logging.
   */
  private async sendMail(options: { to: string; subject: string; text: string; html: string }): Promise<SendMailResult> {
    const mail = this.config.get('mail', { infer: true });
    const transporter = this.getTransporter();

    if (!transporter) {
      this.logger.warn(
        `[MailService] SMTP not enabled or configured (SMTP_HOST is empty). Email to "${options.to}" with subject "${options.subject}" was not sent via network.`,
      );
      this.logger.log(`[MailService Fallback Preview] To: ${options.to}\n${options.text}`);
      return { success: true };
    }

    try {
      const info = await transporter.sendMail({
        from: mail.from,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      });

      this.logger.log(`[MailService] Email sent successfully to ${options.to} (MessageId: ${info.messageId})`);
      return { success: true };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(`[MailService] Failed to send email to ${options.to}: ${errorMessage}`, err instanceof Error ? err.stack : undefined);
      return { success: false, error: errorMessage };
    }
  }
}
