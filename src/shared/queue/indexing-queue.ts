import { Queue, type ConnectionOptions } from 'bullmq';
import type { ServiceConfig } from '../config.js';
import type { JobRecord, JobType } from '../database/job-repository.js';

export const quickIndexingQueueName = 'indexing.quick';
export const deepIndexingQueueName = 'indexing.deep';

export class BullMqIndexingQueuePublisher {
  private readonly queues: Map<string, Queue>;

  public constructor(config: ServiceConfig) {
    const connection: ConnectionOptions = {
      url: config.redisUrl,
      maxRetriesPerRequest: null
    };

    this.queues = new Map([
      [quickIndexingQueueName, new Queue(quickIndexingQueueName, { connection })],
      [deepIndexingQueueName, new Queue(deepIndexingQueueName, { connection })]
    ]);
  }

  public async publishIndexingJobs(jobs: JobRecord[]): Promise<void> {
    for (const job of jobs) {
      const queue = this.queues.get(getIndexingQueueNameForJobType(job.type));
      if (!queue) {
        throw new Error(`No queue configured for job type ${job.type}`);
      }

      await queue.add(job.type, job.payload, {
        jobId: job.id,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000
        }
      });
    }
  }

  public async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
  }
}

export function getIndexingQueueNameForJobType(jobType: JobType): string {
  if (jobType === 'quick-index') {
    return quickIndexingQueueName;
  }

  if (jobType === 'deep-index') {
    return deepIndexingQueueName;
  }

  throw new Error(`Job type ${jobType} is not an indexing job`);
}
