import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';

const config = loadServiceConfig('retrieval-service');
const app = createInternalServiceApp('retrieval-service');

await app.listen({ host: config.host, port: config.port });
