import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createServiceApp, loadServiceConfig } from '../../shared/index.js';
import type {
  CreateIndexingPlanInput,
  JobRecord
} from '../../shared/database/job-repository.js';
import type {
  ProjectSummary,
  ProjectStatusSummary
} from '../../shared/database/project-repository.js';

export type IndexingJobRepository = {
  createIndexingPlan(input: CreateIndexingPlanInput): Promise<JobRecord[]>;
};

export type ProjectStatusRepository = {
  listProjects(): Promise<ProjectSummary[]>;
  getProjectStatus(projectId: string): Promise<ProjectStatusSummary | null>;
  renameProject(input: { projectId: string; displayName: string }): Promise<ProjectSummary | null>;
};

export type QueuePublisher = {
  publishIndexingJobs(jobs: JobRecord[]): Promise<void>;
};

export type CreateOrchestratorServiceAppOptions = {
  jobRepository: IndexingJobRepository;
  projectRepository: ProjectStatusRepository;
  queuePublisher: QueuePublisher;
  env?: NodeJS.ProcessEnv;
};

const indexingPlanBodySchema = z.object({
  projectId: z.string().min(1),
  snapshotPath: z.string().min(1)
});
const projectParamsSchema = z.object({ projectId: z.string().min(1) });
const projectRenameBodySchema = z.object({
  displayName: z.string().trim().max(80)
});

export function createOrchestratorServiceApp(
  options: CreateOrchestratorServiceAppOptions
): FastifyInstance {
  const app = createServiceApp(loadServiceConfig('orchestrator-service', options.env));

  app.post('/internal/v1/indexing/plan', async (request, reply) => {
    const parsed = indexingPlanBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'projectId and snapshotPath are required'
      });
    }

    const jobs = await options.jobRepository.createIndexingPlan(parsed.data);
    await options.queuePublisher.publishIndexingJobs(
      jobs.filter((job) => job.status === 'queued')
    );

    return reply.status(202).send({
      projectId: parsed.data.projectId,
      jobs: jobs.map((job) => ({
        id: job.id,
        type: job.type,
        status: job.status
      }))
    });
  });

  app.get('/internal/v1/projects', async () => {
    return {
      projects: await options.projectRepository.listProjects()
    };
  });

  app.get('/internal/v1/projects/:projectId/status', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const status = await options.projectRepository.getProjectStatus(params.projectId);

    if (!status) {
      return reply.status(404).send({
        error: 'not_found',
        projectId: params.projectId
      });
    }

    return status;
  });

  app.patch('/internal/v1/projects/:projectId', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const parsed = projectRenameBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'displayName is required'
      });
    }

    const project = await options.projectRepository.renameProject({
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

  return app;
}
