import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createServiceApp, loadServiceConfig } from '../../shared/index.js';
import type { EmbeddingResult } from '../../shared/embedding/types.js';

export type EmbeddingProvider = {
  embed(texts: string[]): Promise<EmbeddingResult>;
};

export type CreateEmbeddingServiceAppOptions = {
  provider: EmbeddingProvider;
  env?: NodeJS.ProcessEnv;
};

const embedBodySchema = z.object({
  texts: z.array(z.string().min(1)).min(1).max(128)
});

export function createEmbeddingServiceApp(options: CreateEmbeddingServiceAppOptions): FastifyInstance {
  const app = createServiceApp(loadServiceConfig('embedding-service', options.env));

  app.post('/internal/v1/embed', async (request, reply) => {
    const parsed = embedBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'texts must be a non-empty array'
      });
    }

    return options.provider.embed(parsed.data.texts);
  });

  return app;
}
