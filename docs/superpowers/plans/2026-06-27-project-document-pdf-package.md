# Project Document PDF Package Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate seven browser-openable customer/developer PDF documents per indexed project, store them under `STORAGE_ROOT`, and show them as document cards in the web UI.

**Architecture:** Keep report generation inside `report-service`: retrieval evidence is collected through `retrieval-service`, document source is assembled in small report-service modules, PlantUML diagrams are rendered to SVG, and PDFs are written to local storage. Postgres keeps report status, progress, evidence, and document metadata; API Gateway exposes browser-facing metadata and PDF streaming routes.

**Tech Stack:** TypeScript, Fastify, Postgres JSONB migrations, BullMQ, local storage, PDFKit, SVG-to-PDFKit, PlantUML source plus deterministic SVG fallback, Vite TypeScript frontend, Vitest.

---

## File Structure

- Create `src/services/report-service/report-documents.ts`: canonical seven-document definitions, keys, file names, titles, and metadata types.
- Create `src/services/report-service/evidence-snippets.ts`: compact evidence normalization and excerpt limits.
- Create `src/services/report-service/document-content-builder.ts`: language-neutral retrieval plans and customer-friendly document sections.
- Create `src/services/report-service/plantuml-renderer.ts`: PlantUML source validation, optional CLI rendering, deterministic SVG fallback, and failure notes.
- Create `src/services/report-service/report-document-storage.ts`: storage path creation, safe file reads, and path normalization under `storageRoot`.
- Create `src/services/report-service/report-pdf-renderer.ts`: server-side PDF rendering with Cyrillic-capable font resolution and SVG diagram embedding.
- Modify `src/services/report-service/report-generator.ts`: generate seven document sources, diagrams, PDFs, metadata, and evidence.
- Modify `src/services/report-service/report-worker.ts`: save document metadata together with evidence and legacy artifacts.
- Modify `src/services/report-service/report-repository.ts`: persist and read `documents` JSONB metadata.
- Modify `src/services/report-service/app.ts`: internal latest-report metadata and document streaming routes.
- Modify `src/services/report-service/main.ts`: wire storage, PDF renderer, and PlantUML renderer.
- Modify `src/services/api-gateway/report-client.ts`: proxy report metadata and PDF bytes from report-service.
- Modify `src/services/api-gateway/app.ts`: add public document route.
- Modify `src/shared/database/migrations.ts`: add `006_report_documents`.
- Modify `src/shared/config.ts`: add `pdfFontRegularPath`, `pdfFontBoldPath`, and `plantumlCommand`.
- Modify `Dockerfile`: install fonts and runtime packages needed by PDF rendering.
- Modify `.env.example`: document optional PDF/PlantUML configuration.
- Modify `frontend/src/report-viewer.ts`: replace inline markdown report sections with seven PDF document cards and keep active generation state.
- Modify `frontend/src/main.ts`: render document cards and open links in new tabs.
- Modify `frontend/src/styles.css`: style document cards and storage details.
- Add and update focused Vitest tests beside changed files.
- Update `PROJECT_CONTEXT.md` and `docs/change-contracts/2026-06-27-project-document-pdf-package.md` after implementation and verification.

---

### Task 1: Report Document Metadata And Persistence

**Files:**
- Create: `src/services/report-service/report-documents.ts`
- Modify: `src/shared/database/migrations.ts`
- Modify: `src/shared/database/migrations.test.ts`
- Modify: `src/services/report-service/report-repository.ts`
- Modify: `src/services/report-service/report-repository.test.ts`

- [ ] **Step 1: Write RED tests for the seven-document model**

Add this test block to `src/services/report-service/report-repository.test.ts`:

```ts
it('initializes and stores seven report document metadata records', async () => {
  const client = new FakeReportClient();
  const repository = new ReportRepository(client, { createId: () => 'fixed-id' });

  const created = await repository.createReport('project_123');
  const completed = await repository.saveCompleted({
    projectId: 'project_123',
    reportId: 'report_fixed-id',
    artifacts: {},
    evidence: [{ chunkId: 'chunk_1' }],
    documents: [
      {
        key: 'overview',
        title: 'Project overview',
        fileName: 'overview.pdf',
        mimeType: 'application/pdf',
        storagePath: 'reports/project_123/report_fixed-id/overview.pdf',
        sizeBytes: 128,
        status: 'completed'
      }
    ]
  });

  expect(created.documents.map((document) => document.fileName)).toEqual([
    'overview.pdf',
    'functional-flow.pdf',
    'architecture.pdf',
    'data-models.pdf',
    'api-integrations.pdf',
    'deployment-operations.pdf',
    'risks-unknowns.pdf'
  ]);
  expect(completed.documents).toEqual([
    expect.objectContaining({
      key: 'overview',
      fileName: 'overview.pdf',
      status: 'completed'
    })
  ]);
});
```

Update `FakeReportClient` row objects in the same test file so rows include `documents: params?.[6] ?? []`.

- [ ] **Step 2: Write RED migration test**

Add this assertion to `src/shared/database/migrations.test.ts`:

```ts
it('adds report document metadata storage', () => {
  const migration = migrations.find((item) => item.id === '006_report_documents');

  expect(migration?.sql).toContain('ALTER TABLE reports');
  expect(migration?.sql).toContain('ADD COLUMN IF NOT EXISTS documents jsonb');
});
```

- [ ] **Step 3: Run the focused RED tests**

Run:

```powershell
npm test -- src/services/report-service/report-repository.test.ts src/shared/database/migrations.test.ts
```

Expected result: FAIL because `documents` types, repository parameters, and migration `006_report_documents` do not exist.

- [ ] **Step 4: Add the canonical document definitions**

Create `src/services/report-service/report-documents.ts`:

```ts
export const reportDocumentDefinitions = [
  {
    key: 'overview',
    fileName: 'overview.pdf',
    title: 'Project overview',
    description: 'Purpose, scope, users, and high-level behavior.'
  },
  {
    key: 'functional-flow',
    fileName: 'functional-flow.pdf',
    title: 'Functional flow',
    description: 'Main user and system scenarios.'
  },
  {
    key: 'architecture',
    fileName: 'architecture.pdf',
    title: 'Architecture',
    description: 'Components, boundaries, storage, and runtime topology.'
  },
  {
    key: 'data-models',
    fileName: 'data-models.pdf',
    title: 'Data models',
    description: 'Entities, schemas, DTOs, structs, and relationships.'
  },
  {
    key: 'api-integrations',
    fileName: 'api-integrations.pdf',
    title: 'API and integrations',
    description: 'HTTP routes, queues, external services, and contracts.'
  },
  {
    key: 'deployment-operations',
    fileName: 'deployment-operations.pdf',
    title: 'Deployment and operations',
    description: 'Launch, Docker, environment, ports, and health checks.'
  },
  {
    key: 'risks-unknowns',
    fileName: 'risks-unknowns.pdf',
    title: 'Risks and unknowns',
    description: 'Weak evidence, unclear areas, and manual checks.'
  }
] as const;

export type ReportDocumentKey = (typeof reportDocumentDefinitions)[number]['key'];
export type ReportDocumentStatus = 'pending' | 'completed' | 'failed';

export type ReportDocumentMetadata = {
  key: ReportDocumentKey;
  title: string;
  fileName: string;
  mimeType: 'application/pdf';
  storagePath: string | null;
  sizeBytes: number | null;
  status: ReportDocumentStatus;
  errorMessage?: string;
};

export function createPendingReportDocuments(): ReportDocumentMetadata[] {
  return reportDocumentDefinitions.map((definition) => ({
    key: definition.key,
    title: definition.title,
    fileName: definition.fileName,
    mimeType: 'application/pdf',
    storagePath: null,
    sizeBytes: null,
    status: 'pending'
  }));
}
```

