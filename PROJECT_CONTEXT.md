# Project Context

Last updated: 2026-06-16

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

- `frontend`: Vite TypeScript web UI;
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
- API gateway `POST /api/projects/import/git` delegating to import-service.
- API gateway `POST /api/projects/import/zip` accepting multipart zip uploads and delegating to import-service.
- API gateway `GET /api/projects/:projectId/status` delegating to orchestrator-service.
- Stable `501 not_implemented` stubs for planned public MVP endpoints that are not implemented yet.
- Internal service skeletons for import, orchestrator, indexer, embedding, retrieval, and report services.
- Import-service `POST /internal/v1/import/git` creates project/import records, clones a Git snapshot into local storage, and asks the orchestrator to plan indexing.
- Import-service `POST /internal/v1/import/zip` creates project/import records, stores the uploaded archive, safely extracts a source snapshot, and asks the orchestrator to plan indexing.
- Git snapshotter clones repositories with `--depth 1`, `--no-tags`, and hooks disabled.
- Zip snapshotter rejects path traversal and symlink entries, enforces file count and uncompressed size limits, and stores archives under local storage.
- Orchestrator-service `POST /internal/v1/indexing/plan` creates quick-index and deep-index jobs.
- Deep-index jobs are initially `waiting`; quick-index completion queues them after file metadata exists.
- Orchestrator-service `GET /internal/v1/projects/:projectId/status` returns project status and job counters.
- BullMQ queue publisher writes quick-index and deep-index jobs to separate Redis queues.
- Indexer-service runs BullMQ quick-index and deep-index workers while still exposing internal health.
- Quick indexer scans source snapshots, skips heavy generated folders, hashes discovered files, and writes file metadata to Postgres.
- Quick index completion marks the quick job completed and moves the project to `deep-indexing`.
- Deep indexer reads quick-indexed files, builds stable line-aware chunks, stores chunk metadata/text in Postgres, and marks the project `ready`.
- Embedding-service exposes internal GLM `embedding-3` embeddings API.
- Deep indexer can embed chunks and upsert compact vector payloads into Qdrant when `GLM_API_KEY` is configured.
- Retrieval-service exposes lexical retrieval and can merge vector matches from Qdrant into hybrid results when embeddings are configured.
- API gateway exposes files, chunks, and lexical query routes backed by retrieval-service.
- Report-service creates queued report jobs, runs a BullMQ report worker, retrieves evidence through retrieval-service, and stores markdown/evidence artifacts in Postgres.
- API gateway exposes report create/read routes backed by report-service.
- Frontend Vite app provides zip/Git import, project status, Ask Project, indexed files, and report controls.
- Frontend report generation sends an explicit JSON body so the API gateway does not reject the request with unsupported media type.
- Docker Compose includes a frontend service served through Nginx on port `3000`.
- Docker Compose loads `.env.example` plus optional local `.env` so secrets such as `GLM_API_KEY` can stay out of tracked files.
- Large-project scanner skips common generated/vendor folders, lockfiles, binary/media/archive files, source maps, minified assets, and files above `INDEXING_MAX_FILE_SIZE_BYTES`.
- Quick/deep indexing prioritizes README, package/config, source entrypoint, route, then remaining source files.
- Line chunking enforces both line and character budgets so long generated lines do not create oversized embedding chunks.
- Indexing hardening knobs are exposed through `.env.example`.
- Postgres migration runner and initial schema for projects, imports, jobs, files, and chunks.
- Postgres migration `002_chunk_text_content` stores MVP chunk text in the chunks table.
- Postgres migration `003_report_artifacts` stores report artifacts and evidence.
- Docker Compose topology for services, Postgres, Redis, Qdrant, and storage volume.
- Docker Compose migration service initializes Postgres before app services start.
- Docker image installs `git` so import-service can clone repositories inside the container.
- Multipart upload is handled with `@fastify/multipart`; zip parsing uses `yauzl`.
- Demo smoke script verifies the full Docker prototype path: frontend/API health, zip import, indexing, retrieval query, and report generation.
- NPM aliases expose the demo smoke and coursework regeneration commands.
- Coursework document source and generated Word file are stored under `docs/coursework/`.
- Coursework generator supports sample-template Word formatting: the title page, signature table, city/year block, table-of-contents content control, margins, and paragraph layout are generated in the same first-page structure as the attached coursework sample.
- Coursework generator loads `word/styles.xml` from `D:\Documents\КурсачКристина.docx` when that template is available, with fallback local styles for repeatable generation.
- Coursework content is now positioned for the department of information technologies in personnel management: the developed web system is described as a tool for faster IT staff onboarding, project knowledge transfer, reduced mentor load, and management-visible project context.
- Coursework generator supports embedded SVG figures through `[FIGURE:<id>]` markers while preserving the sample Word formatting and style set.
- Coursework now uses a generic public name in the document and UI screenshots: "разрабатываемая веб-система" / "Проектный контекст"; the old product name is not present in the generated coursework document.
- Coursework materials now include PlantUML source files, generated SVG diagrams, platform screenshots, and PlantUML code listings embedded in the Word document.
- Frontend visible title was changed to "Проектный контекст" and includes query-parameter demo loading for reproducible coursework screenshots.

