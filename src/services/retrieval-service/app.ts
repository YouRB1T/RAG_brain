import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createServiceApp, loadServiceConfig } from '../../shared/index.js';
import type {
  ChunkDetail,
  LexicalSearchResult,
  QueryHistoryItem,
  ProjectFilesResult
} from '../../shared/database/retrieval-repository.js';
import type { HybridQueryResult } from './hybrid-retriever.js';
import type { ProjectAnswer } from './answering-retriever.js';

export type RetrievalProjectRepository = {
  listProjectFiles(projectId: string): Promise<ProjectFilesResult>;
  getChunk(input: { projectId: string; chunkId: string }): Promise<ChunkDetail | null>;
  lexicalSearch(input: { projectId: string; query: string; limit: number }): Promise<LexicalSearchResult>;
  saveQueryHistory?(input: {
    projectId: string;
    query: string;
    response: (LexicalSearchResult | HybridQueryResult) & { answer?: ProjectAnswer };
  }): Promise<void>;
  listQueryHistory?(projectId: string, limit?: number): Promise<QueryHistoryItem[]>;
};

export type RetrievalQueryService = {
  queryProject(input: {
    projectId: string;
    query: string;
    limit: number;
  }): Promise<(LexicalSearchResult | HybridQueryResult) & { answer?: ProjectAnswer }>;
};

export type CreateRetrievalServiceAppOptions = {
  repository: RetrievalProjectRepository;
  queryService?: RetrievalQueryService;
  env?: NodeJS.ProcessEnv;
};

const projectParamsSchema = z.object({
  projectId: z.string().min(1)
});
const chunkParamsSchema = projectParamsSchema.extend({
  chunkId: z.string().min(1)
});
const queryBodySchema = z.object({
  query: z.string().trim().min(1),
  limit: z.number().int().min(1).max(50).optional().default(10),
  persistHistory: z.boolean().optional().default(true)
});

export function createRetrievalServiceApp(options: CreateRetrievalServiceAppOptions): FastifyInstance {
  const app = createServiceApp(loadServiceConfig('retrieval-service', options.env));

  app.get('/internal/v1/projects/:projectId/files', async (request) => {
    const params = projectParamsSchema.parse(request.params);
    return options.repository.listProjectFiles(params.projectId);
  });

  app.get('/internal/v1/projects/:projectId/chunks/:chunkId', async (request, reply) => {
    const params = chunkParamsSchema.parse(request.params);
    const chunk = await options.repository.getChunk(params);
    if (!chunk) {
      return reply.status(404).send({
        error: 'not_found',
        chunkId: params.chunkId
      });
    }

    return chunk;
  });

  app.get('/internal/v1/projects/:projectId/query-history', async (request) => {
    const params = projectParamsSchema.parse(request.params);
    const history = options.repository.listQueryHistory
      ? await options.repository.listQueryHistory(params.projectId)
      : [];

    return {
      projectId: params.projectId,
      history
    };
  });

  app.post('/internal/v1/projects/:projectId/query', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const parsed = queryBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'query is required'
      });
    }

    const result = await (options.queryService ?? {
      queryProject: (input: { projectId: string; query: string; limit: number }) =>
        options.repository.lexicalSearch(input)
    }).queryProject({
      projectId: params.projectId,
      query: parsed.data.query,
      limit: parsed.data.limit
    });
    if (parsed.data.persistHistory && options.repository.saveQueryHistory) {
      await options.repository.saveQueryHistory({
        projectId: params.projectId,
        query: parsed.data.query,
        response: result
      });
    }

    return result;
  });

  return app;
}
