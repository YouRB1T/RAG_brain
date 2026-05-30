import { createApiGatewayApp } from './app.js';
import { loadServiceConfig } from '../../shared/index.js';

const config = loadServiceConfig('api-gateway');
const app = createApiGatewayApp();

await app.listen({ host: config.host, port: config.port });
