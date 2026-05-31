# MVP Roadmap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete Vibe RAG MVP through small runnable slices while keeping Docker Compose deployable after each slice.

**Architecture:** Keep the service architecture from the specs. Each slice adds one working backend or frontend capability, updates `PROJECT_CONTEXT.md`, and keeps `npm test`, `npm run build`, and `docker compose config` green.

**Tech Stack:** Node.js 22, TypeScript, Fastify, Postgres, Redis/BullMQ, Qdrant, Vite, Docker Compose.

---

## Slices

### Slice 1: Orchestrator And Git Snapshot

Status: completed.

Adds:

- orchestrator internal API for planning indexing jobs;
- Postgres job creation;
- Redis/BullMQ queue producer;
- Git clone into storage snapshot;
- import-service call to orchestrator;
- project status endpoint backed by Postgres.

### Slice 2: Zip Upload And Safe Extraction

Status: completed.

Adds:

- API gateway zip upload route;
- import-service multipart handling;
- archive size limits;
- path traversal protection;
- extracted snapshot records.

### Slice 3: Quick Indexer

Status: completed. Implemented before Slice 2 because the user explicitly requested indexer work next.

Adds:

- worker consuming quick-index jobs;
- file discovery with ignore rules;
- file metadata records;
- project progress/status updates.

### Slice 4: Deep Chunking And Lexical Retrieval

Status: completed.

Adds:

- line-aware chunking;
- chunk metadata and text storage;
- lexical search endpoint;
- files/chunks API routes.

### Slice 5: GLM Embeddings And Qdrant

Status: completed.

Adds:

- embedding-service GLM provider;
- Qdrant collection management;
- vector upsert;
- vector query and hybrid retrieval.

### Slice 6: Report Generation

Status: completed.

Adds:

- report job creation;
- report worker;
- evidence-driven markdown artifacts;
- report read endpoint.

### Slice 7: Frontend

Status: completed.

Adds:

- Vite app;
- New Analysis screen;
- Indexing status screen;
- Ask Project screen;
- Report screen;
- Docker Compose frontend service.

## Current Execution Rule

Implement one slice at a time. Do not start the next slice until the current slice is tested, buildable, documented in `PROJECT_CONTEXT.md`, and committed.
