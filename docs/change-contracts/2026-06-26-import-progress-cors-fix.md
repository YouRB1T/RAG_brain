# Change Contract: Import Progress And Browser CORS Fix

Date: 2026-06-26
Status: Backfilled
Owner: Codex + user

## Goal

Make Git import visibly progress in the browser and fix browser access from the frontend to the API Gateway.

## Scope

- Frontend import/indexing progress view model.
- Frontend progress panel, polling, and active import state.
- API Gateway CORS headers and `OPTIONS` preflight handling.
- Focused frontend and API Gateway tests.
- Browser/IAB verification against `YouRB1T/Credit-Handler-Project`.

## Non-Goals

- No new backend progress contract.
- No granular per-file/chunk worker counters.
- No project deletion or management changes.

## Expected Behavior

After clicking import, the UI shows import progress immediately, avoids stale previous project metadata, polls status until terminal state, and the browser can call the API on port `4000` from the frontend on port `3000`.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during import progress and browser CORS fix".
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- Percentages are status-derived until workers expose more granular progress counters.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Added `frontend/src/indexing-progress.ts` and tests.
- Added progress panel and status polling to `frontend/src/main.ts`.
- Added progress styles.
- Added API Gateway CORS/preflight handling and tests.
- Verified the test repository through direct API and in-browser Git import.

## Verification Results

- Historical context records RED/GREEN tests, Browser/IAB checks, full tests, build, frontend build, Compose config, Docker rebuild, CORS check, frontend HTTP 200, demo smoke, and diff check passing.

## Deviations

None.
