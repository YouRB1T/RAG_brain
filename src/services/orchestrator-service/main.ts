import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { JobRepository } from '../../shared/database/job-repository.js';
import { ProjectRepository } from '../../shared/database/project-repository.js';
import { BullMqIndexingQueuePublisher } from '../../shared/queue/indexing-queue.js';
import { createOrchestratorServiceApp } from './app.js';

const config = loadServiceConfig('orchestrator-service');
const pool = createPostgresPool(config);
const jobRepository = new JobRepository(pool);
const projectRepository = new ProjectRepository(pool);
const queuePublisher = new BullMqIndexingQueuePublisher(config);
const app = createOrchestratorServiceApp({ jobRepository, projectRepository, queuePublisher });

await app.listen({ host: config.host, port: config.port });
