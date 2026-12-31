import { Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import {
  renderKnowmiliEmail,
  type EmailDetailRow,
  type KnowmiliEmailTemplateInput,
} from './email.templates';

const CATEGORY_STYLE_MAP: Record<string, { badge: string; accentColor: string }> = {
  HIRING: { badge: 'KNOWMILI TEACHER MARKETPLACE', accentColor: '#2563EB' },
  PAYMENTS: { badge: 'KNOWMILI PAYMENT & RECEIPT', accentColor: '#16A34A' },
  BOOKING: { badge: 'KNOWMILI CLASS BOOKING', accentColor: '#2563EB' },
  CLASSES: { badge: 'KNOWMILI LIVE CLASSROOM', accentColor: '#2563EB' },
  ASSIGNMENTS: { badge: 'KNOWMILI ASSIGNMENTS', accentColor: '#7C3AED' },
  EXAMS: { badge: 'KNOWMILI EXAMS & GRADING', accentColor: '#7C3AED' },
  PROGRESS: { badge: 'KNOWMILI PROGRESS REPORT', accentColor: '#16A34A' },
  LEARNING_PLAN: { badge: 'KNOWMILI STUDY PLAN', accentColor: '#2563EB' },
  ANNOUNCEMENTS: { badge: 'KNOWMILI ANNOUNCEMENT', accentColor: '#111111' },
  MESSAGES: { badge: 'KNOWMILI DIRECT MESSAGE', accentColor: '#2563EB' },
  REVIEWS: { badge: 'KNOWMILI TEACHER REVIEW', accentColor: '#EA580C' },
  VERIFICATION: { badge: 'KNOWMILI VERIFICATION', accentColor: '#16A34A' },
  PAYOUTS: { badge: 'KNOWMILI TEACHER PAYOUT', accentColor: '#16A34A' },
  REFUNDS: { badge: 'KNOWMILI REFUND UPDATE', accentColor: '#EA580C' },
  SUBJECT_REQUEST: { badge: 'KNOWMILI SYLLABUS REQUEST', accentColor: '#7C3AED' },
  SECURITY: { badge: 'KNOWMILI SECURITY ALERT', accentColor: '#DC2626' },
  COURSE: { badge: 'KNOWMILI COURSES', accentColor: '#2563EB' },
  REWARDS: { badge: 'KNOWMILI REWARDS & STREAK', accentColor: '#16A34A' },
  STAFF: { badge: 'KNOWMILI TEAM INVITATION', accentColor: '#7C3AED' },
};

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  private getTransporter() {
    const fromEmail = process.env.GOOGLE_GMAIL || 'knowmiligames@gmail.com';
    const password = process.env.GOOGLE_PASSWORD || '';
    if (!password) return { transporter: null, fromEmail };

    return {
      transporter: nodemailer.createTransport({
        service: 'gmail',
        auth: { user: fromEmail, pass: password },
        connectionTimeout: 8_000,
        greetingTimeout: 8_000,
        socketTimeout: 12_000,
      }),
      fromEmail,
    };
  }

  private getRelayEndpoint(): string {
    const explicit = (process.env.VERCEL_EMAIL_ENDPOINT || '').trim();
    if (explicit) return explicit;
    if (process.env.NODE_ENV === 'production') {
      return 'https://www.knowmili.com/api/send-email';
    }
    return '';
  }

  private isValidRecipient(toEmail?: string | null): toEmail is string {
    if (!toEmail) return false;
    const trimmed = toEmail.trim();
    if (!trimmed || !trimmed.includes('@')) return false;
    // Skip seeded local placeholder accounts so we never bounce against non-existent .local domains
    if (trimmed.toLowerCase().endsWith('.local')) return false;
    return true;
  }

  /**
   * Core unified email delivery pipeline:
   * 1. Routes through Vercel HTTPS relay (`VERCEL_EMAIL_ENDPOINT`) when configured or in production
   *    (bypasses Railway outbound SMTP port blocking).
   * 2. Falls back to direct Gmail SMTP (`nodemailer`) when running locally or if relay fails.
   */
  async deliverEmail(payload: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    fallbackLogHint?: string;
  }): Promise<boolean> {
    if (!this.isValidRecipient(payload.to)) {
      return false;
    }

    const relayEndpoint = this.getRelayEndpoint();
    if (relayEndpoint) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const secret = (process.env.MAIL_RELAY_SECRET || '').trim();
        if (secret) {
          headers['x-knowmili-mail-secret'] = secret;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10_000);
        try {
          const res = await fetch(relayEndpoint, {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify({
              to: payload.to,
              subject: payload.subject,
              html: payload.html,
              text: payload.text,
              replyTo: payload.replyTo,
            }),
          });
          if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Email relay HTTP ${res.status}: ${errText}`);
          }
          this.logger.log(`Email delivered via relay to ${payload.to} [${payload.subject}]`);
          return true;
        } finally {
          clearTimeout(timer);
        }
      } catch (relayError) {
        this.logger.warn(
          `Relay delivery failed for ${payload.to} [${payload.subject}]: ${(relayError as Error).message}`,
        );
      }
    }

    // Fallback to direct Gmail SMTP when configured
    const { transporter, fromEmail } = this.getTransporter();
    if (!transporter) {
      this.logger.warn(
        `[DEV EMAIL] Not delivered (no relay / GOOGLE_PASSWORD) -> To: ${payload.to} | Subject: ${payload.subject}${
          payload.fallbackLogHint ? ` | ${payload.fallbackLogHint}` : ''
        }`,
      );
      return false;
    }

    try {
      const info = await transporter.sendMail({
        from: `"Knowmili" <${fromEmail}>`,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        replyTo: payload.replyTo,
      });
      this.logger.log(`Email delivered via SMTP to ${payload.to} [${payload.subject}]: ${info.messageId}`);
      return true;
    } catch (smtpError) {
      this.logger.error(
        `Failed to deliver email to ${payload.to} [${payload.subject}]`,
        smtpError as Error,
      );
      if (payload.fallbackLogHint) {
        this.logger.warn(`[EMAIL FALLBACK] To: ${payload.to} | ${payload.fallbackLogHint}`);
      }
      return false;
    }
  }

  async sendBrandedEmail(
    toEmail: string,
    subject: string,
    template: KnowmiliEmailTemplateInput,
    fallbackLogHint?: string,
  ): Promise<boolean> {
    const { html, text } = renderKnowmiliEmail(template);
    return this.deliverEmail({
      to: toEmail,
      subject,
      html,
      text,
      fallbackLogHint,
    });
  }

  /**
   * Fire-and-forget helper so transactional emails never block or crash API responses.
   */
  dispatchBrandedEmail(
    toEmail: string,
    subject: string,
    template: KnowmiliEmailTemplateInput,
    fallbackLogHint?: string,
  ): void {
    void this.sendBrandedEmail(toEmail, subject, template, fallbackLogHint).catch((err) => {
      this.logger.warn(`Background email dispatch failed for ${toEmail}: ${(err as Error).message}`);
    });
  }

  async sendMarketingEmail(toEmail: string, subject: string, html: string): Promise<boolean> {
    return this.deliverEmail({
      to: toEmail,
      subject,
      html,
    });
  }

  async sendVerificationCode(toEmail: string, displayName: string, code: string): Promise<void> {
    await this.sendBrandedEmail(
      toEmail,
      'Verify your Knowmili account',
      {
        badge: 'KNOWMILI VERIFICATION',
        accentColor: '#111111',
        greeting: `Hi ${displayName || 'Learner'},`,
        title: 'Confirm your email address',
        paragraphs: [
          'Welcome to Knowmili! Enter the 6-digit verification code below to verify your email address and unlock your learning studio.',
        ],
        highlightBox: {
          label: 'Your Verification Code',
          value: code,
          monospace: true,
        },
        footnote:
          'This verification code expires in 10 minutes. If you did not create a Knowmili account, you can safely ignore this email.',
      },
      `Code: ${code}`,
    );
  }

  async sendPasswordResetCode(toEmail: string, displayName: string, code: string): Promise<void> {
    await this.sendBrandedEmail(
      toEmail,
      'Reset your Knowmili password',
      {
        badge: 'KNOWMILI SECURITY',
        accentColor: '#DC2626',
        greeting: `Hi ${displayName || 'Learner'},`,
        title: 'Password reset code',
        paragraphs: [
          'We received a request to reset the password for your Knowmili account. Enter the 6-digit code below to set a new password:',
        ],
        highlightBox: {
          label: 'Password Reset Code',
          value: code,
          monospace: true,
        },
        footnote:
          'This code expires in 10 minutes. If you did not request a password reset, please secure your account immediately.',
      },
      `Reset Code: ${code}`,
    );
  }

  async sendWelcomeEmail(toEmail: string, displayName: string, role = 'STUDENT'): Promise<void> {
    const isTeacher = String(role).toUpperCase() === 'TEACHER';
    await this.sendBrandedEmail(toEmail, 'Welcome to Knowmili!', {
      badge: isTeacher ? 'KNOWMILI TEACHER STUDIO' : 'WELCOME TO KNOWMILI',
      accentColor: '#16A34A',
      greeting: `Hi ${displayName || 'Learner'},`,
      title: isTeacher
        ? 'Your Knowmili Teacher Studio is ready'
        : 'Your Knowmili account is verified & ready!',
      paragraphs: [
        isTeacher
          ? 'Thank you for joining Knowmili as an educator. Complete your profile, publish your teaching packages, and connect with learners worldwide.'
          : 'Your email is verified and your learning workspace is live. Explore interactive exam tracks, build your daily streak, and learn with global teachers.',
      ],
      details: [
        { label: 'Account Role', value: isTeacher ? 'Teacher' : 'Student' },
        { label: 'Account Email', value: toEmail },
      ],
      cta: {
        label: isTeacher ? 'Open Teacher Studio' : 'Start Learning Now',
        url: isTeacher ? '/teacher' : '/dashboard',
      },
      footnote: 'Need help getting started? Visit your Knowmili dashboard anytime.',
    });
  }

  async sendSecurityAlertEmail(
    toEmail: string,
    displayName: string,
    eventTitle: string,
    detail: string,
  ): Promise<void> {
    await this.sendBrandedEmail(toEmail, `[Knowmili Security] ${eventTitle}`, {
      badge: 'KNOWMILI SECURITY ALERT',
      accentColor: '#DC2626',
      greeting: `Hi ${displayName || 'Learner'},`,
      title: eventTitle,
      paragraphs: [detail],
      details: [
        { label: 'Account', value: toEmail },
        { label: 'Timestamp', value: new Date().toUTCString() },
      ],
      cta: {
        label: 'Review Account Settings',
        url: '/login',
      },
      footnote:
        'If you made this change, no further action is needed. If you do not recognize this activity, reset your password immediately.',
    });
  }

  async sendCourseEnrolledEmail(
    toEmail: string,
    displayName: string,
    courseTitle: string,
    courseRoute?: string,
  ): Promise<void> {
    await this.sendBrandedEmail(toEmail, `You enrolled in ${courseTitle} on Knowmili`, {
      badge: 'KNOWMILI COURSE ENROLLED',
      accentColor: '#2563EB',
      greeting: `Hi ${displayName || 'Learner'},`,
      title: `You're enrolled in ${courseTitle}!`,
      paragraphs: [
        `Great choice! Your interactive learning path for "${courseTitle}" is now active on your Knowmili Student Dashboard.`,
        'Track your daily streak, earn XP and gems, and unlock every level step by step.',
      ],
      details: [
        { label: 'Course', value: courseTitle },
        { label: 'Status', value: 'Active Enrollment' },
      ],
      cta: {
        label: 'Continue Course',
        url: courseRoute || '/dashboard',
      },
    });
  }

  async sendPaymentReceiptEmail(
    toEmail: string,
    displayName: string,
    input: {
      title: string;
      summary: string;
      amountLabel: string;
      planOrItem: string;
      referenceId?: string;
      details?: EmailDetailRow[];
      ctaUrl?: string;
    },
  ): Promise<void> {
    const rows: EmailDetailRow[] = [
      { label: 'Item / Plan', value: input.planOrItem },
      { label: 'Amount Paid', value: input.amountLabel },
      ...(input.referenceId ? [{ label: 'Reference ID', value: input.referenceId }] : []),
      { label: 'Date', value: new Date().toUTCString() },
      ...(input.details ?? []),
    ];

    await this.sendBrandedEmail(toEmail, `[Knowmili Receipt] ${input.title}`, {
      badge: 'KNOWMILI PAYMENT RECEIPT',
      accentColor: '#16A34A',
      greeting: `Hi ${displayName || 'Learner'},`,
      title: input.title,
      paragraphs: [input.summary],
      highlightBox: {
        label: 'Total Paid',
        value: input.amountLabel,
        subtext: input.planOrItem,
      },
      details: rows,
      cta: {
        label: 'View in Dashboard',
        url: input.ctaUrl || '/dashboard',
      },
      footnote: 'Keep this email as your official Knowmili payment receipt.',
    });
  }

  async sendRewardClaimedEmail(
    toEmail: string,
    displayName: string,
    rewardTitle: string,
    detail: string,
  ): Promise<void> {
    await this.sendBrandedEmail(toEmail, `Knowmili Reward Unlocked: ${rewardTitle}`, {
      badge: 'KNOWMILI REWARDS',
      accentColor: '#16A34A',
      greeting: `Hi ${displayName || 'Learner'},`,
      title: rewardTitle,
      paragraphs: [detail],
      cta: {
        label: 'Open Streak Calendar',
        url: '/dashboard',
      },
    });
  }

  async sendStaffInvitationEmail(
    toEmail: string,
    inviteeName: string,
    role: string,
    inviteCode: string,
    expiresAt?: string,
  ): Promise<void> {
    await this.sendBrandedEmail(toEmail, `You're invited to join Knowmili as ${role}`, {
      badge: 'KNOWMILI TEAM INVITATION',
      accentColor: '#7C3AED',
      greeting: `Hi ${inviteeName || 'Team Member'},`,
      title: `You've been invited as ${role}`,
      paragraphs: [
        `An administrator has invited you to join the Knowmili platform with the role of ${role}. Use the invitation code below to activate your account.`,
      ],
      highlightBox: {
        label: 'Invitation Code',
        value: inviteCode,
        monospace: true,
      },
      details: [
        { label: 'Assigned Role', value: role },
        { label: 'Invited Email', value: toEmail },
        ...(expiresAt ? [{ label: 'Expires At', value: expiresAt }] : []),
      ],
      cta: {
        label: 'Accept Invitation',
        url: `/register?invite=${encodeURIComponent(inviteCode)}`,
      },
      footnote: 'If you were not expecting this invitation, you can safely ignore this email.',
    });
  }

  async sendAccountCreatedByAdminEmail(
    toEmail: string,
    displayName: string,
    role: string,
    tempPassword?: string,
  ): Promise<void> {
    await this.sendBrandedEmail(toEmail, 'Your Knowmili account has been created', {
      badge: 'KNOWMILI ACCOUNT READY',
      accentColor: '#2563EB',
      greeting: `Hi ${displayName || 'Learner'},`,
      title: 'Your Knowmili account is ready',
      paragraphs: [
        `An administrator has created a ${role} account for you on Knowmili. You can sign in right away using your email address.`,
      ],
      details: [
        { label: 'Email', value: toEmail },
        { label: 'Role', value: role },
        ...(tempPassword ? [{ label: 'Temporary Password', value: tempPassword }] : []),
      ],
      cta: {
        label: 'Sign In to Knowmili',
        url: '/login',
      },
      footnote: 'For your security, please update your password after signing in.',
    });
  }

  async sendNotificationEmail(
    toEmail: string,
    displayName: string,
    input: {
      category: string;
      title: string;
      body: string;
      actionUrl?: string;
      details?: EmailDetailRow[];
    },
  ): Promise<boolean> {
    const key = String(input.category || '').toUpperCase();
    const style = CATEGORY_STYLE_MAP[key] ?? {
      badge: `KNOWMILI ${key || 'UPDATE'}`,
      accentColor: '#111111',
    };

    return this.sendBrandedEmail(toEmail, `[Knowmili] ${input.title}`, {
      badge: style.badge,
      accentColor: style.accentColor,
      greeting: `Hi ${displayName || 'there'},`,
      title: input.title,
      paragraphs: [input.body],
      details: input.details,
      cta: input.actionUrl
        ? {
            label: 'Open on Knowmili',
            url: input.actionUrl,
          }
        : undefined,
      footnote: 'You received this notification from Knowmili based on your account activity.',
    });
  }
}
