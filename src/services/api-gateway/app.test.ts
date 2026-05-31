import { describe, expect, it } from 'vitest';
import type {
  ImportGitInput,
  ImportGitResult,
  ImportServiceClient,
  ImportZipInput,
  ImportZipResult
} from './import-client.js';
import type { OrchestratorServiceClient, ProjectStatusResult } from './orchestrator-client.js';
import type {
  ProjectChunkResult,
  ProjectFilesResult,
  ProjectQueryInput,
  ProjectQueryResult,
  RetrievalServiceClient
} from './retrieval-client.js';
import type {
  CreateReportResult,
  ProjectReportResult,
  ReportServiceClient
} from './report-client.js';
import { createApiGatewayApp } from './app.js';

class FakeImportClient implements ImportServiceClient {
  public readonly gitInputs: ImportGitInput[] = [];
  public readonly zipInputs: ImportZipInput[] = [];

  public async importGit(input: ImportGitInput): Promise<ImportGitResult> {
    this.gitInputs.push(input);
    return {
      projectId: 'project_123',
      status: 'importing',
      sourceType: 'git',
      sourceRef: input.url
    };
  }

  public async importZip(input: ImportZipInput): Promise<ImportZipResult> {
    this.zipInputs.push(input);
    return {
      projectId: 'project_zip',
      status: 'quick-indexing',
      sourceType: 'zip',
      sourceRef: input.filename,
      snapshotPath: '/data/storage/projects/project_zip/source',
      archivePath: '/data/storage/projects/project_zip/upload.zip',
      fileCount: 2
    };
  }
}

class FakeOrchestratorClient implements OrchestratorServiceClient {
  public async getProjectStatus(projectId: string): Promise<ProjectStatusResult | null> {
    if (projectId === 'missing') {
      return null;
    }

    return {
      projectId,
      sourceType: 'git',
      sourceRef: 'https://github.com/example/project.git',
      status: 'quick-indexing',
      jobs: { queued: 1, waiting: 1 }
    };
  }
}

class FakeRetrievalClient implements RetrievalServiceClient {
  public readonly queries: ProjectQueryInput[] = [];

  public async listProjectFiles(projectId: string): Promise<ProjectFilesResult> {
    return {
      projectId,
      files: [
        {
          id: 'file_1',
          path: 'src/index.ts',
          language: 'typescript',
          fileHash: 'a'.repeat(64),
          sizeBytes: 42
        }
      ]
    };
  }

  public async getChunk(input: { projectId: string; chunkId: string }): Promise<ProjectChunkResult | null> {
    if (input.chunkId === 'missing') {
      return null;
    }

    return {
      id: input.chunkId,
      projectId: input.projectId,
      fileId: 'file_1',
      filePath: 'src/index.ts',
      language: 'typescript',
      startLine: 1,
      endLine: 3,
      text: 'function router() {}',
      chunkHash: 'b'.repeat(64)
    };
  }

  public async queryProject(input: ProjectQueryInput): Promise<ProjectQueryResult> {
    this.queries.push(input);
    return {
      projectId: input.projectId,
      mode: 'lexical',
      results: [
        {
          chunkId: 'chunk_1',
          fileId: 'file_1',
          filePath: 'src/index.ts',
          language: 'typescript',
          startLine: 1,
          endLine: 3,
          text: `matched ${input.query}`,
          score: 1
        }
      ]
    };
  }
}

class FakeReportClient implements ReportServiceClient {
  public readonly createdProjectIds: string[] = [];

  public async createReport(projectId: string): Promise<CreateReportResult> {
    this.createdProjectIds.push(projectId);
    return {
      projectId,
      reportId: 'report_1',
      status: 'queued'
    };
  }

  public async getReport(projectId: string): Promise<ProjectReportResult | null> {
    if (projectId === 'missing') {
      return null;
    }

    return {
      projectId,
      reportId: 'report_1',
      status: 'completed',
      artifacts: { overviewMd: '# Overview' },
      evidence: [{ chunkId: 'chunk_1' }],
      errorMessage: null
    };
  }
}