Important files:

- `package.json`
- `docker-compose.yml`
- `Dockerfile.frontend`
- `frontend/index.html`
- `frontend/src/main.ts`
- `frontend/src/styles.css`
- `frontend/vite.config.ts`
- `src/shared/config.ts`
- `src/shared/database/migrations.ts`
- `src/shared/database/project-repository.ts`
- `src/shared/create-service-app.ts`
- `src/shared/health.ts`
- `src/services/api-gateway/app.ts`
- `src/services/api-gateway/import-client.ts`
- `src/services/api-gateway/orchestrator-client.ts`
- `src/services/api-gateway/retrieval-client.ts`
- `src/services/api-gateway/report-client.ts`
- `src/services/embedding-service/app.ts`
- `src/services/embedding-service/glm-embedding-provider.ts`
- `src/services/import-service/app.ts`
- `src/services/import-service/git-snapshotter.ts`
- `src/services/import-service/zip-snapshotter.ts`
- `src/services/import-service/orchestrator-client.ts`
- `src/services/orchestrator-service/app.ts`
- `src/services/indexer-service/project-scanner.ts`
- `src/services/indexer-service/quick-indexer.ts`
- `src/services/indexer-service/chunk-vector-indexer.ts`
- `src/services/indexer-service/deep-indexer.ts`
- `src/services/indexer-service/line-chunker.ts`
- `src/services/indexer-service/indexing-worker.ts`
- `src/services/retrieval-service/app.ts`
- `src/services/retrieval-service/hybrid-retriever.ts`
- `src/services/report-service/app.ts`
- `src/services/report-service/report-generator.ts`
- `src/services/report-service/report-queue.ts`
- `src/services/report-service/report-repository.ts`
- `src/services/report-service/report-worker.ts`
- `src/services/report-service/retrieval-client.ts`
- `src/shared/database/job-repository.ts`
- `src/shared/database/indexer-repository.ts`
- `src/shared/database/retrieval-repository.ts`
- `src/shared/embedding/embedding-client.ts`
- `src/shared/queue/indexing-queue.ts`
- `src/shared/vector/qdrant-vector-store.ts`
- `src/cli/service-entrypoints.ts`
- `src/services/internal-service.ts`
- `scripts/demo-smoke.ps1`
- `scripts/generate-coursework-doc.mjs`
- `docs/coursework/vibe-rag-coursework.md`
- `docs/coursework/vibe-rag-coursework.docx`

## Verification Snapshot

Last verified during coursework/prototype completion:

- Read sample coursework document from `D:\Documents\КурсачКристина.docx` and matched its structure: title page, contents, introduction, three chapters, conclusion, references.
- Generated coursework artifacts:
  - `docs/coursework/vibe-rag-coursework.md`;
  - `docs/coursework/vibe-rag-coursework.docx`.
