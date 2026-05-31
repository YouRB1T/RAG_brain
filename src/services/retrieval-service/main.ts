import { loadServiceConfig } from '../../shared/index.js';
import { createPostgresPool } from '../../shared/database/client.js';
import { RetrievalRepository } from '../../shared/database/retrieval-repository.js';
import { createRetrievalServiceApp } from './app.js';

const config = loadServiceConfig('retrieval-service');
const pool = createPostgresPool(config);
const repository = new RetrievalRepository(pool);
const app = createRetrievalServiceApp({ repository });

await app.listen({ host: config.host, port: config.port });
