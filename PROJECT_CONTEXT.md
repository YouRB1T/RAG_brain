# Project Context

Last updated: 2026-06-27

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
- GLM `embedding-3` and local Ollama `nomic-embed-text` embedding providers;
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
- local chat/code generation model beyond embeddings.

## Architecture Decision

Use service architecture from the start.

Current service map:

- `frontend`: Vite TypeScript web UI;
- `api-gateway`: public browser-facing API;
- `import-service`: zip/Git ingestion;
- `orchestrator-service`: indexing job planning and status transitions;
- `indexer-service`: file discovery, chunking, hashing, index writing;
- `embedding-service`: GLM or local Ollama embeddings;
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
- API gateway `GET /api/projects` exposes recent projects for frontend project switching.
- API gateway `GET /api/projects/:projectId/status` delegating to orchestrator-service.
- API gateway adds CORS headers and handles `OPTIONS` preflight so the frontend on port `3000` can call the API on port `4000` from a browser.
- Stable `501 not_implemented` stubs for planned public MVP endpoints that are not implemented yet.
- Internal service skeletons for import, orchestrator, indexer, embedding, retrieval, and report services.
- Import-service `POST /internal/v1/import/git` creates project/import records, clones a Git snapshot into local storage, and asks the orchestrator to plan indexing.
- Import-service `POST /internal/v1/import/zip` creates project/import records, stores the uploaded archive, safely extracts a source snapshot, and asks the orchestrator to plan indexing.
- Git snapshotter clones repositories with `--depth 1`, `--no-tags`, and hooks disabled.
- Zip snapshotter rejects path traversal and symlink entries, enforces file count and uncompressed size limits, and stores archives under local storage.
- Orchestrator-service `POST /internal/v1/indexing/plan` creates quick-index and deep-index jobs.
- Deep-index jobs are initially `waiting`; quick-index completion queues them after file metadata exists.
- Orchestrator-service `GET /internal/v1/projects` returns recent project metadata from Postgres for project switching.
- Orchestrator-service `GET /internal/v1/projects/:projectId/status` returns project status and job counters.
- BullMQ queue publisher writes quick-index and deep-index jobs to separate Redis queues.
- Indexer-service runs BullMQ quick-index and deep-index workers while still exposing internal health.
- Quick indexer scans source snapshots, skips heavy generated folders, hashes discovered files, and writes file metadata to Postgres.
- Quick index completion marks the quick job completed and moves the project to `deep-indexing`.
- Deep indexer reads quick-indexed files, builds stable line-aware chunks, stores chunk metadata/text in Postgres, and marks the project `ready`.
- Embedding-service exposes internal embeddings API through selectable providers.
- GLM `embedding-3` remains available through `EMBEDDING_PROVIDER=glm` and `GLM_API_KEY`.
- Local Ollama embeddings are implemented through `/api/embed`, with `nomic-embed-text` as the default free provider.
- Deep indexer can embed chunks and upsert compact vector payloads into Qdrant when an embedding provider is configured.
- Retrieval-service exposes lexical retrieval and can merge vector matches from Qdrant into hybrid results when embeddings are configured.
- API gateway exposes files, chunks, and lexical query routes backed by retrieval-service.
- Report-service creates queued report jobs, runs a BullMQ report worker, retrieves evidence through retrieval-service, and stores markdown/evidence artifacts in Postgres.
- API gateway exposes report create/read routes backed by report-service.
- Frontend Vite app provides zip/Git import, project switching, project status, Ask Project, indexed files, and report controls.
- Frontend sidebar includes a searchable project switcher with status badges, active-project highlighting, reload, and automatic loading of the selected or most recent project.
- Frontend shows a dedicated import/indexing progress panel, keeps old project metadata out of active import progress, and polls project status until indexing reaches `ready`, `failed`, or `partial`.
- Frontend report generation sends an explicit JSON body so the API gateway does not reject the request with unsupported media type.
- Frontend renders generated report Markdown artifacts through a readable, escaped in-page report viewer instead of a tiny raw `<pre>` preview.
- Ask Project works for natural-language Russian/English entrypoint and route questions in lexical mode by expanding the question into source-code search patterns.
- Ask Project retrieves evidence for broad Russian overview and data-model questions through lexical expansion plus a high-signal fallback over README/config/source/class chunks.
- Retrieval excludes `.idea`, `.vscode`, and `.git` paths from evidence so already-indexed local metadata is not used in GLM answers.
- Ask Project can generate natural-language answers with GLM Coding API from retrieved evidence when `GLM_ANSWER_API_KEY` is configured, while still showing the source chunks below the answer.
- Ask Project shows a Russian no-evidence state instead of the raw English `skipped / No retrieved evidence...` message when retrieval returns no chunks.
- GLM Coding API answer generation is configured separately from embeddings through `GLM_ANSWER_BASE_URL`, `GLM_ANSWER_MODEL`, and local-only `GLM_ANSWER_API_KEY`.
- Project display names are persisted in Postgres and can be changed through orchestrator-service/API gateway PATCH routes.
- Project summaries include a compact `activity` object so the frontend project list can show import, indexing, report-generation, error, and ready states from backend data.
- Retrieval-service stores per-project query history in Postgres, including the complete query response payload for reopening prior answers without rerunning retrieval or GLM generation.
- Frontend Ask Project shows query history, can reopen a saved answer, and tracks search as `ожидание`, `ищем ответ`, `ответ найден`, `из истории`, or `ошибка поиска`.
- Frontend project rows show display names, active local search/report status for the selected project, and backend activity labels for other projects.
- Frontend replaced the old four-step `import/quick-index/deep-index/ready` strip with three live cards: `Импорт`, `Индексация`, and `Поиск`.
- Report persistence serializes artifacts and evidence as explicit JSONB payloads so generated reports complete instead of failing on JavaScript array parameters.
- Report generation now uses Russian report queries and Russian markdown sections, and the frontend report viewer shows the saved report id plus `Postgres: reports.artifacts`.
- Report generation now creates seven customer/developer PDF documents per report, stores them under `STORAGE_ROOT/reports/<projectId>/<reportId>/`, and persists document metadata in Postgres.
- Report PDFs use bounded evidence snippets instead of full files/classes and include rendered PlantUML-style diagrams through SVG embedding with a deterministic fallback.
- Report PDF diagrams render deterministic PlantUML fallback SVGs as native PDFKit boxes/arrows, while external SVG fallback is clipped and aspect-fitted inside the PDF diagram frame.
- Report PDF content now filters low-signal admin files for product documents, rejects weak GLM answers anchored to `.github`, paraphrases structured docs/code snippets into Russian narrative, and cleans raw Markdown markers before PDF rendering.
- API Gateway exposes browser-openable PDF links at `/api/projects/:projectId/reports/:reportId/documents/:fileName`.
- Frontend report viewing shows seven PDF document cards with storage location details and opens completed documents in new browser tabs.
- Backend-backed progress snapshots are exposed for project indexing and report generation. Project status includes `progress` from job payloads/fallback state, reports persist JSONB `progress`, deep indexing updates completed/total file progress, and the frontend renders separate project/report trackers.
- Docker Compose includes a frontend service served through Nginx on port `3000`.
- Docker Compose loads `.env.example` plus optional local `.env` so secrets such as `GLM_API_KEY` can stay out of tracked files.
- `.env.example` defaults to local Ollama embeddings via `EMBEDDING_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://host.docker.internal:11434`, and `nomic-embed-text` dimensions `768`.
- Docker Compose includes an optional `local-ai` profile with an `ollama` service and persistent `vibe_ollama` volume for a fully containerized local embedding path.
- The `local-ai` Ollama service requests NVIDIA GPU access through Docker Compose (`gpus: all`) when Docker Desktop exposes the `nvidia` runtime.
- Runtime Ollama embeddings have been smoke-tested on an NVIDIA GeForce RTX 5070: `nomic-embed-text` loaded through CUDA and produced 768-dimensional vectors for indexing and retrieval.
- Docker Compose includes an optional `monitoring` profile with Prometheus, Grafana, cAdvisor, node-exporter, and NVIDIA DCGM exporter.
- Grafana is available on `http://localhost:3001` when the monitoring profile is started, with a provisioned `Vibe RAG System Overview` dashboard for container, system, and GPU metrics.
- Large-project scanner skips common generated/vendor folders, lockfiles, binary/media/archive files, source maps, minified assets, and files above `INDEXING_MAX_FILE_SIZE_BYTES`.
- Project scanning reads root `.gitignore` for new imports and skips matching files before they are saved to the indexing database; nested `.gitignore` files are not implemented yet.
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
- Coursework materials now include PlantUML source files, generated SVG diagrams, platform screenshots, and backend source-code listings embedded in the Word document; PlantUML source code is kept in the repository but is not embedded as a listing.
- Coursework generator supports `[CODE_SNIPPET:<path>:<start>:<end>|<caption>]` markers for inserting focused implementation fragments instead of whole files.
- Coursework generator writes `word/numbering.xml` and renders markdown bullet lines as Word bullet lists plus bibliography entries as Word decimal numbering in the style used by the attached sample.
- Coursework generator renders all embedded figures and diagrams as PNG media for Word compatibility; SVG sources remain in the repository but are not embedded into the `.docx` package.
- Coursework bibliography entries were rewritten to match the attached sample's style, including `Текст: электронный // ... [сайт]. – URL: ... (дата обращения ...)` for online sources.
- Frontend visible title was changed to "Проектный контекст" and includes query-parameter demo loading for reproducible coursework screenshots.
- Hi-fi HTML presentation for the coursework is stored under `docs/presentation/`; it includes 12 slides, inline SVG charts, architecture/workflow diagrams, PlantUML source context, and existing platform screenshots.
- The HTML presentation was restyled with an internet-inspired dark product-demo design system, reference-DNA labels, tighter 1280x720 slide fit, and responsive mobile behavior.
- PowerPoint defense presentation for the coursework is stored at `docs/presentation/vibe-rag-coursework-defense.pptx`; it follows the attached academic defense sample as a hybrid PPTX deck with 16 slides, diagrams, tables, screenshots, and evaluation charts.
- Additional slide-ready presentation diagrams are stored under `docs/presentation/` as SVG+PNG pairs for data stores, code indexing/chunking, hybrid search/answer generation, and automatic report generation.

