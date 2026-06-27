# Change Contract: Coursework Image And Bibliography Fix

Date: 2026-06-19
Status: Backfilled
Owner: Codex + user

## Goal

Fix Word image compatibility and bibliography formatting in the generated coursework document.

## Scope

- Convert generated charts and PlantUML embeds to PNG for Word compatibility.
- Validate OpenXML media references.
- Rewrite bibliography entries in the attached sample's online-source style.
- Generate the fixed `.docx`.

## Non-Goals

- No change to runtime service behavior.
- No new frontend feature.
- No broad thesis-topic rewrite beyond bibliography and media compatibility.

## Expected Behavior

The generated fixed Word document contains valid PNG media, no embedded SVG media, resolved image relationships, and sample-style bibliography entries.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during coursework image and bibliography fix".
- Current backfill verification: document exists, scope aligns with `PROJECT_CONTEXT.md`, and current build still passes.

## Risks

- Word compatibility differs by installed Word version, but PNG media is the safer generated output.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Converted embedded generated figures and diagrams from SVG to PNG.
- Added OpenXML validation around media relationships.
- Rewrote bibliography entries to match the attached sample style.
- Generated `docs/coursework/vibe-rag-coursework-fixed.docx`.

## Verification Results

- Historical context records focused tests, generated `.docx` validation, build, diff check, and full tests passing.

## Deviations

None.
