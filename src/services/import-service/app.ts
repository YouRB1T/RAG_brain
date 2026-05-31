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

export type Snapshotter = {
  cloneGitProject(input: { projectId: string; url: string }): Promise<{ snapshotPath: string }>;
};

export type ImportOrchestratorClient = {
  planIndexing(input: {
    projectId: string;
    snapshotPath: string;
  }): Promise<{ jobs: Array<{ id: string; type: string; status: string }> }>;
};

export type CreateImportServiceAppOptions = {
  repository: ImportProjectRepository;
  snapshotter: Snapshotter;
  orchestratorClient: ImportOrchestratorClient;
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
    const snapshot = await options.snapshotter.cloneGitProject({
      projectId: project.id,
      url: parsed.data.url
    });
    const plan = await options.orchestratorClient.planIndexing({
      projectId: project.id,
      snapshotPath: snapshot.snapshotPath
    });

    return reply.status(202).send({
      projectId: project.id,
      status: 'quick-indexing',
      sourceType: project.sourceType,
      sourceRef: project.sourceRef,
      snapshotPath: snapshot.snapshotPath,
      jobs: plan.jobs
    });
  });

  return app;
}
