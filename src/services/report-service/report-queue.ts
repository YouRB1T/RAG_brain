import { Queue, type ConnectionOptions } from 'bullmq';
import type { ServiceConfig } from '../../shared/config.js';
import { reportQueueName } from './report-worker.js';

export type ReportJobInput = {
  projectId: string;
  reportId: string;
};

export class BullMqReportQueue {
  private readonly queue: Queue;

  public constructor(config: ServiceConfig) {
    const connection: ConnectionOptions = {
      url: config.redisUrl,
      maxRetriesPerRequest: null
    };
    this.queue = new Queue(reportQueueName, { connection });
  }

  public async publishReportJob(input: ReportJobInput): Promise<void> {
    await this.queue.add('report', input, {
      jobId: input.reportId,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000
      }
    });
  }

  public async close(): Promise<void> {
    await this.queue.close();
  }
}
