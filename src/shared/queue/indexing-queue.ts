import { Queue, type ConnectionOptions } from 'bullmq';
import type { ServiceConfig } from '../config.js';
import type { JobRecord } from '../database/job-repository.js';

export const indexingQueueName = 'indexing';

export class BullMqIndexingQueuePublisher {
  private readonly queue: Queue;

  public constructor(config: ServiceConfig) {
    const connection: ConnectionOptions = {
      url: config.redisUrl,
      maxRetriesPerRequest: null
    };

    this.queue = new Queue(indexingQueueName, {
      connection
    });
  }

  public async publishIndexingJobs(jobs: JobRecord[]): Promise<void> {
    for (const job of jobs) {
      await this.queue.add(job.type, job.payload, {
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
    await this.queue.close();
  }
}
