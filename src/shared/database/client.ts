import pg from 'pg';
import type { ServiceConfig } from '../config.js';

const { Pool } = pg;

export function createPostgresPool(config: ServiceConfig): pg.Pool {
  return new Pool({
    connectionString: config.postgresUrl
  });
}
