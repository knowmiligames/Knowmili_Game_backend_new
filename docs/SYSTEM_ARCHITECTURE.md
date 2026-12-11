# Knowmili Platform — System Architecture & MVP Blueprint

## 1. Current Repository Architecture

### Backend

- NestJS modular monolith with strict TypeScript, Zod environment validation, Helmet, CORS, throttling, and OpenAPI export.
- MongoDB-backed repositories persist authentication, catalog, and admin content.
- The learning engine uses `AnswerEvaluatorRegistry` and `StepHandlerRegistry` to keep question evaluation and lesson-step presentation extensible.
- Redis and BullMQ support background jobs; S3-compatible storage handles media assets.

### Frontend

- React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack Query, Zustand, React Hook Form, Zod, and `openapi-fetch`.
- Independent student, dashboard, and admin layouts and routes.

### Design Alignment

Standardize CSS variables on Knowmili's official palette (`Primary: #7956CF`, `Success: #63BF47`, `Error: #EA596F`, `Reward: #FFBD45`) with full light/dark mode support.

---

## 2. Role-Permission Matrix (RBAC)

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

## 3. API Contracts (MVP & Modular Boundaries)

- **Auth (`/api/v1/auth`)**: `POST /register`, `POST /login`, `POST /refresh`, `POST /mfa/verify` (admin MFA contract).
- **Catalog (`/api/v1/catalog`)**: `GET /languages`, `GET /courses`, `GET /courses/:id/tree` (Language → Course → Section → Unit → Lesson).
- **Learning Guide (`/api/v1/guide`)**: `GET /theory`, `GET /theory/:id` (with `interfaceLang`, `targetLang`, `explanationLang` + fallback).
- **Game Engine (`/api/v1/sessions`)**:
  - `POST /sessions` (starts or resumes a `GameSession` pinned to the latest published lesson version and strips answer keys).
  - `POST /sessions/:id/steps/:stepId/submit` (requires an `idempotencyKey`, evaluates via `AnswerEvaluatorRegistry`, and returns `SmartFeedbackDto`).
  - `POST /sessions/:id/complete` (finalizes a session and updates streak and spaced-repetition state).
- **Admin Studio (`/api/v1/admin`)**:
  - Content management for languages, courses, sections, units, lessons, lesson steps, questions, theory lessons, and translations.
  - Workflow transitions: `DRAFT -> IN_REVIEW -> APPROVED -> PUBLISHED -> ARCHIVED`.
  - `POST /admin/import/validate`, `POST /admin/import/commit`, `GET /admin/audit-logs`, and `GET /admin/analytics`.

---

## 4. MVP Scope vs. Phase-2 Extensions

- **Implemented in MVP Foundation**:
  - The 8 MVP `AnswerEvaluator` implementations and `SmartFeedback` contract, plus 8 extensible question type contracts.
  - Duolingo-style Game Player UI (`/play/:lessonId`) with reusable question renderers, non-blocking hearts, XP counter, Theory Drawer, and Smart Feedback Banner.
  - Searchable Learning Guide (`/guide`), Student Dashboard (`/dashboard`), Login/Register (`/login`, `/register`), and Admin Studio (`/admin`).
- **Remaining for Full Production Rollout**:
  - S3 bucket provisioning, BullMQ spaced-repetition workers, Admin MFA TOTP enrollment, Playwright E2E suite, and Excel/CSV parser integration.
