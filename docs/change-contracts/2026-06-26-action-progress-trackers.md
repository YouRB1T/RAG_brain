# Change Contract: Action Progress Trackers

Date: 2026-06-26
Status: Completed
Owner: Codex + user

## Goal

Add clear backend-backed progress/track bars so the user can understand how far import/indexing and report generation have advanced, and what stage is currently running.

## Scope

- Frontend progress view-model code for import/indexing and report generation.
- Backend progress state persisted in existing Postgres-backed job/report state where possible.
- API response shaping so the frontend receives progress details from the backend, not only local UI guesses.
- Frontend report action state, polling, and visible progress controls in `frontend/src/main.ts`.
- Frontend styles in `frontend/src/styles.css`.
- Focused backend and frontend tests for progress calculations, API response shape, and report action states.
- Documentation updates in `PROJECT_CONTEXT.md` and this contract after implementation.

## Non-Goals

- Do not add a separate progress microservice in this slice.
- Do not change Redis/BullMQ job execution semantics.
- Do not redesign the whole application layout.
- Do not add a new frontend framework or chart/progress dependency.

## Expected Behavior

- Importing a Git/zip project shows a stable horizontal progress tracker with percent, current phase, and remaining/next-step text derived from backend project/job state.
- Indexing progress uses backend project status, job counters, and persisted progress metadata exposed by the status API.
- Creating a report shows a separate report progress tracker immediately after clicking "Create".
- Report progress advances through queued, running, section-generation, completed, and failed states using report-service status/progress data exposed through the report API.
- Buttons should not appear silent: active actions show clear in-progress labels and terminal success/error states.

## Verification Plan

- Add RED tests for backend project status progress and report status progress response shape.
- Add RED frontend tests for import/indexing progress labels and report progress state mapping.
- Run focused progress tests after implementation.
- Run `npm run build`.
- Run `npm run frontend:build`.
- Rebuild/restart the frontend and report-related services through Docker Compose.
- Verify in the browser at `http://localhost:3000/` that import/indexing and report creation show visible trackers.
- Run `git diff --check`.

## Risks

- Backend progress must stay compatible with existing projects/reports that do not yet have detailed progress metadata.
- Existing report API returns only the latest report, so polling must handle queued/running/completed/failed states through the current endpoint unless a small compatible field is added.
- Existing dirty worktree contains earlier unrelated changes; this contract must not revert them.

## Approval

Approved by user: yes, updated direction in chat with "Так давай чтобы было отслеживание через бек"
Approved at: 2026-06-26

## Actual Changes

- Added shared backend progress snapshots in `src/shared/progress.ts`.
- Extended project status responses with `progress` derived from backend job state. Existing jobs without detailed metadata fall back to backend-generated status progress.
- Persisted indexing progress in `jobs.payload.progress`: indexing plans seed queued/waiting progress, indexer repository updates running/completed/failed states, and deep indexing updates completed/total file counts while processing files.
- Added migration `004_report_progress` so reports persist a JSONB `progress` snapshot.
- Extended report repository, service app, API client types, report worker, and report generator so report creation and polling expose backend progress from queued through evidence collection, section building, completed, and failed states.
- Added frontend `report-progress` view model and updated `indexing-progress` to prefer backend `progress` snapshots over local percentage guesses.
- Added report polling in `frontend/src/main.ts`, a compact report progress tracker, disabled "Create" while report generation is active, and progress styling in `frontend/src/styles.css`.
- Rebuilt the Docker services touched by the progress contract and verified live API/browser behavior.

## Verification Results

- RED: `npm test -- project-repository report-repository report-service report-worker report-generator indexing-progress report-progress` failed because backend `progress`, report progress persistence, worker progress updates, and `frontend/src/report-progress.ts` did not exist yet.
- GREEN: `npm test -- project-repository report-repository report-service report-worker report-generator indexing-progress report-progress deep-indexer indexer-repository api-gateway orchestrator-service` passed: 14 files, 49 tests.
- GREEN: `npm run build` passed.
- GREEN: `npm run frontend:build` passed.
- GREEN: `docker compose config` passed.
- GREEN: `docker compose up -d --build migrate api-gateway orchestrator-service indexer-service report-service import-service frontend` completed successfully and applied the migration.
- Runtime API check: `GET /api/projects/project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8/status` returned `progress.source=backend`, `stage=completed`, `percent=100`.
- Runtime report check: `POST /api/projects/project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8/report` returned queued progress at 8%; polling `GET /report` observed `collecting-evidence` at 20% and then `completed` at 100%.
- Browser check at `http://localhost:3000/`: the project progress tracker showed backend completion, clicking "Create" showed report `queued` at 8% with auto-refresh and disabled the create button, then advanced to `Отчет готов` at 100% and rendered report sections.
- GREEN: full `npm test` passed: 42 files, 111 tests.
- GREEN: `GET http://localhost:3000/` returned 200 OK.
- GREEN: `git diff --check` passed with only LF/CRLF conversion warnings from the existing Windows working tree.

## Deviations

- Full live import progress before `projectId` is returned is still not possible with the current synchronous import API. This slice tracks import/indexing from backend project/job state after the import API returns a project id. Fully live clone/extract progress would require a separate async import job/queue contract.
