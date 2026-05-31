# Vibe RAG Service Architecture

Date: 2026-05-30

This document expands the main Vibe RAG Web design with a service-oriented architecture. The first deployment still runs locally through Docker Compose, but each runtime unit has a clear boundary so the same system can later be deployed as a hosted website.

## Architecture Decision

Use a service architecture from the start.

The MVP should avoid a single backend process with an in-process worker. Instead, it should run separate services for API, import, indexing, embeddings, retrieval, and report generation. Local development can still feel simple by running all services through Docker Compose.

## Service Map

```plantuml
@startuml
skinparam componentStyle rectangle
skinparam shadowing false

actor User

component "Web Frontend\nVite TypeScript" as Frontend
component "API Gateway / BFF\nFastify" as Gateway

component "Import Service" as Import
component "Indexing Orchestrator" as Orchestrator
component "Indexer Service" as Indexer
component "Embedding Service\nGLM first, local later" as Embedding
component "Retrieval Service\nHybrid RAG" as Retrieval
component "Report Service" as Report

queue "Job Queue\nRedis/BullMQ" as Queue
database "Postgres\nmetadata + jobs + reports" as Postgres
database "Qdrant\nvectors + payload" as Qdrant
folder "Object Storage\nlocal volume first, S3 later" as Storage

User --> Frontend
Frontend --> Gateway

Gateway --> Import
Gateway --> Orchestrator
Gateway --> Retrieval
Gateway --> Report

Import --> Storage
Import --> Postgres

Orchestrator --> Queue
Orchestrator --> Postgres

Queue --> Indexer
Indexer --> Storage
Indexer --> Postgres
Indexer --> Embedding
Indexer --> Qdrant

Retrieval --> Qdrant
Retrieval --> Postgres
Retrieval --> Storage

Report --> Retrieval
Report --> Postgres
Report --> Storage
Queue --> Report
@enduml
```

## Runtime Services

### Web Frontend

Owns the browser UI:

- New Analysis;
- Indexing;
- Report;
- Ask Project.

It talks only to the API Gateway. This keeps the UI embeddable later in VS Code Webview, Code - OSS, Electron, Tauri, or iframe panels.

### API Gateway / BFF

Owns browser-facing HTTP API and response shaping. It should not do heavy indexing work.

Responsibilities:

- authenticate requests in hosted mode;
- validate upload and query requests;
- call internal services;
- expose progress and report endpoints;
- hide internal service topology from the frontend.

### Import Service

Owns project ingestion.

Responsibilities:

- accept uploaded zip archives from the gateway;
- clone Git URLs without executing hooks;
- prevent zip path traversal;
- create project workspace records in Postgres;
- write source snapshots into object storage;
- enqueue indexing through the orchestrator.

### Indexing Orchestrator

Owns job planning and state transitions.

Responsibilities:

- create quick-index and deep-index jobs;
- prioritize files;
- resume interrupted indexing;
- mark projects as importing, quick-indexing, deep-indexing, ready, failed, or partial;
- expose progress from Postgres.

### Indexer Service

Owns file scanning, chunking, hashing, and metadata extraction.

Responsibilities:

- read project snapshots from storage;
- apply ignore rules;
- build quick index records;
- create chunks with line ranges;
- compute file and chunk hashes;
- request embeddings only for changed chunks;
- upsert vector payloads into Qdrant;
- save chunk text and metadata references.

### Embedding Service

Owns embedding providers.

Responsibilities:

- provide one internal `embed(texts, options)` interface;
- implement GLM `embedding-3` first;
- batch requests;
- apply retry and rate-limit policy;
- keep API keys out of logs, payloads, and artifacts;
- allow later local transformer or Ollama provider.

### Retrieval Service

Owns RAG retrieval.

Responsibilities:

- embed the user query when vector search is available;
- run Qdrant vector search;
- run lexical search from metadata/chunk text;
- merge and rerank hybrid results;
- resolve full chunk text from storage or Postgres;
- return evidence-ready chunks with file path and line ranges.

### Report Service

Owns project-understanding reports.

Responsibilities:

- create report job records from API requests;
- enqueue and consume report jobs through Redis/BullMQ;
- generate `overview.md`, `architecture.md`, `entrypoints.md`, `data-flow.md`, `important-files.md`, `unknowns.md`, and `evidence.json`;
- use only the Retrieval Service as project context;
- cite retrieved chunks for important claims;
- use deterministic local prose for the MVP and leave GLM-authored prose as a later provider upgrade;
- write reports to object storage;
- update report records in Postgres.

## Data Stores

### Postgres

Postgres is the metadata and coordination database.

Stores:

- projects;
- imports;
- files;
- chunks;
- chunk hashes;
- indexing jobs;
- provider settings, excluding raw secrets;
- report records;
- report artifact paths;
- retrieval audit records when useful.

Postgres is preferred over SQLite because multiple services need safe concurrent access.

### Qdrant

Qdrant stores vectors and compact payloads.

Payload includes:

- project id;
- chunk id;
- file path;
- language;
- line range;
- file hash;
- chunk hash;
- provider;
- model;
- dimensions.

Full chunk text should not be stored primarily in Qdrant. Qdrant payload is for search filtering and resolving the canonical chunk record.

### Object Storage

Local MVP uses Docker volumes. Hosted mode can move to S3-compatible storage.

Stores:

- uploaded zip archives;
- extracted project snapshots;
- cloned repository snapshots;
- chunk text blobs if not stored in Postgres;
- generated markdown reports;
- `evidence.json`.

## Main Flows

### Import And Indexing