- [ ] **Step 5: Add the Postgres migration**

Append this migration object to `src/shared/database/migrations.ts`:

```ts
{
  id: '006_report_documents',
  sql: `
ALTER TABLE reports
ADD COLUMN IF NOT EXISTS documents jsonb NOT NULL DEFAULT '[]'::jsonb;
`
}
```

- [ ] **Step 6: Extend repository types and SQL**

In `src/services/report-service/report-repository.ts`:

```ts
import {
  createPendingReportDocuments,
  type ReportDocumentMetadata
} from './report-documents.js';
```

Extend `ReportRecord` and `ReportRow`:

```ts
documents: ReportDocumentMetadata[];
```

Change `createReport()` insert:

```sql
INSERT INTO reports (id, project_id, status, artifacts, evidence, progress, documents)
VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb)
RETURNING id, project_id, status, artifacts, evidence, progress, documents, error_message, created_at, updated_at
```

Pass:

```ts
stringifyJsonb(createPendingReportDocuments())
```

Change `saveCompleted()` input:

```ts
documents: ReportDocumentMetadata[];
```

Change completed update:

```sql
UPDATE reports
SET status = $3, artifacts = $4::jsonb, evidence = $5::jsonb, progress = $6::jsonb, documents = $7::jsonb, error_message = NULL, updated_at = now()
WHERE id = $1 AND project_id = $2
RETURNING id, project_id, status, artifacts, evidence, progress, documents, error_message, created_at, updated_at
```

Pass `stringifyJsonb(input.documents)` as parameter `$7`.

Change all report selects to include `documents`.

Map rows with:

```ts
documents: Array.isArray(row.documents) ? row.documents : createPendingReportDocuments()
```

- [ ] **Step 7: Run focused tests**

Run:

```powershell
npm test -- src/services/report-service/report-repository.test.ts src/shared/database/migrations.test.ts
```

Expected result: PASS.

---

### Task 2: Evidence Snippets And Language-Neutral Document Content

**Files:**
- Create: `src/services/report-service/evidence-snippets.ts`
- Create: `src/services/report-service/evidence-snippets.test.ts`
- Create: `src/services/report-service/document-content-builder.ts`
- Create: `src/services/report-service/document-content-builder.test.ts`
- Modify: `src/services/report-service/report-generator.test.ts`

- [ ] **Step 1: Write RED tests for bounded snippets**

Create `src/services/report-service/evidence-snippets.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildEvidenceSnippet } from './evidence-snippets.js';

describe('buildEvidenceSnippet', () => {
  it('keeps short path, line range, language, and bounded excerpt', () => {
    const snippet = buildEvidenceSnippet({
      chunkId: 'chunk_1',
      filePath: 'src/controllers/accounts_controller.py',
      language: 'python',
      startLine: 10,
      endLine: 90,
      score: 1.7,
      source: 'hybrid',
      text: Array.from({ length: 80 }, (_, index) => `line ${index} class Account`).join('\n')
    });

    expect(snippet).toMatchObject({
      chunkId: 'chunk_1',
      filePath: 'src/controllers/accounts_controller.py',
      language: 'python',
      startLine: 10,
      endLine: 90,
      source: 'hybrid'
    });
    expect(snippet.excerpt.length).toBeLessThanOrEqual(520);
    expect(snippet.excerpt).not.toContain('\n\n\n');
  });
});
```

- [ ] **Step 2: Write RED tests for document content**

Create `src/services/report-service/document-content-builder.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildDocumentContent, documentRetrievalPlans } from './document-content-builder.js';

describe('document content builder', () => {
  it('defines seven language-neutral retrieval plans without Java-only assumptions', () => {
    expect(documentRetrievalPlans.map((plan) => plan.key)).toEqual([
      'overview',
      'functional-flow',
      'architecture',
      'data-models',
      'api-integrations',
      'deployment-operations',
      'risks-unknowns'
    ]);
    expect(documentRetrievalPlans.some((plan) => plan.queries.join(' ').includes('struct'))).toBe(true);
    expect(documentRetrievalPlans.some((plan) => plan.queries.join(' ').includes('Docker'))).toBe(true);
    expect(documentRetrievalPlans.every((plan) => !plan.queries.join(' ').match(/\bJava\b/))).toBe(true);
  });

  it('builds customer-readable sections from compact evidence snippets', () => {
    const content = buildDocumentContent({
      key: 'data-models',
      title: 'Data models',
      snippets: [
        {
          chunkId: 'chunk_1',
          filePath: 'src/schema.ts',
          language: 'typescript',
          startLine: 1,
          endLine: 20,
          score: 2,
          source: 'hybrid',
          excerpt: 'export interface User { id: string; email: string }'
        }
      ],
      diagramSvgs: [],
      diagramErrors: []
    });

    expect(content.title).toBe('Data models');
    expect(content.sections[0]?.heading).toBe('What this document covers');
    expect(content.sections.some((section) => section.heading === 'Evidence')).toBe(true);
    expect(JSON.stringify(content)).toContain('src/schema.ts:1-20');
  });
});
```

- [ ] **Step 3: Run RED tests**

Run:

```powershell
npm test -- src/services/report-service/evidence-snippets.test.ts src/services/report-service/document-content-builder.test.ts
```

Expected result: FAIL because the modules do not exist.

- [ ] **Step 4: Implement compact evidence snippets**

Create `src/services/report-service/evidence-snippets.ts`:

```ts
import type { ProjectQueryItem } from '../api-gateway/retrieval-client.js';

export type EvidenceSnippet = {
  chunkId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  score: number;
  source: string;
  excerpt: string;
};

const maxExcerptChars = 520;

export function buildEvidenceSnippet(item: ProjectQueryItem): EvidenceSnippet {
  return {
    chunkId: item.chunkId,
    filePath: item.filePath,
    language: item.language ?? null,
    startLine: item.startLine,
    endLine: item.endLine,
    score: item.score,
    source: item.source ?? 'retrieval',
    excerpt: normalizeExcerpt(item.text)
  };
}

export function normalizeExcerpt(value: string): string {
  const collapsed = value
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');

  if (collapsed.length <= maxExcerptChars) {
    return collapsed;
  }

  return `${collapsed.slice(0, maxExcerptChars - 1).trimEnd()}...`;
}
```

If `ProjectQueryItem` is not exported from `src/services/api-gateway/retrieval-client.ts`, export it from that file:

```ts
export type ProjectQueryItem = {
  chunkId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  text: string;
  score: number;
  source?: string;
};
```

- [ ] **Step 5: Implement document content builder**

