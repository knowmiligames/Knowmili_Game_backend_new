# Backend Architecture (`KNOWMILI-LEARNING-BACKEND`)

## Domain-Based Modular Monolith

Each domain module encapsulates its own controller, service, repository, and DTOs:

- `health`: Liveness/readiness checks for PostgreSQL and Redis.
- `auth` & `users`: Authentication, JWT/refresh token lifecycle, and RBAC (`STUDENT`, `ADMIN`, `CONTENT_EDITOR`).
- `catalog`: Database-driven courses (`JLPT_N5`, `JLPT_N4`, `JFT_BASIC`, `SSW_SKILL_TEST`), `SswIndustry`, subjects, chapters, and localized translations.
- `questions`: Question bank management with strict separation between student-facing DTOs and admin/evaluation payloads.
- `learning-engine`:
  - `AnswerEvaluatorRegistry`: Maps `QuestionType` to pure server-side evaluators.
  - `StepHandlerRegistry`: Maps `LessonStepType` to student-safe step presenters.
- `attempts` & `progress`: Student session attempts, step responses, scoring, and mastery tracking.
- `media`: S3-compatible presigned upload/download orchestration.
- `admin`: Content studio endpoints protected by admin/editor roles.

## Security & Integrity

- Environment variables validated at startup via Zod (`src/config/env.schema.ts`).
- `helmet`, CORS allowlist, global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), and `ThrottlerGuard` rate limiting.
- Answer keys (`Question.answerKeyJson`, `QuestionOption.isCorrect`) are never serialized to student clients before submission.
