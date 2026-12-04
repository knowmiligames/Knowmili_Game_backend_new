import { Injectable } from '@nestjs/common';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { PrismaService } from '@/infrastructure/prisma/prisma.service';
import { RedisService } from '@/infrastructure/redis/redis.service';
import type { HealthResponseDto } from './dto/health-response.dto';

@Injectable()
export class HealthService {
  constructor(
    private readonly mongo: MongoService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async check(): Promise<HealthResponseDto> {
    const [mongoUp, dbUp, redisUp] = await Promise.all([
      this.mongo.isHealthy(),
      this.prisma.isHealthy(),
      this.redis.isHealthy(),
    ]);

    return {
      status: mongoUp || (dbUp && redisUp) ? 'ok' : 'degraded',
      service: 'knowmili-learning-backend',
      timestamp: new Date().toISOString(),
      mongodb: { status: mongoUp ? 'up' : 'down' },
      database: { status: dbUp ? 'up' : 'down' },
      redis: { status: redisUp ? 'up' : 'down' },
    };
  }
}
