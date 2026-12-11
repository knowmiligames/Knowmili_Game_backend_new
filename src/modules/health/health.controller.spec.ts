import { Test, type TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { MongoService } from '@/infrastructure/mongo/mongo.service';
import { RedisService } from '@/infrastructure/redis/redis.service';

describe('HealthController', () => {
  let controller: HealthController;
  let mongoIsHealthy: boolean;

  beforeEach(async () => {
    mongoIsHealthy = true;
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: MongoService,
          useValue: {
            isHealthy: jest.fn().mockImplementation(() => Promise.resolve(mongoIsHealthy)),
          },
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
    expect(result.redis.status).toBe('up');
    expect(result.service).toBe('knowmili-learning-backend');
    expect(result).not.toHaveProperty('database');
  });

  it('returns degraded status when MongoDB is down', async () => {
    mongoIsHealthy = false;

    const result = await controller.getHealth();

    expect(result.status).toBe('degraded');
    expect(result.redis.status).toBe('up');
  });
});
