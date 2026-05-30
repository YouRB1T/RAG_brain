# Vibe RAG Web Design

Date: 2026-05-30

## Summary

Vibe RAG Web is a deploy-ready web application for indexing source-code projects and exposing project knowledge through a RAG API and generated analysis reports. The first version runs locally, but the architecture must be suitable for later hosted deployment.

The product starts as a web app rather than a VS Code extension. It must still be embeddable later in a VS Code Webview, Code - OSS fork, Electron shell, Tauri shell, or iframe-based editor panel.

Detailed service boundaries and PlantUML diagrams are defined in `2026-05-30-vibe-rag-service-architecture.md`.

## Goals

- Let a user import a project from a zip archive or Git URL.
- Build a code-aware local index for the imported project.
- Generate embeddings with GLM first, using the user's API key.
- Store vectors and metadata in Qdrant.
- Provide a local HTTP API for project search and retrieval.
- Generate a project-understanding report from the indexed context.
- Require generated reports to cite retrieved chunks as evidence.
- Keep the first deployment local while preserving a clean path to hosted deployment.

## Non-Goals For MVP

- No VS Code extension.
- No multi-user collaboration.
- No file locks or task assignment.
- No live editing.
- No Figma integration.
- No full local embedding model in the first build, though the provider interface must allow it.

## Product Modes

### Local Mode

The application runs on the user's machine. Project files, Qdrant data, generated reports, and API keys remain local.

### Hosted Mode

The same backend and frontend can later be deployed on a server. In hosted mode, the UI must explicitly tell the user that uploaded zips, cloned repositories, and generated indexes are processed on the remote server.

Hosted mode is not part of the first implementation, but the architecture must avoid local-only assumptions that would block deployment.

## User Flows

### New Analysis

The user opens the web app and starts a new analysis by providing one of:

- a zip archive;
- a Git URL;
- a local project path in local developer mode, if supported by the backend.

The user configures:

- GLM API key;
- GLM base URL;
- embedding model;
- embedding dimensions;
- indexing depth.

The default provider is GLM with `embedding-3`.

### Indexing

The backend creates a separate analysis workspace and starts indexing. The UI shows:

- total discovered files;
- skipped files;
- indexed files;
- chunk count;
- completed embeddings;
- failed embeddings;
- Qdrant collection status;
- current phase;
- errors and warnings.

Search should become useful before deep indexing finishes. The system first builds a quick text and metadata index, then fills vector embeddings in the background.

### Report

After enough context is indexed, the user can generate a project report. The report generator queries the RAG API and writes artifacts:

- `overview.md`;
- `architecture.md`;
- `entrypoints.md`;
- `data-flow.md`;
- `important-files.md`;
- `unknowns.md`;
- `evidence.json`.

The UI displays these artifacts as an HTML report page. The raw markdown and JSON files remain available in the analysis workspace.

Report generation is queued background work. The public API creates a report job and returns status; the report worker generates artifacts through retrieved evidence and the UI reads the completed report.

### Ask Project

The user can ask natural-language questions about the indexed project. The backend retrieves relevant chunks from Qdrant and returns:

- answer text;
- cited files;
- line ranges;
- chunk ids;
- retrieval scores;
- unknowns when evidence is weak.

## Architecture

### Technology Defaults

The MVP uses TypeScript across the stack:

- frontend: React with Vite;
- public API gateway / BFF: Fastify on Node.js;
- internal services: Fastify on Node.js;
- background work: Redis/BullMQ job queue with separate worker services;
- metadata and job state: Postgres;
- vector database: Qdrant through the official JavaScript/TypeScript client;
- local deployment: Docker Compose for the frontend, API gateway, internal services, Postgres, Redis, Qdrant, and local storage volumes.

This keeps the stack consistent while using service boundaries from the start.

### Frontend

The frontend is a web UI with four main screens:

- New Analysis;
- Indexing;
- Report;
- Ask Project.

The frontend talks only to the backend HTTP API. It should not know whether the app is running locally or hosted except through a deployment mode value returned by the backend.

