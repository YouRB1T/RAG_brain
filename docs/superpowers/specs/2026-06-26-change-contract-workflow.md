# Change Contract Workflow

Date: 2026-06-26

## Summary

The project now uses Change Contracts as a lightweight working agreement before meaningful changes. A Change Contract defines the goal, scope, non-goals, expected behavior, verification plan, risks, approval, actual changes, verification results, and deviations.

This workflow complements the existing project context, specs, and plans. It does not replace architecture specs in `docs/superpowers/specs/` or detailed implementation plans in `docs/superpowers/plans/`.

## Goals

- Keep changes bounded and understandable before implementation starts.
- Make user approval explicit.
- Give each change a concrete verification plan.
- Preserve a short post-change record of what actually happened.
- Reduce accidental scope drift.

## Non-Goals

- No heavyweight ticket system.
- No generated project management workflow.
- No mandatory contract for tiny spelling, formatting, or one-line cleanup edits.
- No runtime behavior changes.

## Contract Location

Contracts live in `docs/change-contracts/`.

The reusable template is:

- `docs/change-contracts/_template.md`

Each contract should use:

`YYYY-MM-DD-short-slug.md`

## Required Sections

- Goal
- Scope
- Non-Goals
- Expected Behavior
- Verification Plan
- Risks
- Approval
- Actual Changes
- Verification Results
- Deviations

## Process

1. Read `PROJECT_CONTEXT.md` and relevant existing specs/plans.
2. Create or select a Change Contract.
3. Fill in planned sections.
4. Get user approval.
5. Implement within scope.
6. Run verification.
7. Update the contract with actual changes and results.
8. Update `PROJECT_CONTEXT.md` with durable state and decisions.

## Exceptions

Emergency fixes may create or complete the contract after the urgent correction. Tiny edits can skip a full contract when they do not change behavior, but the final response should say why.

## Decision

Use Change Contracts as the default gate for meaningful project changes because the project already has multiple services, generated documents, Docker runtime state, and a living context file. The contract keeps each edit small enough to review without turning every change into a long specification.
