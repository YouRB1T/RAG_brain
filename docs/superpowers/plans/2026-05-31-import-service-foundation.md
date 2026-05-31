# Import Service Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the first real backend flow: run Postgres migrations, create projects through import-service, and expose Git import through the API gateway.

**Architecture:** Keep the existing service architecture. Postgres stores project/import/job metadata, import-service owns project creation, API gateway delegates browser-facing import requests to import-service, and Docker Compose runs a migration service before app services.

**Tech Stack:** Node.js 22, TypeScript, Fastify, Zod, pg, Vitest, Docker Compose, Postgres, Redis, Qdrant.

---

## File Structure

- Create `src/shared/database/migrations.ts`: migration definitions and migration runner.
- Create `src/shared/database/run-migrations.ts`: CLI entrypoint for Docker/local migrations.
- Create `src/shared/database/client.ts`: Postgres pool creation.
- Create `src/shared/database/project-repository.ts`: project persistence.
- Create tests for migrations and repository.
- Modify `src/shared/config.ts`: add internal service URLs.
- Create `src/services/import-service/app.ts`: internal import API.
- Create `src/services/import-service/app.test.ts`: import-service tests.
- Modify `src/services/import-service/main.ts`: start the import app.
- Create `src/services/api-gateway/import-client.ts`: HTTP client for import-service.
- Modify `src/services/api-gateway/app.ts`: implement `POST /api/projects/import/git`.
- Modify `src/services/api-gateway/app.test.ts`: API gateway import tests.
- Modify `package.json`: add `migrate` script.
- Modify `.env.example`: add service URLs.
- Modify `docker-compose.yml`: add migrate service and Postgres healthcheck.
- Modify `PROJECT_CONTEXT.md`: update current state and verification.

## TDD Tasks

### Task 1: Migration Runner

- [ ] Write failing tests for applying unapplied migrations once.
- [ ] Implement migrations table and SQL execution.
- [ ] Run migration tests until green.

### Task 2: Project Repository

- [ ] Write failing tests for creating a Git project record.
- [ ] Implement `ProjectRepository.createProject`.
- [ ] Run repository tests until green.

### Task 3: Import Service

- [ ] Write failing tests for `POST /internal/v1/import/git`.
- [ ] Implement request validation and project creation.
- [ ] Run import-service tests until green.

### Task 4: API Gateway Import Route

- [ ] Write failing tests for `POST /api/projects/import/git`.
- [ ] Implement gateway route and import-service HTTP client.
- [ ] Run API gateway tests until green.

### Task 5: Docker Compose Deployment Path

- [ ] Add `npm run migrate`.
- [ ] Add `migrate` service to Docker Compose.
- [ ] Add Postgres healthcheck.
- [ ] Run `docker compose config`.

### Task 6: Verification And Context

- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Run `docker compose config`.
- [ ] Update `PROJECT_CONTEXT.md`.
- [ ] Commit changes.

## Self-Review

- This plan implements Git import project creation, not zip extraction or actual Git clone.
- Zip upload remains a planned endpoint.
- Indexing jobs are not executed in this slice; the project record becomes the foundation for the next orchestrator/indexer slice.
