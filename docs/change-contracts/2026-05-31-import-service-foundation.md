# Change Contract: Import Service Foundation

Date: 2026-05-31
Status: Backfilled
Owner: Codex + user

## Goal

Add the first working project import flow and indexing job planning foundation.

## Scope

- Postgres migration runner and initial metadata schema.
- Project and import repositories.
- Git import route and safe Git snapshotting.
- API Gateway delegation to import-service.
- Orchestrator indexing plan and project status routes.
- Redis/BullMQ queue publishing.

## Non-Goals

- No full deep indexing.
- No report generation.
- No browser UI.
- No vector search completion.

## Expected Behavior

A Git import creates project/import metadata, stores a snapshot, asks the orchestrator to plan indexing, and exposes status through the API Gateway.

## Verification Plan

- Historical verification source: `docs/superpowers/plans/2026-05-31-import-service-foundation.md`.
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- This contract summarizes several early service-foundation commits from context records.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Added Postgres schema and migration runner.
- Added import-service Git import route and snapshotting.
- Added orchestrator indexing plan/status routes.
- Added Redis/BullMQ queue publisher and API Gateway status route.

## Verification Results

- Historical verification is recorded in the import-service foundation plan and project context.

## Deviations

None.
