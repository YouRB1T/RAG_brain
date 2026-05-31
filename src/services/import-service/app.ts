import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createServiceApp, loadServiceConfig } from '../../shared/index.js';
import type {
  CreateProjectInput,
  ProjectRecord
} from '../../shared/database/project-repository.js';

export type ImportProjectRepository = {
  createProject(input: CreateProjectInput): Promise<ProjectRecord>;
};

export type CreateImportServiceAppOptions = {
  repository: ImportProjectRepository;
  env?: NodeJS.ProcessEnv;
};

const gitImportBodySchema = z.object({
  url: z.string().url()
});

export function createImportServiceApp(options: CreateImportServiceAppOptions): FastifyInstance {
  const app = createServiceApp(loadServiceConfig('import-service', options.env));

  app.post('/internal/v1/import/git', async (request, reply) => {
    const parsed = gitImportBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'url must be a valid URL'
      });
    }

    const project = await options.repository.createProject({
      sourceType: 'git',
      sourceRef: parsed.data.url
    });

    return reply.status(202).send({
      projectId: project.id,
      status: project.status,
      sourceType: project.sourceType,
      sourceRef: project.sourceRef
    });
  });

  return app;
}
