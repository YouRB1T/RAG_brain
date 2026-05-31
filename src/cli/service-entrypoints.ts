import type { ServiceName } from '../shared/service-names.js';

const serviceEntrypointModules: Record<ServiceName, string> = {
  'api-gateway': '../services/api-gateway/main.js',
  'import-service': '../services/import-service/main.js',
  'orchestrator-service': '../services/orchestrator-service/main.js',
  'indexer-service': '../services/indexer-service/main.js',
  'embedding-service': '../services/embedding-service/main.js',
  'retrieval-service': '../services/retrieval-service/main.js',
  'report-service': '../services/report-service/main.js'
};

export function getServiceEntrypointModule(serviceName: ServiceName): string {
  return serviceEntrypointModules[serviceName];
}
