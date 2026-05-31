import { describe, expect, it } from 'vitest';
import type {
  ImportGitInput,
  ImportGitResult,
  ImportServiceClient,
  ImportZipInput,
  ImportZipResult
} from './import-client.js';
import type { OrchestratorServiceClient, ProjectStatusResult } from './orchestrator-client.js';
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
      jobs: { queued: 2 }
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
      jobs: { queued: 2 }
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
