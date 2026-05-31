import 'dotenv/config';
import { loadServiceConfig } from '../config.js';
import { createPostgresPool } from './client.js';
import { runMigrations } from './migrations.js';

const config = loadServiceConfig('api-gateway');
const pool = createPostgresPool(config);

try {
  const result = await runMigrations(pool);
  console.log(`Applied migrations: ${result.applied.length ? result.applied.join(', ') : 'none'}`);
} finally {
  await pool.end();
}