- Meaningful changes now use Change Contracts under `docs/change-contracts/`; each contract records goal, scope, non-goals, expected behavior, verification plan, approval, actual changes, verification results, and deviations.
- Retroactive Change Contracts now cover the major pre-contract work slices already recorded in this context: backend foundation, import foundation, MVP completion, coursework updates, local Ollama embeddings, presentation updates, project switcher, and import progress/CORS.

Important files:

- `AGENTS.md`
- `package.json`
- `docker-compose.yml`
- `Dockerfile.frontend`
- `frontend/index.html`
- `frontend/src/main.ts`
- `frontend/src/indexing-progress.ts`
- `frontend/src/report-viewer.ts`
- `frontend/src/report-viewer.test.ts`
- `frontend/src/report-progress.ts`
- `frontend/src/report-progress.test.ts`
- `frontend/src/project-activity.ts`
- `frontend/src/project-activity.test.ts`
- `frontend/src/query-answer.ts`
- `frontend/src/query-answer.test.ts`
- `frontend/src/styles.css`
- `frontend/vite.config.ts`
- `src/shared/config.ts`
- `src/shared/database/migrations.ts`
- `src/shared/database/project-repository.ts`
- `src/shared/progress.ts`
- `src/shared/create-service-app.ts`
- `src/shared/health.ts`
- `src/services/api-gateway/app.ts`
- `src/services/api-gateway/import-client.ts`
- `src/services/api-gateway/orchestrator-client.ts`
- `src/services/api-gateway/retrieval-client.ts`
- `src/services/api-gateway/report-client.ts`
- `src/services/embedding-service/app.ts`
- `src/services/embedding-service/embedding-provider-factory.ts`
- `src/services/embedding-service/glm-embedding-provider.ts`
- `src/services/embedding-service/ollama-embedding-provider.ts`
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
- `src/services/retrieval-service/answering-retriever.ts`
- `src/services/retrieval-service/answering-retriever.test.ts`
- `src/services/retrieval-service/glm-coding-answer-provider.ts`
- `src/services/retrieval-service/glm-coding-answer-provider.test.ts`
- `src/services/retrieval-service/hybrid-retriever.ts`
- `src/services/report-service/app.ts`
- `src/services/report-service/report-generator.ts`
- `src/services/report-service/report-pdf-renderer.ts`
- `src/services/report-service/report-pdf-renderer.test.ts`
- `src/services/report-service/report-queue.ts`
- `src/services/report-service/report-repository.ts`
- `src/services/report-service/report-worker.ts`
- `src/services/report-service/retrieval-client.ts`
- `src/shared/database/job-repository.ts`
- `src/shared/database/indexer-repository.ts`
- `src/shared/database/retrieval-repository.ts`
- `src/shared/embedding/embedding-client.ts`
- `src/shared/embedding/types.ts`
- `src/shared/queue/indexing-queue.ts`
- `src/shared/vector/qdrant-vector-store.ts`
- `src/cli/service-entrypoints.ts`
- `src/services/internal-service.ts`
- `scripts/demo-smoke.ps1`
- `scripts/generate-coursework-doc.mjs`
- `scripts/generate-coursework-presentation.mjs`
- `scripts/generate-presentation-diagrams.mjs`
- `monitoring/prometheus/prometheus.yml`
- `monitoring/grafana/provisioning/datasources/prometheus.yml`
- `monitoring/grafana/provisioning/dashboards/dashboards.yml`
- `monitoring/grafana/dashboards/vibe-rag-system-overview.json`
- `docs/change-contracts/README.md`
- `docs/change-contracts/_template.md`
- `docs/change-contracts/2026-05-30-backend-foundation.md`
- `docs/change-contracts/2026-05-31-import-service-foundation.md`
- `docs/change-contracts/2026-05-31-mvp-completion.md`
- `docs/change-contracts/2026-06-15-coursework-prototype-completion.md`
- `docs/change-contracts/2026-06-19-coursework-listing-format-update.md`
- `docs/change-contracts/2026-06-19-coursework-image-bibliography-fix.md`
- `docs/change-contracts/2026-06-20-local-ollama-embedding-provider.md`
- `docs/change-contracts/2026-06-21-html-presentation-addition.md`
- `docs/change-contracts/2026-06-21-internet-adapted-presentation-redesign.md`
- `docs/change-contracts/2026-06-26-project-switcher-addition.md`
- `docs/change-contracts/2026-06-26-import-progress-cors-fix.md`
- `docs/change-contracts/2026-06-26-change-contract-system.md`
- `docs/change-contracts/2026-06-26-retroactive-contract-backfill.md`
- `docs/change-contracts/2026-06-26-report-viewer-and-query-button.md`
- `docs/change-contracts/2026-06-26-action-progress-trackers.md`
- `docs/change-contracts/2026-06-26-glm-coding-api-answers.md`
- `docs/change-contracts/2026-06-27-enable-ollama-runtime-embeddings.md`
- `docs/change-contracts/2026-06-27-coursework-defense-pptx.md`
- `docs/change-contracts/2026-06-27-project-document-pdf-package.md`
- `docs/change-contracts/2026-06-27-russian-report-content-quality.md`
- `docs/change-contracts/2026-06-27-local-monitoring-and-pdf-diagrams.md`
- `docs/superpowers/specs/2026-06-27-local-monitoring-stack-design.md`
- `docs/superpowers/specs/2026-06-27-project-document-pdf-package-design.md`
- `docs/superpowers/plans/2026-06-27-project-document-pdf-package.md`
- `docs/superpowers/specs/2026-06-26-change-contract-workflow.md`
- `docs/coursework/vibe-rag-coursework.md`
- `docs/coursework/vibe-rag-coursework.docx`
- `docs/coursework/vibe-rag-coursework-updated.docx`
- `docs/coursework/vibe-rag-coursework-fixed.docx`
- `docs/presentation/vibe-rag-hifi-presentation.html`
- `docs/presentation/vibe-rag-coursework-defense.pptx`

