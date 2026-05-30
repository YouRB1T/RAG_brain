import type { FastifyInstance } from 'fastify';
import { createServiceApp, loadServiceConfig, type ServiceName } from '../shared/index.js';

export function createInternalServiceApp(
  serviceName: Exclude<ServiceName, 'api-gateway'>,
  env: NodeJS.ProcessEnv = process.env
): FastifyInstance {
  return createServiceApp(loadServiceConfig(serviceName, env));
}
