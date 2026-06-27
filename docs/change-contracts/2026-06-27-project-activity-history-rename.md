# Change Contract: Project Activity, Query History, Rename

Date: 2026-06-27
Status: Approved
Approved by: User direct request in current thread

## Goal

Make project work visible and manageable from the UI:

- Store and show per-project question history in "Question about project".
- Show active project activity in the project list, including import, indexing, report generation, and local search.
- Allow renaming a project and persist the name.
- Replace the old four-step strip with three live stages: Import, Indexing, Search.

## Scope

- Database migration for project display names and query history.
- Project repository, orchestrator-service, and API gateway routes for rename and richer project summaries.
- Retrieval repository/service/client routes for query history.
- Frontend state, project list rendering, rename control, query history UI, and three-stage activity strip.
- Focused tests for persistence, routes, and frontend activity helpers.

## Non-goals

- User accounts, permissions, or shared history across users.
- Editing or deleting query-history records.
- Reworking the import/index/report job architecture.

## Expected Observable Behavior

- After asking a project question, the question appears in a history list and can be opened again without rerunning the query.
- Project rows show a human-readable activity label when import/index/report/search is active.
- The selected project can be renamed; the new name is shown in the project list and header after reload.
- The main activity strip shows only Import, Indexing, and Search with their current statuses.

## Verification Plan

- `npm test -- --runInBand` or focused Vitest commands for changed modules.
- `npm run build`
- `npm run frontend:build`
- Browser smoke check on `http://localhost:3000/` if the local stack is running.

## Actual Changes

- Added migration `005_project_names_query_history` for `projects.display_name` and `query_history`.
- Extended project summaries with `displayName` and `activity`.
- Added project rename through ProjectRepository, orchestrator-service, API gateway client/routes, and frontend.
- Added query-history persistence in retrieval repository/service and public API gateway route.
- Added frontend `project-activity` helper, query-history UI, saved-answer reopening, local search status, and the three-card `Импорт / Индексация / Поиск` strip.
- Updated project rows to show display names and active local/backend activity labels.

## Verification Results

- RED focused tests initially failed for missing migration, methods, routes, clients, and frontend helper.
- `npx vitest run src/shared/database/migrations.test.ts src/shared/database/project-repository.test.ts src/shared/database/retrieval-repository.test.ts src/services/orchestrator-service/app.test.ts src/services/retrieval-service/app.test.ts src/services/api-gateway/app.test.ts src/services/api-gateway/orchestrator-client.test.ts src/services/api-gateway/retrieval-client.test.ts frontend/src/project-activity.test.ts`: passed, 9 files, 43 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `npm test`: passed, 46 files, 128 tests.
- `docker compose up -d --build migrate api-gateway orchestrator-service import-service indexer-service embedding-service retrieval-service report-service frontend`: passed.
- Runtime API: `GET http://localhost:4000/api/health` returned ok; `GET /api/projects` returned `displayName` and `activity`.
- Browser smoke at `http://localhost:3000/`: renamed `project_1dcb3ad0-2815-4b31-9ab5-aa2b654d2083` to `Credit Handler Project`; Ask Project status moved from `ищем ответ` to `ответ найден`; GLM answer and one query-history item rendered; no console warnings/errors.

## Scope Deviations

- None.
