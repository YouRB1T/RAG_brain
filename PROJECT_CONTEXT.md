# Project Context

Last updated: 2026-05-30

## Working Rule

Before starting a meaningful change, read this file and the relevant spec or plan. After finishing a meaningful change, update this file with the new state, decisions, verification, and next step.

Keep this file short and current. Detailed design belongs in `docs/superpowers/specs/`; detailed task breakdowns belong in `docs/superpowers/plans/`.

## Product

Vibe RAG is a deploy-ready web application for indexing source-code projects and exposing project knowledge through RAG.

The first version runs locally, but the architecture must support later hosted deployment. The product is not a VS Code extension right now, but the UI should remain embeddable later in VS Code Webview, Code - OSS, Electron, Tauri, or an iframe panel.

## MVP Scope

Included:

- web UI for zip/Git project import;
- backend service architecture;
- GLM `embedding-3` as the first embedding provider;
- Qdrant as vector storage;
- Postgres for metadata, jobs, reports, and service coordination;
- Redis/BullMQ for background jobs;
- local storage volumes first, S3-compatible storage later;
- RAG query API;
- generated project report with evidence links.

Excluded for MVP:

- VS Code extension;
- collaborative editing;
- file locks;
- task assignment;
- Figma integration;
- full local embedding model.

## Architecture Decision

Use service architecture from the start.

Current service map:

- `frontend`: React + Vite, planned;
- `api-gateway`: public browser-facing API;
- `import-service`: zip/Git ingestion;
- `orchestrator-service`: indexing job planning and status transitions;
- `indexer-service`: file discovery, chunking, hashing, index writing;
- `embedding-service`: GLM first, local provider later;
- `retrieval-service`: hybrid RAG retrieval;
- `report-service`: report generation through RAG evidence;
- report generation is queued background work through Redis/BullMQ;
- `postgres`: metadata and job state;
- `redis`: BullMQ queue backend;
- `qdrant`: vectors and compact payloads;
- local storage volume: uploaded sources, snapshots, chunks, artifacts.

Detailed architecture and PlantUML diagrams:

- `docs/superpowers/specs/2026-05-30-vibe-rag-service-architecture.md`

## Current Repo State

Implemented:

- TypeScript backend foundation.
- Shared service config.
- Shared health payload builder.
- Shared Fastify service app factory.
- API gateway `/api/health`.
- Stable `501 not_implemented` stubs for planned public MVP endpoints.
- Internal service skeletons for import, orchestrator, indexer, embedding, retrieval, and report services.
- Docker Compose topology for services, Postgres, Redis, Qdrant, and storage volume.

Important files:

- `package.json`
- `docker-compose.yml`
- `src/shared/config.ts`
- `src/shared/create-service-app.ts`
- `src/shared/health.ts`
- `src/services/api-gateway/app.ts`
- `src/services/internal-service.ts`

## Verification Snapshot

Last verified after backend foundation:

- `npm test`: passed, 5 test files, 10 tests.
- `npm run build`: passed.
- `docker compose config`: passed.
- Runtime smoke: `GET http://127.0.0.1:4000/api/health` returned `status: ok`.

Known note:

- `npm install` reported 5 moderate vulnerabilities. Do not run `npm audit fix --force` casually because it can introduce breaking dependency updates.

## Decisions

- Use TypeScript across backend services.
- Use Fastify for API gateway and internal services.
- Use Postgres rather than SQLite because services need safe shared state.
- Keep Redis/BullMQ for background jobs.
- Keep Qdrant focused on vectors and compact payloads; full chunk text should live in Postgres or object storage.
- Use GLM first for embeddings and report model access.
- Diagrams requested by the user should be written as PlantUML.

## Next Backend Slice

Recommended next step: Postgres schema and import-service foundation.

The slice should add:

- database migration setup;
- project/import/files/jobs tables;
- import-service zip upload contract;
- safe zip extraction rules;
- project creation in Postgres;
- import-service calls orchestrator to plan indexing jobs;
- orchestrator persists jobs in Postgres and enqueues work through Redis/BullMQ.

## Context Log

### 2026-05-30

- Created design spec for Vibe RAG Web.
- Added service architecture spec with PlantUML diagrams.
- Implemented backend service foundation.
- Added this living project context so future work can start from current project state instead of reconstructing it from chat.
- Reconciled specs and context so report generation is consistently described as queued background work.
