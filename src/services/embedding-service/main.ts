import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';

const config = loadServiceConfig('embedding-service');
const app = createInternalServiceApp('embedding-service');

await app.listen({ host: config.host, port: config.port });
