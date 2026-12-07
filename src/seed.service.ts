import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { randomBytes, scryptSync } from 'node:crypto';
import { MongoService } from '@/infrastructure/mongo/mongo.service';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(private readonly mongo: MongoService) {}

  async onModuleInit(): Promise<void> {
    try {
      const db = await this.mongo.getDb();
      const now = new Date();
      const defaultPassword = 'Password123!';

      const users = [
        {
          email: 'superadmin@knowmili.local',
          displayName: 'Super Admin',
          role: 'SUPER_ADMIN',
          emailVerified: true,
          isActive: true,
          status: 'active',
        },
        {
          email: 'admin@knowmili.local',
          displayName: 'Platform Admin',
          role: 'ADMIN',
          emailVerified: true,
          isActive: true,
          status: 'active',
        },
        {
          email: 'teacher@knowmili.local',
          displayName: 'Default Teacher',
          role: 'TEACHER',
          emailVerified: true,
          isActive: true,
          status: 'active',
        },
        {
          email: 'student@knowmili.local',
          displayName: 'John Doe',
          role: 'STUDENT',
          emailVerified: true,
          isActive: true,
          status: 'active',
        },
      ];

      for (const u of users) {
        await db.collection('users').updateOne(
          { email: u.email },
          {
            $setOnInsert: {
              email: u.email,
              passwordHash: hashPassword(defaultPassword),
              displayName: u.displayName,
              role: u.role,
              targetTrack: 'JLPT_N5',
              locale: 'en',
              isActive: u.isActive,
              status: u.status,
              emailVerified: u.emailVerified,
              dailyGoalXp: 30,
              soundEnabled: true,
              dailyReminder: true,
              createdAt: now,
              updatedAt: now,
            },
          },
          { upsert: true },
        );
      }

      const countries = [
        {
          code: 'JP',
          name: 'Japan',
          nativeName: '日本',
          tagline: 'JLPT, JFT-Basic & SSW Skill Tests',
          isLocked: false,
          status: 'open',
          order: 1,
        },
        {
          code: 'KR',
          name: 'South Korea',
          nativeName: '대한민국',
          tagline: 'EPS-TOPIK & Korean Language',
          isLocked: true,
          status: 'comingSoon',
          order: 2,
        },
        {
          code: 'DE',
          name: 'Germany',
          nativeName: 'Deutschland',
          tagline: 'Goethe A1-B2 & Ausbildung Prep',
          isLocked: true,
          status: 'comingSoon',
          order: 3,
        },
        {
          code: 'AU',
          name: 'Australia',
          nativeName: 'Australia',
          tagline: 'IELTS, PTE & Skilled Migration',
          isLocked: true,
          status: 'comingSoon',
          order: 4,
        },
        {
          code: 'UK',
          name: 'United Kingdom',
          nativeName: 'United Kingdom',
          tagline: 'UKVI English & Care Visa Prep',
          isLocked: true,
          status: 'comingSoon',
          order: 5,
        },
        {
          code: 'CA',
          name: 'Canada',
          nativeName: 'Canada',
          tagline: 'CELPIP, IELTS & French TEF',
          isLocked: true,
          status: 'comingSoon',
          order: 6,
        },
      ];

      for (const c of countries) {
        await db
          .collection('countries')
          .updateOne(
            { code: c.code },
            { $setOnInsert: { ...c, createdAt: now, updatedAt: now } },
            { upsert: true },
          );
      }

      this.logger.log(
        'Auto-seed verified (admin@knowmili.local / teacher@knowmili.local / student@knowmili.local).',
      );
    } catch (error) {
      this.logger.warn(`Auto-seed skipped: ${(error as Error).message}`);
    }
  }
}
