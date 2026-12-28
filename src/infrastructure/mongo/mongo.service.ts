import dns from 'node:dns';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongoClient, type Db } from 'mongodb';
import type { EnvConfig } from '@/config/env.schema';

@Injectable()
export class MongoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MongoService.name);
  private readonly uri: string;
  private client: MongoClient;
  private db: Db | null = null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.uri = this.configService.get('MONGODB_URI', { infer: true });
    const timeoutMs = this.uri.startsWith('mongodb+srv://') ? 10000 : 3000;
    this.client = new MongoClient(this.uri, { serverSelectionTimeoutMS: timeoutMs });
  }

  private applySrvDnsFallback(): void {
    try {
      const existing = dns
        .getServers()
        .filter(
          (srv) =>
            srv !== '127.0.0.1' &&
            srv !== '::1' &&
            !srv.toLowerCase().startsWith('fec0:'),
        );
      const merged = Array.from(new Set(['8.8.8.8', '1.1.1.1', ...existing]));
      dns.setServers(merged);
      this.logger.log(`Applied public DNS fallback for MongoDB SRV lookup (${merged.join(', ')}).`);
    } catch {
      // ignore if DNS servers cannot be updated
    }
  }

  private async connectWithSrvFallback(): Promise<Db> {
    try {
      await this.client.connect();
    } catch (error) {
      const msg = (error as Error).message ?? '';
      if (
        this.uri.startsWith('mongodb+srv://') &&
        (msg.includes('querySrv') || msg.includes('queryTxt'))
      ) {
        await this.client.close().catch(() => undefined);
        this.applySrvDnsFallback();
        this.client = new MongoClient(this.uri, { serverSelectionTimeoutMS: 10000 });
        await this.client.connect();
      } else {
        throw error;
      }
    }

    const db = this.client.db();
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    this.db = db;
    return db;
  }

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') {
      this.logger.warn('SKIP_DB_CONNECT=true; skipping initial MongoDB connection.');
      return;
    }

    try {
      const db = await this.connectWithSrvFallback();
      this.logger.log(`Connected to MongoDB database "${db.databaseName}".`);
    } catch (error) {
      this.logger.warn(
        `Initial MongoDB connection failed (will retry on demand): ${(error as Error).message}`,
      );
    }
  }

  async getDb(): Promise<Db> {
    if (!this.db) {
      return this.connectWithSrvFallback();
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
