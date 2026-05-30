import type { FastifyInstance } from 'fastify';
import { buildHealthPayload, createServiceApp, loadServiceConfig } from '../../shared/index.js';

type RouteStub = {
  method: 'GET' | 'POST';
  path: string;
  endpoint: string;
};

const routeStubs: RouteStub[] = [
  { method: 'POST', path: '/api/projects/import/zip', endpoint: 'POST /api/projects/import/zip' },
  { method: 'POST', path: '/api/projects/import/git', endpoint: 'POST /api/projects/import/git' },
  { method: 'GET', path: '/api/projects/:projectId/status', endpoint: 'GET /api/projects/:projectId/status' },
  { method: 'POST', path: '/api/projects/:projectId/index', endpoint: 'POST /api/projects/:projectId/index' },
  { method: 'POST', path: '/api/projects/:projectId/query', endpoint: 'POST /api/projects/:projectId/query' },
  { method: 'POST', path: '/api/projects/:projectId/report', endpoint: 'POST /api/projects/:projectId/report' },
  { method: 'GET', path: '/api/projects/:projectId/report', endpoint: 'GET /api/projects/:projectId/report' },
  { method: 'GET', path: '/api/projects/:projectId/files', endpoint: 'GET /api/projects/:projectId/files' },
  {
    method: 'GET',
    path: '/api/projects/:projectId/chunks/:chunkId',
    endpoint: 'GET /api/projects/:projectId/chunks/:chunkId'
  }
];

export function createApiGatewayApp(env: NodeJS.ProcessEnv = process.env): FastifyInstance {
  const config = loadServiceConfig('api-gateway', env);
  const app = createServiceApp(config);

  app.get('/api/health', async () => buildHealthPayload(config));

  for (const route of routeStubs) {
    app.route({
      method: route.method,
      url: route.path,
      handler: async (_request, reply) => {
        return reply.status(501).send({
          error: 'not_implemented',
          endpoint: route.endpoint
        });
      }
    });
  }

  return app;
}
