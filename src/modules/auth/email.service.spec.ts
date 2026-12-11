import { EmailService } from './email.service';

describe('EmailService', () => {
  it('does not send marketing email when Gmail is not configured', async () => {
    const previousPassword = process.env.GOOGLE_PASSWORD;
    delete process.env.GOOGLE_PASSWORD;

    try {
      await expect(
        new EmailService().sendMarketingEmail('learner@example.com', 'Subject', '<p>Message</p>'),
      ).resolves.toBe(false);
    } finally {
      if (previousPassword === undefined) {
        delete process.env.GOOGLE_PASSWORD;
      } else {
        process.env.GOOGLE_PASSWORD = previousPassword;
      }
    }
  });
});
