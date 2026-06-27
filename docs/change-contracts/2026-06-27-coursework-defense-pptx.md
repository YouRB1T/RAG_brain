# Change Contract: Coursework Defense PPTX

Date: 2026-06-27
Status: Approved
Owner: Codex + user

## Goal

Create a PowerPoint defense presentation for the coursework, following the attached course-defense deck structure while covering the current web system project.

## Scope

- Add a generated `.pptx` under `docs/presentation/`.
- Add or update a local generation helper only if needed for repeatable PPTX creation.
- Use existing coursework text, PlantUML-derived architecture ideas, screenshots, and project context.
- Update `PROJECT_CONTEXT.md` with the new presentation artifact and verification.

## Non-Goals

- No backend, frontend, API, database, or Docker runtime behavior changes.
- No conversion to Canva/Figma.
- No external template assets or proprietary slide theme copying.

## Expected Behavior

The resulting PPTX opens as a 16:9 defense deck with an academic title slide, numbered content slides, diagrams, tables, screenshots, project workflow explanations, and conclusion slides that fully describe the coursework project.

## Verification Plan

- Generate the PPTX successfully.
- Inspect the PPTX package structure and slide count.
- Extract slide text from the generated PPTX to check Russian text, expected titles, and no obvious placeholder text.
- Run `git diff --check` for touched text files.

## Risks

- Manual OpenXML generation can create a structurally valid deck with simpler styling than a hand-authored PowerPoint file.
- PowerPoint rendering may differ slightly from generated package inspection without a GUI PowerPoint smoke test.

## Approval

Approved by user: yes
Approved at: 2026-06-27 chat, after choosing a PowerPoint deck by the sample and confirming the hybrid scheme.

## Actual Changes

- Added `scripts/generate-coursework-presentation.mjs`, a repeatable OpenXML PPTX generator.
- Generated `docs/presentation/vibe-rag-coursework-defense.pptx`.
- Built a 16-slide 16:9 coursework defense deck with academic title styling, numbered slides, service/RAG/data-flow diagrams, technology and storage tables, UI screenshots, evaluation chart, and conclusion.
- Added `scripts/generate-presentation-diagrams.mjs`, a repeatable SVG generator for slide-ready process diagrams.
- Generated SVG and PNG diagrams for data stores, source-code indexing/chunking, hybrid search/answer generation, and automatic report generation under `docs/presentation/`.
- Updated `PROJECT_CONTEXT.md` and `docs/change-contracts/README.md`.

## Verification Results

- `node scripts/generate-coursework-presentation.mjs`: passed and generated `docs/presentation/vibe-rag-coursework-defense.pptx`.
- PPTX package inspection: passed; archive contains 16 slide XML files and 2 embedded PNG media files.
- XML parse check over all `.xml` and `.rels` files inside the PPTX: passed with no parse errors.
- Slide text extraction: passed; Russian titles and expected coursework content are readable across all 16 slides.
- Placeholder scan before contract completion found only this contract's own unfinished completion fields; those fields were completed in this update.
- `git diff --check -- scripts/generate-coursework-presentation.mjs docs/change-contracts/2026-06-27-coursework-defense-pptx.md docs/change-contracts/README.md PROJECT_CONTEXT.md`: passed with only the existing Git warning that `PROJECT_CONTEXT.md` will be converted from LF to CRLF when Git next touches it.
- Trailing-whitespace scan over touched text files: passed.
- `node scripts/generate-presentation-diagrams.mjs`: passed and generated four slide diagram SVG files.
- Headless Chrome rendered all four diagram PNGs at `2200x1280`.
- XML parsing, PNG signature/dimension checks, `git diff --check`, and trailing-whitespace checks passed for the new diagram generator and SVG outputs.
- Visual inspection was performed for all four PNG diagrams to check readable layout and avoid text/arrow overlap.

## Deviations

No PowerPoint GUI smoke test was run; verification used OpenXML package inspection because no PowerPoint automation was available in the current environment.