- Validated generated `.docx` as OpenXML:
  - archive contains `word/document.xml`;
  - expected title text is present;
  - generated document uses the sample `word/styles.xml` when the attached sample is available;
  - first-page structure matches the sample order: title page paragraphs, signature table, city/year, contents block, then introduction;
  - title page, body, contents, and signature styles are present;
  - contents include 21 dot-leader entries;
  - signature block is rendered as a Word table;
  - all main XML parts parse successfully;
  - generated file size is 23,125 bytes after the sample-template formatting update.
- `npm run frontend:build`: passed.
- `npm run build`: passed.
- `docker compose config`: passed.
- `npm test`: passed, 34 test files, 81 tests.
- `docker compose build frontend`: passed after a transient DNS failure in a broader backend rebuild at the Alpine `apk add git` step.
- `docker compose up -d`: passed, all services required for the demo were started.
- `powershell -ExecutionPolicy Bypass -File .\scripts\demo-smoke.ps1`: passed.
  - project reached `ready`;
  - query mode was `lexical`;
  - first evidence file was `src/index.js`;
  - report completed with overview, unknowns, entrypoints, architecture, and important files artifacts.
- `npm run coursework:doc`: passed.
- `npm run coursework:doc` after humanized text and sample-format update: passed.
- `npm run coursework:doc` after copying first-page sample structure: passed.
- Generated `.docx` validation after copying first-page sample structure:
  - `word/styles.xml` length is 40,836 bytes, matching the attached sample styles;
  - `word/document.xml`, `word/styles.xml`, `word/settings.xml`, `[Content_Types].xml`, and `_rels/.rels` parse as XML;
  - generated contents block is a Word `sdt` content control and has 21 dot-leader entries;
  - introduction text starts immediately after the introduction heading without extra Markdown blank paragraphs.
- Generated `.docx` validation after personnel-management refocus and charts:
  - `npm run coursework:doc`: passed;
  - `word/document.xml`, `word/_rels/document.xml.rels`, `word/styles.xml`, `word/settings.xml`, `[Content_Types].xml`, `_rels/.rels`, and all three SVG media files parse as XML;
  - generated document contains the new topic title and department wording;
  - generated document contains 3 Word drawing blocks and 3 SVG media files;
  - contents still has 21 dot-leader entries;
  - generated file size is 25,831 bytes.
- Generated `.docx` validation after adding PlantUML diagrams and platform screenshots:
  - `npm run coursework:diagrams`: passed and rendered 3 SVG diagrams from `.puml` sources;
  - `npm run frontend:build`: passed;
  - `docker compose build frontend`: passed;
  - `docker compose up -d frontend`: passed;
  - neutral demo zip project `project_a88b67dc-b67c-46a9-b9c8-a1b882d7fc6d` reached `ready`;
  - report `report_5dc74850-8e4b-429f-8a22-fc97df649ebc` completed;
  - `npm run coursework:screenshots`: passed and saved 2 platform PNG screenshots;
  - `npm run coursework:doc`: passed;
  - generated Word package contains 8 drawing blocks, 6 SVG media files, 2 PNG media files, and 3 PlantUML listings;
  - generated Word document text does not contain the old public platform name;
  - generated file size is 158,536 bytes.
- `npm run build`: passed after frontend/doc material updates.
- `npm test`: passed after frontend/doc material updates, 34 test files, 81 tests.
- `npm run demo:smoke`: passed.
  - project `project_462927d1-ee0f-4e84-b5a7-99529b1cff43` reached `ready`;
  - report `report_8f8b337b-74e0-4dc4-bb58-1164060fb266` completed.

Last verified during MVP completion smoke:

- TDD RED for hardening:
  - `npm test -- project-scanner line-chunker config indexer-repository`: failed for missing scanner limits/priority, chunk char budget, config fields, and SQL priority ordering.
- Focused GREEN:
  - `npm test -- project-scanner line-chunker config indexer-repository`: passed, 4 test files, 15 tests.
- Full test/build/config gate:
  - `npm test`: passed, 34 test files, 81 tests.
  - `npm run build`: passed.
  - `npm run frontend:build`: passed.