## Verification Snapshot

Last verified during local monitoring and PDF diagram fix:

- Added Change Contract `docs/change-contracts/2026-06-27-local-monitoring-and-pdf-diagrams.md` and indexed it in `docs/change-contracts/README.md`.
- Added optional Compose `monitoring` profile with Prometheus, Grafana, cAdvisor, node-exporter, and DCGM exporter.
- Added Prometheus scrape config plus Grafana datasource/dashboard provisioning for `Vibe RAG System Overview`.
- Fixed PDF diagram rendering so deterministic PlantUML fallback SVGs draw as native PDFKit boxes/arrows and external SVG fallback is clipped/aspect-fitted.
- RED focused: `npm test -- src/services/report-service/report-pdf-renderer.test.ts` failed before the fix because raw SVG coordinates such as `900 0 l` leaked into the PDF stream.
- GREEN focused: `npm test -- src/services/report-service/report-pdf-renderer.test.ts`: passed, 1 file, 3 tests.
- `npm run build`: passed.
- `docker compose --profile monitoring config --quiet`: passed.
- `docker compose --profile monitoring up -d prometheus grafana cadvisor node-exporter dcgm-exporter`: passed after replacing node-exporter `rslave` mount and pinning DCGM exporter.
- Monitoring runtime checks passed: Prometheus ready, Grafana health `database: ok`, and Prometheus targets `prometheus`, `cadvisor`, `node-exporter`, and `dcgm-exporter` were `up`.
- Dashboard query checks passed for target health, container CPU/RAM, system CPU/RAM, GPU utilization, GPU memory, and GPU temperature.
- `docker compose up -d --build report-service`: passed and restarted `kursach-report-service-1`.
- Fresh runtime report `report_32900d1e-81f7-499f-9960-ed7a2e15d925` completed for `project_86ffc496-7ecb-4351-9d2d-d2c166bdcd29`.
- Downloaded fresh `architecture.pdf` through `/api/projects/:projectId/reports/:reportId/documents/architecture.pdf` and rendered page 1 to PNG; visual inspection confirmed the diagram is fully visible and not overlapped by body text.

Last verified during Russian PDF report content-quality fix:

- Added Change Contract `docs/change-contracts/2026-06-27-russian-report-content-quality.md` and indexed it in `docs/change-contracts/README.md`.
- Report document generation now uses Russian titles/sections/fallbacks, keeps GLM answer prose only when it passes quality filters, and otherwise builds concise Russian narrative from high-signal evidence.
- Product documents filter `.github` issue/PR/workflow files and neutral packaging files out of the main PDF content; deployment and risk documents can still use operational evidence where appropriate.
- Structured documentation/code snippets are paraphrased into narrative summaries; raw snippets remain only in `Подтверждающие фрагменты`.
- Generated GLM answer text is cleaned of Markdown headings, bold markers, inline-code ticks, and markdown links before PDF rendering.
- PDF diagrams are rendered as framed SVG graphics in the document body.
- RED tests were added for weak `.github`-anchored model answers, product-flow admin-file leakage, raw RST directive dumps, and raw Markdown markers.
- GREEN focused: `npm test -- src/services/report-service/document-content-builder.test.ts`: passed, 8 tests.
- GREEN related: `npm test -- src/services/report-service/evidence-snippets.test.ts src/services/report-service/document-content-builder.test.ts src/services/report-service/report-pdf-renderer.test.ts src/services/report-service/plantuml-renderer.test.ts src/services/report-service/report-generator.test.ts src/services/report-service/report-worker.test.ts src/services/report-service/report-repository.test.ts src/services/report-service/app.test.ts src/services/api-gateway/report-client.test.ts src/services/api-gateway/app.test.ts frontend/src/report-viewer.test.ts`: passed, 11 files, 48 tests.
- Full `npm test`: passed, 51 files, 162 tests.
- `npm run build`: passed.
- `docker compose up -d --build report-service`: passed; migration container exited successfully and `kursach-report-service-1` restarted.
- Runtime MarkupSafe report `report_b387eb05-c54f-4654-a9d3-2438b58ae099` for `project_86ffc496-7ecb-4351-9d2d-d2c166bdcd29` completed with 7/7 PDFs.
- Runtime PDF extraction checks passed: overview has Russian narrative and no product `.github` evidence, functional-flow reports insufficient relevant evidence instead of admin templates, data-models has no raw Markdown heading/bold/code markers in the opening text, architecture has no product `.github` evidence, and the architecture PDF contains the diagram frame drawing operators.

Last verified during coursework defense PPTX generation:

- Added Change Contract `docs/change-contracts/2026-06-27-coursework-defense-pptx.md` and indexed it in `docs/change-contracts/README.md`.
- Added `scripts/generate-coursework-presentation.mjs`, a repeatable OpenXML generator for the PowerPoint defense deck.
- Generated `docs/presentation/vibe-rag-coursework-defense.pptx` as a 16-slide 16:9 academic defense deck with service/RAG/workflow diagrams, technology and storage tables, UI screenshots, evaluation chart, and conclusion.
- `node scripts/generate-coursework-presentation.mjs`: passed.
- PPTX package inspection: passed; 16 slide XML files, 2 embedded PNG media files, and no XML parse errors across package `.xml` and `.rels` files.
- Slide text extraction from the PPTX: passed; Russian slide titles and expected coursework content are readable.
- `git diff --check -- scripts/generate-coursework-presentation.mjs docs/change-contracts/2026-06-27-coursework-defense-pptx.md docs/change-contracts/README.md PROJECT_CONTEXT.md`: passed with only the existing Git warning that `PROJECT_CONTEXT.md` will be converted from LF to CRLF when Git next touches it.
- Trailing-whitespace scan over touched text files: passed.

Last verified during GPU Ollama runtime embedding pipeline:

