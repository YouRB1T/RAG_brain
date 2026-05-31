# MVP Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the local MVP by adding embeddings/vector retrieval, report generation, frontend, large-project safeguards, and updated project context.

**Architecture:** Keep the existing service boundaries. Add capabilities through internal HTTP services, Postgres metadata, Redis/BullMQ workers, Qdrant vector storage, and a React/Vite frontend that talks only to the API gateway.

**Tech Stack:** Node.js 22, TypeScript, Fastify, Postgres, Redis/BullMQ, Qdrant, GLM `embedding-3`, React/Vite, Docker Compose.

---

### Task 1: GLM Embeddings And Qdrant

**Files:**
- Create: `src/services/embedding-service/app.ts`
- Create: `src/services/embedding-service/glm-embedding-provider.ts`
- Create: `src/services/indexer-service/embedding-client.ts`
- Create: `src/services/indexer-service/qdrant-vector-store.ts`
- Modify: `src/services/indexer-service/deep-indexer.ts`
- Modify: `src/services/retrieval-service/app.ts`
- Modify: `src/shared/database/retrieval-repository.ts`

- [ ] Write RED tests for embedding-service request validation and provider payload mapping.
- [ ] Write RED tests for indexer vector upsert after chunk storage.
- [ ] Write RED tests for retrieval hybrid merge with lexical and vector candidates.
- [ ] Implement minimal GLM embedding provider using `fetch`.
- [ ] Implement Qdrant vector store with collection creation and chunk payload upsert.
- [ ] Wire deep-indexer to embed chunks and upsert vectors.
- [ ] Wire retrieval-service to embed queries, search Qdrant, and merge with lexical results.
- [ ] Run focused tests, `npm test`, `npm run build`, `docker compose config`.
- [ ] Update `PROJECT_CONTEXT.md` and commit.

### Task 2: Report Generation

**Files:**
- Create: `src/services/report-service/app.ts`
- Create: `src/services/report-service/report-generator.ts`
- Create: `src/services/report-service/retrieval-client.ts`
- Create: `src/services/report-service/report-repository.ts`
- Modify: `src/services/api-gateway/app.ts`
- Modify: `src/shared/database/migrations.ts`

- [ ] Write RED tests for report job creation and report read endpoints.
- [ ] Write RED tests for evidence-first markdown generation from retrieval results.
- [ ] Add report tables for status and markdown/evidence artifacts.
- [ ] Implement report-service internal API and repository.
- [ ] Implement deterministic local report generator for MVP evidence artifacts.
- [ ] Wire API gateway report routes.
- [ ] Run focused tests, `npm test`, `npm run build`, `docker compose config`.
- [ ] Update `PROJECT_CONTEXT.md` and commit.

### Task 3: Frontend

**Files:**
- Create: `frontend/`
- Modify: `docker-compose.yml`
- Modify: `README.md`

- [ ] Add React/Vite app with import, status, query, file/chunk, and report screens.
- [ ] Add Docker Compose frontend service.
- [ ] Keep the UI embeddable by using API gateway only and avoiding editor-specific APIs.
- [ ] Run frontend build plus backend checks.
- [ ] Update `PROJECT_CONTEXT.md` and commit.

### Task 4: Large Project Hardening

**Files:**
- Modify: `src/services/indexer-service/project-scanner.ts`
- Modify: `src/services/indexer-service/deep-indexer.ts`
- Modify: `src/services/indexer-service/line-chunker.ts`
- Modify: `src/shared/database/indexer-repository.ts`

- [ ] Add file size limits and generated/vendor filtering tests.
- [ ] Add deterministic priority ordering for README, package/config files, routes, and source entrypoints.
- [ ] Add batch size controls for embedding/upsert.
- [ ] Preserve incremental identifiers based on hashes.
- [ ] Run focused tests, `npm test`, `npm run build`, `docker compose config`.
- [ ] Update `PROJECT_CONTEXT.md` and commit.

### Task 5: Runtime Smoke And Context

**Files:**
- Modify: `PROJECT_CONTEXT.md`
- Modify: `README.md`

- [ ] Run `docker compose config`.
- [ ] If Docker daemon is available, run a local stack smoke test.
- [ ] Document exact run commands for zip import, status, query, and report.
- [ ] Record known limitations and next hosted-deployment tasks.
- [ ] Commit final docs.
