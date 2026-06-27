# Change Contract: RAG Ignore Rules And Russian Reports

Date: 2026-06-27
Status: Approved
Owner: Codex + user

## Goal

Make indexing respect project ignore rules, improve Ask Project evidence retrieval for broad Russian questions, and make generated reports easier to locate and read in Russian.

## Scope

- Indexer project scanner ignore handling.
- Retrieval lexical/fallback behavior for broad project and data-model questions.
- Ask Project skipped-answer presentation when no evidence exists.
- Report generator markdown text.
- Frontend report metadata/location display.
- Focused tests, project context, and this contract.

## Non-Goals

- No full Git ignore engine for nested `.gitignore` files.
- No deletion of already-indexed historical files from existing projects.
- No new object-storage export path for reports.
- No replacement of the current deterministic report generator with GLM report prose.

## Expected Behavior

- New imports do not add files ignored by root `.gitignore` patterns, plus common local IDE folders, to the indexing database.
- Russian questions such as "Что этот проект из себя представляет?" and "Какие есть модели данных?" retrieve useful project evidence when files exist.
- Ask Project no longer exposes the raw English `skipped / No retrieved evidence...` state as the main user-facing answer.
- Generated report artifacts use Russian section titles and explanatory text.
- The report view shows where the report was saved, including the report id and Postgres artifact location.

## Verification Plan

- Run focused RED/GREEN tests for scanner ignore rules, retrieval fallback, GLM answer prompt, query-answer UI, report generator, and report viewer.
- Run `npm run build`.
- Run `npm run frontend:build`.
- Rebuild the Docker services touched by the change.
- Verify the live API/UI with a Russian Ask Project question and report generation.

## Risks

- Simplified `.gitignore` support may not cover every advanced Git pattern.
- Broader retrieval fallback can return extra evidence for very vague questions.
- Existing already-indexed projects may still show old ignored files until they are reimported or reindexed.

## Approval

Approved by user: yes
Approved at: 2026-06-27, direct request "давай".

## Actual Changes

- Added root `.gitignore` parsing to `FileSystemProjectScanner` for new imports, including common directory/path/glob patterns and basic negation behavior.
- Added hard scanner skips for `.idea`, `.vscode`, and `.gitignore`.
- Expanded lexical retrieval for overview/data-model questions and added a high-signal fallback evidence query for broad Russian questions.
- Filtered `.idea`, `.vscode`, and `.git` paths from retrieval results so old indexed IDE metadata no longer appears in Ask Project evidence.
- Replaced raw no-evidence GLM skipped text with a Russian user-facing message in backend and frontend.
- Updated the GLM Coding answer prompt to prefer Russian for Russian questions.
- Changed report generation queries and markdown sections to Russian.
- Added a frontend report location block showing `reportId` and `Postgres: reports.artifacts`.
- Added focused tests for ignore handling, retrieval fallback, no-evidence rendering, Russian report generation, and report location rendering.
- Increased scanner test timeouts to 10 seconds because Windows full-suite IO contention made the existing 5 second timeout flaky.

## Verification Results

- RED focused test run failed as expected before implementation:
  `npx vitest run src/services/indexer-service/project-scanner.test.ts src/shared/database/retrieval-repository.test.ts src/services/retrieval-service/answering-retriever.test.ts src/services/retrieval-service/glm-coding-answer-provider.test.ts src/services/report-service/report-generator.test.ts frontend/src/query-answer.test.ts frontend/src/report-viewer.test.ts`.
- GREEN focused test run passed: 7 files, 25 tests.
- `npx vitest run src/shared/database/retrieval-repository.test.ts`: passed, 9 tests.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `npm test`: passed after scanner IO timeout adjustment, 46 files, 134 tests.
- `docker compose up -d --build api-gateway indexer-service retrieval-service report-service frontend`: passed.
- `docker compose up -d --build retrieval-service`: passed after adding retrieval IDE-path filtering.
- API live query on `project_0dda995f-e48e-4f8b-adbf-70528273758c` for `Что этот проект из себя представляет?`: answer status `generated`, 8 results, evidence paths `README.md` and Java source files.
- API live query for `Какие есть модели данных?`: answer status `generated`, 4 results, evidence paths `pom.xml`, `src/main/java/Frame.java`, `src/main/java/Logic.java`, and `src/main/java/Main.java`.
- API live report generation completed as `report_804b7a2d-22a1-45a5-9493-2f6352d4a459`; artifacts start with `# Обзор проекта` and `# Архитектура`, progress reached 100, evidence count was 4.
- Runtime checks passed: `GET http://localhost:4000/api/health` returned `ok`; `GET http://localhost:3000/` returned HTTP 200; `docker compose ps` showed app services running.
- A transient Playwright DOM smoke was attempted, but `npm exec --package=playwright` did not make the module resolvable for `node -e` on this Windows shell. UI location rendering is covered by `frontend/src/report-viewer.test.ts` and the production frontend build.

## Deviations

- Added retrieval-time IDE metadata filtering beyond the original scanner-only ignore scope so existing already-indexed projects stop using `.idea` evidence immediately.
- Did not delete historical `.idea` rows already stored in Postgres; they can still appear in the file list until the project is reimported or reindexed, but Ask Project evidence now excludes them.
