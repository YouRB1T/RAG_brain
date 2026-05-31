import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { createReportServiceApp } from './app.js';
import { BullMqReportQueue } from './report-queue.js';
import { EvidenceReportGenerator } from './report-generator.js';
import { ReportRepository } from './report-repository.js';
import { ReportRetrievalClient } from './retrieval-client.js';
import { createReportWorker } from './report-worker.js';

const config = loadServiceConfig('report-service');
const pool = createPostgresPool(config);
const repository = new ReportRepository(pool);
const queue = new BullMqReportQueue(config);
const generator = new EvidenceReportGenerator(new ReportRetrievalClient(config.retrievalServiceUrl));
const app = createReportServiceApp({ store: repository, queue });
const worker = createReportWorker(config, repository, generator);

worker.on('failed', (job, error) => {
  app.log.error({ jobId: job?.id, error }, 'report job failed');
});

await app.listen({ host: config.host, port: config.port });
