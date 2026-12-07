import 'dotenv/config';
import { MongoClient } from 'mongodb';
import { randomBytes, scryptSync } from 'node:crypto';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}


async function seed() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/knowmili';
  const dbName = process.env.MONGODB_DB_NAME || 'knowmili';
  const client = new MongoClient(mongoUri);

  try {
    await client.connect();
    const db = client.db(dbName);
    const now = new Date();

    const testUsers = [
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
        email: 'creator@knowmili.local',
        displayName: 'Content Creator',
        role: 'CONTENT_CREATOR',
        emailVerified: true,
        isActive: true,
        status: 'active',
      },
      {
        email: 'reviewer@knowmili.local',
        displayName: 'Content Reviewer',
        role: 'REVIEWER',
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
      {
        email: 'unverified@knowmili.local',
        displayName: 'Unverified Student',
        role: 'STUDENT',
        emailVerified: false,
        isActive: true,
        status: 'active',
      },
      {
        email: 'suspended@knowmili.local',
        displayName: 'Suspended Student',
        role: 'STUDENT',
        emailVerified: true,
        isActive: false,
        status: 'suspended',
      },
    ];

    const defaultPassword = 'Password123!';
    for (const u of testUsers) {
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

    console.log('Seed completed. Test accounts (password: Password123!):');
    testUsers.forEach((u) =>
      console.log(`  - ${u.role}: ${u.email} (verified=${u.emailVerified}, active=${u.isActive})`),
    );
  } finally {
    await client.close();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
