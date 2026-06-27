# Change Contract: Project Document PDF Package

Date: 2026-06-27
Status: Approved
Owner: Codex + user

## Goal

Replace the single inline markdown report experience with a generated package of seven PDF documents, each available as a link on the website and opened in a separate browser tab.

## Scope

- Report document model and metadata.
- Report-service generation flow for seven PDF files.
- Evidence selection and snippet sizing for customer-friendly documents.
- Rendered PlantUML diagram embedding for relevant documents.
- Local storage paths under `STORAGE_ROOT`.
- API Gateway routes for document metadata and PDF streaming.
- Frontend "Project documents" link/cards section.
- Language-neutral report retrieval hints and verification against non-Java project shapes.
- Tests, runtime smoke checks, `PROJECT_CONTEXT.md`, and this contract update after implementation.

## Non-Goals

- No separate code-map document.
- No full class/file dumps in PDFs.
- No Java-only report implementation.
- No browser-side PDF rendering.
- No hosted S3-compatible storage migration in this slice.
- No auth/permission model for document links beyond existing local API behavior.

## Expected Behavior

- Completed report generation produces seven PDFs:
  - `overview.pdf`
  - `functional-flow.pdf`
  - `architecture.pdf`
  - `data-models.pdf`
  - `api-integrations.pdf`
  - `deployment-operations.pdf`
  - `risks-unknowns.pdf`
- The frontend shows seven document links/cards.
- Clicking a document opens the PDF through the browser in a separate tab.
- Architecture and functional-flow PDFs include rendered PlantUML diagrams where available.
- Code appears only as short evidence snippets with file paths and line ranges.
- The report generator uses language-neutral evidence patterns and works for Java, TypeScript/JavaScript, Python, Go, Rust, PHP, C#, C/C++, Kotlin, Ruby, Swift, SQL, YAML, and mixed repositories.

## Verification Plan

- Add RED tests for document metadata, PDF file link exposure, and PDF streaming routes.
- Add RED tests for bounded evidence snippets so whole files/classes are not embedded.
- Add RED tests for language-neutral document generation using non-Java evidence.
- Add tests for PlantUML render fallback behavior.
- Run focused backend/frontend tests.
- Run `npm run build`.
- Run `npm run frontend:build`.
- Run `docker compose --profile local-ai config --quiet`.
- Rebuild/restart touched Docker services.
- Generate documents for `Credit-Handler-Project` and verify seven PDF links exist and open.
- Import or use a small non-Java project fixture and verify document generation does not depend on Java-only signals.

## Risks

- PDF generation needs Cyrillic-capable fonts because report text is Russian.
- PlantUML rendering may require Java/Graphviz or an alternative renderer; failure must degrade gracefully.
- Large evidence chunks could make PDFs noisy unless snippet limits are enforced.
- Report progress and UI states must remain clear while multiple documents are being generated.

## Approval

Approved by user: yes
Approved at: 2026-06-27, user approved seven documents and clarified customer-plus-developer audience with rendered PlantUML diagrams.

## Actual Changes

- Added implementation plan `docs/superpowers/plans/2026-06-27-project-document-pdf-package.md`.
- Updated `PROJECT_CONTEXT.md` so the approved plan is part of the live project context.
- Added canonical seven-document metadata, pending/completed/failed document normalization, and `reports.documents` JSONB persistence.
- Added bounded evidence snippet building and language-neutral document retrieval/content plans.
- Added storage-backed PDF generation with PDFKit, Cyrillic-capable font configuration, SVG diagram embedding, optional PlantUML CLI rendering, and deterministic SVG fallback.
- Reworked report generation so one report job creates seven PDFs under `STORAGE_ROOT/reports/<projectId>/<reportId>/`.
- Added report-service and API Gateway PDF streaming routes for `/api/projects/:projectId/reports/:reportId/documents/:fileName`.
- Updated frontend report viewing so completed reports show seven browser-openable PDF cards with storage location details instead of only inline markdown sections.
- Added Docker runtime font packages and optional `.env.example` settings for PDF fonts and PlantUML command.

## Verification Results

- `rg -n "TBD|TODO|implement later|fill in|appropriate|placeholder|Similar to|<project id|None\." docs\superpowers\plans\2026-06-27-project-document-pdf-package.md`: passed with no matches.
- Spec coverage scan over plan, spec, and contract: passed; the seven PDFs, storage route, PlantUML, short evidence, and language-neutral requirements are represented in the plan.
- `npm test -- src/services/report-service/report-repository.test.ts src/services/report-service/evidence-snippets.test.ts src/services/report-service/document-content-builder.test.ts src/services/report-service/report-document-storage.test.ts src/services/report-service/plantuml-renderer.test.ts src/services/report-service/report-pdf-renderer.test.ts src/services/report-service/report-generator.test.ts src/services/report-service/report-worker.test.ts src/services/report-service/app.test.ts src/services/api-gateway/report-client.test.ts src/services/api-gateway/app.test.ts frontend/src/report-viewer.test.ts`: passed, 12 files and 41 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `docker compose --profile local-ai config --quiet`: passed.
- `docker compose up -d --build migrate api-gateway report-service frontend`: passed; migration exited successfully and touched services started.
- Runtime smoke for `Credit-Handler-Project` (`project_73a8fc50-ee86-4241-9544-5d230269d35d`): report `report_ee0bd889-aebc-4eeb-8a66-7605d9648e7e` completed with seven completed PDF documents; `architecture.pdf` downloaded through API Gateway with 22,534 bytes.
- Browser UI check on `http://localhost:3000/?projectId=project_73a8fc50-ee86-4241-9544-5d230269d35d`: after opening the report, seven document cards rendered with `target="_blank"` API Gateway links.
- Non-Java runtime smoke for JavaScript/JSON/Markdown project `project_86ddc16e-50d2-48fa-86fc-f147079c11db`: report `report_e77de999-7327-48f4-8b13-dcf434298463` completed with seven completed PDF documents.
- Docker image builds reported `npm audit` findings from the dependency tree: 6 vulnerabilities (3 moderate, 2 high, 1 critical). They were recorded but not fixed in this scope.
- `git diff --check`: passed with no whitespace errors; Git emitted LF-to-CRLF working-copy warnings on Windows.

## Deviations

- No scope deviations.