- Added GPU runtime settings to the Compose `ollama` service: `gpus: all`, `NVIDIA_VISIBLE_DEVICES=all`, and `NVIDIA_DRIVER_CAPABILITIES=compute,utility`.
- Local `.env` uses Ollama embeddings through `EMBEDDING_PROVIDER=ollama`, Docker-internal `OLLAMA_BASE_URL=http://ollama:11434`, `OLLAMA_EMBEDDING_MODEL=nomic-embed-text`, and 768 dimensions.
- `docker compose --profile local-ai config --quiet`: passed.
- Host GPU check: Windows sees `NVIDIA GeForce RTX 5070`; `nvidia-smi` reported driver `591.59` and 12227 MiB memory.
- Docker GPU check: Docker runtime list includes `nvidia`; `docker compose --profile local-ai exec -T ollama nvidia-smi` saw the RTX 5070 inside the Ollama container.
- Ollama GPU check: logs showed `library=CUDA`, `NVIDIA GeForce RTX 5070`, and `offloaded 13/13 layers to GPU`.
- Model/runtime checks: `nomic-embed-text:latest` is present in Ollama; `POST http://localhost:4040/internal/v1/embed` returned provider `ollama`, model `nomic-embed-text`, dimensions `768`, and one 768-length vector.
- Recreated runtime services with `docker compose --profile local-ai up -d --force-recreate embedding-service indexer-service retrieval-service`.
- Live Git import `project_73a8fc50-ee86-4241-9544-5d230269d35d` from `https://github.com/YouRB1T/Credit-Handler-Project.git` reached `ready`, with 85 files and 133 chunks in Postgres.
- Qdrant collection `vibe_chunks` was `green`, vector size `768`, and had 133 points for `project_73a8fc50-ee86-4241-9544-5d230269d35d`.
- Live Ask Project query returned `mode=hybrid`, 8 results, vector/hybrid sources, and `answer.status=generated` from `glm-coding`.
- Live report generation created `report_5e8f0a30-c8a4-40d2-8477-6952d70b5ed6`, reached `completed` at 100%, and stored overview, unknowns, entrypoints, architecture, and important-files markdown artifacts with 9 evidence records.
- Runtime observation: project status can reach `ready` before vector upsert fully finishes; use Qdrant point counts when verifying embedding completion.

Last verified during RAG ignore, broad retrieval, and Russian report update:

- Added Change Contract `docs/change-contracts/2026-06-27-rag-ignore-russian-reports.md` and indexed it in `docs/change-contracts/README.md`.
- Scanner now reads root `.gitignore` for new imports, hard-skips `.idea`, `.vscode`, and `.gitignore`, and keeps the existing generated/vendor/binary/size guards.
- Retrieval now expands broad Russian overview/data-model questions, falls back to README/config/source/class evidence when literal lexical search returns nothing, and filters `.idea`, `.vscode`, and `.git` paths from evidence.
- Ask Project no longer surfaces raw English no-evidence `skipped` text in the UI; GLM answer generation is prompted to prefer Russian for Russian questions.
- Report generator now produces Russian markdown sections and the frontend report viewer shows the report id plus `Postgres: reports.artifacts`.
- RED focused test run failed first for the new ignore, fallback retrieval, no-evidence UI, GLM prompt, Russian report, and report-location expectations.
- GREEN focused: `npx vitest run src/services/indexer-service/project-scanner.test.ts src/shared/database/retrieval-repository.test.ts src/services/retrieval-service/answering-retriever.test.ts src/services/retrieval-service/glm-coding-answer-provider.test.ts src/services/report-service/report-generator.test.ts frontend/src/query-answer.test.ts frontend/src/report-viewer.test.ts`: passed, 7 files, 25 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- Full `npm test`: passed, 46 files, 134 tests. Scanner tests use 10 second per-test timeouts because Windows full-suite IO contention exceeded the old 5 second default once during verification.
- Docker runtime rebuilt with `docker compose up -d --build api-gateway indexer-service retrieval-service report-service frontend`, then `retrieval-service` was rebuilt once more after adding IDE metadata retrieval filtering.
- Runtime checks: API health returned ok; frontend returned HTTP 200; `docker compose ps` showed app services running.
- Live Ask Project on `project_0dda995f-e48e-4f8b-adbf-70528273758c`:
  - `Что этот проект из себя представляет?` returned answer status `generated`, 8 evidence results, and source paths from `README.md`/Java files.
  - `Какие есть модели данных?` returned answer status `generated`, 4 evidence results, and source paths `pom.xml`, `src/main/java/Frame.java`, `src/main/java/Logic.java`, and `src/main/java/Main.java`.
- Live report generation completed as `report_804b7a2d-22a1-45a5-9493-2f6352d4a459` with progress 100, Russian `# Обзор проекта` / `# Архитектура` artifacts, and 4 evidence records.
- Playwright DOM smoke through transient `npm exec --package=playwright` was attempted but the package was not resolvable for `node -e` in this Windows shell; report-location rendering remains covered by `frontend/src/report-viewer.test.ts` and production frontend build.

Last verified during project activity, query history, and rename integration:

- Added migration `005_project_names_query_history` for `projects.display_name` and `query_history`.
- Added project rename support through ProjectRepository, orchestrator-service, API gateway, and frontend.
- Added project `activity` summaries so the project list can show backend import/index/report/ready/error state.
- Added retrieval query history persistence and public `GET /api/projects/:projectId/query-history`.
- Added frontend query history, saved-answer reopening, selected-project search status, and the new three-card `Импорт / Индексация / Поиск` strip.
- RED focused tests failed first for missing migration, repository methods, routes, clients, and frontend activity helper.
- GREEN focused: `npx vitest run src/shared/database/migrations.test.ts src/shared/database/project-repository.test.ts src/shared/database/retrieval-repository.test.ts src/services/orchestrator-service/app.test.ts src/services/retrieval-service/app.test.ts src/services/api-gateway/app.test.ts src/services/api-gateway/orchestrator-client.test.ts src/services/api-gateway/retrieval-client.test.ts frontend/src/project-activity.test.ts`: passed, 9 files, 43 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- Full `npm test`: passed, 46 files, 128 tests.
- `docker compose up -d --build migrate api-gateway orchestrator-service import-service indexer-service embedding-service retrieval-service report-service frontend`: passed.
- Runtime checks: API health returned ok; `GET /api/projects` returned `displayName` and `activity`.
- Browser check at `http://localhost:3000/`: renamed `project_1dcb3ad0-2815-4b31-9ab5-aa2b654d2083` to `Credit Handler Project`; UI showed the new name in header/list/input, cards `Импорт завершен`, `Индексация готово`, `Поиск ожидание`, and no console errors.
- Browser Ask Project smoke: search card changed to `ищем ответ`, then `ответ найден`; GLM answer rendered, history gained one saved question, 8 evidence chunks rendered, and console stayed clean.

Last verified during GLM Coding API answer integration:

- Added GLM Coding API answer generation for Ask Project through retrieval-service after evidence retrieval.
- Added `GLM_ANSWER_BASE_URL`, `GLM_ANSWER_MODEL`, and local-only `GLM_ANSWER_API_KEY` configuration; the user-provided key was written only to `.env`, which is gitignored.
- Query responses can now include `answer.provider=glm-coding`, `answer.status=generated|fallback|skipped`, model, text, and citations.
- Frontend renders a safe Markdown answer card above the evidence chunks and keeps long file paths inside the Ask Project panel.
- RED: `npm test -- glm-coding-answer-provider answering-retriever config query-answer` failed on missing answer provider/modules/config fields.
- GREEN focused: `npm test -- glm-coding-answer-provider answering-retriever config query-answer` passed, 5 files, 16 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `docker compose config --quiet`: passed.
- Runtime API query for `project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8` with a UTF-8 Russian entrypoint/routes question returned `answer.status=generated`, provider `glm-coding`, model `glm-5.2`, citations, and evidence chunks.
- Full `npm test`: passed, 45 files, 119 tests.
- `npm test -- query-answer report-viewer`: passed after answer Markdown/layout polish.
- `docker compose up -d migrate api-gateway orchestrator-service import-service indexer-service embedding-service retrieval-service report-service frontend`: passed.
- Runtime status/files/projects checks passed: project ready at 100%, 92 files, 8 projects.
- Browser check at `http://localhost:3000/`: Ask Project showed a generated GLM answer card, 8 evidence chunks, project status 100%, 92 files, no console errors, and no horizontal overflow.

