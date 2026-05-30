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
