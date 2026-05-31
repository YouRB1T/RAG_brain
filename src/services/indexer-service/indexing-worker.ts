import { Worker, type ConnectionOptions } from 'bullmq';
import { z } from 'zod';
import type { ServiceConfig } from '../../shared/config.js';
import { deepIndexingQueueName, quickIndexingQueueName } from '../../shared/queue/indexing-queue.js';
import type { DeepIndexerRunner, DeepIndexResult } from './deep-indexer.js';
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
const deepIndexPayloadSchema = quickIndexPayloadSchema;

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

export function createDeepIndexWorkerProcessor(
  deepIndexer: DeepIndexerRunner
): (job: WorkerJobLike) => Promise<DeepIndexResult> {
  return async (job) => {
    const parsed = deepIndexPayloadSchema.safeParse(job.data);
    if (job.name !== 'deep-index' || !job.id || !parsed.success) {
      throw new Error('deep-index job payload is invalid');
    }

    return deepIndexer.run({
      projectId: parsed.data.projectId,
      jobId: job.id,
      snapshotPath: parsed.data.snapshotPath
    });
  };
}

export function createDeepIndexWorker(
  config: ServiceConfig,
  deepIndexer: DeepIndexerRunner
): Worker<unknown, DeepIndexResult> {
  const connection: ConnectionOptions = {
    url: config.redisUrl,
    maxRetriesPerRequest: null
  };

  return new Worker(deepIndexingQueueName, createDeepIndexWorkerProcessor(deepIndexer), {
    connection
  });
}
