# Vibe RAG

Deploy-ready web application for indexing code projects and exposing project knowledge through RAG.

## Local Docker Run

Requirements:

- Docker Desktop or Docker Engine running;
- Ollama running locally for the default free embedding path;
- Node.js 22 only if running services outside Docker.

For local secrets, copy `.env.example` to `.env` and put overrides there. Docker Compose loads `.env.example` first and optional `.env` second. The tracked default uses local Ollama embeddings, so pull the model once before the demo:

```bash
ollama pull nomic-embed-text
```

Start the local stack:

```bash
docker compose up --build
```

This starts:

- frontend on `http://localhost:3000`;
- API gateway on `http://localhost:4000`;
- import-service on `http://localhost:4010`;
- orchestrator-service on `http://localhost:4020`;
- indexer-service on `http://localhost:4030`;
- embedding-service on `http://localhost:4040`;
- retrieval-service on `http://localhost:4050`;
- Postgres on `localhost:5432`;
- Redis on `localhost:6379`;
- Qdrant on `localhost:6333`;
- migration service that initializes Postgres before app services start.

Health check:

```bash
curl http://localhost:4000/api/health
```

Open the local web UI:

```powershell
Start-Process http://localhost:3000
```

## Local Monitoring Profile

Start the optional monitoring stack when you need container, system, and GPU metrics:

```bash
docker compose --profile monitoring up -d prometheus grafana cadvisor node-exporter dcgm-exporter
```

Open Grafana at `http://localhost:3001` with `admin` / `admin`. The dashboard `Vibe RAG System Overview` is provisioned automatically and reads metrics from Prometheus at `http://localhost:9090`.

The monitoring profile includes:

- cAdvisor for per-container CPU, memory, and network metrics;
- node-exporter for system CPU and memory metrics from the Docker host environment;
- NVIDIA DCGM exporter for GPU utilization, memory, and temperature metrics.

If the GPU exporter is not healthy, check that Docker Desktop has GPU support enabled and that `docker compose --profile local-ai up -d ollama` can start with `gpus: all`.

Run a full demo smoke test:

```powershell
npm run demo:smoke
```

The script uploads a generated zip project, waits for indexing to reach `ready`, runs a retrieval query, creates a report, and prints a JSON summary.

Regenerate the coursework Word document:

```powershell
npm run coursework:doc
```

Create a Git import project record:

```bash
curl -X POST http://localhost:4000/api/projects/import/git \
  -H "content-type: application/json" \
  -d "{\"url\":\"https://github.com/example/project.git\"}"
```

This creates project/import records, clones the Git repository into the shared storage volume, asks the orchestrator to create quick/deep indexing jobs, and publishes the quick job to Redis/BullMQ. The quick indexer consumes quick-index jobs, discovers files, skips heavy generated folders such as `.git`, `node_modules`, `dist`, `build`, and `coverage`, then writes file metadata and hashes into Postgres. After quick indexing completes, the deep job is moved from `waiting` to `queued`.

Create a zip import project record:

```bash
curl -X POST http://localhost:4000/api/projects/import/zip \
  -F "file=@./project.zip"
```

Zip import stores the uploaded archive, safely extracts it into the project source snapshot, rejects path traversal entries, applies file count and uncompressed size limits, then follows the same quick/deep indexing plan.

Check project status:

```bash
curl http://localhost:4000/api/projects/project_ID/status
```

List indexed files:

```bash
curl http://localhost:4000/api/projects/project_ID/files
```

Run retrieval:

```bash
curl -X POST http://localhost:4000/api/projects/project_ID/query \
  -H "content-type: application/json" \
  -d "{\"query\":\"Fastify route\",\"limit\":10}"
```

Fetch a chunk by id:

```bash
curl http://localhost:4000/api/projects/project_ID/chunks/chunk_ID
```

By default, `.env.example` selects local Ollama embeddings:

```bash
EMBEDDING_PROVIDER=ollama
OLLAMA_BASE_URL=http://host.docker.internal:11434
OLLAMA_EMBEDDING_MODEL=nomic-embed-text
OLLAMA_EMBEDDING_DIMENSIONS=768
```

With Ollama running and `nomic-embed-text` pulled, deep indexing embeds chunks through embedding-service, upserts vectors into Qdrant, and retrieval-service returns hybrid lexical/vector results. Retrieval falls back to lexical results if embedding or Qdrant lookup is temporarily unavailable.

To run Ollama as an optional Compose service instead of a host app, put this override into `.env`, start the profile, and pull the model into the Compose volume:

```bash
OLLAMA_BASE_URL=http://ollama:11434
```

```bash
docker compose --profile local-ai up -d ollama
docker compose --profile local-ai exec ollama ollama pull nomic-embed-text
```

To switch back to GLM embeddings, put these overrides into `.env`:

```bash
EMBEDDING_PROVIDER=glm
GLM_API_KEY=your_key_here
```

Ask Project can also generate a natural-language answer with GLM Coding API while keeping the retrieved evidence chunks visible. This is independent from the embedding provider, so Ollama embeddings can stay enabled:

```bash
GLM_ANSWER_BASE_URL=https://api.z.ai/api/coding/paas/v4
GLM_ANSWER_MODEL=glm-5.2
GLM_ANSWER_API_KEY=your_coding_api_key_here
```

For lexical-only mode, set `EMBEDDING_PROVIDER=glm` and leave `GLM_API_KEY` empty. The stack still starts, while indexer-service and retrieval-service skip vector work and keep the query/report demo on lexical retrieval.

Large-project indexing controls live in `.env.example` and can be overridden in `.env`:

```bash
INDEXING_MAX_FILE_SIZE_BYTES=1048576
INDEXING_MAX_LINES_PER_CHUNK=80
INDEXING_MAX_CHARS_PER_CHUNK=16000
INDEXING_EMBEDDING_BATCH_SIZE=64
```

The scanner skips common generated/vendor folders, lockfiles, binary/media/archive files, source maps, minified assets, and files above the size limit. It prioritizes README, package/config, entrypoint, and route files before the rest of `src`.

Create a project report:

```bash
curl -X POST http://localhost:4000/api/projects/project_ID/report
```

Read the latest report:

```bash
curl http://localhost:4000/api/projects/project_ID/report
```

## Local Node Commands

```bash
npm install
npm test
npm run build
```

Run database migrations against `POSTGRES_URL`:

```bash
npm run migrate
```
