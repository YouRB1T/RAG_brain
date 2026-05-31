import { loadServiceConfig } from '../../shared/index.js';
import { createEmbeddingServiceApp } from './app.js';
import { GlmEmbeddingProvider } from './glm-embedding-provider.js';

const config = loadServiceConfig('embedding-service');
const provider = new GlmEmbeddingProvider({
  apiKey: process.env.GLM_API_KEY ?? '',
  baseUrl: config.glmBaseUrl,
  model: config.glmEmbeddingModel,
  dimensions: config.glmEmbeddingDimensions
});
const app = createEmbeddingServiceApp({ provider });

await app.listen({ host: config.host, port: config.port });
