# Backend Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first backend slice for Vibe RAG: a TypeScript service foundation with an API gateway, internal service skeletons, health contracts, Docker Compose infrastructure, and tests.

**Architecture:** Use the approved service architecture, but implement the first slice as one TypeScript repository with separate service entrypoints. Services share a small foundation layer for config, health responses, and Fastify app creation. Docker Compose runs the service containers plus Postgres, Redis, Qdrant, and local storage volumes.

**Tech Stack:** Node.js 22, TypeScript, Fastify, Vitest, tsx, Postgres, Redis/BullMQ, Qdrant, Docker Compose.

---

## File Structure

- Create `package.json`: root scripts and dependencies.
- Create `tsconfig.json`: TypeScript compiler settings.
- Create `vitest.config.ts`: test configuration.
- Create `.gitignore`: Node, build, env, and runtime storage ignores.
- Create `.env.example`: local service defaults.
- Create `docker-compose.yml`: local infrastructure and service topology.
- Create `Dockerfile`: shared Node service image.
- Create `src/shared/service-names.ts`: canonical service names and default ports.
- Create `src/shared/config.ts`: environment parsing and service config.
- Create `src/shared/health.ts`: health payload builder.
- Create `src/shared/create-service-app.ts`: Fastify app factory with health routes.
- Create `src/shared/index.ts`: shared exports.
- Create `src/services/api-gateway/app.ts`: API gateway app with public health and backend route stubs.
- Create `src/services/api-gateway/main.ts`: API gateway entrypoint.
- Create `src/services/internal-service.ts`: factory for internal service apps.
- Create service entrypoints under `src/services/<service-name>/main.ts` for import, orchestrator, indexer, embedding, retrieval, and report services.
- Create `src/cli/run-service.ts`: command that starts a named service.
- Create tests beside the code:
  - `src/shared/config.test.ts`
  - `src/shared/health.test.ts`
  - `src/shared/create-service-app.test.ts`
  - `src/services/api-gateway/app.test.ts`
  - `src/services/internal-service.test.ts`

## Task 1: Project Tooling

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `.env.example`

- [ ] **Step 1: Write package and TypeScript configuration**

Use scripts:

```json
{
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "dev": "tsx src/cli/run-service.ts",
    "start": "node dist/cli/run-service.js"
  }
}
```

Use dependencies:

```json
{
  "dependencies": {
    "@qdrant/js-client-rest": "^1.13.0",
    "bullmq": "^5.34.5",
    "dotenv": "^16.4.7",
    "fastify": "^5.2.1",
    "ioredis": "^5.4.2",
    "pg": "^8.13.1",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "@types/node": "^22.10.7",
    "@types/pg": "^8.11.10",
    "tsx": "^4.19.2",
    "typescript": "^5.7.3",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`

Expected: `package-lock.json` is created and dependencies install successfully.

- [ ] **Step 3: Verify baseline tooling**

Run: `npm run build`

Expected: TypeScript reports no source files or succeeds after the first source task. If this fails because no source exists yet, continue to Task 2 and rerun after adding source files.

## Task 2: Shared Service Config

**Files:**
- Create: `src/shared/service-names.ts`
- Create: `src/shared/config.ts`
- Create: `src/shared/config.test.ts`
- Create: `src/shared/index.ts`

- [ ] **Step 1: Write the failing config tests**

```typescript
import { describe, expect, it } from 'vitest';
import { loadServiceConfig } from './config';

describe('loadServiceConfig', () => {
  it('uses the default port for a known service', () => {
    const config = loadServiceConfig('api-gateway', {});

    expect(config.serviceName).toBe('api-gateway');
    expect(config.port).toBe(4000);
    expect(config.host).toBe('0.0.0.0');
    expect(config.deploymentMode).toBe('local');
  });

  it('allows a service-specific port override', () => {
    const config = loadServiceConfig('retrieval-service', {
      RETRIEVAL_SERVICE_PORT: '4510'
    });

    expect(config.port).toBe(4510);
  });

  it('marks GLM as configured without exposing the key', () => {
    const config = loadServiceConfig('embedding-service', {
      GLM_API_KEY: 'secret-key'
    });

    expect(config.glmApiKeyConfigured).toBe(true);
    expect(JSON.stringify(config)).not.toContain('secret-key');
  });

  it('rejects invalid port values', () => {
    expect(() =>
      loadServiceConfig('api-gateway', { API_GATEWAY_PORT: 'nope' })
    ).toThrow('API_GATEWAY_PORT must be a valid port');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/shared/config.test.ts`

Expected: FAIL because `src/shared/config.ts` does not exist yet.

- [ ] **Step 3: Implement config**

Create service name constants, default ports, and `loadServiceConfig(serviceName, env)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/shared/config.test.ts`

Expected: PASS.

## Task 3: Shared Health App Foundation

**Files:**
- Create: `src/shared/health.ts`
- Create: `src/shared/health.test.ts`
- Create: `src/shared/create-service-app.ts`
- Create: `src/shared/create-service-app.test.ts`
- Modify: `src/shared/index.ts`

- [ ] **Step 1: Write the failing health tests**

```typescript
import { describe, expect, it } from 'vitest';
import { buildHealthPayload } from './health';
import { loadServiceConfig } from './config';

describe('buildHealthPayload', () => {
  it('returns ok when all dependencies are ok', () => {
    const config = loadServiceConfig('indexer-service', {});
    const payload = buildHealthPayload(config, [
      { name: 'postgres', status: 'ok' },
      { name: 'qdrant', status: 'ok' }
    ]);

    expect(payload.status).toBe('ok');
    expect(payload.service).toBe('indexer-service');
    expect(payload.dependencies).toHaveLength(2);
  });

  it('returns degraded when any dependency is degraded', () => {
    const config = loadServiceConfig('retrieval-service', {});
    const payload = buildHealthPayload(config, [
      { name: 'qdrant', status: 'degraded', message: 'unreachable' }
    ]);

    expect(payload.status).toBe('degraded');
  });
});
```