The UI must be embeddable. Avoid browser APIs or layout assumptions that would prevent use inside a webview or iframe.

### Backend API

The public backend is an API Gateway / BFF. It owns browser-facing HTTP contracts and delegates project import, indexing orchestration, report generation, and RAG access to internal services.

Required MVP endpoints:

- `POST /api/projects/import/zip`
- `POST /api/projects/import/git`
- `GET /api/projects/:projectId/status`
- `POST /api/projects/:projectId/index`
- `POST /api/projects/:projectId/query`
- `POST /api/projects/:projectId/report`
- `GET /api/projects/:projectId/report`
- `GET /api/projects/:projectId/files`
- `GET /api/projects/:projectId/chunks/:chunkId`
- `GET /api/health`

### Services And Workers

Slow and retryable work runs in separate services connected through a Redis/BullMQ queue:

- unpack zip archives;
- clone Git repositories;
- discover files;
- filter ignored paths;
- chunk files;
- compute hashes;
- request embeddings;
- upsert points into Qdrant;
- generate report artifacts.

Workers must persist progress in Postgres so indexing can resume after restart.

The required service boundaries are:

- Import Service;
- Indexing Orchestrator;
- Indexer Service;
- Embedding Service;
- Retrieval Service;
- Report Service.

See `2026-05-30-vibe-rag-service-architecture.md` for service diagrams and flows.

### Qdrant

Qdrant is the vector store. A collection contains points with vectors and payload metadata.

MVP must support both:

- a Qdrant container from the local Docker Compose setup;
- an existing Qdrant URL configured by environment variable.

Collection naming should include project id, provider, model, and dimensions, for example:

`vibe_rag_<projectId>_glm_embedding_3_512`

Each point payload includes:

- `projectId`;
- `sourceType`;
- `sourceRef`;
- `filePath`;
- `language`;
- `startLine`;
- `endLine`;
- `fileHash`;
- `chunkHash`;
- `embeddingProvider`;
- `embeddingModel`;
- `dimensions`;
- `textPreview`;
- `createdAt`;
- `updatedAt`.

The full chunk text may be stored outside Qdrant in the local analysis workspace to keep vector payloads compact. Qdrant payload must still contain enough metadata to resolve the exact chunk.

## Embeddings

### GLM Provider

The first supported embedding provider is GLM / BigModel.

Defaults:

- endpoint: `https://open.bigmodel.cn/api/paas/v4/embeddings`;
- model: `embedding-3`;
- dimensions: `512`.

The base URL must be configurable because some users may need a coding endpoint or proxy endpoint.

The GLM key must not be saved in project files. In local mode it should be stored in server-side local secrets or environment configuration. In hosted mode it should be encrypted or scoped to a user account.

The provider must batch requests when possible and respect provider limits. The design assumes up to 64 inputs per embedding request and dimensions from 256 to 2048.

The report generator also uses GLM chat completion in the MVP. It must use retrieved evidence from the RAG API as its input context rather than reading project files directly. The model and base URL should be configurable separately from embeddings, but the same API key can be reused.

### Local Provider

The local embedding provider is a planned extension point, not part of the first implementation. The provider interface must support a later local transformer, Ollama, or another local embedding service.

### No-Embedding Fallback

If embeddings are unavailable, the system must still build a text index and serve keyword/BM25-style retrieval. Results should be marked as lexical-only.

## Indexing Strategy For Large Projects

The system must handle projects with millions of lines by avoiding full reprocessing.

### File Filtering

The indexer skips by default:

- `.git`;
- `node_modules`;
- `dist`;
- `build`;
- `.next`;
- `.turbo`;
- `coverage`;
- lock files unless explicitly needed;
- binary files;
- generated artifacts;
- files above a configurable size limit.

Default MVP limits:

- max uploaded zip size: 250 MB;
- max extracted files: 50,000;
- max single text file size for deep indexing: 1 MB;
- files larger than the deep-index limit can still appear in the quick index with a skipped-deep-index reason.

### Quick Index

The first pass captures:

