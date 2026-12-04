# KNOWMILI-LEARNING-BACKEND

Backend API for the **Knowmili Interactive Language Learning and Skill Test Preparation Platform** supporting **JLPT N5**, **JLPT N4**, **JFT-Basic**, and all configured **SSW Skill Test industries**.

## Architecture

- **Domain-Based Modular Monolith** built with NestJS & strict TypeScript.
- **Database-Driven Curriculum**: Courses, SSW industries, subjects, chapters, lessons, lesson steps, theory blocks, questions, options, and translations are stored in PostgreSQL via Prisma ORM.
- **Registry-Driven Learning Engine**: Extensible `AnswerEvaluatorRegistry` and `StepHandlerRegistry` eliminate per-course game engines.
- **Zero Answer Leakage**: Answer keys (`answerKeyJson`, `isCorrect`) are evaluated server-side only and stripped from student DTOs before submission.
- **Async & Media**: Redis + BullMQ for background jobs; S3-compatible presigned URLs for media assets.
- **API Contracts**: OpenAPI 3.0 specification exported via `npm run openapi:export` for frontend contract generation.

## Quick Start

```bash
cp .env.example .env
docker compose up -d
npm install
npx prisma generate
npm run start:dev
```

## Scripts

- `npm run typecheck` — Strict TypeScript check
- `npm run lint` — ESLint check
- `npm run build` — NestJS production build
- `npm test` — Unit tests
- `npm run test:e2e` — End-to-end tests
- `npm run openapi:export` — Export OpenAPI specification to `openapi/openapi.json`
