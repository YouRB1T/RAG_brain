import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { ProjectRepository } from '../../shared/database/project-repository.js';
import { createImportServiceApp } from './app.js';
import { GitSnapshotter } from './git-snapshotter.js';
import { HttpImportOrchestratorClient } from './orchestrator-client.js';

const config = loadServiceConfig('import-service');
const pool = createPostgresPool(config);
const repository = new ProjectRepository(pool);
const snapshotter = new GitSnapshotter(config.storageRoot);
const orchestratorClient = new HttpImportOrchestratorClient(config.orchestratorServiceUrl);
const app = createImportServiceApp({ repository, snapshotter, orchestratorClient });

await app.listen({ host: config.host, port: config.port });
