import { Injectable } from '@nestjs/common';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { RedisService } from '@/infrastructure/redis/redis.service';
import type { HealthResponseDto } from './dto/health-response.dto';

@Injectable()
export class HealthService {
  constructor(
    private readonly mongo: MongoService,
    private readonly redis: RedisService,
  ) {}

  async check(): Promise<HealthResponseDto> {
    const [mongoUp, redisUp] = await Promise.all([this.mongo.isHealthy(), this.redis.isHealthy()]);

    return {
      status: mongoUp ? 'ok' : 'degraded',
      service: 'knowmili-learning-backend',
      timestamp: new Date().toISOString(),
      mongodb: { status: mongoUp ? 'up' : 'down' },
      redis: { status: redisUp ? 'up' : 'down' },
    };
  }
}
