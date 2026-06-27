import { describe, expect, it } from 'vitest';
import { loadServiceConfig } from '../../shared/config.js';
import { createEmbeddingProvider } from './embedding-provider-factory.js';
import { GlmEmbeddingProvider } from './glm-embedding-provider.js';
import { OllamaEmbeddingProvider } from './ollama-embedding-provider.js';

describe('createEmbeddingProvider', () => {
  it('creates the Ollama provider from local embedding configuration', () => {
    const config = loadServiceConfig('embedding-service', {
      EMBEDDING_PROVIDER: 'ollama',
      OLLAMA_BASE_URL: 'http://ollama:11434',
      OLLAMA_EMBEDDING_MODEL: 'nomic-embed-text',
      OLLAMA_EMBEDDING_DIMENSIONS: '768'
    });

    const provider = createEmbeddingProvider(config, {});

    expect(provider).toBeInstanceOf(OllamaEmbeddingProvider);
  });

  it('creates the GLM provider when GLM is selected and a key is present', () => {
    const config = loadServiceConfig('embedding-service', {
      EMBEDDING_PROVIDER: 'glm',
      GLM_API_KEY: 'secret-key'
    });

    const provider = createEmbeddingProvider(config, { GLM_API_KEY: 'secret-key' });

    expect(provider).toBeInstanceOf(GlmEmbeddingProvider);
  });

  it('starts with GLM unconfigured so lexical-only deployments can still run', async () => {
    const config = loadServiceConfig('embedding-service', {
      EMBEDDING_PROVIDER: 'glm'
    });

    const provider = createEmbeddingProvider(config, {});

    expect(config.embeddingProviderConfigured).toBe(false);
    expect(provider).toBeInstanceOf(GlmEmbeddingProvider);
    await expect(provider.embed(['first'])).rejects.toThrow('GLM API key is not configured');
  });
});
