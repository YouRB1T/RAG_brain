# Change Contract: Smoke Defect Remediation

Date: 2026-06-27
Status: Approved
Owner: Codex + user

## Goal

Fix the defects found during the `pallets/markupsafe` runtime smoke test, starting from the issues that break indexing and RAG correctness.

## Scope

- Make Qdrant collection creation idempotent so existing `vibe_chunks` does not fail deep indexing with `409`.
- Keep project status and vector indexing consistent for newly imported projects.
- Prevent report-service internal evidence queries from polluting user-facing Ask Project history.
- Make report progress monotonic while a multi-document report is generated.
- Persist generated PDF document metadata incrementally so completed documents can appear before the whole report finishes.

## Non-Goals

- No broad redesign of retrieval ranking in this slice beyond what is needed to restore vector indexing and honest behavior.
- No change to the selected Qdrant/Postgres/Redis architecture.
- No rewrite of the report document set.
- No attempt to fix PowerShell Unicode behavior unless the same issue reproduces through the browser or API JSON.

## Expected Behavior

- Re-importing or importing a new project when the Qdrant collection already exists should not fail deep indexing.
- New indexed projects should receive project-scoped Qdrant vector points when embeddings are configured.
- User query history should contain user Ask Project questions, not report generator retrieval probes.
- Report progress percentages should not move backwards.
- Report document metadata should reflect completed PDFs as they are produced.

## Verification Plan

- Add RED tests for Qdrant `409` collection conflict handling.
- Add RED tests for suppressed query-history persistence on internal report retrieval calls.
- Add RED tests for monotonic report progress and incremental document metadata saving.
- Run focused tests for changed backend modules.
- Run `npm run build`.
- Rebuild/restart touched Docker services.
- Import a fresh non-Java project and verify status, chunks, vector points, RAG, report documents, and query history.

## Risks

- Qdrant collection checks must not hide true dimension mismatches.
- Suppressing report query history must not suppress user Ask Project history.
- Incremental document persistence must not corrupt final completed report metadata.

## Approval

Approved by user: yes
Approved at: 2026-06-27, user said "Давай исправлять" after reviewing the prioritized smoke defects.

## Actual Changes

- Added idempotent Qdrant collection setup: `409` is accepted only when the existing collection vector size matches the requested embedding dimensions.
- Added dimension mismatch protection for existing Qdrant collections.
- Added `persistHistory` support to the API Gateway retrieval client and retrieval-service query endpoint.
- Marked report-service internal evidence retrieval calls with `persistHistory: false`.
- Made report-generation progress monotonic across the seven PDF documents.
- Added incremental report document metadata persistence through the report generator, worker, and repository.

## Verification Results

- RED Qdrant tests failed on the old `409` behavior, then passed after the fix.
- RED query-history tests failed on missing `persistHistory` propagation and report internal history writes, then passed after the fix.
- RED report progress/document tests failed on backward progress, missing `updateDocuments`, and missing worker callback propagation, then passed after the fix.
- `npm test -- src/shared/vector/qdrant-vector-store.test.ts src/services/retrieval-service/app.test.ts src/services/api-gateway/retrieval-client.test.ts src/services/report-service/report-generator.test.ts src/services/report-service/report-worker.test.ts src/services/report-service/report-repository.test.ts` passed: 6 files, 19 tests.
- `npm run build` passed.
- `npm test` passed: 51 files, 155 tests.
- `docker compose up -d --build api-gateway retrieval-service report-service indexer-service` rebuilt and restarted the touched services.
- Runtime import verified with `https://github.com/pallets/markupsafe.git`: project `project_86ffc496-7ecb-4351-9d2d-d2c166bdcd29` reached `ready` with 2 completed jobs.
- Runtime storage counts verified: Postgres `files=41`, `chunks=53`; Qdrant project-scoped point count `53`.
- Runtime Ask Project verified: Russian overview question returned `mode=hybrid`, 6 results, GLM answer `generated`, source `vector`, and user history count `0 -> 1`.
- Runtime report verified: report `report_e99feaee-0b88-4496-8ed9-f942eb0b906e` completed 7 PDF documents; report-internal retrieval kept history count `1 -> 1`.
- Runtime PDF streaming verified through API Gateway: `overview.pdf` downloaded as a 24781-byte file with `%PDF` prefix.

## Deviations

- No scope deviations.
- The report creation smoke request required an explicit JSON content type/body (`{}`) when called from PowerShell; the existing browser flow already sends JSON.