Create `src/services/report-service/document-content-builder.ts`:

```ts
import type { ReportDocumentKey } from './report-documents.js';
import type { EvidenceSnippet } from './evidence-snippets.js';

export type DocumentRetrievalPlan = {
  key: ReportDocumentKey;
  queries: string[];
};

export type DocumentSection = {
  heading: string;
  body: string[];
};

export type DocumentContent = {
  key: ReportDocumentKey;
  title: string;
  sections: DocumentSection[];
  diagramSvgs: string[];
};

export const documentRetrievalPlans: DocumentRetrievalPlan[] = [
  {
    key: 'overview',
    queries: [
      'project overview purpose README docs features entrypoint configuration',
      'what this project does main modules services business domain'
    ]
  },
  {
    key: 'functional-flow',
    queries: [
      'user flow scenario workflow command handler route controller page screen',
      'business process use case service worker queue event'
    ]
  },
  {
    key: 'architecture',
    queries: [
      'architecture component service module package layer dependency storage queue',
      'database cache broker external service runtime topology'
    ]
  },
  {
    key: 'data-models',
    queries: [
      'model entity schema DTO type interface struct dataclass migration table ORM',
      'request response payload validation serializer repository'
    ]
  },
  {
    key: 'api-integrations',
    queries: [
      'API endpoint route controller handler integration webhook client external service',
      'HTTP queue topic event producer consumer request response contract'
    ]
  },
  {
    key: 'deployment-operations',
    queries: [
      'Docker docker-compose Kubernetes helm deploy CI environment variables ports healthcheck',
      'configuration secrets logging monitoring startup script production'
    ]
  },
  {
    key: 'risks-unknowns',
    queries: [
      'FIXME deprecated workaround hack risk security error exception unknown',
      'missing tests failing branch unsafe default manual step'
    ]
  }
];

export function buildDocumentContent(input: {
  key: ReportDocumentKey;
  title: string;
  snippets: EvidenceSnippet[];
  diagramSvgs: string[];
  diagramErrors: string[];
}): DocumentContent {
  const evidenceLines = input.snippets.length > 0
    ? input.snippets.map((snippet) => {
        const language = snippet.language ? `, ${snippet.language}` : '';
        return `${snippet.filePath}:${snippet.startLine}-${snippet.endLine}${language} - ${snippet.excerpt}`;
      })
    : ['Indexed evidence was not strong enough for this document. Reindex the project or check the repository manually.'];

  const diagramLines = input.diagramErrors.length > 0
    ? input.diagramErrors.map((error) => `Diagram note: ${error}`)
    : ['Rendered diagrams are embedded in this PDF when the document needs them.'];

  return {
    key: input.key,
    title: input.title,
    diagramSvgs: input.diagramSvgs,
    sections: [
      {
        heading: 'What this document covers',
        body: [documentPurpose(input.key)]
      },
      {
        heading: 'Evidence',
        body: evidenceLines
      },
      {
        heading: 'Diagram status',
        body: diagramLines
      }
    ]
  };
}

function documentPurpose(key: ReportDocumentKey): string {
  const purposes: Record<ReportDocumentKey, string> = {
    overview: 'A concise explanation of the project purpose, visible capabilities, and repository signals.',
    'functional-flow': 'A practical view of how users, commands, handlers, workers, and services move work through the project.',
    architecture: 'A component-level explanation of modules, boundaries, storage, queues, and runtime topology.',
    'data-models': 'A summary of entities, schemas, DTOs, interfaces, structs, migrations, and payload shapes.',
    'api-integrations': 'A summary of API contracts, integration points, queues, and external dependencies.',
    'deployment-operations': 'A launch and operations summary covering containers, environment variables, ports, and checks.',
    'risks-unknowns': 'A list of weakly evidenced areas, risky code signals, and manual verification recommendations.'
  };

  return purposes[key];
}
```

- [ ] **Step 6: Run focused tests**

Run:

```powershell
npm test -- src/services/report-service/evidence-snippets.test.ts src/services/report-service/document-content-builder.test.ts
```

Expected result: PASS.

---

### Task 3: PDF Rendering, PlantUML Rendering, And Storage

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `Dockerfile`
- Modify: `.env.example`
- Modify: `src/shared/config.ts`
- Create: `src/services/report-service/report-document-storage.ts`
- Create: `src/services/report-service/report-document-storage.test.ts`
- Create: `src/services/report-service/plantuml-renderer.ts`
- Create: `src/services/report-service/plantuml-renderer.test.ts`
- Create: `src/services/report-service/report-pdf-renderer.ts`
- Create: `src/services/report-service/report-pdf-renderer.test.ts`

- [ ] **Step 1: Install PDF dependencies**

Run:

```powershell
npm install pdfkit svg-to-pdfkit
npm install --save-dev @types/pdfkit @types/svg-to-pdfkit
```

Expected result: `package.json` and `package-lock.json` include PDF runtime and type dependencies.

- [ ] **Step 2: Write RED storage tests**

Create `src/services/report-service/report-document-storage.test.ts`:

```ts
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ReportDocumentStorage } from './report-document-storage.js';

describe('ReportDocumentStorage', () => {
  it('writes report PDFs under the configured storage root', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'vibe-report-storage-'));
    try {
      const storage = new ReportDocumentStorage(root);
      const saved = await storage.writeDocument({
        projectId: 'project_123',
        reportId: 'report_456',
        fileName: 'overview.pdf',
        content: Buffer.from('%PDF-1.7 test')
      });

      expect(saved.storagePath).toBe('reports/project_123/report_456/overview.pdf');
      expect(saved.absolutePath.endsWith(path.join('reports', 'project_123', 'report_456', 'overview.pdf'))).toBe(true);
      expect(saved.sizeBytes).toBeGreaterThan(0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 3: Write RED PlantUML renderer tests**

Create `src/services/report-service/plantuml-renderer.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { DeterministicPlantUmlRenderer } from './plantuml-renderer.js';

