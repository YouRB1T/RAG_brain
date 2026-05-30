import { describe, expect, it } from 'vitest';
import { loadServiceConfig } from './config.js';
import { buildHealthPayload } from './health.js';

describe('buildHealthPayload', () => {
  it('returns ok when all dependencies are ok', () => {
    const config = loadServiceConfig('indexer-service', {});
    const payload = buildHealthPayload(config, [
      { name: 'postgres', status: 'ok' },
      { name: 'qdrant', status: 'ok' }
    ]);

    expect(payload.status).toBe('ok');
    expect(payload.service).toBe('indexer-service');
    expect(payload.dependencies).toHaveLength(2);
  });

  it('returns degraded when any dependency is degraded', () => {
    const config = loadServiceConfig('retrieval-service', {});
    const payload = buildHealthPayload(config, [
      { name: 'qdrant', status: 'degraded', message: 'unreachable' }
    ]);

    expect(payload.status).toBe('degraded');
  });
});
