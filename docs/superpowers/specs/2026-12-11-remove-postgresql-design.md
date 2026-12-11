# Remove PostgreSQL from Knowmili

## Intent

Remove PostgreSQL and Prisma as project dependencies so the backend only uses its current MongoDB persistence. PostgreSQL is connected at startup and exposed by health checks, but backend business-data code does not use Prisma.

## Approaches

- **Remove all project integration (chosen):** delete Prisma runtime/schema/dependencies, PostgreSQL environment and Compose configuration, build/CI steps, health reporting, and stale documentation/UI references. This matches the request to remove PostgreSQL completely from the project.
- **Disable it but retain Prisma files/config:** easier to restore later, but leaves PostgreSQL in the project and does not meet the request.
- **Drop the connected PostgreSQL database:** not part of project cleanup and risks deleting external data. Do not connect to it for writes or alter/drop it.

## Goals and boundaries

- Remove PostgreSQL and Prisma references from backend and frontend contracts/UI.
- Keep MongoDB, Redis, S3, and existing application behavior unchanged, except for the health response contract.
- Keep any external PostgreSQL database and all its data untouched.
- Do not migrate data; current backend business-data paths remain on MongoDB.

## Implementation decisions

- Remove Prisma module/service/schema and Prisma dependencies/scripts; remove PostgreSQL from Docker Compose, CI, Docker build, and environment configuration.
- Remove the `database` dependency field from backend health DTO/response, generated OpenAPI and frontend API types. Admin service status will show MongoDB and Redis only. Overall health will continue to reflect the primary MongoDB dependency, while Redis remains separately reported.
- Update backend architecture/quick-start docs and frontend copy/comments that describe PostgreSQL.
- Remove `DATABASE_URL` from local and example environment files without printing or exposing its value.

## Validation

Run backend and frontend type checks, targeted health tests, backend build, and a repository-wide search to confirm PostgreSQL/Prisma references are gone. Do not run database migrations or destructive database operations.
