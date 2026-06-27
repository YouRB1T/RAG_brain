# Change Contract: Enable Ollama Runtime Embeddings

Date: 2026-06-27
Status: Completed
Owner: Codex + user

## Goal

Switch the local Docker runtime from lexical-only GLM embedding configuration to local Ollama embeddings with `nomic-embed-text`.

## Scope

- Local `.env` runtime embedding settings.
- Docker Compose `local-ai` Ollama service startup and GPU runtime settings.
- Pulling the `nomic-embed-text` model into the Ollama volume.
- Recreating embedding, indexer, and retrieval services so they read the new config.
- Runtime smoke checks for embedding-service and Qdrant/vector population after a new import.
- Contract and project context updates.

## Non-Goals

- No tracked secret changes.
- No removal of GLM answer generation.
- No new reindex API endpoint in this slice.
- No destructive reset of existing Postgres/Qdrant volumes.

## Expected Behavior

- `EMBEDDING_PROVIDER=ollama`.
- `OLLAMA_BASE_URL=http://ollama:11434` for Docker-internal access.
- `OLLAMA_EMBEDDING_MODEL=nomic-embed-text`.
- The Compose `ollama` service receives NVIDIA GPU access when Docker Desktop exposes the `nvidia` runtime.
- `embedding-service` returns Ollama embeddings with 768 dimensions.
- New imports/deep-index jobs upsert vectors into Qdrant, enabling hybrid retrieval.

## Verification Plan

- Verify Docker Compose config with `--profile local-ai`.
- Start Ollama and pull `nomic-embed-text`.
- Recreate embedding/indexer/retrieval services.
- Call `POST http://localhost:4040/internal/v1/embed`.
- Import a test project and wait for ready.
- Check Qdrant collections are non-empty.
- Query the new project and confirm `mode: hybrid`.

## Risks

- The model pull can take time depending on network speed.
- Existing projects remain lexical until they are imported/reindexed again.
- The first embedding call can be slower while Ollama warms the model.

## Approval

Approved by user: yes
Approved at: 2026-06-27, direct request to enable local Ollama embeddings.

## Actual Changes

- Updated local `.env` runtime settings to use `EMBEDDING_PROVIDER=ollama`, Docker-internal `OLLAMA_BASE_URL=http://ollama:11434`, `OLLAMA_EMBEDDING_MODEL=nomic-embed-text`, and 768 dimensions. No tracked secrets were changed.
- Pulled `ollama/ollama:latest` and `nomic-embed-text:latest` into the local Docker/Ollama runtime.
- Added GPU access to the Compose `ollama` service with `gpus: all`, `NVIDIA_VISIBLE_DEVICES=all`, and `NVIDIA_DRIVER_CAPABILITIES=compute,utility`.
- Recreated `ollama`, `embedding-service`, `indexer-service`, and `retrieval-service` so the runtime used the new Ollama/GPU configuration.
- Reimported `https://github.com/YouRB1T/Credit-Handler-Project.git` as `project_73a8fc50-ee86-4241-9544-5d230269d35d` and verified embeddings, Qdrant vector population, hybrid query, and report generation.

## Verification Results

- GREEN: Windows host GPU check found `NVIDIA GeForce RTX 5070`; `nvidia-smi` reported driver `591.59` and 12227 MiB memory.
- GREEN: `docker info --format '{{json .Runtimes}}'` showed an available `nvidia` runtime.
- GREEN: `docker compose --profile local-ai config --quiet` passed after adding GPU settings.
- GREEN: `docker compose --profile local-ai up -d --force-recreate ollama` recreated the Ollama container.
- GREEN: `docker compose --profile local-ai exec -T ollama nvidia-smi` showed the RTX 5070 from inside the Ollama container.
- GREEN: Ollama logs showed `library=CUDA`, `NVIDIA GeForce RTX 5070`, and `offloaded 13/13 layers to GPU`.
- GREEN: `POST http://localhost:4040/internal/v1/embed` returned provider `ollama`, model `nomic-embed-text`, dimensions `768`, and one 768-length vector.
- GREEN: `docker compose --profile local-ai up -d --force-recreate embedding-service indexer-service retrieval-service` completed successfully.
- GREEN: New Git import `project_73a8fc50-ee86-4241-9544-5d230269d35d` reached `ready` with 85 files and 133 chunks in Postgres.
- GREEN: Qdrant collection `vibe_chunks` was `green`, vector size `768`, and contained 133 points for the imported project.
- GREEN: `POST /api/projects/project_73a8fc50-ee86-4241-9544-5d230269d35d/query` returned `mode=hybrid`, 8 results, vector/hybrid sources, and `answer.status=generated`.
- GREEN: `POST /api/projects/project_73a8fc50-ee86-4241-9544-5d230269d35d/report` created `report_5e8f0a30-c8a4-40d2-8477-6952d70b5ed6`; polling reached `completed` at 100% with markdown artifacts and 9 evidence records.

## Deviations

- GPU enablement was added inside this runtime contract after the user explicitly requested moving Ollama to GPU.
- Project status can reach `ready` after chunks are saved but before vector upsert fully finishes. Runtime verification therefore waited for Qdrant point counts, not only project status.
