import { createInternalServiceApp } from '../internal-service.js';
import { loadServiceConfig } from '../../shared/index.js';

const config = loadServiceConfig('orchestrator-service');
const app = createInternalServiceApp('orchestrator-service');

await app.listen({ host: config.host, port: config.port });
