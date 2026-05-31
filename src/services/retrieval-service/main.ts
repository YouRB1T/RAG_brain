import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { RetrievalRepository } from '../../shared/database/retrieval-repository.js';
import { HttpEmbeddingClient } from '../../shared/embedding/embedding-client.js';
import { QdrantVectorStore } from '../../shared/vector/qdrant-vector-store.js';
import { createRetrievalServiceApp } from './app.js';
import { HybridRetriever } from './hybrid-retriever.js';

const config = loadServiceConfig('retrieval-service');
const pool = createPostgresPool(config);
const repository = new RetrievalRepository(pool);
const queryService = config.glmApiKeyConfigured
  ? new HybridRetriever(
      repository,
      new HttpEmbeddingClient(config.embeddingServiceUrl),
      new QdrantVectorStore({
        baseUrl: config.qdrantUrl,
        collectionName: config.qdrantCollectionName
      })
    )
  : undefined;
const app = createRetrievalServiceApp({ repository, queryService });

await app.listen({ host: config.host, port: config.port });
