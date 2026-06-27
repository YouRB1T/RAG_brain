# Change Contract: MVP Completion

Date: 2026-05-31
Status: Backfilled
Owner: Codex + user

## Goal

Complete the local MVP path from import to indexing, retrieval, report generation, frontend usage, and Docker smoke verification.

## Scope

- Zip import and safe extraction.
- Quick/deep indexing workers.
- Line-aware chunking.
- Lexical retrieval and hybrid retrieval fallback.
- Embedding-service and Qdrant vector storage.
- Report-service, report queue, and report artifacts.
- Vite frontend dashboard and Docker Compose frontend service.
- Large-project hardening.
- Demo smoke script and runtime documentation.

## Non-Goals

- No hosted production deployment.
- No collaboration workflow.
- No VS Code extension.
- No GLM-authored report prose beyond deterministic MVP reports.

## Expected Behavior

The Docker Compose stack can import a demo project, index it, answer lexical queries, generate a report, and serve the frontend on port `3000`.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during MVP completion smoke" and `docs/superpowers/plans/2026-05-31-mvp-completion.md`.
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- This is a broad retroactive contract because the MVP completion slice contained many related service changes.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Completed import, indexing, retrieval, report, frontend, and Docker demo smoke paths.
- Added large-project scanner hardening, priority ordering, and chunk size controls.
- Added runtime smoke and documentation updates.

## Verification Results

- Historical context records `npm test`, `npm run build`, `npm run frontend:build`, `docker compose config`, Docker runtime smoke, and `npm run demo:smoke` passing during the MVP slice.

## Deviations

None.