Last verified during backend-backed action progress trackers:

- Added shared backend `ProgressSnapshot` support for project status and report generation.
- Project status now returns `progress.source=backend`, with job-payload progress when present and backend fallback progress for older jobs.
- Indexing jobs persist progress in `jobs.payload.progress`; deep indexing updates completed/total file counts while chunking.
- Reports persist JSONB `progress` via migration `004_report_progress`; report-service updates queued, running, collecting evidence, building sections, completed, and failed stages.
- Frontend renders a backend-backed project progress tracker and a separate report tracker with report polling and disabled create button while active.
- `npm test -- project-repository report-repository report-service report-worker report-generator indexing-progress report-progress deep-indexer indexer-repository api-gateway orchestrator-service`: passed, 14 files, 49 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `docker compose config`: passed.
- `docker compose up -d --build migrate api-gateway orchestrator-service indexer-service report-service import-service frontend`: completed successfully.
- Runtime project status check for `project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8`: returned backend progress `completed` at 100%.
- Runtime report check for the same project: POST returned queued 8%, polling observed collecting evidence 20%, then completed 100%.
- Browser check at `http://localhost:3000/`: report tracker showed queued 8% with auto-refresh after clicking "Create", then completed at 100% with report sections rendered.
- Full `npm test`: passed, 42 files, 111 tests.
- `GET http://localhost:3000/`: returned 200 OK.
- `git diff --check`: passed with only LF/CRLF conversion warnings from the existing Windows working tree.

Last verified during report viewer and query button fix:

- Added a frontend report viewer for generated Markdown artifacts and replaced the old raw report preview.
- Expanded lexical retrieval patterns for natural-language entrypoint/route questions and avoided broad `%main%` matching.
- Serialized report `artifacts` and `evidence` as JSONB strings to fix completed report persistence.
- `npm test -- report-viewer retrieval-repository report-repository`: passed, 3 files, 10 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `docker compose config`: passed.
- `docker compose up -d --build retrieval-service report-service frontend`: completed successfully.
- Runtime query check against `project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8`: the Russian entrypoint/routes question returned 8 results, with `api/src/main/java/com/credithandler/api/controller/calculator/CalculatorController.java` first.
- Runtime report check: `report_245499b1-1607-49e2-a82d-73972844cf45` reached `completed`, artifacts were populated, and `errorMessage` was null.
- Browser/Playwright check at `http://localhost:3000/`: Ask Project rendered 8 results, generated report sections rendered as Markdown content, and legacy `.report-preview` count was 0.
- `git diff --check`: passed with only LF/CRLF conversion warnings from the existing Windows working tree.

Last verified during retroactive Change Contract backfill:

- Added retroactive contracts for backend foundation, import service foundation, MVP completion, coursework prototype completion, coursework listing format, coursework image/bibliography fix, local Ollama embedding provider, HTML presentation, internet-adapted presentation redesign, project switcher, and import progress/CORS.
- Updated `docs/change-contracts/README.md` with the historical contract index.
- Updated `docs/change-contracts/2026-06-26-retroactive-contract-backfill.md` with the completed scope and verification record.
- `Get-ChildItem -Path docs\change-contracts -Filter *.md`: confirmed the template, README, 11 historical backfilled contracts, the seed workflow contract, and the backfill contract exist.
- `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.
- Targeted unresolved-marker scan: no unresolved backfill placeholders remained outside historical verification-command text.
- `npm run build`: passed.

Last verified during Change Contract workflow addition:

- Added `docs/change-contracts/README.md`, `docs/change-contracts/_template.md`, and `docs/change-contracts/2026-06-26-change-contract-system.md`.
- Added `docs/superpowers/specs/2026-06-26-change-contract-workflow.md`.
- Updated `AGENTS.md` so meaningful changes require an approved Change Contract unless the work is an emergency fix or explicitly tiny edit.
- `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.
- `npm run build`: passed.
- `rg -n "TODO|TBD|placeholder|not approved yet" docs/change-contracts docs/superpowers/specs/2026-06-26-change-contract-workflow.md AGENTS.md`: found the intentional `not approved yet` default in `_template.md` plus the recorded verification line in the seed contract.

Last verified during import progress and browser CORS fix:

- Root cause:
  - Direct API import for `https://github.com/YouRB1T/Credit-Handler-Project.git` passed and reached `ready`; backend returned `project_9faf55ca-ae4c-4929-b60c-1657cfda02b1`, `jobs.completed=2`, and 92 indexed files.
  - In-app browser initially showed `Failed to fetch` because the frontend at `http://localhost:3000` called the API at `http://localhost:4000` without CORS headers.
  - Existing frontend only loaded project status once after import, so longer indexing work was not visible unless the user manually refreshed.
- TDD RED:
  - `npm test -- indexing-progress`: failed first because `frontend/src/indexing-progress.ts` did not exist.
  - `npm test -- api-gateway/app`: failed first because `OPTIONS /api/projects` returned 404 instead of a CORS preflight response.
  - `npm test -- indexing-progress`: later failed for stale previous-project progress during a new import, matching the Browser-observed issue.
- Focused GREEN:
  - `npm test -- indexing-progress api-gateway/app`: passed, 2 files, 18 tests.
- Browser/IAB over `http://localhost:3000`:
  - Page identity: title `Проектный контекст`, URL `http://localhost:3000/`.
  - Browser console warnings/errors: none relevant.
  - After CORS fix, the project list loaded in-browser and showed `YouRB1T/Credit-Handler-Project`.
  - UI import interaction for `https://github.com/YouRB1T/Credit-Handler-Project.git`: during import showed `Импорт нового проекта`, `12%`, `projectId ожидается`; final state showed `Индексация завершена`, `100%`, 92 files, and project `project_1dcb3ad0-2815-4b31-9ab5-aa2b654d2083`.
- Full regression:
  - `npm test`: passed, 40 test files, 100 tests.
  - `npm run build`: passed.
  - `npm run frontend:build`: passed.
  - `docker compose config`: passed.
  - `docker compose up -d --build api-gateway frontend`: passed.
  - `GET http://localhost:4000/api/projects` with `Origin: http://localhost:3000`: passed with `Access-Control-Allow-Origin: *`.
  - `GET http://localhost:3000`: passed with HTTP 200.
  - `npm run demo:smoke`: passed; project `project_86ddc16e-50d2-48fa-86fc-f147079c11db` reached `ready`, query mode was `lexical`, and report `report_eabe1014-cd76-42f9-baf1-33258168a3e1` completed.
  - `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.

Last verified during project switcher addition:

- TDD RED:
  - `npm test -- project-repository orchestrator-service/app api-gateway/app orchestrator-client`: failed as expected for missing `listProjects` methods and missing `/internal/v1/projects` / `/api/projects` routes.
- Focused GREEN:
  - `npm test -- project-repository orchestrator-service/app api-gateway/app orchestrator-client`: passed, 4 test files, 21 tests.
- Frontend/build:
  - `npm run frontend:build`: passed.
  - `npm run build`: passed.
- Docker runtime:
  - `docker compose up -d --build api-gateway orchestrator-service frontend`: passed.
  - `docker compose up -d --build frontend`: passed after the frontend auto-load adjustment.
  - `GET http://localhost:4000/api/projects`: passed and returned recent ready Git/zip projects.
  - `GET http://localhost:3000`: passed with HTTP 200.
  - `docker compose ps api-gateway orchestrator-service frontend`: all selected services were up.
