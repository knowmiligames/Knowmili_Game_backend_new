import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '@/app.module';
import { buildOpenApiDocument } from './openapi.config';

async function exportOpenApi(): Promise<void> {
  process.env.SKIP_DB_CONNECT = 'true';
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');

  const document = buildOpenApiDocument(app);
  const outDir = resolve(process.cwd(), 'openapi');
  mkdirSync(outDir, { recursive: true });
  const outFile = resolve(outDir, 'openapi.json');
  writeFileSync(outFile, JSON.stringify(document, null, 2), 'utf-8');

  await app.close();
  console.log(`OpenAPI specification exported to ${outFile}`);
}

void exportOpenApi();
