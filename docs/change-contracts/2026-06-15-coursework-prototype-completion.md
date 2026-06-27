# Change Contract: Coursework Prototype Completion

Date: 2026-06-15
Status: Backfilled
Owner: Codex + user

## Goal

Create the coursework source and generated Word document around the working Vibe RAG prototype.

## Scope

- Coursework Markdown and generated `.docx`.
- Demo smoke script and npm aliases.
- Coursework generator for sample-like Word formatting.
- Humanized and personnel-management-focused coursework text.
- Embedded charts and generated artifacts.

## Non-Goals

- No production deployment.
- No separate contract system.
- No rewrite of service architecture.

## Expected Behavior

The repository contains editable coursework source and generated Word output that describes the prototype, follows the attached sample structure, and can be regenerated.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during coursework/prototype completion".
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- Generated Word artifacts may depend on local document/template availability.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Added coursework source and generated Word document.
- Added demo smoke script and coursework generation aliases.
- Updated the generator to mimic the attached sample's first-page and paragraph structure.
- Repositioned the coursework toward IT personnel onboarding and management-visible project context.

## Verification Results

- Historical context records Word package validation, frontend build, backend build, Docker config, full tests, Docker stack startup, demo smoke, and coursework doc generation passing.

## Deviations

None.
