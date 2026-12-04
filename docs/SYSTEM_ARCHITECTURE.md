# Knowmili Platform — System Architecture, ER Diagram & MVP Blueprint

## 1. Existing Repository Audit & Integration Conflict Analysis

### Current State
- **Backend (`KNOWMILI-LEARNING-BACKEND`)**:
  - NestJS modular monolith with strict TypeScript, Zod env validation (`src/config/env.schema.ts`), Helmet, CORS, ThrottlerGuard, and OpenAPI export (`openapi/openapi.json`).
  - **Active MongoDB (`localhost:27017/knowmili`)**: Currently powers `AuthModule` (`POST /api/v1/auth/register`, `POST /api/v1/auth/login`) with `scrypt` password hashing and JWT issuance.
  - **PostgreSQL + Prisma (`prisma/schema.prisma`)**: Configured for relational curriculum & learning engine, currently unmigrated locally (PostgreSQL service not yet started).
  - **Learning Engine (`src/modules/learning-engine/`)**: Registry-based `AnswerEvaluatorRegistry` and `StepHandlerRegistry`.
- **Frontend (`KNOWMILI-LEARNING-FRONTEND`)**:
  - React 19 + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui + TanStack Query + Zustand + React Hook Form + Zod + `openapi-fetch`.
  - Independent layouts & routes: `StudentLayout` (`/`, `/login`, `/register`), `DashboardLayout` (`/dashboard`), `AdminLayout` (`/admin`).

### Identified Integration Conflicts & Resolution Strategy
1. **Dual-Database Split (MongoDB Auth vs. PostgreSQL Relational Curriculum)**:
   - *Conflict*: `AuthModule` currently persists `users` in MongoDB, while `GameSession`, `StepAttempt`, `XpTransaction`, and `LessonVersion` require ACID transactions and foreign-key integrity in PostgreSQL.
   - *Resolution*: Preserve MongoDB `AuthModule` for zero-downtime local development while keeping `userId` as an opaque string/CUID/ObjectId reference in PostgreSQL, OR migrate `users` into PostgreSQL via Prisma once PostgreSQL is provisioned. Do **not** delete MongoDB `AuthModule` until PostgreSQL migration is approved.
2. **Curriculum Hierarchy Alignment**:
   - *Conflict*: Initial `prisma/schema.prisma` used `Course → Subject → Chapter → Lesson → LessonStep`. The target specification requires `Language → Course → Section → Unit → Lesson → LessonVersion → LessonStep`.
   - *Resolution*: Evolve `prisma/schema.prisma` to the full `Language → Course → Section → Unit → Lesson → LessonVersion → LessonStep` hierarchy with `ContentStatus` (`DRAFT`, `IN_REVIEW`, `APPROVED`, `PUBLISHED`, `ARCHIVED`) and immutable `LessonVersion` snapshots pinned to active `GameSession` rows.
3. **Design Token Alignment**:
   - *Resolution*: Standardize CSS variables on Knowmili's official palette (`Primary: #7956CF`, `Success: #63BF47`, `Error: #EA596F`, `Reward: #FFBD45`) with full light/dark mode support.

---

## 2. Database Entity-Relationship Diagram (PostgreSQL + Prisma)

```mermaid
erDiagram
    LANGUAGE ||--o{ COURSE : offers
    COURSE ||--o{ SECTION : contains
    SECTION ||--o{ UNIT : contains
    UNIT ||--o{ LESSON : contains
    LESSON ||--o{ LESSON_VERSION : snapshots
    LESSON_VERSION ||--o{ LESSON_STEP : sequences
    THEORY_LESSON ||--o{ LESSON_STEP : referenced_by
    QUESTION ||--o{ LESSON_STEP : embedded_in
    QUESTION ||--o{ QUESTION_OPTION : has
    THEORY_LESSON ||--o{ QUESTION : related_to
    MEDIA_ASSET ||--o{ QUESTION : media
    MEDIA_ASSET ||--o{ THEORY_LESSON : media

    LESSON_VERSION ||--o{ GAME_SESSION : pinned_to
    GAME_SESSION ||--o{ STEP_ATTEMPT : records
    LESSON_STEP ||--o{ STEP_ATTEMPT : answered_in
    QUESTION ||--o{ MISTAKE_RECORD : tracks
    QUESTION ||--o{ SPACED_REPETITION_ITEM : schedules

    LANGUAGE {
        string id PK
        string code UK
        string name
        boolean isInterfaceSupported
        boolean isTargetSupported
        boolean isExplanationSupported
    }

    COURSE {
        string id PK
        string languageId FK
        string code UK
        string track
        string status
    }

    LESSON_VERSION {
        string id PK
        string lessonId FK
        int versionNumber
        string status
        boolean isImmutable
        datetime publishedAt
    }

    QUESTION {
        string id PK
        string code UK
        string questionType
        jsonb promptJson
        jsonb answerKeyJson
        jsonb explanationJson
        string status
        int xpReward
        int difficulty
    }

    GAME_SESSION {
        string id PK
        string userId
        string lessonVersionId FK
        string status
        int currentStepOrder
        int livesRemaining
        int earnedXp
    }

    STEP_ATTEMPT {
        string id PK
        string gameSessionId FK
        string lessonStepId FK
        string idempotencyKey UK
        jsonb submittedPayload
        boolean isCorrect
        int awardedXp
    }
```

