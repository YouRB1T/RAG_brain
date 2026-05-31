import { Worker, type ConnectionOptions } from 'bullmq';
import { z } from 'zod';
import type { ServiceConfig } from '../../shared/config.js';
import { quickIndexingQueueName } from '../../shared/queue/indexing-queue.js';
import type { QuickIndexerRunner, QuickIndexResult } from './quick-indexer.js';

type WorkerJobLike = {
  id?: string;
  name: string;
  data: unknown;
};

const quickIndexPayloadSchema = z.object({
  projectId: z.string().min(1),
  snapshotPath: z.string().min(1)
});

export function createQuickIndexWorkerProcessor(
  quickIndexer: QuickIndexerRunner
): (job: WorkerJobLike) => Promise<QuickIndexResult> {
  return async (job) => {
    const parsed = quickIndexPayloadSchema.safeParse(job.data);
    if (job.name !== 'quick-index' || !job.id || !parsed.success) {
      throw new Error('quick-index job payload is invalid');
    }

    return quickIndexer.run({
      projectId: parsed.data.projectId,
      jobId: job.id,
      snapshotPath: parsed.data.snapshotPath
    });
  };
}

export function createQuickIndexWorker(
  config: ServiceConfig,
  quickIndexer: QuickIndexerRunner
): Worker<unknown, QuickIndexResult> {
  const connection: ConnectionOptions = {
    url: config.redisUrl,
    maxRetriesPerRequest: null
  };

  return new Worker(quickIndexingQueueName, createQuickIndexWorkerProcessor(quickIndexer), {
    connection
  });
}
