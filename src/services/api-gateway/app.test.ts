import { describe, expect, it } from 'vitest';
import type { ImportGitInput, ImportGitResult, ImportServiceClient } from './import-client.js';
import { createApiGatewayApp } from './app.js';

class FakeImportClient implements ImportServiceClient {
  public readonly inputs: ImportGitInput[] = [];

  public async importGit(input: ImportGitInput): Promise<ImportGitResult> {
    this.inputs.push(input);
    return {
      projectId: 'project_123',
      status: 'importing',
      sourceType: 'git',
      sourceRef: input.url
    };
  }
}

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
    expect(importClient.inputs).toEqual([{ url: 'https://github.com/example/project.git' }]);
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
    expect(importClient.inputs).toEqual([]);
  });
});
