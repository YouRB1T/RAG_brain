import 'dotenv/config';
import { serviceNames, type ServiceName } from '../shared/index.js';
import { getServiceEntrypointModule } from './service-entrypoints.js';

const requestedService = process.argv[2];
const serviceName = parseServiceName(requestedService);

await import(getServiceEntrypointModule(serviceName));

function parseServiceName(value: string | undefined): ServiceName {
  if (value && serviceNames.includes(value as ServiceName)) {
    return value as ServiceName;
  }

  const allowed = serviceNames.join(', ');
  throw new Error(`Service name is required. Allowed values: ${allowed}`);
}
