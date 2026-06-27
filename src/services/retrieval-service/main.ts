import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { RetrievalRepository } from '../../shared/database/retrieval-repository.js';
import { HttpEmbeddingClient } from '../../shared/embedding/embedding-client.js';
import { QdrantVectorStore } from '../../shared/vector/qdrant-vector-store.js';
import { AnsweringRetriever, type ProjectQueryService } from './answering-retriever.js';
import { createRetrievalServiceApp } from './app.js';
import { GlmCodingAnswerProvider } from './glm-coding-answer-provider.js';
import { HybridRetriever } from './hybrid-retriever.js';

const config = loadServiceConfig('retrieval-service');
const pool = createPostgresPool(config);
const repository = new RetrievalRepository(pool);
const baseQueryService: ProjectQueryService = config.embeddingProviderConfigured
  ? new HybridRetriever(
      repository,
      new HttpEmbeddingClient(config.embeddingServiceUrl),
      new QdrantVectorStore({
        baseUrl: config.qdrantUrl,
        collectionName: config.qdrantCollectionName
      })
    )
  : {
      queryProject: (input) => repository.lexicalSearch(input)
    };
const queryService = config.glmAnswerApiKeyConfigured
  ? new AnsweringRetriever(
      baseQueryService,
      new GlmCodingAnswerProvider({
        apiKey: process.env.GLM_ANSWER_API_KEY?.trim() ?? '',
        baseUrl: config.glmAnswerBaseUrl,
        model: config.glmAnswerModel
      })
    )
  : baseQueryService;
const app = createRetrievalServiceApp({ repository, queryService });

await app.listen({ host: config.host, port: config.port });
