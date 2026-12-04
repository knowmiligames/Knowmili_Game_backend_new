import { Test, type TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { PrismaService } from '@/infrastructure/prisma/prisma.service';
import { RedisService } from '@/infrastructure/redis/redis.service';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: MongoService,
          useValue: { isHealthy: jest.fn().mockResolvedValue(true) },
        },
        {
          provide: PrismaService,
          useValue: { isHealthy: jest.fn().mockResolvedValue(true) },
        },
        {
          provide: RedisService,
          useValue: { isHealthy: jest.fn().mockResolvedValue(true) },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should return ok status when backing services are up', async () => {
    const result = await controller.getHealth();
    expect(result.status).toBe('ok');
    expect(result.mongodb.status).toBe('up');
    expect(result.database.status).toBe('up');
    expect(result.redis.status).toBe('up');
    expect(result.service).toBe('knowmili-learning-backend');
  });
});
