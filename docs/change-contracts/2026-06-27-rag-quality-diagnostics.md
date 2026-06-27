# Change Contract: RAG Quality Diagnostics

Date: 2026-06-27
Status: Approved
Owner: Codex + user

## Goal

Improve Ask Project answer quality when hybrid vector retrieval is unavailable and make broad Russian questions retrieve enough project context for GLM answers.

## Scope

- Retrieval repository lexical expansion, fallback evidence, low-signal file filtering, and computed project statistics evidence.
- GLM Coding answer prompt guidance for computed/index-derived evidence.
- Focused tests for poor-answer reproduction cases.
- Docker/runtime verification against the live local project.
- Project context and this contract.

## Non-Goals

- No new vector rebuild UI.
- No automatic deletion of old indexed rows from Postgres.
- No automatic switch of embedding provider or insertion of new embedding secrets.
- No replacement of GLM Coding answer generation.

## Expected Behavior

- Questions such as "Как работает этот проект?" retrieve overview, application, controller, service, config, and model evidence instead of one random service class.
- Questions such as "Сколько тут строк кода?" return computed index statistics evidence instead of `skipped`.
- Retrieval avoids low-signal local metadata and wrapper files such as `.gitignore`, `.gitattributes`, `.mvn/*`, `mvnw`, and local IDE paths.
- GLM answers are grounded in the expanded evidence and can cite computed project statistics when present.
- The system clearly records that true hybrid RAG still needs embeddings configured and projects reindexed.

## Verification Plan

- Run focused RED/GREEN tests for retrieval repository and GLM prompt.
- Run `npm run build`.
- Rebuild retrieval-service.
- Verify live API queries on `Credit-Handler-Project`.

## Risks

- Computed line counts are derived from indexed chunks, so they are approximate if a project was only partially indexed.
- Broader fallback evidence can include more context than strictly necessary, but should be better than single-file answers.
- Hybrid vector search remains unavailable until embeddings are configured and vectors are built.

## Approval

Approved by user: yes
Approved at: 2026-06-27, direct bug report that RAG/GLM cannot find the needed data.

## Actual Changes

Fill this in after implementation.

## Verification Results

Fill this in after verification.

## Deviations

Fill this in after implementation.
