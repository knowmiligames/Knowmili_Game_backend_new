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
    const userId = result.insertedId.toHexString();
    await this.initializeStarterSubscriptionWallet(userId, now);
    if (doc.role === Role.TEACHER) {
      await this.ensureStarterTeacherProfile(userId, {
        displayName: doc.displayName,
        email: doc.email,
      });
    }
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
    locale?: string;
  }): Promise<UserDocument> {
    const db = await this.mongo.getDb();
    const now = new Date();
    const doc: UserDocument = {
      email: input.email.toLowerCase().trim(),
      passwordHash: input.passwordHash,
      displayName: input.displayName.trim() || 'Learner',
      role: input.role,
      targetTrack: 'JLPT_N5',
      locale: input.locale?.trim() || 'en',
      isActive: true,
      emailVerified: true,
      googleId: input.googleId,
      ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
      authProvider: 'GOOGLE',
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection<UserDocument>('users').insertOne(doc);
    const userId = result.insertedId.toHexString();
    await this.initializeStarterSubscriptionWallet(userId, now);
    if (input.role === Role.TEACHER) {
      await this.ensureStarterTeacherProfile(userId, {
        displayName: doc.displayName,
        email: doc.email,
        avatarUrl: doc.avatarUrl,
      });
    }
    return { ...doc, _id: result.insertedId };
  }

  async ensureStarterWallet(userId: string): Promise<void> {
    await this.initializeStarterSubscriptionWallet(userId, new Date());
  }

  async ensureStarterTeacherProfile(
    teacherId: string,
    seed: { displayName: string; email: string; avatarUrl?: string },
  ): Promise<void> {
    if (!teacherId) return;
    const db = await this.mongo.getDb();
    const now = new Date();
    await db.collection('teacherProfiles').updateOne(
      { userId: teacherId },
      {
        $setOnInsert: {
          userId: teacherId,
          fullName: seed.displayName.trim() || 'Teacher',
          avatarUrl: seed.avatarUrl ?? '',
          country: 'Japan',
          timezone: 'Asia/Tokyo',
          languages: ['Japanese', 'English'],
          teachingLanguages: ['Japanese', 'English'],
          contactEmail: seed.email.toLowerCase().trim(),
          phone: '',
          professionalTitle: '',
          bio: '',
          yearsOfExperience: 0,
          qualifications: [],
          certificates: [],
          introVideoUrl: '',
          teachingMethods: [],
          faqs: [],
          supportedCourses: [],
          maxActiveStudents: 15,
          defaultSessionMinutes: 60,
          acceptingNewStudents: true,
          onlineStatus: 'ONLINE',
          onboardingStep: 1,
          onboardingCompleted: false,
          isVerified: false,
          verificationStatus: 'NOT_SUBMITTED',
          payoutMethod: 'STRIPE_CONNECT_SANDBOX',
          payoutCurrency: 'JPY',
          accountHolderName: '',
          bankName: '',
          maskedAccountLast4: '',
          payoutVerified: false,
          ratingAverage: 0,
          ratingCount: 0,
          teachingQualityAvg: 0,
          communicationAvg: 0,
          organizationAvg: 0,
          activeStudentsCount: 0,
          completedStudentsCount: 0,
          notificationPreferences: {
            inApp: true,
            email: true,
            hireRequests: true,
            classReminders: true,
            assignmentSubmissions: true,
            messages: true,
            payoutUpdates: true,
          },
          privacySettings: {
            showAvailabilityPublicly: true,
            allowDirectComparison: true,
            showCompletedStudentCount: true,
          },
          isDeactivated: false,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true },
    );
  }

  async hasCompletedTeacherSubjectSetup(teacherId: string): Promise<boolean> {
    if (!teacherId) return false;
    const db = await this.mongo.getDb();
    const profile = await db.collection('teacherProfiles').findOne({ userId: teacherId });
    if (!profile) return false;
    const hasCourses =
      Array.isArray(profile.supportedCourses) && profile.supportedCourses.length > 0;
    return Boolean(
      hasCourses ||
        profile.subjectSetupCompletedAt ||
        profile.subjectSetupSkipped === true ||
        profile.onboardingCompleted === true,
    );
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
    nextRole?: Role,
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
          ...(nextRole ? { role: nextRole } : {}),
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

  async createSession(input: {
    userId: string;
    tokenHash: string;
    userAgent?: string;
    ipAddress?: string;
    expiresAt: Date;
  }): Promise<string> {
    const db = await this.mongo.getDb();
    const now = new Date();
    const res = await db.collection('userSessions').insertOne({
      userId: input.userId,
      tokenHash: input.tokenHash,
      userAgent: input.userAgent ?? 'Web Browser',
      ipAddress: input.ipAddress ?? '',
      expiresAt: input.expiresAt,
      lastActiveAt: now,
      revokedAt: null,
      createdAt: now,
    });
    return res.insertedId.toHexString();
  }

  async findValidSession(sessionId: string, tokenHash: string) {
    if (!ObjectId.isValid(sessionId)) return null;
    const db = await this.mongo.getDb();
    return db.collection('userSessions').findOne({
      _id: new ObjectId(sessionId),
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });
  }

  async rotateSessionToken(sessionId: string, newTokenHash: string, expiresAt: Date): Promise<void> {
    if (!ObjectId.isValid(sessionId)) return;
    const db = await this.mongo.getDb();
    await db.collection('userSessions').updateOne(
      { _id: new ObjectId(sessionId) },
      { $set: { tokenHash: newTokenHash, lastActiveAt: new Date(), expiresAt } },
    );
  }

  async listActiveSessions(userId: string) {
    const db = await this.mongo.getDb();
    const docs = await db
      .collection('userSessions')
      .find({ userId, revokedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ lastActiveAt: -1 })
      .limit(20)
      .toArray();
    return docs.map((d) => ({
      id: d._id.toHexString(),
      userAgent: String(d.userAgent ?? 'Web Browser'),
      ipAddress: String(d.ipAddress ?? ''),
      lastActiveAt: d.lastActiveAt instanceof Date ? d.lastActiveAt.toISOString() : new Date().toISOString(),
      expiresAt: d.expiresAt instanceof Date ? d.expiresAt.toISOString() : new Date().toISOString(),
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : new Date().toISOString(),
    }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    if (!ObjectId.isValid(sessionId)) return false;
    const db = await this.mongo.getDb();
    const res = await db.collection('userSessions').updateOne(
      { _id: new ObjectId(sessionId), userId },
      { $set: { revokedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }

  async revokeAllSessions(userId: string): Promise<void> {
    const db = await this.mongo.getDb();
    await db.collection('userSessions').updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  async deactivateUser(userId: string, reason?: string): Promise<boolean> {
    if (!ObjectId.isValid(userId)) return false;
    const db = await this.mongo.getDb();
    const now = new Date();
    const res = await db.collection<UserDocument>('users').updateOne(
      { _id: new ObjectId(userId) },
      {
        $set: {
          isActive: false,
          updatedAt: now,
          ...(reason ? { deactivationReason: reason } : {}),
        } as Record<string, unknown>,
      },
    );
    await this.revokeAllSessions(userId);
    return res.matchedCount > 0;
  }
}