describe('api gateway app', () => {
  it('exposes public health', async () => {
    const app = createApiGatewayApp({ orchestratorClient: new FakeOrchestratorClient() });

    const response = await app.inject({ method: 'GET', url: '/api/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      service: 'api-gateway',
      status: 'ok'
    });
  });

  it('exposes project status from orchestrator-service', async () => {
    const app = createApiGatewayApp({ orchestratorClient: new FakeOrchestratorClient() });

    const response = await app.inject({
      method: 'GET',
      url: '/api/projects/project_123/status'
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      status: 'quick-indexing',
      jobs: { queued: 1, waiting: 1 }
    });
  });

  it('returns 404 for missing project status', async () => {
    const app = createApiGatewayApp({ orchestratorClient: new FakeOrchestratorClient() });

    const response = await app.inject({
      method: 'GET',
      url: '/api/projects/missing/status'
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: 'not_found' });
  });

  it('delegates Git import to import-service', async () => {
    const importClient = new FakeImportClient();
    const app = createApiGatewayApp({ importClient });

    const response = await app.inject({
      method: 'POST',
      url: '/api/projects/import/git',
      payload: { url: 'https://github.com/example/project.git' }
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      status: 'importing',
      sourceType: 'git'
    });
    expect(importClient.gitInputs).toEqual([{ url: 'https://github.com/example/project.git' }]);
  });

  it('rejects invalid Git import requests before calling import-service', async () => {
    const importClient = new FakeImportClient();
    const app = createApiGatewayApp({ importClient });

    const response = await app.inject({
      method: 'POST',
      url: '/api/projects/import/git',
      payload: { url: 'nope' }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_request' });
    expect(importClient.gitInputs).toEqual([]);
  });

  it('delegates zip imports to import-service', async () => {
    const importClient = new FakeImportClient();
    const app = createApiGatewayApp({ importClient });
    const upload = createMultipartBody('file', 'demo.zip', Buffer.from('zip-bytes'));

    const response = await app.inject({
      method: 'POST',
      url: '/api/projects/import/zip',
      headers: upload.headers,
      payload: upload.payload
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toMatchObject({
      projectId: 'project_zip',
      sourceType: 'zip',
      sourceRef: 'demo.zip',
      fileCount: 2
    });
    expect(importClient.zipInputs).toEqual([
      {
        filename: 'demo.zip',
        content: Buffer.from('zip-bytes')
      }
    ]);
  });

  it('rejects zip imports without a multipart file', async () => {
    const importClient = new FakeImportClient();
    const app = createApiGatewayApp({ importClient });

    const response = await app.inject({
      method: 'POST',
      url: '/api/projects/import/zip',
      payload: {}
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_request' });
    expect(importClient.zipInputs).toEqual([]);
  });

  it('delegates files, chunks, and query routes to retrieval-service', async () => {
    const retrievalClient = new FakeRetrievalClient();
    const app = createApiGatewayApp({ retrievalClient });

    const files = await app.inject({
      method: 'GET',
      url: '/api/projects/project_123/files'
    });
    const chunk = await app.inject({
      method: 'GET',
      url: '/api/projects/project_123/chunks/chunk_1'
    });
    const query = await app.inject({
      method: 'POST',
      url: '/api/projects/project_123/query',
      payload: { query: 'router', limit: 3 }
    });

    expect(files.statusCode).toBe(200);
    expect(files.json()).toMatchObject({ files: [{ path: 'src/index.ts' }] });
    expect(chunk.statusCode).toBe(200);
    expect(chunk.json()).toMatchObject({ id: 'chunk_1', text: 'function router() {}' });
    expect(query.statusCode).toBe(200);
    expect(query.json()).toMatchObject({ mode: 'lexical', results: [{ text: 'matched router' }] });
    expect(retrievalClient.queries).toEqual([
      {
        projectId: 'project_123',
        query: 'router',
        limit: 3
      }
    ]);
  });

  it('returns 404 for missing chunks and rejects empty queries', async () => {
    const app = createApiGatewayApp({ retrievalClient: new FakeRetrievalClient() });

    const missing = await app.inject({
      method: 'GET',
      url: '/api/projects/project_123/chunks/missing'
    });
    const invalid = await app.inject({
      method: 'POST',
      url: '/api/projects/project_123/query',
      payload: { query: '' }
    });

    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toMatchObject({ error: 'not_found' });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toMatchObject({ error: 'invalid_request' });
  });

  it('delegates report creation and reads to report-service', async () => {
    const reportClient = new FakeReportClient();
    const app = createApiGatewayApp({ reportClient });

    const created = await app.inject({
      method: 'POST',
      url: '/api/projects/project_123/report'
    });
    const latest = await app.inject({
      method: 'GET',
      url: '/api/projects/project_123/report'
    });

    expect(created.statusCode).toBe(202);
    expect(created.json()).toMatchObject({
      projectId: 'project_123',
      reportId: 'report_1',
      status: 'queued'
    });
    expect(reportClient.createdProjectIds).toEqual(['project_123']);
    expect(latest.statusCode).toBe(200);
    expect(latest.json()).toMatchObject({
      status: 'completed',
      artifacts: { overviewMd: '# Overview' }
    });
  });

  it('returns 404 when a report is missing', async () => {
    const app = createApiGatewayApp({ reportClient: new FakeReportClient() });

    const response = await app.inject({
      method: 'GET',
      url: '/api/projects/missing/report'
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: 'not_found' });
  });
});

function createMultipartBody(fieldName: string, filename: string, content: Buffer) {
  const boundary = '----vibe-rag-test-boundary';
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: application/zip\r\n\r\n`
    ),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ]);

  return {
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`
    },
    payload
  };
}