- `docker compose config`: passed.
- `docker compose config` after adding optional local `.env`: passed.
- Docker runtime smoke:
  - `docker compose up --build -d`: passed.
  - `GET http://localhost:4000/api/health`: 200.
  - `GET http://localhost:3000`: 200.
  - `docker compose ps`: app services, Postgres, Redis, and Qdrant were up; Postgres was healthy.
  - Zip import smoke project `project_ea4b5be9-8f96-4dc8-bae0-0b1e50766a45`: reached `ready` with 2 completed jobs.
  - Query smoke for `hello smoke`: lexical result returned `src/index.js`.
  - Report smoke: report completed with overview, unknowns, entrypoints, architecture, and important files artifacts.
  - `docker compose down`: passed, containers stopped without deleting volumes.
- Frontend concept generated with Image Gen during the frontend slice:
  - `C:\Users\Dont_use_user\.codex\generated_images\019e796a-439b-72b0-9107-21b18f872c8b\ig_04083dd2aeaa97e5016a1c5953a1c881919a4a06ca4b7972db.png`
- Headless Chrome visual checks from the frontend slice:
  - desktop viewport `1440x1000`: loaded frontend and showed the usable dashboard;
  - mobile viewport `390x900`: loaded frontend, stacked layout, no primary controls clipped after CSS fix.

Known note:

- `npm install` reported 5 moderate vulnerabilities. Do not run `npm audit fix --force` casually because it can introduce breaking dependency updates.

## Decisions

- Use TypeScript across backend services.
- Use Fastify for API gateway and internal services.
- Use `@fastify/multipart` for browser-facing and internal zip uploads.
- Use `yauzl` for zip extraction instead of hand-rolled archive parsing.
- Use Postgres rather than SQLite because services need safe shared state.
- Keep Redis/BullMQ for background jobs.
- Route quick-index and deep-index work through separate BullMQ queues so a quick worker does not accidentally consume deep jobs before deep indexing exists.
- Keep deep-index jobs in `waiting` until quick-index has saved file metadata; then quick-index queues the deep job.
- Keep Qdrant focused on vectors and compact payloads; full chunk text should live in Postgres or object storage.
- Store chunk text in Postgres for the MVP lexical retrieval path; later slices can move large text blobs to object storage if needed.
- Enable vector indexing and hybrid retrieval only when `GLM_API_KEY` is configured; otherwise preserve lexical-only local development.
- If embedding or Qdrant lookup fails during retrieval, fall back to lexical results instead of failing the project query.
- Store MVP report artifacts in Postgres JSONB; object storage can take over later for larger generated files.
- Report generation is deterministic and evidence-first for now; GLM-authored prose can be added after the core report workflow is stable.
- Implement the first frontend as a Vite TypeScript app without adding network-installed React dependencies; it remains embeddable and can be migrated to React components later.
- Keep scanner limits conservative by default: skip files above 1 MiB and avoid generated/vendor/binary artifacts before hashing.
- Order quick and deep index work toward high-signal project context first: README, package/config, entrypoints, routes, then the rest.
- Keep chunk IDs stable by including project id, file id, line range, and chunk hash; character-budget splits preserve the same stable-id rule.
- Keep local secrets in optional `.env`; tracked `.env.example` remains a runnable default template.
- Keep the coursework as editable Markdown plus generated `.docx` so formatting can be regenerated without rewriting the text.
- Keep coursework formatting marker-based in Markdown so the source remains readable while the generated `.docx` can mimic the sample document structure.
- Prefer copying the sample's first-page Word structure and styles over approximating the same layout through custom styles.
- Keep coursework comparisons honest: charts are framed as a demonstrational evaluation of a typical onboarding/project-review scenario, not as a large-scale industrial experiment.
- Keep PlantUML source files under `docs/coursework/plantuml/` and generated coursework visuals under `docs/coursework/generated/` or `docs/coursework/screenshots/`.
- Use neutral public naming in coursework and screenshots; avoid presenting the old project codename as the final platform name.
- Demo smoke should use a simple lexical query that exists in one chunk when `GLM_API_KEY` is not configured.
- Use GLM first for embeddings and report model access.
- Diagrams requested by the user should be written as PlantUML.

