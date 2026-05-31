import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { buildHealthPayload, createServiceApp, loadServiceConfig } from '../../shared/index.js';
import { HttpImportServiceClient, type ImportServiceClient } from './import-client.js';

type RouteStub = {
  method: 'GET' | 'POST';
  path: string;
  endpoint: string;
};

const routeStubs: RouteStub[] = [
  { method: 'POST', path: '/api/projects/import/zip', endpoint: 'POST /api/projects/import/zip' },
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

export type CreateApiGatewayAppOptions = {
  env?: NodeJS.ProcessEnv;
  importClient?: ImportServiceClient;
};

const gitImportBodySchema = z.object({
  url: z.string().url()
});

export function createApiGatewayApp(options: CreateApiGatewayAppOptions = {}): FastifyInstance {
  const config = loadServiceConfig('api-gateway', options.env);
  const app = createServiceApp(config);
  const importClient = options.importClient ?? new HttpImportServiceClient(config.importServiceUrl);

  app.get('/api/health', async () => buildHealthPayload(config));

  app.post('/api/projects/import/git', async (request, reply) => {
    const parsed = gitImportBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'url must be a valid URL'
      });
    }

    const result = await importClient.importGit(parsed.data);
    return reply.status(202).send(result);
  });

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
