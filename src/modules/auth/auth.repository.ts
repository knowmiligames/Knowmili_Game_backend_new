import { Injectable } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { normalizeGlobalSubscriptionConfig } from '@/common/subscriptions/subscription-defaults';
import { Role } from '@/common/types/role.enum';

export interface UserDocument {
  _id?: ObjectId;
  email: string;
  passwordHash: string;
  displayName: string;
  role: Role;
  targetTrack: string;
  locale: string;
  isActive: boolean;
  emailVerified?: boolean;
  googleId?: string;
  avatarUrl?: string;
  authProvider?: 'LOCAL' | 'GOOGLE';
  verificationCode?: string | null;
  verificationCodeExpiresAt?: Date | null;
  otpAttempts?: number;
  lastOtpSentAt?: Date | null;
  dailyGoalXp?: number;
  soundEnabled?: boolean;
  dailyReminder?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlatformSettings {
  platformName: string;
  supportEmail: string;
  maintenanceMode: boolean;
  allowRegistration: boolean;
  requireEmailVerification: boolean;
  defaultLocale: string;
  maxOtpAttempts: number;
  updatedAt: string;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  platformName: 'Knowmili',
  supportEmail: 'admin@knowmili.local',
  maintenanceMode: false,
  allowRegistration: true,
  requireEmailVerification: true,
  defaultLocale: 'en',
  maxOtpAttempts: 5,
  updatedAt: '',
};

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  displayName: string;
  role?: Role;
  targetTrack: string;
  locale: string;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly mongo: MongoService) {}

  async getPlatformSettings(): Promise<PlatformSettings> {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_system_settings').findOne({ key: 'GLOBAL' });
    return {
      platformName: String(doc?.platformName ?? DEFAULT_PLATFORM_SETTINGS.platformName).trim() || 'Knowmili',
      supportEmail:
        String(doc?.supportEmail ?? DEFAULT_PLATFORM_SETTINGS.supportEmail).trim() ||
        DEFAULT_PLATFORM_SETTINGS.supportEmail,
      maintenanceMode: doc?.maintenanceMode === true,
      allowRegistration: doc?.allowRegistration !== false,
      requireEmailVerification: doc?.requireEmailVerification !== false,
      defaultLocale: String(doc?.defaultLocale ?? 'en').trim() || 'en',
      maxOtpAttempts: Math.min(20, Math.max(1, Number(doc?.maxOtpAttempts ?? 5))),
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    };
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    const db = await this.mongo.getDb();
    return db.collection<UserDocument>('users').findOne({ email: email.toLowerCase().trim() });
  }

  async createUser(input: CreateUserInput): Promise<UserDocument> {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc: UserDocument = {
      email: input.email.toLowerCase().trim(),
      passwordHash: input.passwordHash,
      displayName: input.displayName.trim(),
      role: input.role ?? Role.STUDENT,
      targetTrack: input.targetTrack,
      locale: input.locale,
      isActive: true,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection<UserDocument>('users').insertOne(doc);
    await this.initializeStarterSubscriptionWallet(result.insertedId.toHexString(), now);
    return { ...doc, _id: result.insertedId };
  }

  async setVerificationCode(email: string, code: string, expiresAt: Date): Promise<void> {
    const db = await this.mongo.getDb();
    await db.collection<UserDocument>('users').updateOne(
      { email: email.toLowerCase().trim() },
      {
        $set: {
          verificationCode: code,
          verificationCodeExpiresAt: expiresAt,
          otpAttempts: 0,
          lastOtpSentAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );
  }

  async incrementOtpAttempts(email: string): Promise<number> {
    const db = await this.mongo.getDb();
    const res = await db.collection<UserDocument>('users').findOneAndUpdate(
      { email: email.toLowerCase().trim() },
      { $inc: { otpAttempts: 1 }, $set: { updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    return res?.otpAttempts ?? 1;
  }

  async markEmailVerified(email: string): Promise<void> {
    const db = await this.mongo.getDb();
    await db.collection<UserDocument>('users').updateOne(
      { email: email.toLowerCase().trim() },
      {
        $set: {
          emailVerified: true,
          verificationCode: null,
          verificationCodeExpiresAt: null,
          otpAttempts: 0,
          updatedAt: new Date(),
        },
      },
    );
  }

  async findById(id: string): Promise<UserDocument | null> {
    if (!ObjectId.isValid(id)) return null;
    const db = await this.mongo.getDb();
    return db.collection<UserDocument>('users').findOne({ _id: new ObjectId(id) });
  }

  async updateProfile(
    id: string,
    patch: Partial<
      Pick<
        UserDocument,
        'displayName' | 'targetTrack' | 'locale' | 'dailyGoalXp' | 'soundEnabled' | 'dailyReminder'
      >
    >,
  ): Promise<UserDocument | null> {
    if (!ObjectId.isValid(id)) return null;
    const db = await this.mongo.getDb();
    return db
      .collection<UserDocument>('users')
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { ...patch, updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<boolean> {
    if (!ObjectId.isValid(id)) return false;
    const db = await this.mongo.getDb();
    const res = await db
      .collection<UserDocument>('users')
      .updateOne({ _id: new ObjectId(id) }, { $set: { passwordHash, updatedAt: new Date() } });
    return res.matchedCount > 0;
  }

  async createGoogleUser(input: {
    email: string;
    displayName: string;
    passwordHash: string;
    googleId: string;
    avatarUrl?: string;
    role: Role;
  }): Promise<UserDocument> {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc: UserDocument = {
      email: input.email.toLowerCase().trim(),
      passwordHash: input.passwordHash,
      displayName: input.displayName.trim() || 'Learner',
      role: input.role,
      targetTrack: 'JLPT_N5',
      locale: 'en',
      isActive: true,
      emailVerified: true,
      googleId: input.googleId,
      ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
      authProvider: 'GOOGLE',
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection<UserDocument>('users').insertOne(doc);
    await this.initializeStarterSubscriptionWallet(result.insertedId.toHexString(), now);
    return { ...doc, _id: result.insertedId };
  }

  private async initializeStarterSubscriptionWallet(userId: string, now: Date): Promise<void> {
    const db = await this.mongo.getDb();
    const [subCfgDoc, ecoCfgDoc] = await Promise.all([
      db.collection('admin_subscription_config').findOne({ key: 'GLOBAL' }),
      db.collection('admin_economy_config').findOne({ key: 'GLOBAL' }),
    ]);
    const subCfg = normalizeGlobalSubscriptionConfig(
      subCfgDoc as Record<string, unknown> | null,
    );
    const freePlan = subCfg.plans.find((p) => p.planId === 'FREE') ?? subCfg.plans[0]!;
    const maxHearts = Math.max(1, Number(ecoCfgDoc?.maxHearts ?? 5));
    const welcomeGems = Math.max(0, Number(ecoCfgDoc?.welcomeGems ?? 250));
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayKey = `${y}-${m}-${d}`;

    await db.collection('user_economy_wallets').updateOne(
      { userId },
      {
        $setOnInsert: {
          userId,
          hearts: maxHearts,
          gems: welcomeGems,
          planId: 'FREE',
          diamonds: freePlan.welcomeDiamonds,
          freeQuestionsRemaining: freePlan.welcomeFreeQuestions,
          totalQuestionsAnswered: 0,
          lastDailyDiamondsDate: todayKey,
          subscriptionInitialized: true,
          subscriptionUpdatedAt: now,
          lastRefillAnchorAt: null,
          unlimitedHeartsUntil: null,
          claimedKeys: [],
          currentStreak: 0,
          longestStreak: 0,
          streakFreezes: 0,
          activeDates: [],
          frozenDates: [],
          dailyXpByDate: {},
          dailyGoalTier: 'REGULAR',
          dailyGoalXp: 20,
          dailyGoalRewardedDates: [],
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true },
    );
  }

  async linkGoogleAccount(
    id: string,
    googleId: string,
    avatarUrl?: string,
  ): Promise<UserDocument | null> {
    if (!ObjectId.isValid(id)) return null;
    const db = await this.mongo.getDb();
    return db.collection<UserDocument>('users').findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          googleId,
          emailVerified: true,
          verificationCode: null,
          verificationCodeExpiresAt: null,
          otpAttempts: 0,
          ...(avatarUrl ? { avatarUrl } : {}),
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    );
  }

  async getStoredGoogleClientId(): Promise<string> {
    const db = await this.mongo.getDb();
    const doc = await db.collection('admin_auth_settings').findOne({ key: 'GOOGLE_OAUTH' });
    return doc?.clientId ? String(doc.clientId).trim() : '';
  }

  async saveStoredGoogleClientId(clientId: string): Promise<string> {
    const clean = clientId.trim();
    const db = await this.mongo.getDb();
    await db.collection('admin_auth_settings').updateOne(
      { key: 'GOOGLE_OAUTH' },
      {
        $set: {
          key: 'GOOGLE_OAUTH',
          clientId: clean,
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
    return clean;
  }
}