- [ ] **Step 2: Write the failing Fastify app test**

```typescript
import { describe, expect, it } from 'vitest';
import { createServiceApp } from './create-service-app';
import { loadServiceConfig } from './config';

describe('createServiceApp', () => {
  it('registers health routes for an internal service', async () => {
    const app = createServiceApp(loadServiceConfig('import-service', {}));

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      service: 'import-service',
      status: 'ok'
    });
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm test -- src/shared/health.test.ts src/shared/create-service-app.test.ts`

Expected: FAIL because health and app factory do not exist yet.

- [ ] **Step 4: Implement health and app factory**

Implement `buildHealthPayload` and `createServiceApp` with `GET /health` and `GET /internal/v1/health`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -- src/shared/health.test.ts src/shared/create-service-app.test.ts`

Expected: PASS.

## Task 4: API Gateway Skeleton

**Files:**
- Create: `src/services/api-gateway/app.ts`
- Create: `src/services/api-gateway/app.test.ts`
- Create: `src/services/api-gateway/main.ts`

- [ ] **Step 1: Write the failing API gateway tests**

```typescript
import { describe, expect, it } from 'vitest';
import { createApiGatewayApp } from './app';

describe('api gateway app', () => {
  it('exposes public health', async () => {
    const app = createApiGatewayApp();

    const response = await app.inject({ method: 'GET', url: '/api/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      service: 'api-gateway',
      status: 'ok'
    });
  });

  it('exposes project status stub with a stable not implemented contract', async () => {
    const app = createApiGatewayApp();

    const response = await app.inject({
      method: 'GET',
      url: '/api/projects/project_123/status'
    });

    expect(response.statusCode).toBe(501);
    expect(response.json()).toMatchObject({
      error: 'not_implemented',
      endpoint: 'GET /api/projects/:projectId/status'
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/services/api-gateway/app.test.ts`

Expected: FAIL because the API gateway app does not exist yet.

- [ ] **Step 3: Implement API gateway**

Implement `createApiGatewayApp()` with `/api/health` and the MVP route stubs returning `501`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/services/api-gateway/app.test.ts`

Expected: PASS.

## Task 5: Internal Service Skeletons

**Files:**
- Create: `src/services/internal-service.ts`
- Create: `src/services/internal-service.test.ts`
- Create: `src/services/import-service/main.ts`
- Create: `src/services/orchestrator-service/main.ts`
- Create: `src/services/indexer-service/main.ts`
- Create: `src/services/embedding-service/main.ts`
- Create: `src/services/retrieval-service/main.ts`
- Create: `src/services/report-service/main.ts`
- Create: `src/cli/run-service.ts`

- [ ] **Step 1: Write the failing internal service tests**

```typescript
import { describe, expect, it } from 'vitest';
import { createInternalServiceApp } from './internal-service';
import { serviceNames } from '../shared/service-names';

describe('createInternalServiceApp', () => {
  it('creates health endpoints for every internal service', async () => {
    for (const serviceName of serviceNames.filter((name) => name !== 'api-gateway')) {
      const app = createInternalServiceApp(serviceName);
      const response = await app.inject({ method: 'GET', url: '/internal/v1/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        service: serviceName,
        status: 'ok'
      });
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/services/internal-service.test.ts`

Expected: FAIL because internal service factory does not exist yet.

- [ ] **Step 3: Implement internal service factory and entrypoints**

Implement `createInternalServiceApp(serviceName)` and service `main.ts` files that call the shared runner.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/services/internal-service.test.ts`

Expected: PASS.

## Task 6: Docker Compose Service Topology

**Files:**
- Create: `Dockerfile`
- Create: `docker-compose.yml`

- [ ] **Step 1: Add Dockerfile**

Build one reusable Node image that installs dependencies, builds TypeScript, and starts the selected service through `npm start -- <service-name>`.

- [ ] **Step 2: Add Docker Compose**

Define services:

- `api-gateway`
- `import-service`
- `orchestrator-service`
- `indexer-service`
- `embedding-service`
- `retrieval-service`
- `report-service`
- `postgres`
- `redis`
- `qdrant`

Expose:

- API gateway on `4000`
- Qdrant on `6333`
- Postgres on `5432`
- Redis on `6379`

- [ ] **Step 3: Validate compose config**

Run: `docker compose config`

Expected: compose file renders without syntax errors.

## Task 7: Final Verification

**Files:**
- No new files.

- [ ] **Step 1: Run all tests**

Run: `npm test`

Expected: all tests pass.

- [ ] **Step 2: Run TypeScript build**

Run: `npm run build`

Expected: build succeeds.

- [ ] **Step 3: Check git status**

Run: `git status --short`

Expected: only intended backend files are modified or added.

- [ ] **Step 4: Commit**

Run:

```bash
git add .
git commit -m "Add backend service foundation"
```

Expected: commit succeeds.

## Self-Review

- Spec coverage: this plan implements the service foundation, not full import/index/RAG/report behavior. Full behavior will need follow-up plans for import security, Postgres schema, indexing, GLM embeddings, Qdrant retrieval, and report generation.
- Placeholder scan: no TODO/TBD placeholders are used as implementation instructions.
- Type consistency: service names, route names, and config names are defined once in shared modules and reused by services.
