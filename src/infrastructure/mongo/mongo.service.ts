import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongoClient, type Db } from 'mongodb';
import type { EnvConfig } from '@/config/env.schema';

@Injectable()
export class MongoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MongoService.name);
  private readonly client: MongoClient;
  private db: Db | null = null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    const uri = this.configService.get('MONGODB_URI', { infer: true });
    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
  }

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') {
      this.logger.warn('SKIP_DB_CONNECT=true; skipping initial MongoDB connection.');
      return;
    }

    try {
      await this.client.connect();
      this.db = this.client.db();
      await this.db.collection('users').createIndex({ email: 1 }, { unique: true });
      this.logger.log(`Connected to MongoDB database "${this.db.databaseName}".`);
    } catch (error) {
      this.logger.warn(
        `Initial MongoDB connection failed (will retry on demand): ${(error as Error).message}`,
      );
    }
  }

  async getDb(): Promise<Db> {
    if (!this.db) {
      await this.client.connect();
      this.db = this.client.db();
      await this.db.collection('users').createIndex({ email: 1 }, { unique: true });
    }
    return this.db;
  }

  async isHealthy(): Promise<boolean> {
    try {
      const db = await this.getDb();
      await db.command({ ping: 1 });
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.close().catch(() => undefined);
  }
}
