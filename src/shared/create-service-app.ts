import Fastify, { type FastifyInstance } from 'fastify';
import type { ServiceConfig } from './config.js';
import { buildHealthPayload, type DependencyHealth } from './health.js';

export type DependencyHealthProvider = () => DependencyHealth[] | Promise<DependencyHealth[]>;

export type CreateServiceAppOptions = {
  dependencies?: DependencyHealthProvider;
};

export function createServiceApp(
  config: ServiceConfig,
  options: CreateServiceAppOptions = {}
): FastifyInstance {
  const app = Fastify({ logger: false });

  const healthHandler = async () => {
    const dependencies = options.dependencies ? await options.dependencies() : [];
    return buildHealthPayload(config, dependencies);
  };

  app.get('/health', healthHandler);
  app.get('/internal/v1/health', healthHandler);

  return app;
}
