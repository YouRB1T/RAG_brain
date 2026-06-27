# Change Contract: Retroactive Contract Backfill

Date: 2026-06-26
Status: Completed
Owner: Codex + user

## Goal

Backfill Change Contracts for meaningful work completed before the Change Contract workflow was introduced, using existing `PROJECT_CONTEXT.md`, specs, plans, and verification snapshots as the source of truth.

## Scope

- Add retroactive contracts under `docs/change-contracts/`.
- Cover the major completed slices already recorded in `PROJECT_CONTEXT.md`.
- Update `docs/change-contracts/README.md` with the backfilled index.
- Update `PROJECT_CONTEXT.md` with the backfill result.

## Non-Goals

- Do not rewrite source code.
- Do not re-run every historical verification command.
- Do not invent verification that was not already recorded.
- Do not create contracts for tiny wording-only edits.

## Expected Behavior

Future readers can open `docs/change-contracts/` and find a contract record for each major historical change slice before the workflow existed.

## Verification Plan

- Confirm all expected backfilled contract files exist.
- Confirm contracts do not contain unresolved `TODO` or `TBD`.
- Run `git diff --check`.
- Run `npm run build` as a light regression check.

## Risks

- Historical contracts may summarize several related commits/slices rather than perfectly matching the original implementation sequence.
- Some evidence is memory/context-derived rather than freshly rerun.
- The backfill should remain concise enough to be useful.

## Approval

Approved by user: yes
Approved at: 2026-06-26, in chat with "Допиши все контракты которые были сделаны до этого введения".

## Actual Changes

- Added retroactive Change Contracts for backend foundation, import service foundation, MVP completion, coursework slices, Ollama embeddings, presentation slices, project switcher, and import progress/CORS.
- Updated the Change Contracts README with a historical contract index.
- Updated `PROJECT_CONTEXT.md` with the new backfilled-contract state and verification.

## Verification Results

- `Get-ChildItem -Path docs\change-contracts -Filter *.md`: confirmed the template, README, 11 historical backfilled contracts, the seed workflow contract, and this backfill contract exist.
- `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.
- Targeted unresolved-marker scan: no unresolved backfill placeholders remained outside historical verification-command text.
- `npm run build`: passed.

## Deviations

None.