- Full regression:
  - `npm test`: passed, 39 test files, 94 tests.
  - `docker compose config`: passed.
  - `npm run demo:smoke`: passed; project `project_f31f8f9f-d2b9-4dc9-a6b9-31a724ff1d8a` reached `ready`, query mode was `lexical`, and report `report_2bf98cd8-6a39-4b82-88f8-727fff97c6c4` completed.
  - `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.
- Browser/IAB local UI verification was attempted, but the Browser runtime timed out/reset before screenshot evidence could be collected.

Last verified during internet-adapted presentation redesign:

- Internet reference pass used external design examples as inspiration only: dark/green pitch decks, SaaS product-demo decks, and abstract tech infographic decks; no third-party template assets were copied into the repository.
- Browser/IAB over local HTTP `http://127.0.0.1:4177/docs/presentation/vibe-rag-hifi-presentation.html`: passed for desktop 1280x720; console had no warnings/errors; title slide KPI cards fit; architecture slide fits after compact override; screenshot and chart slides render without horizontal overflow.
- Browser/IAB mobile viewport `390x900`: passed; no horizontal overflow; title and KPI cards fit the viewport width.
- Static presentation check: passed; confirmed 12 slides, internet-adapted theme marker, presentation-height fit rules, keyboard navigation, screenshot assets present, and no external script/style dependencies.
- `Select-String -Pattern 'http://','https://','cdn','unpkg','cdnjs','fonts.google','script src','link rel="stylesheet"' docs/presentation/vibe-rag-hifi-presentation.html`: no matches.
- `Select-String -Pattern 'TODO','TBD','placeholder','lorem' docs/presentation/vibe-rag-hifi-presentation.html`: no matches.
- `npm run build`: passed.
- `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.

Last verified during HTML presentation addition:

- Static presentation check:
  - `node` script over `docs/presentation/vibe-rag-hifi-presentation.html`: passed; confirmed 12 slides, keyboard navigation, both screenshot assets present, no external script/style dependencies, chart blocks present, and architecture markers present.
  - `Select-String -Pattern 'http://','https://','cdn','unpkg','cdnjs','fonts.google','script src','link rel="stylesheet"' docs/presentation/vibe-rag-hifi-presentation.html`: no matches.
  - `Select-String -Pattern 'TODO','TBD','placeholder','lorem' docs/presentation/vibe-rag-hifi-presentation.html`: no matches.
- Browser/IAB attempted to open the local `file://` presentation URL but was blocked by Browser Use URL policy; no browser-workaround path was used.
- Regression:
  - `npm run build`: passed.
  - `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.

Last verified during local Ollama embedding provider addition:

- TDD RED:
  - `npm test -- ollama-embedding-provider embedding-provider-factory config-embedding-provider`: first sandbox run failed with Windows `spawn EPERM` from esbuild; rerun outside sandbox produced expected failures for missing `ollama-embedding-provider`, missing `embedding-provider-factory`, and missing embedding-provider config fields.
- Focused GREEN:
  - `npm test -- ollama-embedding-provider embedding-provider-factory config-embedding-provider`: passed, 3 test files, 8 tests.
- Full regression:
  - `npm test`: passed, 38 test files, 90 tests.
  - `npm run build`: passed.
  - `docker compose config`: passed.
  - `docker compose --profile local-ai config`: passed and includes optional `ollama` service plus `vibe_ollama` volume.
  - `git diff --check`: passed with only LF/CRLF conversion warnings.
- Runtime was not smoke-tested against a live Ollama daemon in this slice; run `ollama pull nomic-embed-text` before the Docker demo when using the default provider.

Last verified during coursework image and bibliography fix:

- Root-cause investigation for missing images:
  - generated documents contained valid drawing blocks, but SVG media were the likely compatibility failure point for Word;
  - the fix changes generated chart and PlantUML media from SVG to PNG and verifies relationship targets.
- TDD RED:
  - `npm test -- coursework-doc-generator`: failed because 6 SVG media files were still present in generated `.docx`.
- Focused GREEN:
  - `npm test -- coursework-doc-generator`: passed after PNG conversion and bibliography-format checks.
- Generated the fixed document:
  - `node scripts/generate-coursework-doc.mjs docs/coursework/vibe-rag-coursework.md docs/coursework/vibe-rag-coursework-fixed.docx`: passed.
- Generated `.docx` validation for `docs/coursework/vibe-rag-coursework-fixed.docx`:
  - `word/document.xml`, `word/_rels/document.xml.rels`, and `word/numbering.xml` are present and parse as XML;
  - document contains 8 drawing blocks, 8 PNG media files, and 0 SVG media files;
  - all embedded image relationship ids resolve to PNG media targets;
  - all PNG media files have a valid PNG magic signature;
  - document contains no PlantUML source text (`@startuml` absent);
  - bibliography still has 12 Word-numbered entries and includes online-source entries in the attached sample style.
- `npm run build`: passed.
- `git diff --check`: passed with only LF/CRLF warnings for edited text files.
- `npm test`: passed, 35 test files, 82 tests.

Last verified during coursework listing-format update:

- Read the attached sample `D:\Documents\КурсачКристина.docx` and inspected its OpenXML bibliography/list formatting:
  - references use Word numbering with paragraph style `af`, `numId=10`, decimal format, and justified 1.5 line spacing;
  - bullet lists use a Symbol black-dot marker with left indent `720` and hanging indent `360`;
  - the sample does not provide meaningful code-listing examples, so coursework listings use conventional `Листинг А.N - ...` captions and monospace code paragraphs.
- TDD RED:
  - `npm test -- coursework-doc-generator` initially failed because generated coursework did not contain `word/numbering.xml` and still used old listing behavior.
- Focused GREEN:
  - `npm test -- coursework-doc-generator`: passed.
- `npm run coursework:doc`: failed with `EBUSY` because `docs/coursework/vibe-rag-coursework.docx` was locked by Word or another process.
- Generated the updated document without overwriting the locked file:
  - `node scripts/generate-coursework-doc.mjs docs/coursework/vibe-rag-coursework.md docs/coursework/vibe-rag-coursework-updated.docx`: passed.
- Generated `.docx` validation for `docs/coursework/vibe-rag-coursework-updated.docx`:
  - `word/document.xml` and `word/numbering.xml` are present and parse as XML;
  - document contains 4 backend code listings and no embedded PlantUML source text (`@startuml` absent);
  - document contains 8 Word bullet-list items and 12 Word-numbered bibliography items;
  - document still contains 8 drawing blocks, 6 SVG media files, and 2 PNG media files;
  - generated file size is 162,085 bytes.
- Russian typo scan over coursework Markdown for known noisy fragments: no matches.
- `npm run build`: passed.
- `git diff --check`: passed with only LF/CRLF warnings for edited text files.
- `npm test`: passed, 35 test files, 82 tests.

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
- Enable vector indexing and hybrid retrieval when `embeddingProviderConfigured` is true: Ollama enables it without a remote key, while GLM enables it only when `GLM_API_KEY` is present.
- If embedding or Qdrant lookup fails during retrieval, fall back to lexical results instead of failing the project query.
- Store MVP report artifacts in Postgres JSONB; object storage can take over later for larger generated files.
- Serialize report JSONB values explicitly before passing them to `pg`; JavaScript arrays are otherwise interpreted as Postgres arrays instead of JSON arrays.
- Report generation is deterministic and evidence-first for now; GLM-authored prose can be added after the core report workflow is stable.
- Generate deterministic reports in Russian for the current coursework/demo audience; keep the stored markdown readable without requiring frontend translation.
- Keep generated report viewing dependency-free for now: render a safe Markdown subset in the frontend and escape all HTML.
- Implement the first frontend as a Vite TypeScript app without adding network-installed React dependencies; it remains embeddable and can be migrated to React components later.
- Keep scanner limits conservative by default: skip files above 1 MiB and avoid generated/vendor/binary artifacts before hashing.
- Treat root `.gitignore` as an indexing boundary for new imports, but do not attempt full nested Git ignore semantics until the scanner needs repository-perfect parity.
- Order quick and deep index work toward high-signal project context first: README, package/config, entrypoints, routes, then the rest.
- Keep chunk IDs stable by including project id, file id, line range, and chunk hash; character-budget splits preserve the same stable-id rule.
- Keep local secrets in optional `.env`; tracked `.env.example` remains a runnable default template.
- Keep the coursework as editable Markdown plus generated `.docx` so formatting can be regenerated without rewriting the text.
- Keep coursework formatting marker-based in Markdown so the source remains readable while the generated `.docx` can mimic the sample document structure.
- Prefer copying the sample's first-page Word structure and styles over approximating the same layout through custom styles.
- Keep coursework comparisons honest: charts are framed as a demonstrational evaluation of a typical onboarding/project-review scenario, not as a large-scale industrial experiment.
- Keep PlantUML source files under `docs/coursework/plantuml/` and generated coursework visuals under `docs/coursework/generated/` or `docs/coursework/screenshots/`.
- Use neutral public naming in coursework and screenshots; avoid presenting the old project codename as the final platform name.
- Demo smoke can run lexical-only with `EMBEDDING_PROVIDER=glm` and no key, or hybrid with local Ollama after `nomic-embed-text` is pulled.
- Use Ollama `nomic-embed-text` as the default free local embedding provider, while keeping GLM as the remote provider option.
- Diagrams requested by the user should be written as PlantUML.
- Keep local monitoring optional through the Compose `monitoring` profile; it should not start during the normal project runtime unless explicitly requested.
- Pin DCGM exporter to a verified modern image on Docker Desktop/WSL GPU runtimes; the old `latest` tag can fail on missing PCI `local_cpulist`.
- Render deterministic PlantUML fallback diagrams natively in PDFKit for report PDFs; use SVG-to-PDF only as a clipped/aspect-fitted fallback for external SVGs.
- Keep the HTML presentation self-contained with local assets and inline SVG/JS/CSS; avoid CDN dependencies so it opens from the repository without network access.
- Use internet presentation references as inspiration only; do not copy third-party template assets, images, or proprietary layouts into the coursework deck.
- Keep project switching backed by Postgres project metadata through orchestrator-service, not browser-only local storage, so imported projects survive reloads and Docker runtime sessions.
- Keep import/indexing progress on the frontend backed by existing project status and job counters; do not add a new backend progress contract until the worker stores more granular file/chunk counters.
- Store action progress as backend snapshots: indexing progress lives in `jobs.payload.progress`, report progress lives in `reports.progress`, and the frontend should prefer backend snapshots when present.
- Keep current import live-progress limitations explicit: the synchronous import API cannot expose per-clone/per-extract polling before it returns a `projectId`; full live import progress needs an async import job slice.
- Keep API Gateway responsible for browser-facing CORS because the local frontend and API intentionally run on separate ports.
- Expand lexical retrieval conservatively for common project-question intents while embeddings are unavailable; avoid overly broad terms that swamp results with low-signal files.
- Filter local IDE metadata from retrieval evidence even when it exists in older database rows; prefer non-destructive filtering over automatic historical row deletion.
- Generate Ask Project prose only after retrieval evidence exists; if GLM answer generation fails or has no evidence, keep returning chunks instead of failing the query.
- Keep GLM answer secrets in local `.env` through `GLM_ANSWER_API_KEY`; tracked files may document variable names but must not contain real keys.
- Store query history as complete Postgres JSONB response payloads so reopening a history item does not call GLM again and preserves exact evidence shown at the time.
- Keep local search activity as frontend state while backend-backed project activity remains responsible for import, indexing, and report-generation state.
- Use Change Contracts as the default gate for meaningful project changes; keep them short and concrete so they bound scope without replacing detailed specs or implementation plans.
- Backfill historical Change Contracts from `PROJECT_CONTEXT.md`, specs, plans, and recorded verification snapshots instead of inventing or rerunning every historical command.

## Next Backend Slice

Recommended next step: choose between async import live-progress, hosted deployment prep, GLM-authored report prose, title-page placeholder cleanup in the coursework document, or the first collaboration/conflict workflow.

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

### 2026-06-19

- Reworked the coursework appendix: removed PlantUML source listings from the generated document and replaced them with focused backend implementation listings for safe zip extraction, line-aware chunking, hybrid retrieval, and report generation.
- Updated coursework list rendering so task lists use Word bullet markers and the bibliography uses Word decimal numbering matching the attached sample's source-list structure.
- Added an OpenXML-focused Vitest check for coursework document generation.
- Generated `docs/coursework/vibe-rag-coursework-updated.docx` because the main `vibe-rag-coursework.docx` file was locked during regeneration.
- Fixed Word image compatibility by converting all generated charts and PlantUML diagram embeds to PNG before packaging.
- Rewrote the bibliography entries to follow the attached sample's source-description style.
- Generated `docs/coursework/vibe-rag-coursework-fixed.docx` with PNG-only media and updated bibliography formatting.
### 2026-06-20

- Added shared embedding result types so providers are no longer tied to the GLM implementation.
- Added local Ollama embedding provider using the current `/api/embed` endpoint and default `nomic-embed-text` model.
- Added embedding provider factory and config fields for `EMBEDDING_PROVIDER`, `OLLAMA_BASE_URL`, `OLLAMA_EMBEDDING_MODEL`, and `OLLAMA_EMBEDDING_DIMENSIONS`.
- Switched indexer-service and retrieval-service vector/hybrid enablement from `glmApiKeyConfigured` to `embeddingProviderConfigured`.
- Updated `.env.example` so the default Docker demo path uses local Ollama without a GLM key.
- Added optional Docker Compose `local-ai` profile for running an `ollama` service with a persistent model volume.
- Updated README with Ollama pull/start commands, GLM override, lexical-only mode, and Compose profile instructions.

### 2026-06-21

- Added `docs/presentation/vibe-rag-hifi-presentation.html`, a hi-fi Russian HTML slide deck for the coursework.
- Included architecture, import/indexing, RAG, storage, report, deployment, screenshot, and evaluation slides with inline SVG diagrams and charts.
- Kept the presentation self-contained: no CDN scripts/styles, local screenshots only, keyboard navigation, print-friendly slide layout.
- Verified the presentation statically and ran `npm run build`; Browser/IAB could not open the direct `file://` URL because of its URL policy.
- Restyled the HTML presentation with an internet-adapted dark product-demo visual system based on pitch deck, SaaS deck, and tech infographic reference patterns.
- Added the `Design DNA` reference strip for large viewports, compact 1280x720 fit rules, a tighter architecture slide, and mobile overflow checks.
- Verified the redesigned presentation through Browser/IAB on local HTTP plus static dependency checks, `npm run build`, and `git diff --check`.

