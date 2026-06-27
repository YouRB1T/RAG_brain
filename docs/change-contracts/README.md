# Change Contracts

Change Contracts are the working agreement for meaningful project changes.

Use them to keep each change bounded, reviewable, and verifiable. A contract is not a long specification. It is a short checklist that states what will change, what will not change, how success will be proven, and what actually happened.

## Workflow

1. Create a contract from `_template.md` before implementation.
2. Fill in purpose, scope, non-goals, expected behavior, verification, and risks.
3. Get user approval in chat.
4. Implement only inside the approved scope.
5. Update the same contract with actual changes, verification results, and deviations.
6. Update `PROJECT_CONTEXT.md` with the durable summary.

## Naming

Use this pattern:

`YYYY-MM-DD-short-slug.md`

Examples:

- `2026-06-26-import-progress-feedback.md`
- `2026-06-26-change-contract-system.md`

## Contract Index

Backfilled historical contracts:

- `2026-05-30-backend-foundation.md`
- `2026-05-31-import-service-foundation.md`
- `2026-05-31-mvp-completion.md`
- `2026-06-15-coursework-prototype-completion.md`
- `2026-06-19-coursework-listing-format-update.md`
- `2026-06-19-coursework-image-bibliography-fix.md`
- `2026-06-20-local-ollama-embedding-provider.md`
- `2026-06-21-html-presentation-addition.md`
- `2026-06-21-internet-adapted-presentation-redesign.md`
- `2026-06-26-project-switcher-addition.md`
- `2026-06-26-import-progress-cors-fix.md`

Workflow contracts:

- `2026-06-26-change-contract-system.md`
- `2026-06-26-retroactive-contract-backfill.md`

Feature/fix contracts:

- `2026-06-26-action-progress-trackers.md`
- `2026-06-26-glm-coding-api-answers.md`
- `2026-06-27-enable-ollama-runtime-embeddings.md`
- `2026-06-27-coursework-defense-pptx.md`
- `2026-06-27-project-document-pdf-package.md`
- `2026-06-27-project-activity-history-rename.md`
- `2026-06-27-rag-ignore-russian-reports.md`
- `2026-06-27-russian-report-content-quality.md`
- `2026-06-27-local-monitoring-and-pdf-diagrams.md`
- `2026-06-26-report-viewer-and-query-button.md`

## Emergency Exception

For urgent fixes, the contract can be created or completed immediately after the fix, but the final contract must still describe the real scope and verification.

## Tiny Edit Exception

For spelling fixes, one-line comments, or pure formatting edits that do not alter behavior, a full contract is optional. Mention the reason in the final response.
