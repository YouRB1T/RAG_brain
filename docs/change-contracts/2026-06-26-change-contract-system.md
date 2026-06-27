# Change Contract: Change Contract System

Date: 2026-06-26
Status: Completed
Owner: Codex + user

## Goal

Introduce a lightweight contract workflow for meaningful project changes so each change has an approved scope, clear expected behavior, and explicit verification results.

## Scope

- Add `docs/change-contracts/` documentation.
- Add a reusable contract template.
- Record this first contract as the seed example.
- Update `AGENTS.md` so future agents follow the workflow.
- Update `PROJECT_CONTEXT.md` with the new current state, decision, and verification.

## Non-Goals

- Do not introduce a new code-generation tool.
- Do not require contracts for tiny spelling or formatting changes.
- Do not replace existing specs or implementation plans under `docs/superpowers/`.
- Do not change runtime application behavior.

## Expected Behavior

Before a meaningful implementation change, the agent creates or selects a Change Contract, gets user approval, works inside the approved scope, and then records actual changes plus verification results.

## Verification Plan

- Inspect `AGENTS.md` for the new Change Contract rule.
- Inspect `docs/change-contracts/README.md`.
- Inspect `docs/change-contracts/_template.md`.
- Run `git diff --check`.
- Run `npm run build` as a light regression check.

## Risks

- The process could become too heavy if contracts are too long.
- The exception rules must stay clear so tiny edits do not become slow.
- Contracts must stay aligned with `PROJECT_CONTEXT.md` rather than duplicating the entire project context.

## Approval

Approved by user: yes
Approved at: 2026-06-26, in chat after the proposed format was accepted with "Да".

## Actual Changes

- Added `docs/change-contracts/README.md`.
- Added `docs/change-contracts/_template.md`.
- Added this seed contract.
- Updated `AGENTS.md` to require an approved Change Contract for meaningful changes.
- Updated `PROJECT_CONTEXT.md` with the workflow, decision, and verification.

## Verification Results

- `git diff --check`: passed with only LF/CRLF conversion warnings for already modified text files.
- `npm run build`: passed.
- `rg -n "TODO|TBD|placeholder|not approved yet" docs/change-contracts docs/superpowers/specs/2026-06-26-change-contract-workflow.md AGENTS.md`: found the intentional `not approved yet` default value in `_template.md` plus this verification record.
- `Get-ChildItem docs/change-contracts`: confirmed `README.md`, `_template.md`, and `2026-06-26-change-contract-system.md`.

## Deviations

None.