describe('DeterministicPlantUmlRenderer', () => {
  it('returns SVG for valid PlantUML source', async () => {
    const renderer = new DeterministicPlantUmlRenderer();
    const result = await renderer.render({
      title: 'Architecture',
      source: '@startuml\nactor User\ncomponent API\nUser --> API\n@enduml'
    });

    expect(result.ok).toBe(true);
    expect(result.svg).toContain('<svg');
    expect(result.svg).toContain('Architecture');
  });

  it('returns a failure note for invalid PlantUML source', async () => {
    const renderer = new DeterministicPlantUmlRenderer();
    const result = await renderer.render({
      title: 'Broken',
      source: 'actor User'
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain('complete PlantUML');
  });
});
```

- [ ] **Step 4: Write RED PDF renderer test**

Create `src/services/report-service/report-pdf-renderer.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { PdfDocumentRenderer } from './report-pdf-renderer.js';

describe('PdfDocumentRenderer', () => {
  it('renders a non-empty PDF buffer from document content', async () => {
    const renderer = new PdfDocumentRenderer();
    const buffer = await renderer.render({
      title: 'Project overview',
      sections: [
        {
          heading: 'Evidence',
          body: ['src/index.ts:1-4 - import Fastify from fastify']
        }
      ],
      diagramSvgs: []
    });

    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(900);
  });
});
```

- [ ] **Step 5: Run RED tests**

Run:

```powershell
npm test -- src/services/report-service/report-document-storage.test.ts src/services/report-service/plantuml-renderer.test.ts src/services/report-service/report-pdf-renderer.test.ts
```

Expected result: FAIL because render/storage modules do not exist.

- [ ] **Step 6: Implement local storage**

Create `src/services/report-service/report-document-storage.ts`:

```ts
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type StoredReportDocument = {
  storagePath: string;
  absolutePath: string;
  sizeBytes: number;
};

export class ReportDocumentStorage {
  public constructor(private readonly storageRoot: string) {}

  public async writeDocument(input: {
    projectId: string;
    reportId: string;
    fileName: string;
    content: Buffer;
  }): Promise<StoredReportDocument> {
    const storagePath = path.posix.join('reports', input.projectId, input.reportId, input.fileName);
    const absolutePath = this.resolveStoragePath(storagePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, input.content);
    const info = await stat(absolutePath);

    return {
      storagePath,
      absolutePath,
      sizeBytes: info.size
    };
  }

  public async readDocument(storagePath: string): Promise<Buffer> {
    return readFile(this.resolveStoragePath(storagePath));
  }

  private resolveStoragePath(storagePath: string): string {
    const normalized = storagePath.replaceAll('\\', '/');
    if (normalized.startsWith('/') || normalized.includes('..')) {
      throw new Error('report document storage path is invalid');
    }

    const resolvedRoot = path.resolve(this.storageRoot);
    const resolvedPath = path.resolve(resolvedRoot, normalized);
    if (!resolvedPath.startsWith(resolvedRoot)) {
      throw new Error('report document storage path escapes storage root');
    }

    return resolvedPath;
  }
}
```

- [ ] **Step 7: Implement PlantUML renderer**

Create `src/services/report-service/plantuml-renderer.ts`:

```ts
import { spawn } from 'node:child_process';

export type PlantUmlRenderInput = {
  title: string;
  source: string;
};

export type PlantUmlRenderResult =
  | { ok: true; svg: string }
  | { ok: false; error: string };

export interface PlantUmlRenderer {
  render(input: PlantUmlRenderInput): Promise<PlantUmlRenderResult>;
}

export class DeterministicPlantUmlRenderer implements PlantUmlRenderer {
  public async render(input: PlantUmlRenderInput): Promise<PlantUmlRenderResult> {
    const validation = validatePlantUml(input.source);
    if (validation) {
      return { ok: false, error: validation };
    }

    return {
      ok: true,
      svg: renderSimpleSvg(input.title, input.source)
    };
  }
}

export class CliPlantUmlRenderer implements PlantUmlRenderer {
  public constructor(
    private readonly command: string,
    private readonly fallback: PlantUmlRenderer = new DeterministicPlantUmlRenderer()
  ) {}

  public async render(input: PlantUmlRenderInput): Promise<PlantUmlRenderResult> {
    const validation = validatePlantUml(input.source);
    if (validation) {
      return { ok: false, error: validation };
    }

    try {
      return await renderWithCli(this.command, input.source);
    } catch {
      return this.fallback.render(input);
    }
  }
}

function validatePlantUml(source: string): string | null {
  if (!source.includes('@startuml') || !source.includes('@enduml')) {
    return 'diagram is not complete PlantUML source';
  }

  return null;
}

function renderWithCli(command: string, source: string): Promise<PlantUmlRenderResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, ['-tsvg', '-pipe'], { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    const errors: Buffer[] = [];

    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => errors.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ ok: true, svg: Buffer.concat(chunks).toString('utf8') });
        return;
      }
      reject(new Error(Buffer.concat(errors).toString('utf8') || `plantuml exited with ${code}`));
    });

    child.stdin.end(source);
  });
}

