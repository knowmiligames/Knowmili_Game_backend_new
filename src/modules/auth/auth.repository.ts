import { Injectable } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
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
}