```plantuml
@startuml
actor User
participant "Frontend" as FE
participant "API Gateway" as API
participant "Import Service" as Import
participant "Indexing Orchestrator" as Orch
queue "Job Queue" as Queue
participant "Indexer Service" as Indexer
participant "Embedding Service" as Embed
database "Postgres" as PG
database "Qdrant" as Qdrant
collections "Object Storage" as Store

User -> FE: Upload zip or submit Git URL
FE -> API: Create analysis
API -> Import: Import project
Import -> Store: Store source snapshot
Import -> PG: Create project and import records
Import -> Orch: Request indexing
Orch -> PG: Create quick job queued and deep job waiting
Orch -> Queue: Enqueue quick-index job
API -> FE: projectId

Queue -> Indexer: Run quick index
Indexer -> Store: Read project snapshot
Indexer -> PG: Save files, signatures, quick metadata
Indexer -> PG: Mark deep-index job queued
Indexer -> Queue: Enqueue deep-index job

Queue -> Indexer: Run deep index batch
Indexer -> Store: Read file contents
Indexer -> PG: Save chunks and hashes
Indexer -> Embed: Embed changed chunks
Embed -> Indexer: Vectors
Indexer -> Qdrant: Upsert vectors + payload
Indexer -> PG: Update job progress
@enduml
```

### RAG Query

```plantuml
@startuml
actor User
participant "Frontend" as FE
participant "API Gateway" as API
participant "Retrieval Service" as Retrieval
participant "Embedding Service" as Embed
database "Qdrant" as Qdrant
database "Postgres" as PG
collections "Object Storage" as Store

User -> FE: Ask project question
FE -> API: POST /api/projects/:id/query
API -> Retrieval: Query project
Retrieval -> Embed: Embed query when vector mode is available
Embed -> Retrieval: Query vector
Retrieval -> Qdrant: Vector search
Retrieval -> PG: Lexical candidates + metadata
Retrieval -> Retrieval: Merge and rerank
Retrieval -> Store: Resolve full chunk text
Retrieval -> API: Evidence-ready results
API -> FE: Answer payload + cited chunks
@enduml
```

### Report Generation

```plantuml
@startuml
actor User
participant "Frontend" as FE
participant "API Gateway" as API
participant "Report Service" as Report
queue "Job Queue" as Queue
participant "Retrieval Service" as Retrieval
participant "Report Generator\nlocal now, GLM later" as Generator
database "Postgres" as PG
collections "Object Storage" as Store

User -> FE: Generate report
FE -> API: POST /api/projects/:id/report
API -> Report: Create report job
Report -> PG: Save pending report job
Report -> Queue: Enqueue report job
Report -> API: reportJobId
API -> FE: Report job accepted
Queue -> Report: Run report job
Report -> Retrieval: Retrieve overview evidence
Report -> Retrieval: Retrieve architecture evidence
Report -> Retrieval: Retrieve entrypoint evidence
Report -> Generator: Generate sections from retrieved evidence
Generator -> Report: Markdown sections
Report -> Store: Write report artifacts
Report -> PG: Save report status and artifact paths
FE -> API: GET /api/projects/:id/report
API -> Report: Read report status and artifacts
Report -> API: Report ready
API -> FE: Render report page
@enduml
```

## Local Docker Compose Topology

```plantuml
@startuml
node "Developer Machine" {
  component "frontend" as frontend
  component "api-gateway" as gateway
  component "import-service" as import
  component "orchestrator" as orchestrator
  component "indexer-service" as indexer
  component "embedding-service" as embedding
  component "retrieval-service" as retrieval
  component "report-service" as report
  database "postgres" as postgres
  queue "redis" as redis
  database "qdrant" as qdrant
  folder "storage volume" as storage
}

frontend --> gateway
gateway --> import
gateway --> orchestrator
gateway --> retrieval
gateway --> report
import --> postgres
import --> storage
orchestrator --> postgres
orchestrator --> redis
indexer --> redis
indexer --> postgres
indexer --> storage
indexer --> embedding
indexer --> qdrant
retrieval --> postgres
retrieval --> qdrant
retrieval --> storage
report --> retrieval
report --> postgres
report --> redis
report --> storage
@enduml
```

## Service Contracts

The public browser API stays under `/api`. Internal services can use HTTP in the MVP because it is simple to debug and works both locally and in hosted deployments.

Required public endpoints remain:

- `POST /api/projects/import/zip`;
- `POST /api/projects/import/git`;
- `GET /api/projects/:projectId/status`;
- `POST /api/projects/:projectId/index`;
- `POST /api/projects/:projectId/query`;
- `POST /api/projects/:projectId/report`;
- `GET /api/projects/:projectId/report`;
- `GET /api/projects/:projectId/files`;
- `GET /api/projects/:projectId/chunks/:chunkId`;
- `GET /api/health`.

Internal service APIs should be versioned, for example `/internal/v1/embed` and `/internal/v1/retrieve`.

## Failure Boundaries

- Import failure should not create a ready project.
- Indexing failure can leave a project in partial state with lexical search available.
- Embedding failure should retry without blocking quick index.
- Qdrant failure disables vector search but should not destroy metadata.
- Report generation failure should not invalidate the index.
- Storage failure blocks import and chunk resolution.

## Deployment Evolution

### MVP Local

Run all services with Docker Compose on one machine.

### Hosted Single-Node

Run the same services on one VPS with persistent Postgres, Qdrant, Redis, and object storage volumes.

### Hosted Multi-Node

Scale heavy services independently:

- multiple indexer workers;
- multiple embedding workers;
- one or more retrieval replicas;
- separate Qdrant and Postgres managed services;
- S3-compatible object storage.

The frontend and API Gateway should not need code changes across these deployment modes.