- file paths;
- extensions and inferred languages;
- README and documentation entry points;
- package/project configuration files;
- imports and exports where cheap to extract;
- function/class/type signatures where cheap to extract.

This quick index powers early search and project status.

### Deep Index

The second pass creates text chunks and embeddings. It runs in the background with a priority queue.

Priority order:

1. source files;
2. application configuration;
3. README and docs;
4. tests;
5. scripts and tooling;
6. remaining text files.

### Incremental Reindexing

The index stores `fileHash`, `chunkHash`, provider, model, and dimensions. A chunk is embedded only when one of these values changes.

Changing embedding dimensions or model creates a new Qdrant collection or triggers an explicit reindex.

### Chunking

The first implementation can use line-aware chunking with overlap. The design should allow later AST-aware chunking for languages where parsers are available.

Chunks must include line ranges so answers can cite exact evidence.

## Report Generation

Report generation is also a RAG quality check.

The generator must not summarize from raw project files directly. It must use retrieval results from the same API exposed to users.

Each major claim in the report should reference evidence. Evidence is stored in `evidence.json` and linked from the report UI.

If the model cannot find enough evidence, it must write the gap into `unknowns.md` instead of guessing.

## HTTP Query Contract

`POST /api/projects/:projectId/query`

Request:

```json
{
  "query": "Where does authentication start?",
  "topK": 8,
  "mode": "hybrid"
}
```

Response:

```json
{
  "query": "Where does authentication start?",
  "mode": "hybrid",
  "results": [
    {
      "chunkId": "chunk_123",
      "filePath": "src/auth/service.ts",
      "language": "typescript",
      "startLine": 12,
      "endLine": 48,
      "score": 0.82,
      "text": "..."
    }
  ]
}
```

## Error Handling

- Zip import failures return a clear import error and do not create a partial ready project.
- Git clone failures include the sanitized command error.
- Missing GLM key leaves the project searchable through lexical search only.
- Qdrant connection failure blocks vector search but not file discovery.
- Embedding failures are retryable and visible in project status.
- Oversized files are skipped with a recorded reason.

## Security And Privacy

Local mode must keep imported code local.

Hosted mode must clearly state that uploaded code or Git content is processed on the hosted server.

API keys must not be written to report artifacts, Qdrant payloads, logs, or project metadata.

The backend must treat uploaded zip archives as untrusted input:

- prevent path traversal during extraction;
- avoid executing project code during indexing;
- reject suspicious archive entries;
- limit archive size and extracted file count.

Git import must avoid executing repository hooks.

## Testing Strategy

MVP tests should cover:

- zip import with safe files;
- zip import with path traversal attempt;
- Git URL validation;
- ignore rules;
- chunking with line ranges;
- hash-based incremental indexing;
- GLM provider request shaping with mocked HTTP;
- Qdrant upsert/query with mocked client or test container;
- lexical fallback when embeddings are unavailable;
- report generation requiring evidence.

Manual verification should use at least one small open-source project. The user clicks Analyze Project, waits for indexing, generates a report, and checks whether the report correctly explains the project with evidence links.

## Deployment Shape

The local deployment should use Docker Compose for:

- frontend;
- API gateway;
- internal services;
- Postgres;
- Redis;
- Qdrant;
- local storage volumes.

The same service boundaries should support later hosted deployment on a VPS or container platform.

## References

- GLM Embedding-3 documentation: https://docs.bigmodel.cn/cn/guide/models/embedding/embedding-3
- GLM text embedding API: https://docs.bigmodel.cn/api-reference/%E6%A8%A1%E5%9E%8B-api/%E6%96%87%E6%9C%AC%E5%B5%8C%E5%85%A5
- GLM API overview: https://docs.bigmodel.cn/cn/api/introduction
- Qdrant collections: https://qdrant.tech/documentation/concepts/collections/
- Qdrant JavaScript/TypeScript SDKs: https://qdrant.tech/documentation/interfaces/
- Qdrant quickstart: https://qdrant.tech/documentation/quick-start/
