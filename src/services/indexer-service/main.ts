import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { IndexerRepository } from '../../shared/database/indexer-repository.js';
import { FileSystemProjectScanner } from './project-scanner.js';
import { QuickIndexer } from './quick-indexer.js';
import { createQuickIndexWorker } from './indexing-worker.js';

const config = loadServiceConfig('indexer-service');
const app = createInternalServiceApp('indexer-service');
const pool = createPostgresPool(config);
const scanner = new FileSystemProjectScanner();
const repository = new IndexerRepository(pool);
const quickIndexer = new QuickIndexer(scanner, repository);
const worker = createQuickIndexWorker(config, quickIndexer);

worker.on('failed', (job, error) => {
  app.log.error({ jobId: job?.id, error }, 'quick index job failed');
});

await app.listen({ host: config.host, port: config.port });
