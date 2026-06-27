# Change Contract: Report Viewer And Query Button

Date: 2026-06-26
Status: Completed
Owner: Codex + user

## Goal

Make generated reports readable directly in the web UI and restore the "Find answer" query flow so the user can ask the indexed project questions from the browser.

## Scope

- Replace the small raw `<pre>` report preview with a readable in-page report viewer for generated markdown artifacts.
- Show report sections such as overview, architecture, entrypoints, data flow, important files, and unknowns when they are present.
- Keep markdown rendering local and dependency-free for this slice.
- Investigate the broken "Найти ответ" button through the frontend/API/retrieval path.
- Fix the root cause of query failure with a failing test first.
- Verify the behavior through automated tests, build, and browser/local HTTP checks.

## Non-Goals

- Do not add `.docx` or `.pdf` document rendering in this slice.
- Do not change report generation semantics in report-service unless the query bug proves it is required.
- Do not add a new frontend framework or heavy markdown dependency.
- Do not redesign the whole application layout.

## Expected Behavior

- Clicking "Открыть" for a generated report shows a structured readable report panel instead of a tiny raw preformatted block.
- Clicking "Найти ответ" sends the current question to the API for the selected project and renders returned evidence chunks or a clear error.
- The UI must not silently fail; loading/error states should be visible in the existing message area or panel.

## Verification Plan

- Reproduce the current "Найти ответ" failure and identify the failing layer.
- Add focused tests that fail before the fix.
- Run the focused tests after implementation.
- Run `npm run build`.
- Run `npm run frontend:build`.
- Check the page at `http://localhost:3000/` in the browser after rebuild/restart if needed.
- Run `git diff --check`.

## Risks

- The current query failure may be runtime data/state, not only frontend code.
- A dependency-free markdown renderer will intentionally support a safe MVP subset rather than all Markdown syntax.
- Existing dirty worktree contains earlier unrelated changes; this contract must not revert them.

## Approval

Approved by user: yes, in chat with "Да" and "Давай"
Approved at: 2026-06-26

## Actual Changes

- Added `frontend/src/report-viewer.ts` and focused tests for safe dependency-free Markdown rendering, report section mapping, empty report states, and HTML escaping.
- Replaced the old small raw report preview in `frontend/src/main.ts` with the report viewer container and updated `frontend/src/styles.css` for readable report sections and Markdown typography.
- Fixed lexical retrieval for natural-language Russian/English entrypoint and route questions by expanding them into conservative source-code patterns such as `controller`, `route`, `requestmapping`, and `postmapping`.
- Kept broad `%main%` path matching out of the expansion because it pulled `.gitignore` into the top results for the test repository.
- Fixed report persistence in `src/services/report-service/report-repository.ts` by serializing `artifacts` and `evidence` as explicit JSONB strings. This was required because completed reports failed with `invalid input syntax for type json` when `evidence` was passed as a JavaScript array.
- Rebuilt the Docker runtime services that serve retrieval, report generation, and the frontend.

## Verification Results

- RED: `npm test -- report-viewer retrieval-repository` failed before `frontend/src/report-viewer.ts` existed and before lexical search used expanded `ILIKE ANY` patterns.
- RED: `npm test -- retrieval-repository` failed with the regression test proving broad `%main%` expansion was still present.
- RED: `npm test -- report-repository` failed before report JSONB parameters were explicitly cast/serialized.
- GREEN: `npm test -- report-viewer retrieval-repository report-repository` passed: 3 files, 10 tests.
- GREEN: `npm run build` passed.
- GREEN: `npm run frontend:build` passed.
- GREEN: `docker compose config` passed.
- GREEN: `docker compose up -d --build retrieval-service report-service frontend` completed successfully.
- Runtime API check: POST `/api/projects/project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8/query` with the Russian entrypoint/routes question returned 8 results, with `api/src/main/java/com/credithandler/api/controller/calculator/CalculatorController.java` first.
- Runtime report check: created/read `report_245499b1-1607-49e2-a82d-73972844cf45`; status `completed`, artifacts populated, `errorMessage` null.
- Browser/Playwright check at `http://localhost:3000/`: selected `project_b0cfc6dc-68b1-44ca-8e3a-11d9cc4cd4f8`, clicked "Find answer", saw 8 rendered results, then opened the report and saw section headers `Overview`, `Architecture`, `Entrypoints`, `Important Files`, and `Unknowns`; legacy `.report-preview` count was 0.
- GREEN: `git diff --check` passed with only LF/CRLF conversion warnings from the existing Windows working tree.

## Deviations

- Fixed report JSONB serialization even though it was not part of the first suspected frontend/query issue. It was necessary to make generated reports reliably readable in the site after the UI viewer was added.
- Browser plugin reload/navigation timed out during one verification pass, so final UI verification used the local Playwright CLI session instead.