## Next Backend Slice

Recommended next step: fill in the title-page placeholders in the coursework document, then choose between hosted deployment prep, GLM-authored report prose, local embedding provider, or the first collaboration/conflict workflow.

## Context Log

### 2026-05-30

- Created design spec for Vibe RAG Web.
- Added service architecture spec with PlantUML diagrams.
- Implemented backend service foundation.
- Added this living project context so future work can start from current project state instead of reconstructing it from chat.
- Reconciled specs and context so report generation is consistently described as queued background work.

### 2026-05-31

- Added Postgres migration runner and initial metadata schema.
- Added ProjectRepository for project/import record creation.
- Added import-service Git import route.
- Wired API gateway Git import route to import-service.
- Added Docker Compose migration service and Postgres healthcheck.
- Added `README.md` with Docker Compose run commands.
- Added MVP roadmap plan for slice-based delivery.
- Added JobRepository for quick/deep indexing job plans.
- Added orchestrator-service indexing plan and project status routes.
- Added Redis/BullMQ queue publisher for indexing jobs.
- Added Git snapshotter with shallow clone and hooks disabled.
- Wired import-service Git import flow through snapshotting and orchestrator planning.
- Added API gateway project status route.
- Added quick indexer scanner, repository, and BullMQ worker.
- Split indexing jobs into quick and deep BullMQ queues.
- Updated service startup so `npm start -- <service>` loads each service-specific runtime.
- Added `git` to the Docker image for containerized Git imports.
- Added API gateway zip upload route and HTTP forwarding to import-service.
- Added import-service zip import route.
- Added safe ZipSnapshotter with archive storage, extraction limits, traversal protection, and symlink rejection.
- Added line-aware deep chunking and a deep-index BullMQ worker.
- Added Postgres chunk text storage and lexical retrieval repository/service.
- Wired API gateway files, chunk detail, and lexical query routes to retrieval-service.
- Changed indexing orchestration so deep-index jobs wait until quick-index has saved file metadata, then quick-index queues them.
- Added GLM embedding-service internal API.
- Added chunk vector indexing through embedding-service and Qdrant.
- Added hybrid retrieval merge with lexical fallback when embeddings or Qdrant are unavailable.
- Added report artifact schema, report-service API, BullMQ report worker, evidence report generator, and API gateway report routes.
- Added Vite frontend dashboard and Docker Compose frontend service.
- Added large-project scanner hardening, indexing priority ordering, char-budget chunking, env knobs, and final Docker runtime smoke.

### 2026-06-15

- Created coursework source and generated Word document based on the attached sample structure.
- Added `scripts/demo-smoke.ps1` for a one-command Docker prototype demonstration.
- Added npm aliases for demo smoke and coursework document regeneration.
- Fixed frontend report generation to send a JSON body.
- Rebuilt and verified the frontend image, started the Docker stack, and passed the full demo smoke scenario.
- Humanized the coursework text and updated the `.docx` generator to match the attached sample more closely: title page formatting, signature table, table of contents with dot leaders, academic margins, and paragraph indents.
- Reworked the `.docx` generator to copy the first-page structure of the attached sample: combined ministry paragraph, title paragraphs, sample-shaped signature table, city/year placement, Word contents block, and no extra blank body paragraphs from Markdown spacing.
- Repositioned the coursework toward information technologies in personnel management: onboarding acceleration, knowledge transfer, reduced mentor load, and management-oriented reporting.
- Added embedded SVG charts to the generated Word document for analysis time, manual actions, and productive-start comparison.

### 2026-06-16

- Added PlantUML source diagrams for service architecture, indexing/report flow, and personnel onboarding effect.
- Added a deterministic diagram renderer for coursework SVG materials and embedded the rendered diagrams into the Word document.
- Added platform screenshot capture through headless Chrome and embedded two screenshots into the coursework.
- Added PlantUML code listings to the coursework appendix.
- Removed the old public platform name from the coursework text and visible frontend screenshots; the UI now presents the tool as "Проектный контекст".
- Rebuilt and restarted the frontend container for current screenshots and regenerated the final coursework Word document.
