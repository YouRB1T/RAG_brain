# Change Contract: Coursework Listing Format Update

Date: 2026-06-19
Status: Backfilled
Owner: Codex + user

## Goal

Improve coursework appendix/list formatting so generated Word output matches the attached sample more closely.

## Scope

- Coursework generator list rendering.
- Backend source-code snippet markers.
- Word numbering for bullets and bibliography.
- Updated generated `.docx` output when the main file is locked.

## Non-Goals

- No service runtime changes.
- No new frontend feature.
- No production deployment docs.

## Expected Behavior

Generated coursework uses Word bullet lists and numbered bibliography entries, with focused backend code listings instead of broad source dumps.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during coursework listing-format update".
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- Word lock state can prevent overwriting the main `.docx`, requiring alternate output names.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Removed PlantUML source listings from the generated document.
- Added focused backend implementation listings.
- Added Word numbering and bullet rendering.
- Generated `vibe-rag-coursework-updated.docx` when the main document was locked.

## Verification Results

- Historical context records focused tests, generated `.docx` validation, typo scan, build, diff check, and full tests passing.

## Deviations

None.