---

## 3. Role-Permission Matrix (RBAC)

| Capability | `STUDENT` | `CONTENT_EDITOR` | `REVIEWER` | `ADMIN` | `SUPER_ADMIN` |
| --- | :---: | :---: | :---: | :---: | :---: |
| View published courses & play lessons | Yes | Yes | Yes | Yes | Yes |
| Submit answers & earn XP/streaks | Yes | No | No | No | No |
| Access Learning Guide & mistake review | Yes | Yes | Yes | Yes | Yes |
| Create/edit Draft courses, units, questions | No | Yes | Yes | Yes | Yes |
| Submit content for review (`IN_REVIEW`) | No | Yes | Yes | Yes | Yes |
| Approve or reject content (`APPROVED`) | No | No | Yes | Yes | Yes |
| Publish immutable version (`PUBLISHED`) | No | No | No | Yes | Yes |
| Bulk import (CSV/Excel/JSON) & media upload | No | Yes | No | Yes | Yes |
| Manage game rules, XP & challenges | No | No | No | Yes | Yes |
| Manage users, roles, MFA & view audit logs | No | No | No | Read Audit | Full |

---

## 4. API Contracts (MVP & Modular Boundaries)

- **Auth (`/api/v1/auth`)**: `POST /register`, `POST /login`, `POST /refresh`, `POST /mfa/verify` (admin MFA contract).
- **Catalog (`/api/v1/catalog`)**: `GET /languages`, `GET /courses`, `GET /courses/:id/tree` (Language → Course → Section → Unit → Lesson).
- **Learning Guide (`/api/v1/guide`)**: `GET /theory`, `GET /theory/:id` (with `interfaceLang`, `targetLang`, `explanationLang` + fallback).
- **Game Engine (`/api/v1/sessions`)**:
  - `POST /sessions` (starts or resumes `GameSession` pinned to latest `PUBLISHED` `LessonVersion`, strips all `answerKeyJson`).
  - `POST /sessions/:id/steps/:stepId/submit` (requires `idempotencyKey`, evaluates via `AnswerEvaluatorRegistry`, atomically records `StepAttempt` + `XpTransaction` + `MistakeRecord`, returns `SmartFeedbackDto`).
  - `POST /sessions/:id/complete` (finalizes session, updates `UserStreak` & `SpacedRepetitionItem`).
- **Admin Studio (`/api/v1/admin`)**:
  - CRUD for Languages, Courses, Sections, Units, Lessons, LessonSteps (drag-and-drop reorder), Questions, TheoryLessons, Translations.
  - Workflow transitions: `DRAFT -> IN_REVIEW -> APPROVED -> PUBLISHED -> ARCHIVED`.
  - `POST /admin/import/validate` & `POST /admin/import/commit` (Excel/CSV/JSON).
  - `GET /admin/audit-logs`, `GET /admin/analytics`.

---

## 5. MVP Scope vs. Phase-2 Extensions

- **Implemented in MVP Foundation**:
  - Full ER schema in `prisma/schema.prisma`.
  - All 8 MVP `AnswerEvaluator` implementations + `SmartFeedback` contract (`MULTIPLE_CHOICE`, `IMAGE_SELECTION`, `MATCHING_PAIRS`, `SENTENCE_BUILDING`, `FILL_IN_BLANKS`, `LISTENING`, `TRUE_OR_FALSE`, `TRANSLATION_TYPING`) + 8 extensible question type contracts.
  - Duolingo-style Game Player UI (`/play/:lessonId`) with 8 reusable question renderers, non-blocking hearts, XP counter, Theory Drawer, and Smart Feedback Banner.
  - Searchable Learning Guide (`/guide`), Student Dashboard (`/dashboard`), Login/Register (`/login`, `/register`), and Admin Studio (`/admin`).
- **Remaining for Full Production Rollout**:
  - PostgreSQL migration execution (`prisma migrate dev`), S3 bucket provisioning, BullMQ spaced-repetition workers, Admin MFA TOTP enrollment, Playwright E2E suite, and Excel/CSV parser integration.
