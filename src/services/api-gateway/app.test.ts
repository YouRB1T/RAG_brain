import { describe, expect, it } from 'vitest';
import { createApiGatewayApp } from './app.js';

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
