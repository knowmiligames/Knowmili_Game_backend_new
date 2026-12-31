import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv, type EnvConfig } from '@/config/env.schema';
import { HttpExceptionFilter } from '@/common/filters/http-exception.filter';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { MongoModule } from '@/infrastructure/mongo/mongo.module';
import { RedisModule } from '@/infrastructure/redis/redis.module';
import { QueueModule } from '@/infrastructure/queue/queue.module';
import { StorageModule } from '@/infrastructure/storage/storage.module';
import { HealthModule } from '@/modules/health/health.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { UsersModule } from '@/modules/users/users.module';
import { CatalogModule } from '@/modules/catalog/catalog.module';
import { QuestionsModule } from '@/modules/questions/questions.module';
import { LearningEngineModule } from '@/modules/learning-engine/learning-engine.module';
import { AttemptsModule } from '@/modules/attempts/attempts.module';
import { ProgressModule } from '@/modules/progress/progress.module';
import { MediaModule } from '@/modules/media/media.module';
import { AdminModule } from '@/modules/admin/admin.module';
import { TeacherEcosystemModule } from '@/modules/teacher-ecosystem/teacher-ecosystem.module';
import { AiAssistantModule } from '@/modules/ai-assistant/ai-assistant.module';
import { SeedService } from './seed.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => [
        {
          ttl: configService.get('THROTTLE_TTL_MS', { infer: true }),
          limit: configService.get('THROTTLE_LIMIT', { infer: true }),
        },
      ],
    }),
    MongoModule,
    RedisModule,
    QueueModule,
    StorageModule,
    HealthModule,
    AuthModule,
    UsersModule,
    CatalogModule,
    QuestionsModule,
    LearningEngineModule,
    AttemptsModule,
    ProgressModule,
    MediaModule,
    AdminModule,
    TeacherEcosystemModule,
    AiAssistantModule,
  ],
  providers: [
    SeedService,
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
