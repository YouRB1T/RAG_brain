# Agent Instructions

This repository keeps a live project context.

Before making a meaningful change:

1. Read `PROJECT_CONTEXT.md`.
2. Read the relevant spec in `docs/superpowers/specs/`.
3. Read the relevant implementation plan in `docs/superpowers/plans/` when one exists.

After making a meaningful change:

1. Update `PROJECT_CONTEXT.md` with the new current state.
2. Add verification commands and results.
3. Record important decisions in the context log.

Project-specific preferences:

- Use PlantUML for architecture diagrams.
- Keep Qdrant for vector storage.
- Keep Redis/BullMQ in the service architecture.
- Keep service boundaries explicit even when running locally through Docker Compose.
