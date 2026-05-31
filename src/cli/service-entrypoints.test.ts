import { describe, expect, it } from 'vitest';
import { serviceNames } from '../shared/service-names.js';
import { getServiceEntrypointModule } from './service-entrypoints.js';

describe('service entrypoints', () => {
  it('routes every service to its service-specific main module', () => {
    expect(
      Object.fromEntries(serviceNames.map((serviceName) => [serviceName, getServiceEntrypointModule(serviceName)]))
    ).toEqual({
      'api-gateway': '../services/api-gateway/main.js',
      'import-service': '../services/import-service/main.js',
      'orchestrator-service': '../services/orchestrator-service/main.js',
      'indexer-service': '../services/indexer-service/main.js',
      'embedding-service': '../services/embedding-service/main.js',
      'retrieval-service': '../services/retrieval-service/main.js',
      'report-service': '../services/report-service/main.js'
    });
  });
});
