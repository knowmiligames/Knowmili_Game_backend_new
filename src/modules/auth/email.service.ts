import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import type { EnvConfig } from '@/config/env.schema';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  private getTransporter(): { transporter: Transporter | null; fromEmail: string } {
    const user = (this.configService.get('GOOGLE_GMAIL', { infer: true }) || '').trim();
    const pass = (this.configService.get('GOOGLE_PASSWORD', { infer: true }) || '').trim();

    if (!this.transporter && user && pass) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        auth: {
          user,
          pass,
        },
      });
    }

    return { transporter: this.transporter, fromEmail: user };
  }

  async sendVerificationCode(toEmail: string, displayName: string, code: string): Promise<void> {
    const subject = 'Verify your Knowmili account';
    const html = `
      <div style="margin: 0; padding: 32px 16px; background-color: #F6FDE8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
        <div style="max-width: 520px; margin: 0 auto; background-color: #ffffff; : 2px solid #000000; -radius: 24px; overflow: hidden; box-shadow: 0 12px 30px rgba(0,0,0,0.08);">
          <div style="height: 8px; background-color: #ADFF2F;"></div>
          <div style="padding: 32px 28px;">
            <div style="display: inline-block; background-color: #ADFF2F; color: #000000; font-weight: 800; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; padding: 6px 14px; -radius: 999px; margin-bottom: 18px;">
              ✦ Knowmili Verification
            </div>

            <h1 style="margin: 0 0 10px; color: #000000; font-size: 24px; font-weight: 900; letter-spacing: -0.02em;">
              Hi ${displayName || 'Learner'},
            </h1>

            <p style="margin: 0 0 24px; color: #404040; font-size: 14px; line-height: 1.65;">
              Welcome to <strong style="color: #000000;">Knowmili</strong>! Enter the 6-digit verification code below to confirm your email address and unlock your Japanese learning tracks.
            </p>

            <div style="background-color: #000000; -radius: 16px; padding: 22px 16px; text-align: center; margin-bottom: 24px;">
              <div style="color: #a3a3a3; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; margin-bottom: 8px;">
                Your Verification Code
              </div>
              <div style="color: #ADFF2F; font-size: 36px; font-weight: 900; letter-spacing: 10px; font-family: 'Courier New', Courier, monospace;">
                ${code}
              </div>
            </div>

            <div style="background-color: #F6FDE8; -radius: 12px; padding: 12px 16px; margin-bottom: 20px;">
              <p style="margin: 0; color: #171717; font-size: 12px; line-height: 1.5;">
                ⏱️ This code expires in <strong>10 minutes</strong>. If you didn&apos;t request this, you can safely ignore this email.
              </p>
            </div>

            <p style="margin: 0; color: #737373; font-size: 11px; text-align: center; -top: 1px solid #e5e5e5; padding-top: 16px;">
              © ${new Date().getFullYear()} KNOWMILI • JLPT, JFT-Basic &amp; SSW Learning Platform
            </p>
          </div>
        </div>
      </div>
    `;

    const resendKey = (this.configService.get('RESEND_API_KEY', { infer: true }) || '').trim();
    if (resendKey) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'Knowmili <onboarding@resend.dev>',
            to: [toEmail],
            subject,
            html,
          }),
        });
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Resend API ${res.status}: ${errText}`);
        }
        this.logger.log(`Verification email sent via Resend to ${toEmail}`);
        return;
      } catch (error) {
        this.logger.error(`Resend failed for ${toEmail}`, error as Error);
        this.logger.warn(`[EMAIL FALLBACK] To: ${toEmail} | Code: ${code}`);
        return;
      }
    }

    const { transporter, fromEmail } = this.getTransporter();

    if (!transporter) {
      this.logger.warn(`[DEV EMAIL - MISSING GOOGLE_PASSWORD] To: ${toEmail} | Code: ${code}`);
      return;
    }

    try {
      const info = await transporter.sendMail({
        from: `"Knowmili" <${fromEmail}>`,
        to: toEmail,
        subject,
        html,
      });
      this.logger.log(`Verification email sent to ${toEmail}: ${info.messageId}`);
    } catch (error) {
      this.logger.error(`Failed to send verification email to ${toEmail}`, error as Error);
      this.logger.warn(`[EMAIL FALLBACK] To: ${toEmail} | Code: ${code}`);
    }
  }
}
