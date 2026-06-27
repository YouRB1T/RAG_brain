# Change Contract: HTML Presentation Addition

Date: 2026-06-21
Status: Backfilled
Owner: Codex + user

## Goal

Create a self-contained hi-fi Russian HTML presentation for the coursework.

## Scope

- `docs/presentation/vibe-rag-hifi-presentation.html`.
- Inline SVG charts, architecture/workflow diagrams, screenshots, and slide navigation.
- Local-only assets and self-contained CSS/JS.

## Non-Goals

- No CDN or external template dependency.
- No Canva/Figma conversion.
- No runtime application behavior change.

## Expected Behavior

The presentation opens from the repository without network dependencies and presents the coursework architecture, workflow, RAG, storage, report, deployment, screenshots, and evaluation material.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during HTML presentation addition".
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- Browser/IAB direct `file://` opening was blocked by Browser Use URL policy during the historical slice.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Added a 12-slide self-contained HTML presentation under `docs/presentation/`.
- Included architecture, indexing, RAG, storage, report, deployment, screenshot, and evaluation slides.
- Added keyboard navigation and print-friendly slide layout.

## Verification Results

- Historical context records static presentation checks, dependency scans, placeholder scans, build, and diff check passing.

## Deviations

None.
