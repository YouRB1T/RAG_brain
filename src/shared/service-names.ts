export const serviceNames = [
  'api-gateway',
  'import-service',
  'orchestrator-service',
  'indexer-service',
  'embedding-service',
  'retrieval-service',
  'report-service'
] as const;

export type ServiceName = (typeof serviceNames)[number];

export const defaultPorts: Record<ServiceName, number> = {
  'api-gateway': 4000,
  'import-service': 4010,
  'orchestrator-service': 4020,
  'indexer-service': 4030,
  'embedding-service': 4040,
  'retrieval-service': 4050,
  'report-service': 4060
};

export function serviceNameToEnvPrefix(serviceName: ServiceName): string {
  return serviceName.toUpperCase().replaceAll('-', '_');
}
