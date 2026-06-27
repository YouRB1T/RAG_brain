import type { ServiceConfig } from '../../shared/config.js';
import type { EmbeddingProvider } from './app.js';
import { GlmEmbeddingProvider } from './glm-embedding-provider.js';
import { OllamaEmbeddingProvider } from './ollama-embedding-provider.js';

type Env = Record<string, string | undefined>;

export function createEmbeddingProvider(
  config: ServiceConfig,
  env: Env = process.env
): EmbeddingProvider {
  if (config.embeddingProvider === 'ollama') {
    return new OllamaEmbeddingProvider({
      baseUrl: config.ollamaBaseUrl,
      model: config.ollamaEmbeddingModel,
      dimensions: config.ollamaEmbeddingDimensions
    });
  }

  return new GlmEmbeddingProvider({
    apiKey: env.GLM_API_KEY?.trim() ?? '',
    baseUrl: config.glmBaseUrl,
    model: config.glmEmbeddingModel,
    dimensions: config.glmEmbeddingDimensions
  });
}
