import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { ProjectRepository } from '../../shared/database/project-repository.js';
import { createImportServiceApp } from './app.js';

const config = loadServiceConfig('import-service');
const pool = createPostgresPool(config);
const repository = new ProjectRepository(pool);
const app = createImportServiceApp({ repository });

await app.listen({ host: config.host, port: config.port });
