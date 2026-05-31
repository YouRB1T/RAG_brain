import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createServiceApp, loadServiceConfig } from '../../shared/index.js';
import type { ReportRecord } from './report-repository.js';

export type ReportStore = {
  createReport(projectId: string): Promise<ReportRecord>;
  getLatestReport(projectId: string): Promise<ReportRecord | null>;
};

export type ReportQueuePublisher = {
  publishReportJob(input: { projectId: string; reportId: string }): Promise<void>;
};

export type CreateReportServiceAppOptions = {
  store: ReportStore;
  queue: ReportQueuePublisher;
  env?: NodeJS.ProcessEnv;
};

const projectParamsSchema = z.object({
  projectId: z.string().min(1)
});

export function createReportServiceApp(options: CreateReportServiceAppOptions): FastifyInstance {
  const app = createServiceApp(loadServiceConfig('report-service', options.env));

  app.post('/internal/v1/projects/:projectId/report', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const report = await options.store.createReport(params.projectId);
    await options.queue.publishReportJob({
      projectId: params.projectId,
      reportId: report.id
    });

    return reply.status(202).send({
      projectId: params.projectId,
      reportId: report.id,
      status: report.status
    });
  });

  app.get('/internal/v1/projects/:projectId/report', async (request, reply) => {
    const params = projectParamsSchema.parse(request.params);
    const report = await options.store.getLatestReport(params.projectId);
    if (!report) {
      return reply.status(404).send({
        error: 'not_found',
        projectId: params.projectId
      });
    }

    return {
      projectId: params.projectId,
      reportId: report.id,
      status: report.status,
      artifacts: report.artifacts,
      evidence: report.evidence,
      errorMessage: report.errorMessage
    };
  });

  return app;
}
