import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  async sendMarketingEmail(toEmail: string, subject: string, html: string): Promise<boolean> {
    const { transporter, fromEmail } = this.getTransporter();
    if (!transporter) {
      this.logger.warn(`[DEV EMAIL] Marketing message was not delivered to ${toEmail}: ${subject}`);
      return false;
    }
    const info = await transporter.sendMail({
      from: `"Knowmili" <${fromEmail}>`,
      to: toEmail,
      subject,
      html,
    });
    this.logger.log(`Marketing email sent to ${toEmail}: ${info.messageId}`);
    return true;
  }

  async sendVerificationCode(toEmail: string, displayName: string, code: string): Promise<void> {
    const emailEndpoint =
      (process.env.VERCEL_EMAIL_ENDPOINT || '').trim() ||
      'https://knowmili-game-frontend-new.vercel.app/api/send-email';

    try {
      const res = await fetch(emailEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: toEmail, displayName, code }),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Frontend email endpoint ${res.status}: ${errText}`);
      }
      this.logger.log(`Verification email forwarded to ${emailEndpoint} for ${toEmail}`);
    } catch (error) {
      this.logger.error(`Failed to forward verification email for ${toEmail}`, error as Error);
      this.logger.warn(`[EMAIL FALLBACK] To: ${toEmail} | Code: ${code}`);
    }
  }
}
