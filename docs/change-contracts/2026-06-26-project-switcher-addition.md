# Change Contract: Project Switcher Addition

Date: 2026-06-26
Status: Backfilled
Owner: Codex + user

## Goal

Add a normal project-switching interface so imported projects can be selected without manually copying project IDs.

## Scope

- `ProjectRepository.listProjects()`.
- Orchestrator internal project list route.
- API Gateway public project list route.
- Frontend sidebar project switcher with search, status badges, active highlighting, reload, and auto-load.
- Focused tests for repository, orchestrator, gateway, client, and frontend build.

## Non-Goals

- No project deletion.
- No project rename.
- No multi-user permissions.
- No new database table beyond existing project metadata.

## Expected Behavior

The frontend shows recent projects from Postgres, highlights the selected project, lets the user switch between them, and auto-loads a selected or first available project after reload.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during project switcher addition".
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- Browser/IAB visual verification timed out during the historical slice, so runtime confidence came from API/build/smoke checks.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Added project-list repository/API routes.
- Added frontend project switcher UI and styles.
- Added auto-load and refresh behavior.
- Updated project context.

## Verification Results

- Historical context records RED/GREEN focused tests, frontend build, build, Docker rebuild, API checks, full tests, Compose config, demo smoke, and diff check passing.

## Deviations

None.
