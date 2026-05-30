import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';

const config = loadServiceConfig('report-service');
const app = createInternalServiceApp('report-service');

await app.listen({ host: config.host, port: config.port });
