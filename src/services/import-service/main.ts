import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';

const config = loadServiceConfig('import-service');
const app = createInternalServiceApp('import-service');

await app.listen({ host: config.host, port: config.port });
