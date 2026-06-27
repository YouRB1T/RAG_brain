import { Worker, type ConnectionOptions } from 'bullmq';
import { z } from 'zod';
import type { ServiceConfig } from '../../shared/config.js';
import type { ProgressSnapshot } from '../../shared/progress.js';
import type { GeneratedReport } from './report-generator.js';
import type { ReportArtifacts, ReportEvidenceItem } from './report-repository.js';
import type { ReportDocumentMetadata } from './report-documents.js';

export const reportQueueName = 'reports';

type WorkerJobLike = {
  name: string;
  data: unknown;
};

export type ReportWorkerStore = {
  markRunning(reportId: string): Promise<void>;
  updateProgress(input: { reportId: string; progress: ProgressSnapshot }): Promise<void>;
  updateDocuments(input: { reportId: string; documents: ReportDocumentMetadata[] }): Promise<void>;
  saveCompleted(input: {
    projectId: string;
    reportId: string;
    artifacts: ReportArtifacts;
    documents: ReportDocumentMetadata[];
    evidence: ReportEvidenceItem[];
  }): Promise<unknown>;
  markFailed(input: { reportId: string; errorMessage: string }): Promise<void>;
};

export type ReportGenerator = {
  generate(input: {
    projectId: string;
    reportId: string;
    onProgress?: (progress: ProgressSnapshot) => Promise<void>;
    onDocument?: (documents: ReportDocumentMetadata[]) => Promise<void>;
  }): Promise<GeneratedReport>;
};

const reportJobSchema = z.object({
  projectId: z.string().min(1),
  reportId: z.string().min(1)
});

export function createReportWorkerProcessor(
  store: ReportWorkerStore,
  generator: ReportGenerator
): (job: WorkerJobLike) => Promise<GeneratedReport> {
  return async (job) => {
    const parsed = reportJobSchema.safeParse(job.data);
    if (job.name !== 'report' || !parsed.success) {
      throw new Error('report job payload is invalid');
    }

    await store.markRunning(parsed.data.reportId);
    try {
      const generated = await generator.generate({
        projectId: parsed.data.projectId,
        reportId: parsed.data.reportId,
        onProgress: async (progress) => {
          await store.updateProgress({
            reportId: parsed.data.reportId,
            progress
          });
        },
        onDocument: async (documents) => {
          await store.updateDocuments({
            reportId: parsed.data.reportId,
            documents
          });
        }
      });
      await store.saveCompleted({
        projectId: parsed.data.projectId,
        reportId: parsed.data.reportId,
        artifacts: generated.artifacts,
        documents: generated.documents,
        evidence: generated.evidence
      });
      return generated;
    } catch (error) {
      await store.markFailed({
        reportId: parsed.data.reportId,
        errorMessage: error instanceof Error ? error.message : 'unknown report generation error'
      });
      throw error;
    }
  };
}

export function createReportWorker(
  config: ServiceConfig,
  store: ReportWorkerStore,
  generator: ReportGenerator
): Worker<unknown, GeneratedReport> {
  const connection: ConnectionOptions = {
    url: config.redisUrl,
    maxRetriesPerRequest: null
  };

  return new Worker(reportQueueName, createReportWorkerProcessor(store, generator), {
    connection
  });
}
