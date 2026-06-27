import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { IndexerRepository } from '../../shared/database/indexer-repository.js';
import { HttpEmbeddingClient } from '../../shared/embedding/embedding-client.js';
import { BullMqIndexingQueuePublisher } from '../../shared/queue/indexing-queue.js';
import { QdrantVectorStore } from '../../shared/vector/qdrant-vector-store.js';
import { ChunkVectorIndexer } from './chunk-vector-indexer.js';
import { DeepIndexer, FileSystemSourceFileReader } from './deep-indexer.js';
import { LineChunker } from './line-chunker.js';
import { FileSystemProjectScanner } from './project-scanner.js';
import { QuickIndexer } from './quick-indexer.js';
import { createDeepIndexWorker, createQuickIndexWorker } from './indexing-worker.js';

const config = loadServiceConfig('indexer-service');
const app = createInternalServiceApp('indexer-service');
const pool = createPostgresPool(config);
const scanner = new FileSystemProjectScanner({
  maxFileSizeBytes: config.indexingMaxFileSizeBytes
});
const repository = new IndexerRepository(pool);
const queuePublisher = new BullMqIndexingQueuePublisher(config);
const quickIndexer = new QuickIndexer(scanner, repository, queuePublisher);
const vectorIndexer = config.embeddingProviderConfigured
  ? new ChunkVectorIndexer(
      new HttpEmbeddingClient(config.embeddingServiceUrl),
      new QdrantVectorStore({
        baseUrl: config.qdrantUrl,
        collectionName: config.qdrantCollectionName
      }),
      { batchSize: config.indexingEmbeddingBatchSize }
    )
  : undefined;
const deepIndexer = new DeepIndexer(
  repository,
  new FileSystemSourceFileReader(),
  new LineChunker({
    maxLinesPerChunk: config.indexingMaxLinesPerChunk,
    maxCharsPerChunk: config.indexingMaxCharsPerChunk
  }),
  vectorIndexer
);
const worker = createQuickIndexWorker(config, quickIndexer);
const deepWorker = createDeepIndexWorker(config, deepIndexer);

worker.on('failed', (job, error) => {
  app.log.error({ jobId: job?.id, error }, 'quick index job failed');
});
deepWorker.on('failed', (job, error) => {
  app.log.error({ jobId: job?.id, error }, 'deep index job failed');
});

await app.listen({ host: config.host, port: config.port });
