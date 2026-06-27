# Agent Instructions

This repository keeps a live project context.

Before making a meaningful change:

1. Read `PROJECT_CONTEXT.md`.
2. Read the relevant spec in `docs/superpowers/specs/`.
3. Read the relevant implementation plan in `docs/superpowers/plans/` when one exists.
4. Create or select a Change Contract in `docs/change-contracts/` and get user approval before implementation, unless the change is an emergency fix or an explicitly tiny edit.

After making a meaningful change:

1. Update `PROJECT_CONTEXT.md` with the new current state.
2. Update the active Change Contract with actual changes, verification commands, results, and any scope deviations.
3. Add verification commands and results.
4. Record important decisions in the context log.

Project-specific preferences:

- Use PlantUML for architecture diagrams.
- Keep Qdrant for vector storage.
- Keep Redis/BullMQ in the service architecture.
- Keep service boundaries explicit even when running locally through Docker Compose.
- Keep Change Contracts short, concrete, and tied to observable behavior.