function renderSimpleSvg(title: string, source: string): string {
  const labels = extractLabels(source).slice(0, 8);
  const width = 900;
  const height = 240 + labels.length * 58;
  const boxes = labels.map((label, index) => {
    const y = 120 + index * 58;
    return `<rect x="80" y="${y}" width="740" height="40" rx="8" fill="#eef6ff" stroke="#4f6f93"/><text x="450" y="${y + 25}" text-anchor="middle" font-family="Arial" font-size="16">${escapeXml(label)}</text>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/><text x="450" y="52" text-anchor="middle" font-family="Arial" font-size="24" font-weight="700">${escapeXml(title)}</text>${boxes}</svg>`;
}

function extractLabels(source: string): string[] {
  const matches = Array.from(source.matchAll(/(?:actor|component|database|queue|rectangle|participant)\s+"?([^"\n]+)"?/g));
  return matches.map((match) => match[1]?.trim()).filter((value): value is string => Boolean(value));
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
```

- [ ] **Step 8: Implement PDF renderer**

Create `src/services/report-service/report-pdf-renderer.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import svgToPdf from 'svg-to-pdfkit';
import type { DocumentContent } from './document-content-builder.js';

export class PdfDocumentRenderer {
  public constructor(
    private readonly fonts: { regular?: string; bold?: string } = {}
  ) {}

  public async render(content: Pick<DocumentContent, 'title' | 'sections' | 'diagramSvgs'>): Promise<Buffer> {
    const document = new PDFDocument({ size: 'A4', margin: 54, bufferPages: true });
    const chunks: Buffer[] = [];

    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    const completed = new Promise<Buffer>((resolve) => {
      document.on('end', () => resolve(Buffer.concat(chunks)));
    });

    registerFonts(document, this.fonts);
    document.font('ReportRegular');
    document.fontSize(22).fillColor('#132238').text(content.title, { lineGap: 8 });
    document.moveDown(1.2);

    for (const svg of content.diagramSvgs) {
      svgToPdf(document, svg, document.x, document.y, {
        width: 480,
        assumePt: true
      });
      document.moveDown(2);
    }

    for (const section of content.sections) {
      ensureSpace(document, 96);
      document.font('ReportBold').fontSize(14).fillColor('#1f2937').text(section.heading);
      document.moveDown(0.4);
      document.font('ReportRegular').fontSize(10).fillColor('#374151');
      for (const paragraph of section.body) {
        document.text(paragraph, { lineGap: 4 });
        document.moveDown(0.35);
      }
      document.moveDown(0.7);
    }

    addPageNumbers(document);
    document.end();
    return completed;
  }
}

function registerFonts(document: PDFKit.PDFDocument, fonts: { regular?: string; bold?: string }): void {
  const regular = fonts.regular ?? findFontPath(['C:/Windows/Fonts/arial.ttf', '/usr/share/fonts/noto/NotoSans-Regular.ttf']);
  const bold = fonts.bold ?? findFontPath(['C:/Windows/Fonts/arialbd.ttf', '/usr/share/fonts/noto/NotoSans-Bold.ttf']);

  if (regular && fs.existsSync(regular)) {
    document.registerFont('ReportRegular', regular);
  } else {
    document.registerFont('ReportRegular', 'Helvetica');
  }

  if (bold && fs.existsSync(bold)) {
    document.registerFont('ReportBold', bold);
  } else {
    document.registerFont('ReportBold', regular && fs.existsSync(regular) ? regular : 'Helvetica-Bold');
  }
}

function findFontPath(candidates: string[]): string | undefined {
  return candidates.map((candidate) => path.normalize(candidate)).find((candidate) => fs.existsSync(candidate));
}

function ensureSpace(document: PDFKit.PDFDocument, minHeight: number): void {
  if (document.y + minHeight > document.page.height - document.page.margins.bottom) {
    document.addPage();
  }
}

function addPageNumbers(document: PDFKit.PDFDocument): void {
  const range = document.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    document.switchToPage(index);
    document.font('ReportRegular').fontSize(8).fillColor('#6b7280');
    document.text(`Page ${index + 1 - range.start} of ${range.count}`, 54, document.page.height - 36, {
      align: 'center'
    });
  }
}
```

- [ ] **Step 9: Add config and Docker runtime support**

In `src/shared/config.ts`, extend `ServiceConfig`:

```ts
pdfFontRegularPath: string | null;
pdfFontBoldPath: string | null;
plantumlCommand: string | null;
```

Set values in `loadServiceConfig()`:

```ts
pdfFontRegularPath: env.PDF_FONT_REGULAR_PATH?.trim() || null,
pdfFontBoldPath: env.PDF_FONT_BOLD_PATH?.trim() || null,
plantumlCommand: env.PLANTUML_COMMAND?.trim() || null,
```

In `Dockerfile`, change the package install line:

```dockerfile
RUN apk add --no-cache git font-noto fontconfig
```

In `.env.example`, add:

```dotenv
# Optional PDF rendering font overrides. Docker uses Noto fonts by default.
PDF_FONT_REGULAR_PATH=
PDF_FONT_BOLD_PATH=

# Optional PlantUML CLI command. If empty, report-service uses deterministic SVG rendering.
PLANTUML_COMMAND=
```

- [ ] **Step 10: Run focused tests and build**

Run:

```powershell
npm test -- src/services/report-service/report-document-storage.test.ts src/services/report-service/plantuml-renderer.test.ts src/services/report-service/report-pdf-renderer.test.ts
npm run build
```

Expected result: PASS.

---

### Task 4: Seven-Document Report Generation Pipeline

**Files:**
- Modify: `src/services/report-service/report-generator.ts`
- Modify: `src/services/report-service/report-generator.test.ts`
- Modify: `src/services/report-service/report-worker.ts`
- Modify: `src/services/report-service/report-worker.test.ts`
- Modify: `src/services/report-service/main.ts`

- [ ] **Step 1: Write RED generator test for seven PDFs**

Replace the main assertion in `src/services/report-service/report-generator.test.ts` with:

```ts
expect(report.documents.map((document) => document.fileName)).toEqual([
  'overview.pdf',
  'functional-flow.pdf',
  'architecture.pdf',
  'data-models.pdf',
  'api-integrations.pdf',
  'deployment-operations.pdf',
  'risks-unknowns.pdf'
]);
expect(report.documents.every((document) => document.status === 'completed')).toBe(true);
expect(report.evidence.length).toBeGreaterThanOrEqual(7);
expect(progress.at(-1)).toMatchObject({
  stage: 'writing-documents',
  currentStep: 'risks-unknowns',
  percent: 95
});
```

Update `FakeRetrievalClient` so returned evidence uses mixed language examples:

```ts
const languageByQuery = input.query.includes('struct') ? 'go' : 'typescript';
const filePath = languageByQuery === 'go' ? 'internal/model/user.go' : 'src/index.ts';
```

- [ ] **Step 2: Write RED worker test for document metadata persistence**

In `src/services/report-service/report-worker.test.ts`, update `FakeGenerator` return:

```ts
return {
  artifacts: {},
  documents: [
    {
      key: 'overview',
      title: 'Project overview',
      fileName: 'overview.pdf',
      mimeType: 'application/pdf',
      storagePath: 'reports/project_123/report_1/overview.pdf',
      sizeBytes: 128,
      status: 'completed'
    }
  ],
  evidence: [{ chunkId: 'chunk_1' }]
};
```

Update `FakeStore.saveCompleted()` signature:

```ts
public async saveCompleted(input: { reportId: string; documents: unknown[] }): Promise<unknown> {
  this.events.push(`completed:${input.reportId}:${input.documents.length}`);
  return {};
}
```

Update expected events:

```ts
expect(store.events).toEqual([
  'running:report_1',
  'progress:report_1:collecting-evidence:35',
  'progress:report_1:building-sections:75',
  'completed:report_1:1'
]);
```

- [ ] **Step 3: Run RED tests**

Run:

```powershell
npm test -- src/services/report-service/report-generator.test.ts src/services/report-service/report-worker.test.ts
```

Expected result: FAIL because the generator still returns markdown artifact fields and the worker does not pass `documents`.

- [ ] **Step 4: Refactor generator dependencies**

Change `EvidenceReportGenerator` constructor in `src/services/report-service/report-generator.ts`:

```ts
public constructor(
  private readonly retrievalClient: ReportRetrievalClient,
  private readonly storage: ReportDocumentStorage,
  private readonly pdfRenderer: PdfDocumentRenderer,
  private readonly plantUmlRenderer: PlantUmlRenderer
) {}
```

Change `GeneratedReport`:

```ts
export type GeneratedReport = {
  artifacts: ReportArtifacts;
  documents: ReportDocumentMetadata[];
  evidence: ReportEvidenceItem[];
};
```

- [ ] **Step 5: Generate evidence per document**

Inside `generate()`, use this loop shape:

```ts
const documents: ReportDocumentMetadata[] = [];
const evidence: ReportEvidenceItem[] = [];
const artifacts: ReportArtifacts = {};

for (const [index, definition] of reportDocumentDefinitions.entries()) {
  const plan = documentRetrievalPlans.find((item) => item.key === definition.key);
  const snippets: EvidenceSnippet[] = [];

  await input.onProgress?.(
    makeProgressSnapshot({
      stage: 'collecting-evidence',
      currentStep: definition.key,
      percent: 15 + index * 8,
      completedItems: index,
      totalItems: reportDocumentDefinitions.length
    })
  );

  for (const query of plan?.queries ?? []) {
    const result = await this.retrievalClient.queryProject({
      projectId: input.projectId,
      query,
      limit: 5
    });
    for (const item of result.results.slice(0, 4)) {
      const snippet = buildEvidenceSnippet(item);
      snippets.push(snippet);
      evidence.push({
        topic: definition.title,
        documentKey: definition.key,
        chunkId: snippet.chunkId,
        filePath: snippet.filePath,
        startLine: snippet.startLine,
        endLine: snippet.endLine,
        score: snippet.score,
        source: snippet.source
      });
    }
  }
}
```

Deduplicate snippets per document by `chunkId` before building content.

- [ ] **Step 6: Build diagrams and PDFs per document**

Add helper functions in `report-generator.ts`:

```ts
function needsDiagrams(key: ReportDocumentKey): boolean {
  return key === 'architecture' || key === 'functional-flow' || key === 'deployment-operations';
}

function buildPlantUmlSource(key: ReportDocumentKey, title: string): string {
  if (key === 'functional-flow') {
    return `@startuml
actor "User" as User
component "Frontend" as Frontend
component "API Gateway" as Api
component "Project services" as Services
database "Indexed evidence" as Evidence
User --> Frontend
Frontend --> Api
Api --> Services
Services --> Evidence
@enduml`;
  }

  if (key === 'deployment-operations') {
    return `@startuml
component "Browser" as Browser
component "Frontend container" as Frontend
component "API Gateway" as Api
component "Backend services" as Backend
database "Postgres" as Postgres
queue "Redis/BullMQ" as Redis
database "Qdrant" as Qdrant
Browser --> Frontend
Frontend --> Api
Api --> Backend
Backend --> Postgres
Backend --> Redis
Backend --> Qdrant
@enduml`;
  }

  return `@startuml
actor "User" as User
component "Application entrypoints" as Entrypoints
component "Domain services" as Services
database "Data storage" as Storage
queue "Async work" as Queue
User --> Entrypoints
Entrypoints --> Services
Services --> Storage
Services --> Queue
@enduml`;
}
```

For each document:

```ts
const diagramSvgs: string[] = [];
const diagramErrors: string[] = [];
if (needsDiagrams(definition.key)) {
  const rendered = await this.plantUmlRenderer.render({
    title: definition.title,
    source: buildPlantUmlSource(definition.key, definition.title)
  });
  if (rendered.ok) {
    diagramSvgs.push(rendered.svg);
  } else {
    diagramErrors.push(rendered.error);
  }
}

const content = buildDocumentContent({
  key: definition.key,
  title: definition.title,
  snippets: uniqueSnippets,
  diagramSvgs,
  diagramErrors
});
const pdf = await this.pdfRenderer.render(content);
const stored = await this.storage.writeDocument({
  projectId: input.projectId,
  reportId: input.reportId,
  fileName: definition.fileName,
  content: pdf
});
documents.push({
  key: definition.key,
  title: definition.title,
  fileName: definition.fileName,
  mimeType: 'application/pdf',
  storagePath: stored.storagePath,
  sizeBytes: stored.sizeBytes,
  status: 'completed'
});
```

Add `reportId` to `generate()` input:

```ts
reportId: string;
```

- [ ] **Step 7: Keep legacy artifacts during transition**

After document generation, set:

```ts
artifacts.overviewMd = '# Project documents\n\nGenerated PDF documents are available in the document list.';
artifacts.architectureMd = '# Architecture\n\nSee architecture.pdf.';
artifacts.unknownsMd = '# Risks and unknowns\n\nSee risks-unknowns.pdf.';
```

This keeps older frontend/test paths stable while the UI moves to document cards.

- [ ] **Step 8: Update worker to pass report id and documents**

In `src/services/report-service/report-worker.ts`, call:

```ts
const generated = await generator.generate({
  projectId: parsed.data.projectId,
  reportId: parsed.data.reportId,
  onProgress: async (progress) => {
    await store.updateProgress({
      reportId: parsed.data.reportId,
      progress
    });
  }
});
```

Save:

```ts
await store.saveCompleted({
  projectId: parsed.data.projectId,
  reportId: parsed.data.reportId,
  artifacts: generated.artifacts,
  documents: generated.documents,
  evidence: generated.evidence
});
```

- [ ] **Step 9: Wire report-service main**

In `src/services/report-service/main.ts`:

```ts
const storage = new ReportDocumentStorage(config.storageRoot);
const pdfRenderer = new PdfDocumentRenderer({
  regular: config.pdfFontRegularPath ?? undefined,
  bold: config.pdfFontBoldPath ?? undefined
});
const plantUmlRenderer = config.plantumlCommand
  ? new CliPlantUmlRenderer(config.plantumlCommand)
  : new DeterministicPlantUmlRenderer();
const generator = new EvidenceReportGenerator(
  new ReportRetrievalClient(config.retrievalServiceUrl),
  storage,
  pdfRenderer,
  plantUmlRenderer
);
```

- [ ] **Step 10: Run focused tests**

Run:

```powershell
npm test -- src/services/report-service/report-generator.test.ts src/services/report-service/report-worker.test.ts src/services/report-service/report-repository.test.ts
npm run build
```

Expected result: PASS.

---

### Task 5: Internal And Public PDF Routes

**Files:**
- Modify: `src/services/report-service/app.ts`
- Modify: `src/services/report-service/app.test.ts`
- Modify: `src/services/api-gateway/report-client.ts`
- Modify: `src/services/api-gateway/report-client.test.ts`
- Modify: `src/services/api-gateway/app.ts`
- Modify: `src/services/api-gateway/app.test.ts`

- [ ] **Step 1: Write RED report-service route test**

Add to `src/services/report-service/app.test.ts`:

```ts
it('streams a completed PDF document by report id and file name', async () => {
  const store = new FakeReportStore();
  const app = createReportServiceApp({
    store,
    queue: new FakeReportQueue(),
    documentStorage: {
      readDocument: async () => Buffer.from('%PDF-1.7 route-test')
    }
  });

  const response = await app.inject({
    method: 'GET',
    url: '/internal/v1/projects/project_123/reports/report_1/documents/overview.pdf'
  });

  expect(response.statusCode).toBe(200);
  expect(response.headers['content-type']).toContain('application/pdf');
  expect(response.body).toContain('%PDF-1.7');
});
```

Extend `FakeReportStore`:

```ts
public async getReport(projectId: string, reportId: string): Promise<ReportRecord | null> {
  if (projectId === 'project_123' && reportId === 'report_1') {
    return {
      ...createReportRecord(projectId, 'completed'),
      id: reportId,
      documents: [
        {
          key: 'overview',
          title: 'Project overview',
          fileName: 'overview.pdf',
          mimeType: 'application/pdf',
          storagePath: 'reports/project_123/report_1/overview.pdf',
          sizeBytes: 20,
          status: 'completed'
        }
      ]
    };
  }
  return null;
}
```

- [ ] **Step 2: Write RED gateway route test**

Add to `src/services/api-gateway/app.test.ts`:

```ts
it('proxies generated PDF documents from report-service', async () => {
  const reportClient = new FakeReportClient();
  const app = createApiGatewayApp({ reportClient });

  const response = await app.inject({
    method: 'GET',
    url: '/api/projects/project_123/reports/report_1/documents/overview.pdf'
  });

  expect(response.statusCode).toBe(200);
  expect(response.headers['content-type']).toContain('application/pdf');
  expect(response.body).toContain('%PDF-1.7');
});
```

Extend `FakeReportClient`:

```ts
public async getReportDocument(): Promise<{ contentType: string; body: Buffer } | null> {
  return {
    contentType: 'application/pdf',
    body: Buffer.from('%PDF-1.7 gateway-test')
  };
}
```

- [ ] **Step 3: Run RED route tests**

Run:

```powershell
npm test -- src/services/report-service/app.test.ts src/services/api-gateway/app.test.ts src/services/api-gateway/report-client.test.ts
```

Expected result: FAIL because route/client methods do not exist.

- [ ] **Step 4: Add report-service internal route**

In `src/services/report-service/app.ts`, extend types:

```ts
getReport(projectId: string, reportId: string): Promise<ReportRecord | null>;
```

Add `documentStorage` option:

```ts
documentStorage: {
  readDocument(storagePath: string): Promise<Buffer>;
};
```

Add route:

```ts
app.get('/internal/v1/projects/:projectId/reports/:reportId/documents/:fileName', async (request, reply) => {
  const params = z.object({
    projectId: z.string().min(1),
    reportId: z.string().min(1),
    fileName: z.string().regex(/^[a-z0-9-]+\.pdf$/)
  }).parse(request.params);

  const report = await options.store.getReport(params.projectId, params.reportId);
  const document = report?.documents.find((item) => item.fileName === params.fileName);
  if (!document?.storagePath || document.status !== 'completed') {
    return reply.status(404).send({ error: 'not_found' });
  }

  const body = await options.documentStorage.readDocument(document.storagePath);
  return reply
    .header('content-type', 'application/pdf')
    .header('content-disposition', `inline; filename="${document.fileName}"`)
    .send(body);
});
```

- [ ] **Step 5: Add repository `getReport()`**

In `src/services/report-service/report-repository.ts`:

```ts
public async getReport(projectId: string, reportId: string): Promise<ReportRecord | null> {
  const result = await this.client.query<ReportRow>(
    `
SELECT id, project_id, status, artifacts, evidence, progress, documents, error_message, created_at, updated_at
FROM reports
WHERE project_id = $1 AND id = $2
LIMIT 1
`,
    [projectId, reportId]
  );

  const row = result.rows[0];
  return row ? mapReportRow(row) : null;
}
```

- [ ] **Step 6: Add API Gateway client method**

In `src/services/api-gateway/report-client.ts`:

```ts
export type ReportDocumentResponse = {
  contentType: string;
  body: Buffer;
};
```

Extend `ReportServiceClient`:

```ts
getReportDocument(input: {
  projectId: string;
  reportId: string;
  fileName: string;
}): Promise<ReportDocumentResponse | null>;
```

Implement in `HttpReportServiceClient`:

```ts
public async getReportDocument(input: {
  projectId: string;
  reportId: string;
  fileName: string;
}): Promise<ReportDocumentResponse | null> {
  const response = await this.fetchFn(
    `${this.baseUrl}/internal/v1/projects/${input.projectId}/reports/${input.reportId}/documents/${input.fileName}`
  );
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Report service returned ${response.status}`);
  }

  return {
    contentType: response.headers.get('content-type') ?? 'application/pdf',
    body: Buffer.from(await response.arrayBuffer())
  };
}
```

- [ ] **Step 7: Add public gateway route**

In `src/services/api-gateway/app.ts`:

```ts
app.get('/api/projects/:projectId/reports/:reportId/documents/:fileName', async (request, reply) => {
  const params = z.object({
    projectId: z.string().min(1),
    reportId: z.string().min(1),
    fileName: z.string().regex(/^[a-z0-9-]+\.pdf$/)
  }).parse(request.params);

  const document = await reportClient.getReportDocument(params);
  if (!document) {
    return reply.status(404).send({ error: 'not_found' });
  }

  return reply
    .header('content-type', document.contentType)
    .header('content-disposition', `inline; filename="${params.fileName}"`)
    .send(document.body);
});
```

- [ ] **Step 8: Run route tests**

Run:

```powershell
npm test -- src/services/report-service/app.test.ts src/services/api-gateway/app.test.ts src/services/api-gateway/report-client.test.ts
npm run build
```

Expected result: PASS.

---

### Task 6: Frontend Document Cards

**Files:**
- Modify: `frontend/src/report-viewer.ts`
- Modify: `frontend/src/report-viewer.test.ts`
- Modify: `frontend/src/main.ts`
- Modify: `frontend/src/styles.css`

- [ ] **Step 1: Write RED frontend report viewer tests**

Replace the "shows where a completed report was saved" test in `frontend/src/report-viewer.test.ts` with:

```ts
it('renders seven PDF document cards with browser-openable links', () => {
  const html = renderReportDocument({
    status: 'completed',
    reportId: 'report_123',
    artifacts: {},
    evidence: [],
    documents: [
      {
        key: 'overview',
        title: 'Project overview',
        fileName: 'overview.pdf',
        mimeType: 'application/pdf',
        status: 'completed',
        sizeBytes: 2048,
        url: '/api/projects/project_123/reports/report_123/documents/overview.pdf'
      }
    ]
  });

  expect(html).toContain('Project documents');
  expect(html).toContain('overview.pdf');
  expect(html).toContain('target="_blank"');
  expect(html).toContain('/api/projects/project_123/reports/report_123/documents/overview.pdf');
});
```

- [ ] **Step 2: Run RED frontend test**

Run:

```powershell
npm test -- frontend/src/report-viewer.test.ts
```

Expected result: FAIL because the frontend report type does not include `documents` and the renderer still shows inline markdown sections.

- [ ] **Step 3: Extend frontend report types**

In `frontend/src/report-viewer.ts`:

```ts
export type ReportDocumentView = {
  key: string;
  title: string;
  fileName: string;
  mimeType: string;
  status: string;
  sizeBytes?: number | null;
  url?: string;
  errorMessage?: string;
};

export type ProjectReportView = {
  status: string;
  reportId?: string;
  artifacts: ReportArtifacts;
  evidence: Array<Record<string, unknown>>;
  documents?: ReportDocumentView[];
};
```

- [ ] **Step 4: Render document cards**

In `frontend/src/report-viewer.ts`, change `renderReportDocument()` so completed reports with documents return:

```ts
const documents = report.documents ?? [];
if (documents.length > 0) {
  return `
    <div class="report-document">
      ${renderReportLocation(report)}
      <section class="report-documents">
        <header>
          <strong>Project documents</strong>
          <span>${documents.length} PDF files</span>
        </header>
        <div class="report-document-grid">
          ${documents.map(renderDocumentCard).join('')}
        </div>
      </section>
    </div>
  `;
}
```

Add:

```ts
function renderDocumentCard(document: ReportDocumentView): string {
  const size = typeof document.sizeBytes === 'number' ? `${Math.ceil(document.sizeBytes / 1024)} KB` : 'size pending';
  const disabled = document.status !== 'completed' || !document.url;
  const action = disabled
    ? `<span class="document-card-state">${escapeHtml(document.status)}</span>`
    : `<a href="${escapeHtml(document.url)}" target="_blank" rel="noopener">Open PDF</a>`;

  return `
    <article class="document-card" data-document-key="${escapeHtml(document.key)}">
      <div>
        <strong>${escapeHtml(document.title)}</strong>
        <span>${escapeHtml(document.fileName)} - ${escapeHtml(size)}</span>
      </div>
      ${action}
    </article>
  `;
}
```

- [ ] **Step 5: Update report location text**

In `renderReportLocation()`, change the storage line:

```ts
<span>Storage: <code>STORAGE_ROOT/reports/${escapeHtml(report.reportId)}</code></span>
```

- [ ] **Step 6: Update frontend state type and URL mapping**

In `frontend/src/main.ts`, extend `ProjectReport`:

```ts
documents?: Array<{
  key: string;
  title: string;
  fileName: string;
  mimeType: string;
  status: string;
  storagePath?: string | null;
  sizeBytes?: number | null;
  url?: string;
  errorMessage?: string;
}>;
```

After `loadReport()` and `pollReportStatus()` assign a report, normalize document URLs:

```ts
function withDocumentUrls(report: ProjectReport): ProjectReport {
  if (!report.reportId || !state.projectId) {
    return report;
  }

  return {
    ...report,
    documents: report.documents?.map((document) => ({
      ...document,
      url: document.url ?? `/api/projects/${state.projectId}/reports/${report.reportId}/documents/${document.fileName}`
    }))
  };
}
```

Use:

```ts
state.report = withDocumentUrls(await api<ProjectReport>(`/api/projects/${state.projectId}/report`));
```

- [ ] **Step 7: Add document card CSS**

In `frontend/src/styles.css`, add:

```css
.report-documents {
  display: grid;
  gap: 14px;
}

.report-documents header,
.document-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.report-document-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}

.document-card {
  min-height: 88px;
  border: 1px solid #d7e1e8;
  border-radius: 8px;
  padding: 14px;
  background: #ffffff;
}

.document-card strong,
.document-card span {
  display: block;
}

.document-card a,
.document-card-state {
  white-space: nowrap;
}
```

- [ ] **Step 8: Run frontend tests and build**

Run:

```powershell
npm test -- frontend/src/report-viewer.test.ts
npm run frontend:build
```

Expected result: PASS.

---

### Task 7: Runtime Verification And Browser Check

**Files:**
- Modify after verification: `docs/change-contracts/2026-06-27-project-document-pdf-package.md`
- Modify after verification: `PROJECT_CONTEXT.md`

- [ ] **Step 1: Run complete local checks**

Run:

```powershell
npm test -- src/services/report-service/report-repository.test.ts src/services/report-service/evidence-snippets.test.ts src/services/report-service/document-content-builder.test.ts src/services/report-service/report-document-storage.test.ts src/services/report-service/plantuml-renderer.test.ts src/services/report-service/report-pdf-renderer.test.ts src/services/report-service/report-generator.test.ts src/services/report-service/report-worker.test.ts src/services/report-service/app.test.ts src/services/api-gateway/report-client.test.ts src/services/api-gateway/app.test.ts frontend/src/report-viewer.test.ts
npm run build
npm run frontend:build
docker compose --profile local-ai config --quiet
```

Expected result: all commands exit with code `0`.

- [ ] **Step 2: Rebuild touched services**

Run:

```powershell
docker compose up -d --build migrate api-gateway report-service frontend
```

Expected result: containers build and start. If `indexer-service`, `retrieval-service`, or `embedding-service` are down, run:

```powershell
docker compose --profile local-ai up -d --build
```

- [ ] **Step 3: Generate a report package through API**

Use the current indexed project id from the UI or from:

```powershell
Invoke-RestMethod http://localhost:4000/api/projects | ConvertTo-Json -Depth 8
```

Then run:

```powershell
$projectList = Invoke-RestMethod http://localhost:4000/api/projects
$projectId = $projectList.projects[0].id
Invoke-RestMethod -Method Post "http://localhost:4000/api/projects/$projectId/report"
```

Poll:

```powershell
Invoke-RestMethod "http://localhost:4000/api/projects/$projectId/report" | ConvertTo-Json -Depth 8
```

Expected result: status becomes `completed`, and `documents` contains seven records with `status: completed`, `mimeType: application/pdf`, and non-empty `storagePath`.

- [ ] **Step 4: Verify PDF route bytes**

Run:

```powershell
$report = Invoke-RestMethod "http://localhost:4000/api/projects/$projectId/report"
$reportId = $report.reportId
Invoke-WebRequest "http://localhost:4000/api/projects/$projectId/reports/$reportId/documents/architecture.pdf" -OutFile "$env:TEMP\architecture.pdf"
Get-Item "$env:TEMP\architecture.pdf" | Select-Object Name,Length
```

Expected result: `architecture.pdf` exists and `Length` is greater than `1000`.

- [ ] **Step 5: Visually verify in browser**

Open `http://localhost:3000/`, select the project, press the report load button, and confirm:

- the report progress tracker reaches completed;
- seven document cards are visible;
- each completed card has an `Open PDF` link;
- `architecture.pdf`, `functional-flow.pdf`, and `deployment-operations.pdf` open in separate browser tabs;
- PDFs show readable text and diagram images or clear diagram notes;
- no inline full class or full file dump appears in PDF evidence.

- [ ] **Step 6: Render a PDF page to image when Poppler is available**

Run:

```powershell
pdftoppm -png "$env:TEMP\architecture.pdf" "$env:TEMP\architecture-page"
```

Expected result: one or more PNG files appear. Inspect the first PNG and confirm text is not clipped, diagram content is visible, and page numbers are not overlapping body text. If `pdftoppm` is unavailable, record that visual verification was done through the browser PDF viewer.

- [ ] **Step 7: Verify language-neutral behavior**

Use an indexed non-Java project or import a small zip containing TypeScript, Python, or Go files. Generate the report package and confirm:

```powershell
Invoke-RestMethod "http://localhost:4000/api/projects/$projectId/report" | ConvertTo-Json -Depth 8
```

Expected result: `data-models.pdf` and `api-integrations.pdf` are generated from generic signals such as `interface`, `type`, `struct`, `route`, `handler`, `schema`, `Docker`, or `README`, not from Java-only keywords.

- [ ] **Step 8: Update contract and project context**

In `docs/change-contracts/2026-06-27-project-document-pdf-package.md`, replace the implementation sections with exact changed files and verification results:

```md
## Actual Changes

- Added seven-document PDF metadata and storage-backed document generation.
- Added bounded evidence snippets and language-neutral document retrieval plans.
- Added PlantUML SVG rendering with deterministic fallback.
- Added API Gateway/report-service PDF streaming routes.
- Replaced inline report preview with PDF document cards.

## Verification Results

- `npm test -- ...`: passed.
- `npm run build`: passed.
- `npm run frontend:build`: passed.
- `docker compose --profile local-ai config --quiet`: passed.
- Browser check: seven PDF links opened from `http://localhost:3000/`.

## Deviations

- No scope deviations were observed.
```

In `PROJECT_CONTEXT.md`, add current-state bullets for:

- seven PDF report documents;
- report PDF storage under `STORAGE_ROOT/reports`;
- public PDF document route;
- rendered PlantUML diagram embedding/fallback;
- frontend document cards.

- [ ] **Step 9: Final diff checks**

Run:

```powershell
git diff --check
git status --short
```

Expected result: `git diff --check` prints no whitespace errors. `git status --short` shows only intended files plus existing unrelated workspace changes.

---

## Self-Review Checklist

- Spec coverage: document set, no code map, short evidence snippets, language neutrality, rendered PlantUML diagrams, storage paths, API links, frontend cards, and error handling are covered by Tasks 1 through 7.
- Type consistency: `ReportDocumentMetadata`, `GeneratedReport`, repository `documents`, worker `documents`, and frontend `documents` names match across tasks.
- Risk coverage: Cyrillic-capable fonts, PlantUML fallback, partial diagram failure, PDF route `404`, and browser visual checks are included.