### 2026-06-26

- Added `ProjectRepository.listProjects()` and internal/public project-list routes for a durable project switcher.
- Added a searchable frontend project switcher with recent-project count, status badges, active row highlighting, reload, and automatic selected-project loading.
- Rebuilt the Docker runtime and verified the project-list endpoint, full test suite, build, Compose config, frontend HTTP 200, and demo smoke path.
- Fixed browser API access by adding API Gateway CORS headers and `OPTIONS` preflight handling for the port `3000` frontend to call port `4000`.
- Added a visible frontend import/indexing progress panel with import request state, status-derived percentages, job summaries, auto-refresh indicator, and polling until terminal project status.
- Verified `https://github.com/YouRB1T/Credit-Handler-Project.git` through direct API import and in-browser Git import; it indexed successfully with 92 files and completed quick/deep jobs.
- Added the Change Contract workflow, template, seed contract, and agent instruction updates so future meaningful changes start from an approved scope and end with recorded verification.
- Backfilled Change Contracts for major historical work completed before the workflow existed and indexed them in `docs/change-contracts/README.md`.
- Added a readable generated-report viewer for Markdown artifacts and removed the old tiny raw report preview.
- Fixed Ask Project for natural-language Russian entrypoint/route questions by expanding lexical search into source-code patterns.
- Fixed report JSONB persistence so evidence arrays no longer make completed report saves fail.
- Verified the test repository `project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8` in the browser: Ask Project returned 8 results and the report opened as structured sections.
- Added backend-backed progress tracking for indexing and report generation, including `ProgressSnapshot`, `reports.progress`, job payload progress, report polling in the frontend, and visible project/report track bars.
- Verified report creation in the browser: the report tracker moved from queued 8% with auto-refresh to completed 100% and rendered report sections.

