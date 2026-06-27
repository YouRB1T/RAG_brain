import { loadServiceConfig } from '../../shared/index.js';
import { createEmbeddingServiceApp } from './app.js';
import { createEmbeddingProvider } from './embedding-provider-factory.js';

const config = loadServiceConfig('embedding-service');
const provider = createEmbeddingProvider(config);
const app = createEmbeddingServiceApp({ provider });

await app.listen({ host: config.host, port: config.port });
