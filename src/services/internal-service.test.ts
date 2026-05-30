import { describe, expect, it } from 'vitest';
import { serviceNames } from '../shared/service-names.js';
import { createInternalServiceApp } from './internal-service.js';

describe('createInternalServiceApp', () => {
  it('creates health endpoints for every internal service', async () => {
    for (const serviceName of serviceNames.filter((name) => name !== 'api-gateway')) {
      const app = createInternalServiceApp(serviceName);
      const response = await app.inject({ method: 'GET', url: '/internal/v1/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        service: serviceName,
        status: 'ok'
      });
    }
  });
});
