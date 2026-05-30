import 'dotenv/config';
import { createApiGatewayApp } from '../services/api-gateway/app.js';
import { createInternalServiceApp } from '../services/internal-service.js';
import { loadServiceConfig, serviceNames, type ServiceName } from '../shared/index.js';

const requestedService = process.argv[2];
const serviceName = parseServiceName(requestedService);
const config = loadServiceConfig(serviceName);
const app =
  serviceName === 'api-gateway' ? createApiGatewayApp() : createInternalServiceApp(serviceName);

await app.listen({ host: config.host, port: config.port });

function parseServiceName(value: string | undefined): ServiceName {
  if (value && serviceNames.includes(value as ServiceName)) {
    return value as ServiceName;
  }

  const allowed = serviceNames.join(', ');
  throw new Error(`Service name is required. Allowed values: ${allowed}`);
}
