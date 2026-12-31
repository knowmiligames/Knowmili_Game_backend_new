import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  API_PREFIX: z.string().min(1).default('api/v1'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:5174'),

  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/knowmili'),

  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional().default(''),

  JWT_ACCESS_SECRET: z.string().min(16).default('dev-only-change-me-access-secret-key'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-only-change-me-refresh-secret-key'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1).default('knowmili-media'),
  S3_ACCESS_KEY_ID: z.string().min(1).default('dev-access-key'),
  S3_SECRET_ACCESS_KEY: z.string().min(1).default('dev-secret-key'),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),

  GOOGLE_GMAIL: z.string().email().optional(),
  GOOGLE_PASSWORD: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),

  PAYMENT_WEBHOOK_SECRET: z
    .string()
    .min(16)
    .default('knowmili-sandbox-webhook-signing-secret-2026'),
  MARKETPLACE_DEFAULT_COMMISSION_PERCENT: z.coerce.number().min(0).max(80).default(20),
  AI_PROVIDER_API_KEY: z.string().optional(),
  AI_PROVIDER_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid environment configuration: ${JSON.stringify(formatted)}`);
  }
  return parsed.data;
}
