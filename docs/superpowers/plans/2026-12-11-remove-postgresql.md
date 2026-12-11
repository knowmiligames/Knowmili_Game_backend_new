# Remove PostgreSQL Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove PostgreSQL and Prisma from the Knowmili project while preserving MongoDB, Redis, and all external database data.

**Architecture:** Keep MongoDB as the backend's application database and Redis as its existing supporting service. Remove Prisma/PostgreSQL runtime, schema, build, and local infrastructure wiring; update the health API and its frontend consumer to report MongoDB and Redis only.

**Tech Stack:** NestJS, TypeScript, Prisma (to remove), MongoDB, Redis, React, OpenAPI, npm, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-11-remove-postgresql-design.md`

## Global Constraints

- Keep any external PostgreSQL database and all its data untouched.
- Keep MongoDB, Redis, S3, and application behavior unchanged except for the health response contract.
- Overall health continues to reflect the primary MongoDB dependency; Redis remains separately reported.
- Do not migrate data or run database migrations.

## Review Focus

- Health API clients must not receive a stale `database` property; verify the generated OpenAPI and frontend schema match the backend DTO.
- MongoDB-down health must be `degraded` and Redis status must still be reported; cover in health unit tests.
- Startup/configuration must not require `DATABASE_URL`; verify environment validation with it unset.
- Docker and CI must not invoke PostgreSQL or Prisma, while retaining Redis and MinIO; verify Compose config and inspect build/CI commands.
- PostgreSQL cleanup must not run destructive operations against the connected external database; remove only project configuration and verify no database mutation commands were introduced.

---

### Task 1: Remove PostgreSQL/Prisma Runtime and Health Contract

**Files:**
- Modify: `Knowmili_Game_Backend/src/app.module.ts`
- Modify: `Knowmili_Game_Backend/src/config/env.schema.ts`
- Create: `Knowmili_Game_Backend/src/config/env.schema.spec.ts`
- Modify: `Knowmili_Game_Backend/src/modules/health/health.service.ts`
- Modify: `Knowmili_Game_Backend/src/modules/health/dto/health-response.dto.ts`
- Modify: `Knowmili_Game_Backend/src/modules/health/health.controller.spec.ts`
- Modify: `Knowmili_Game_Backend/test/app.e2e-spec.ts`
- Modify: `Knowmili_Game_Backend/openapi/openapi.json`
- Modify: `Knowmili_Game_Backend/docker-compose.yml`
- Modify: `Knowmili_Game_Backend/Dockerfile`
- Modify: `Knowmili_Game_Backend/.github/workflows/ci.yml`
- Modify: `Knowmili_Game_Backend/.gitignore`
- Modify: `Knowmili_Game_Backend/package.json`
- Modify: `Knowmili_Game_Backend/package-lock.json`
- Modify: `Knowmili_Game_Backend/.env.example`
- Modify: `Knowmili_Game_Backend/.env copy.example`
- Modify: `Knowmili_Game_Backend/.env` (remove only `DATABASE_URL`, if present; never print its value)
- Modify: `Knowmili_Game_Frontend/package.json` (correct the backend OpenAPI relative path used by contract generation)
- Modify: `Knowmili_Game_Frontend/src/features/admin-dashboard/AdminSystemSettingsPage.tsx`
- Modify: `Knowmili_Game_Frontend/src/api/generated/schema.ts`
- Delete: `Knowmili_Game_Backend/src/infrastructure/prisma/prisma.module.ts`
- Delete: `Knowmili_Game_Backend/src/infrastructure/prisma/prisma.service.ts`
- Delete: `Knowmili_Game_Backend/prisma/schema.prisma`

**Interfaces:**
- Consumes: Current `AppModule`, validated environment schema, health checks, npm manifest, Docker and CI configuration.
- Produces: Backend startup/build without Prisma or PostgreSQL; health response with `status`, `service`, `timestamp`, `mongodb`, and `redis`, with no `database` field.

- [x] **Step 1: Write failing environment and health tests**

Add an environment test asserting `validateEnv({})` succeeds without `DATABASE_URL` and has no such property. Update health tests to assert no `database` property, both MongoDB and Redis remain reported, and MongoDB-down returns `degraded`. Keep the existing Prisma test provider temporarily so the tests reach the old behavior.

- [x] **Step 2: Run test to confirm it fails**

Run: `npm test -- --runInBand config/env.schema.spec.ts modules/health/health.controller.spec.ts` from `Knowmili_Game_Backend`.
Expected: FAIL because `DATABASE_URL` remains in parsed configuration and the health response still includes `database`.

- [x] **Step 3: Remove PostgreSQL/Prisma wiring**

Remove `PrismaModule` from `AppModule`; remove `DATABASE_URL` from `envSchema` and environment files; remove the PostgreSQL service and `pgdata` volume from Compose while retaining Redis and MinIO; remove Prisma generation/schema-copy steps from Docker and CI; remove Prisma's `.gitignore` entry. Remove `PrismaService` from health handling, DTOs, and tests; overall health reflects MongoDB and Redis remains separately reported.

- [x] **Step 4: Remove Prisma packages and scripts**

Use npm to uninstall `@prisma/client` and `prisma`, remove `prisma:generate`, `prisma:migrate`, and `prisma:deploy` scripts, and keep the lockfile synchronized.

- [x] **Step 5: Regenerate API contracts**

Run `npm run openapi:export` from `Knowmili_Game_Backend`, then `npm run contracts:generate` from `Knowmili_Game_Frontend`. The frontend script's backend directory casing was corrected because it pointed to a nonexistent path.

- [x] **Step 6: Verify config, health, and infrastructure**

Run: `npm test -- --runInBand config/env.schema.spec.ts modules/health/health.controller.spec.ts`, `npm run test:e2e`, `npm run typecheck`, and `npm run build` from `Knowmili_Game_Backend`.
Run: `docker compose config` from `Knowmili_Game_Backend`.
Run: `npm run typecheck` from `Knowmili_Game_Frontend`.
Expected: all tests and typechecks/build pass; Compose retains Redis and MinIO only; generated health contracts expose MongoDB and Redis but no `database`; environment validation succeeds without `DATABASE_URL`.

### Task 2: Remove Stale PostgreSQL Product Documentation

**Files:**
- Modify: `Knowmili_Game_Backend/README.md`
- Modify: `Knowmili_Game_Backend/docs/ARCHITECTURE.md`
- Modify: `Knowmili_Game_Backend/docs/SYSTEM_ARCHITECTURE.md`
- Modify: `Knowmili_Game_Frontend/src/features/admin-media/AdminMediaPage.tsx`
- Modify: `Knowmili_Game_Frontend/src/features/game-player/GamePlayerPage.tsx`

**Interfaces:**
- Consumes: The PostgreSQL-free implementation and updated health contract from Task 1.
- Produces: Product docs and UI copy that no longer describe PostgreSQL/Prisma as active or planned project dependencies.

- [x] **Step 1: Update product docs and copy**

Remove PostgreSQL/Prisma quick-start instructions, architecture descriptions/ER diagram, and migration roadmap. Replace the health dependency description with MongoDB and Redis. Remove the PostgreSQL claims from media UI copy and update the game-player fixture comment to refer generically to lesson-session API endpoints.

- [x] **Step 2: Verify project references**

Run a repository search for PostgreSQL, postgres, Prisma, prisma, and `DATABASE_URL`, excluding this design and implementation plan. Expected: no active source, build, environment, or product-documentation references remain.
