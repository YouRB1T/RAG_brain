import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createServiceApp, loadServiceConfig } from '../../shared/index.js';
import type { ReportRecord } from './report-repository.js';

export type ReportStore = {
  createReport(projectId: string): Promise<ReportRecord>;
  getLatestReport(projectId: string): Promise<ReportRecord | null>;
  getReport(projectId: string, reportId: string): Promise<ReportRecord | null>;
};

export type ReportQueuePublisher = {
  publishReportJob(input: { projectId: string; reportId: string }): Promise<void>;
};

export type CreateReportServiceAppOptions = {
  store: ReportStore;
  queue: ReportQueuePublisher;
  documentStorage?: {
    readDocument(storagePath: string): Promise<Buffer>;
  };
  env?: NodeJS.ProcessEnv;
};

const projectParamsSchema = z.object({
  projectId: z.string().min(1)
});

const documentParamsSchema = z.object({
  projectId: z.string().min(1),
  reportId: z.string().min(1),
  fileName: z.string().regex(/^[a-z0-9-]+\.pdf$/)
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
      status: report.status,
      progress: report.progress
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
      documents: report.documents,
      progress: report.progress,
      errorMessage: report.errorMessage
    };
  });

  app.get('/internal/v1/projects/:projectId/reports/:reportId/documents/:fileName', async (request, reply) => {
    const params = documentParamsSchema.parse(request.params);
    const report = await options.store.getReport(params.projectId, params.reportId);
    const document = report?.documents.find((item) => item.fileName === params.fileName);
    if (!document?.storagePath || document.status !== 'completed' || !options.documentStorage) {
      return reply.status(404).send({ error: 'not_found' });
    }

    const body = await options.documentStorage.readDocument(document.storagePath);
    return reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `inline; filename="${document.fileName}"`)
      .send(body);
  });

  return app;
}
