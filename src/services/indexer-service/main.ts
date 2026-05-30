import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';

const config = loadServiceConfig('indexer-service');
const app = createInternalServiceApp('indexer-service');

await app.listen({ host: config.host, port: config.port });
