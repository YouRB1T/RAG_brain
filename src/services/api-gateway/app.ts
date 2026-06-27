import type { FastifyInstance } from 'fastify';
import type { FastifyRequest } from 'fastify';
import multipart from '@fastify/multipart';
import { z } from 'zod';
import { buildHealthPayload, createServiceApp, loadServiceConfig } from '../../shared/index.js';
import { HttpImportServiceClient, type ImportServiceClient } from './import-client.js';
import {
  HttpOrchestratorServiceClient,
  type OrchestratorServiceClient
} from './orchestrator-client.js';
import {
  HttpRetrievalServiceClient,
  type RetrievalServiceClient
} from './retrieval-client.js';
import { HttpReportServiceClient, type ReportServiceClient } from './report-client.js';

type RouteStub = {
  method: 'GET' | 'POST';
  path: string;
  endpoint: string;
};

const routeStubs: RouteStub[] = [
  { method: 'POST', path: '/api/projects/:projectId/index', endpoint: 'POST /api/projects/:projectId/index' }
];

export type CreateApiGatewayAppOptions = {
  env?: NodeJS.ProcessEnv;
  importClient?: ImportServiceClient;
  orchestratorClient?: OrchestratorServiceClient;
  retrievalClient?: RetrievalServiceClient;
  reportClient?: ReportServiceClient;
};

const gitImportBodySchema = z.object({
  url: z.string().url()
});
const projectParamsSchema = z.object({ projectId: z.string().min(1) });
const reportDocumentParamsSchema = projectParamsSchema.extend({
  reportId: z.string().min(1),
  fileName: z.string().regex(/^[a-z0-9-]+\.pdf$/)
});
const chunkParamsSchema = projectParamsSchema.extend({ chunkId: z.string().min(1) });
const projectQueryBodySchema = z.object({
  query: z.string().trim().min(1),
  limit: z.number().int().min(1).max(50).optional()
});
const projectRenameBodySchema = z.object({
  displayName: z.string().trim().max(80)
});

export function createApiGatewayApp(options: CreateApiGatewayAppOptions = {}): FastifyInstance {
  const config = loadServiceConfig('api-gateway', options.env);
  const app = createServiceApp(config);
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', '*');
    reply.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
    reply.header('Access-Control-Allow-Headers', 'content-type,authorization');

    if (request.method === 'OPTIONS') {
      return reply.status(204).send();
    }
  });
  void app.register(multipart, {
    limits: {
      files: 1,
      fileSize: 50 * 1024 * 1024
    }
  });
  const importClient = options.importClient ?? new HttpImportServiceClient(config.importServiceUrl);
  const orchestratorClient =
    options.orchestratorClient ?? new HttpOrchestratorServiceClient(config.orchestratorServiceUrl);
  const retrievalClient =
    options.retrievalClient ?? new HttpRetrievalServiceClient(config.retrievalServiceUrl);
  const reportClient = options.reportClient ?? new HttpReportServiceClient(config.reportServiceUrl);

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

  app.post('/api/projects/import/zip', async (request, reply) => {
    const uploadedFile = await readUploadedZipFile(request);
    if (!uploadedFile) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'multipart file field is required'
      });
    }

    const result = await importClient.importZip(uploadedFile);
    return reply.status(202).send(result);
  });

  app.get('/api/projects', async () => {
    return orchestratorClient.listProjects();
  });

  app.get('/api/projects/:projectId/status', async (request, reply) => {
    const params = z.object({ projectId: z.string().min(1) }).parse(request.params);
    const status = await orchestratorClient.getProjectStatus(params.projectId);
    if (!status) {
      return reply.status(404).send({
        error: 'not_found',
        projectId: params.projectId
      });
    }

    return status;
  });

  app.patch('/api/projects/:projectId', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const parsed = projectRenameBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'displayName is required'
      });
    }

    const project = await orchestratorClient.renameProject({
      projectId: params.projectId,
      displayName: parsed.data.displayName
    });
    if (!project) {
      return reply.status(404).send({
        error: 'not_found',
        projectId: params.projectId
      });
    }

    return project;
  });

  app.get('/api/projects/:projectId/files', async (request) => {
    const params = projectParamsSchema.parse(request.params);
    return retrievalClient.listProjectFiles(params.projectId);
  });

  app.get('/api/projects/:projectId/chunks/:chunkId', async (request, reply) => {
    const params = chunkParamsSchema.parse(request.params);
    const chunk = await retrievalClient.getChunk(params);
    if (!chunk) {
      return reply.status(404).send({
        error: 'not_found',
        chunkId: params.chunkId
      });
    }

    return chunk;
  });

  app.get('/api/projects/:projectId/query-history', async (request) => {
    const params = projectParamsSchema.parse(request.params);
    return retrievalClient.listQueryHistory(params.projectId);
  });

  app.post('/api/projects/:projectId/query', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const parsed = projectQueryBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'query is required'
      });
    }

    return retrievalClient.queryProject({
      projectId: params.projectId,
      query: parsed.data.query,
      limit: parsed.data.limit
    });
  });

  app.post('/api/projects/:projectId/report', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const result = await reportClient.createReport(params.projectId);
    return reply.status(202).send(result);
  });

  app.get('/api/projects/:projectId/report', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const report = await reportClient.getReport(params.projectId);
    if (!report) {
      return reply.status(404).send({
        error: 'not_found',
        projectId: params.projectId
      });
    }

    return report;
  });

  app.get('/api/projects/:projectId/reports/:reportId/documents/:fileName', async (request, reply) => {
    const params = reportDocumentParamsSchema.parse(request.params);
    const document = await reportClient.getReportDocument(params);
    if (!document) {
      return reply.status(404).send({ error: 'not_found' });
    }

    return reply
      .header('content-type', document.contentType)
      .header('content-disposition', `inline; filename="${params.fileName}"`)
      .send(document.body);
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

async function readUploadedZipFile(
  request: FastifyRequest
): Promise<{ filename: string; content: Buffer } | null> {
  if (!request.isMultipart()) {
    return null;
  }

  const file = await request.file();
  if (!file || file.fieldname !== 'file' || !file.filename) {
    return null;
  }

  return {
    filename: file.filename,
    content: await file.toBuffer()
  };
}
