# Change Contract: Local Ollama Embedding Provider

Date: 2026-06-20
Status: Backfilled
Owner: Codex + user

## Goal

Add a local/free Ollama embedding path while preserving GLM as a remote provider option.

## Scope

- Shared embedding result types.
- Ollama embedding provider.
- Embedding provider factory and config.
- Vector/hybrid enablement gate update.
- `.env.example`, Docker Compose, and README updates for local Ollama.

## Non-Goals

- No local chat/code generation model.
- No removal of GLM support.
- No hosted secret management implementation.

## Expected Behavior

The app can use Ollama `nomic-embed-text` locally for embeddings, while GLM remains available through `EMBEDDING_PROVIDER=glm` and `GLM_API_KEY`.

## Verification Plan

- Historical verification source: `PROJECT_CONTEXT.md` "Last verified during local Ollama embedding provider addition".
- Current backfill verification: document exists, scope aligns with memory/project context, and current build still passes.

## Risks

- Live Ollama runtime still requires pulling the model and running the Ollama daemon/profile.

## Approval

Approved by user: retroactive backfill approved on 2026-06-26.

## Actual Changes

- Added local Ollama embedding provider and provider factory.
- Added provider config fields and default local embedding docs.
- Switched vector/hybrid gate from `glmApiKeyConfigured` to `embeddingProviderConfigured`.
- Added optional Compose `local-ai` profile.

## Verification Results

- Historical context records RED/GREEN tests, full tests, build, Compose config, local-ai profile config, and diff check passing.
- Runtime was not smoke-tested against a live Ollama daemon in that slice.

## Deviations

None.
