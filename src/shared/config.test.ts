import { describe, expect, it } from 'vitest';
import { loadServiceConfig } from './config.js';

describe('loadServiceConfig', () => {
  it('uses the default port for a known service', () => {
    const config = loadServiceConfig('api-gateway', {});

    expect(config.serviceName).toBe('api-gateway');
    expect(config.port).toBe(4000);
    expect(config.host).toBe('0.0.0.0');
    expect(config.deploymentMode).toBe('local');
  });

  it('allows a service-specific port override', () => {
    const config = loadServiceConfig('retrieval-service', {
      RETRIEVAL_SERVICE_PORT: '4510'
    });

    expect(config.port).toBe(4510);
  });

  it('loads internal service URLs for gateway clients', () => {
    const config = loadServiceConfig('api-gateway', {
      IMPORT_SERVICE_URL: 'http://import:4010',
      ORCHESTRATOR_SERVICE_URL: 'http://orchestrator:4020',
      RETRIEVAL_SERVICE_URL: 'http://retrieval:4050',
      EMBEDDING_SERVICE_URL: 'http://embedding:4040',
      REPORT_SERVICE_URL: 'http://report:4060'
    });

    expect(config.importServiceUrl).toBe('http://import:4010');
    expect(config.orchestratorServiceUrl).toBe('http://orchestrator:4020');
    expect(config.retrievalServiceUrl).toBe('http://retrieval:4050');
    expect(config.embeddingServiceUrl).toBe('http://embedding:4040');
    expect(config.reportServiceUrl).toBe('http://report:4060');
  });

  it('loads Qdrant collection and indexing hardening settings', () => {
    const config = loadServiceConfig('indexer-service', {
      QDRANT_COLLECTION_NAME: 'custom_chunks',
      INDEXING_EMBEDDING_BATCH_SIZE: '16',
      INDEXING_MAX_FILE_SIZE_BYTES: '128',
      INDEXING_MAX_LINES_PER_CHUNK: '12',
      INDEXING_MAX_CHARS_PER_CHUNK: '512'
    });

    expect(config.qdrantCollectionName).toBe('custom_chunks');
    expect(config.indexingEmbeddingBatchSize).toBe(16);
    expect(config.indexingMaxFileSizeBytes).toBe(128);
    expect(config.indexingMaxLinesPerChunk).toBe(12);
    expect(config.indexingMaxCharsPerChunk).toBe(512);
  });

  it('marks GLM as configured without exposing the key', () => {
    const config = loadServiceConfig('embedding-service', {
      GLM_API_KEY: 'secret-key'
    });

    expect(config.glmApiKeyConfigured).toBe(true);
    expect(JSON.stringify(config)).not.toContain('secret-key');
  });

  it('rejects invalid port values', () => {
    expect(() =>
      loadServiceConfig('api-gateway', { API_GATEWAY_PORT: 'nope' })
    ).toThrow('API_GATEWAY_PORT must be a valid port');
  });
});
