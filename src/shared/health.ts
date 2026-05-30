import type { ServiceConfig } from './config.js';

export type DependencyStatus = 'ok' | 'degraded';

export type DependencyHealth = {
  name: string;
  status: DependencyStatus;
  message?: string;
};

export type HealthPayload = {
  service: string;
  status: DependencyStatus;
  deploymentMode: string;
  timestamp: string;
  uptimeSeconds: number;
  dependencies: DependencyHealth[];
};

const processStartedAt = Date.now();

export function buildHealthPayload(
  config: ServiceConfig,
  dependencies: DependencyHealth[] = []
): HealthPayload {
  return {
    service: config.serviceName,
    status: dependencies.some((dependency) => dependency.status === 'degraded') ? 'degraded' : 'ok',
    deploymentMode: config.deploymentMode,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.max(0, Math.floor((Date.now() - processStartedAt) / 1000)),
    dependencies
  };
}
