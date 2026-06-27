# Change Contract: Russian Report Content Quality

Date: 2026-06-27
Status: Approved
Owner: Codex + user

## Goal

Fix generated PDF document content so reports are useful Russian-language documentation instead of raw evidence dumps.

## Scope

- Report-service document content builder.
- Report-service evidence selection/ranking for report documents.
- Report PDF rendering only if section shape changes require it.
- Focused tests for Russian headings, customer-readable summaries, and high-signal evidence priority.
- PDF diagram rendering and visibility checks.
- Runtime smoke generation for a known project after implementation.

## Non-Goals

- No change to the seven-document PDF set.
- No change to Qdrant/Postgres/Redis architecture.
- No frontend redesign in this slice.
- No full GLM-authored long-form report generation unless needed after deterministic content quality is fixed.
- No full source-code dump in PDFs.

## Expected Behavior

- All generated document headings and fallback text are in Russian.
- `overview.pdf` starts with a meaningful Russian project summary, not `What this document covers`.
- Overview evidence prioritizes README/docs/package metadata/main source files over `.github/ISSUE_TEMPLATE` and CI workflow files.
- Evidence snippets remain short and are grouped as supporting facts, not the main body of the document.
- Low-signal files such as issue templates, PR templates, lock workflows, and generic CI jobs are deprioritized for overview/functional/data/API documents.
- Deployment/operations may still use Docker, CI, workflow, and environment evidence where relevant.
- Documents that include diagrams render them as visible framed graphics inside the PDF body.

## Verification Plan

- Add RED tests showing current overview content is English/raw and can prioritize low-signal GitHub templates.
- Add tests for Russian document headings and Russian no-evidence/diagram fallback text.
- Add tests for evidence ordering/filtering so README/package/source evidence outranks issue templates and generic workflows for `overview`.
- Add tests that PDF rendering includes visible diagram graphics when `diagramSvgs` are present.
- Run focused report-service tests.
- Run `npm run build`.
- Rebuild report-service/API stack if runtime verification is needed.
- Generate a fresh report for the current `pallets/markupsafe` project or a new import and inspect `overview.pdf` text/evidence.

## Risks

- If deterministic summaries are too generic, reports may still feel shallow.
- If evidence filtering is too aggressive, small repositories might lose useful context.
- GLM-authored prose may be a later enhancement, but deterministic Russian structure should be fixed first.

## Approval

Approved by user: yes
Approved at: 2026-06-27, user said "Да" and added that inserted diagrams must be visible.

## Actual Changes

- Localized report document content in `document-content-builder`: Russian titles, section headings, fallback text, recommendations, and source labels.
- Replaced raw evidence-dump summaries with filtered Russian narrative built from high-signal evidence when GLM output is not trustworthy enough.
- Added quality gates for GLM answer text: product documents reject answers anchored to `.github` admin/workflow files, raw old report templates, no-evidence text, or weak insufficient-evidence phrasing when stronger code/docs evidence exists.
- Added product-document evidence ranking/filtering so README/docs/package metadata/source/model/API files outrank admin files; `.github` templates/workflows and neutral packaging files are excluded from product documents.
- Kept deployment/operations and risks documents able to use operational/admin evidence where it is relevant.
- Added structured snippet paraphrasing for RST/doc/code snippets so the main narrative names APIs/types/functions instead of dumping directives or whole code blocks.
- Added cleanup for generated answer Markdown markers before PDF rendering: markdown headings, bold markers, inline-code backticks, and markdown links.
- Report generator now captures generated GLM answer text from retrieval responses, passes it into document content generation, and keeps internal report evidence queries out of user Ask Project history with `persistHistory: false`.
- PDF renderer embeds diagrams as visible framed SVG blocks and advances document layout after each diagram so text does not overlap the graphic.
- Added focused tests covering Russian content, evidence filtering, weak generated-answer rejection, product-flow admin-file rejection, structured-doc paraphrasing, Markdown cleanup, GLM answer propagation, and visible PDF diagram rendering.
- Added this contract to `docs/change-contracts/README.md`.

## Verification Results

- RED: `npm test -- src/services/report-service/document-content-builder.test.ts` failed for weak `.github`-anchored generated text before the quality gate was implemented.
- RED: `npm test -- src/services/report-service/document-content-builder.test.ts` failed for product-flow admin-file leakage before product-document filtering was tightened.
- RED: `npm test -- src/services/report-service/document-content-builder.test.ts` failed for raw RST directive dumps before snippet paraphrasing was added.
- RED: `npm test -- src/services/report-service/document-content-builder.test.ts` failed for raw Markdown markers before answer cleanup was added.
- GREEN focused: `npm test -- src/services/report-service/document-content-builder.test.ts` passed, 8 tests.
- GREEN related: `npm test -- src/services/report-service/evidence-snippets.test.ts src/services/report-service/document-content-builder.test.ts src/services/report-service/report-pdf-renderer.test.ts src/services/report-service/plantuml-renderer.test.ts src/services/report-service/report-generator.test.ts src/services/report-service/report-worker.test.ts src/services/report-service/report-repository.test.ts src/services/report-service/app.test.ts src/services/api-gateway/report-client.test.ts src/services/api-gateway/app.test.ts frontend/src/report-viewer.test.ts` passed, 11 files, 48 tests.
- Full `npm test` passed, 51 files, 162 tests.
- `npm run build` passed.
- `docker compose up -d --build report-service` passed; migration exited successfully and report-service restarted.
- Runtime report `report_b387eb05-c54f-4654-a9d3-2438b58ae099` for `project_86ffc496-7ecb-4351-9d2d-d2c166bdcd29` completed with 7 completed PDFs.
- Runtime PDF API downloads passed for all seven generated PDF files.
- Runtime PDF extraction checks passed: overview contains Russian narrative and no product `.github` admin evidence; functional-flow reports insufficient relevant evidence instead of using GitHub templates; data-models opening text has no raw Markdown heading/bold/code markers; architecture has no product `.github` admin evidence; architecture PDF contains the diagram frame drawing operators.
- `git diff --check` passed for the touched files, with only existing LF/CRLF conversion warnings from the Windows working tree.

## Deviations

- The report API `evidence` array still records raw retrieval evidence, including `.github` hits, for auditability. The user-facing PDF content filters/ranks that evidence before rendering.
- Poppler/ImageMagick visual rendering tools were not available locally, so diagram verification used PDF text extraction plus raw PDF drawing-operator checks after the renderer's own SVG embedding tests.