### 2026-06-27

- Added GLM Coding API answer generation for Ask Project using `GLM_ANSWER_*` configuration and the OpenAI-compatible `/chat/completions` endpoint.
- Stored the user-provided GLM answer key only in local `.env`; tracked files document variable names but do not contain the secret.
- Wrapped retrieval-service query results with an evidence-first answer layer: generated answers appear when GLM succeeds, while evidence chunks still return on skipped/fallback states.
- Added a frontend GLM answer card with safe Markdown rendering, citations, compact heading styles, and long-path wrapping so the page avoids horizontal overflow.
- Verified the indexed `Credit-Handler-Project` in the browser: Russian entrypoint/routes question generated a GLM answer, showed 8 evidence chunks, kept 92 indexed files visible, and had no console errors.
- Added persisted query history for Ask Project, project display-name rename support, backend project activity summaries, and the frontend three-stage `Импорт / Индексация / Поиск` activity strip.
- Verified the live Docker UI after rebuild: project rename persisted visually, search status moved from `ищем ответ` to `ответ найден`, a GLM answer rendered, and the saved question appeared in history.
- Added root `.gitignore` scanning for new imports and retrieval-time filtering for local IDE metadata.
- Expanded Ask Project retrieval for broad Russian overview/data-model questions and replaced raw no-evidence skipped text with a Russian state.
- Switched deterministic report artifacts to Russian markdown and added visible report storage metadata in the frontend.
- Verified the live Docker API with broad Russian questions and generated Russian report `report_804b7a2d-22a1-45a5-9493-2f6352d4a459`.
- Enabled GPU access for the Compose `local-ai` Ollama service and verified `nomic-embed-text` on CUDA with an NVIDIA GeForce RTX 5070.
- Recreated Ollama, embedding, indexer, and retrieval services after switching the runtime to Docker-internal Ollama embeddings.
- Verified a fresh `Credit-Handler-Project` import through the full pipeline: 85 files, 133 chunks, 133 Qdrant vector points, hybrid RAG query, generated GLM answer, and completed report artifacts.
- Approved the project document PDF package design: seven customer-plus-developer PDFs, no separate code-map document, rendered PlantUML diagrams embedded in reports, short evidence snippets only, and browser-openable document links.
- Added the implementation plan for the project document PDF package, covering report metadata, storage-backed PDFs, PlantUML rendering, API streaming routes, frontend document cards, and verification.
- Added `docs/presentation/vibe-rag-coursework-defense.pptx`, a 16-slide PowerPoint defense presentation matching the attached academic sample structure while using the current coursework project content.
- Added `scripts/generate-coursework-presentation.mjs` so the PPTX can be regenerated from repository assets.
- Verified the generated PPTX through OpenXML package inspection: 16 slides, 2 embedded PNG screenshots, readable Russian slide text, and no XML parse errors.
- Ran targeted diff/whitespace checks for the presentation generator, contract, contract index, and project context; no whitespace errors were found.
- Added slide-ready SVG and PNG diagrams for data stores, source-code indexing/chunking, hybrid search/answer generation, and automatic report generation.
- Implemented the seven-document PDF report package: `overview`, `functional-flow`, `architecture`, `data-models`, `api-integrations`, `deployment-operations`, and `risks-unknowns`.
- Added report document storage, PDF rendering, PlantUML SVG fallback rendering, document metadata persistence, API Gateway PDF streaming routes, and frontend document cards.
- Verified `Credit-Handler-Project` runtime report `report_ee0bd889-aebc-4eeb-8a66-7605d9648e7e`: all seven PDFs completed and `architecture.pdf` downloaded through the browser-facing API.
- Verified language-neutral runtime behavior with JavaScript/JSON/Markdown project `project_86ddc16e-50d2-48fa-86fc-f147079c11db`: report `report_e77de999-7327-48f4-8b13-dcf434298463` completed all seven PDFs.
- Remediated npm dependency audit findings: `undici` is now `6.27.0`, Vitest tooling moved to `vitest@4.1.9` / `vite@8.1.0` / `esbuild@0.28.1`, and `npm audit` reports zero vulnerabilities.
- Added a local 30-second timeout for the heavy coursework `.docx` generator test after confirming it takes about 10 seconds and was the only failure under Vitest 4.
- Rebuilt and restarted Node service containers and the frontend image after dependency remediation; API Gateway health returned `ok` and the retrieval-service container reported `undici 6.27.0`.
- Fixed the runtime smoke defects found on `pallets/markupsafe`: Qdrant collection creation now tolerates an existing matching `vibe_chunks` collection while rejecting dimension mismatches.
- Added `persistHistory: false` for report-service internal RAG evidence queries so generated reports no longer pollute Ask Project history.
- Made seven-document PDF report progress monotonic and persisted completed document metadata incrementally while reports are still running.
- Verified fresh runtime project `project_86ffc496-7ecb-4351-9d2d-d2c166bdcd29`: 41 files, 53 chunks, 53 Qdrant points, hybrid/vector-backed Russian Ask Project answer, and report `report_e99feaee-0b88-4496-8ed9-f942eb0b906e` with seven completed PDFs.
- Added optional local monitoring profile with Prometheus, Grafana, cAdvisor, node-exporter, and DCGM exporter; Grafana dashboard provisioning lives under `monitoring/grafana`.
- Verified monitoring runtime: Prometheus ready, Grafana health `database: ok`, all Prometheus targets `up`, and GPU metrics available for NVIDIA GeForce RTX 5070 through DCGM exporter.
- Fixed invisible/oversized PDF diagrams by rendering deterministic PlantUML fallback SVG labels as native PDFKit diagram blocks and clipping/aspect-fitting external SVG fallback rendering.
- Verified fresh runtime report `report_32900d1e-81f7-499f-9960-ed7a2e15d925`; downloaded `architecture.pdf` through the API and rendered page 1 to PNG, confirming the diagram is fully visible above the Russian body text.
