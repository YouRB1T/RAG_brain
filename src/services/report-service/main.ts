import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { createReportServiceApp } from './app.js';
import { CliPlantUmlRenderer, DeterministicPlantUmlRenderer } from './plantuml-renderer.js';
import { PdfDocumentRenderer } from './report-pdf-renderer.js';
import { BullMqReportQueue } from './report-queue.js';
import { ReportDocumentStorage } from './report-document-storage.js';
import { EvidenceReportGenerator } from './report-generator.js';
import { ReportRepository } from './report-repository.js';
import { ReportRetrievalClient } from './retrieval-client.js';
import { createReportWorker } from './report-worker.js';

const config = loadServiceConfig('report-service');
const pool = createPostgresPool(config);
const repository = new ReportRepository(pool);
const queue = new BullMqReportQueue(config);
const storage = new ReportDocumentStorage(config.storageRoot);
const pdfRenderer = new PdfDocumentRenderer({
  regular: config.pdfFontRegularPath ?? undefined,
  bold: config.pdfFontBoldPath ?? undefined
});
const plantUmlRenderer = config.plantumlCommand
  ? new CliPlantUmlRenderer(config.plantumlCommand)
  : new DeterministicPlantUmlRenderer();
const generator = new EvidenceReportGenerator(
  new ReportRetrievalClient(config.retrievalServiceUrl),
  storage,
  pdfRenderer,
  plantUmlRenderer
);
const app = createReportServiceApp({ store: repository, queue, documentStorage: storage });
const worker = createReportWorker(config, repository, generator);

worker.on('failed', (job, error) => {
  app.log.error({ jobId: job?.id, error }, 'report job failed');
});

await app.listen({ host: config.host, port: config.port });
