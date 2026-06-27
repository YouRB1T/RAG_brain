import { describe, expect, it } from 'vitest';
import { loadServiceConfig } from './config.js';

describe('loadServiceConfig embedding providers', () => {
  it('marks GLM as configured without exposing the key', () => {
    const config = loadServiceConfig('embedding-service', {
      EMBEDDING_PROVIDER: 'glm',
      GLM_API_KEY: 'secret-key'
    });

    expect(config.embeddingProvider).toBe('glm');
    expect(config.embeddingProviderConfigured).toBe(true);
    expect(config.glmApiKeyConfigured).toBe(true);
    expect(JSON.stringify(config)).not.toContain('secret-key');
  });

  it('loads local Ollama embedding settings without requiring a GLM key', () => {
    const config = loadServiceConfig('embedding-service', {
      EMBEDDING_PROVIDER: 'ollama',
      OLLAMA_BASE_URL: 'http://ollama:11434',
      OLLAMA_EMBEDDING_MODEL: 'nomic-embed-text',
      OLLAMA_EMBEDDING_DIMENSIONS: '768'
    });

    expect(config.embeddingProvider).toBe('ollama');
    expect(config.embeddingProviderConfigured).toBe(true);
    expect(config.glmApiKeyConfigured).toBe(false);
    expect(config.ollamaBaseUrl).toBe('http://ollama:11434');
    expect(config.ollamaEmbeddingModel).toBe('nomic-embed-text');
    expect(config.ollamaEmbeddingDimensions).toBe(768);
  });

  it('rejects unsupported embedding providers', () => {
    expect(() =>
      loadServiceConfig('embedding-service', { EMBEDDING_PROVIDER: 'unknown' })
    ).toThrow('EMBEDDING_PROVIDER must be glm or ollama');
  });
});
