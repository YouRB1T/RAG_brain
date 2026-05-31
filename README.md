# Vibe RAG

Deploy-ready web application for indexing code projects and exposing project knowledge through RAG.

## Local Docker Run

Requirements:

- Docker Desktop or Docker Engine running;
- Node.js 22 only if running services outside Docker.

Start the local stack:

```bash
docker compose up --build
```

This starts:

- API gateway on `http://localhost:4000`;
- import-service on `http://localhost:4010`;
- orchestrator-service on `http://localhost:4020`;
- indexer-service on `http://localhost:4030`;
- Postgres on `localhost:5432`;
- Redis on `localhost:6379`;
- Qdrant on `localhost:6333`;
- migration service that initializes Postgres before app services start.

Health check:

```bash
curl http://localhost:4000/api/health
```

Create a Git import project record:

```bash
curl -X POST http://localhost:4000/api/projects/import/git \
  -H "content-type: application/json" \
  -d "{\"url\":\"https://github.com/example/project.git\"}"
```

This creates project/import records, clones the Git repository into the shared storage volume, asks the orchestrator to create quick/deep indexing jobs, and publishes those jobs to Redis/BullMQ. The quick indexer consumes quick-index jobs, discovers files, skips heavy generated folders such as `.git`, `node_modules`, `dist`, `build`, and `coverage`, then writes file metadata and hashes into Postgres.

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

Current limitation: deep chunking, embeddings, Qdrant upsert, and RAG retrieval are still planned. Deep-index jobs are routed to a separate BullMQ queue for the future deep worker.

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
