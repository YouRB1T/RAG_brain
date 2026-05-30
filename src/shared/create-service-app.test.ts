import { describe, expect, it } from 'vitest';
import { loadServiceConfig } from './config.js';
import { createServiceApp } from './create-service-app.js';

describe('createServiceApp', () => {
  it('registers health routes for an internal service', async () => {
    const app = createServiceApp(loadServiceConfig('import-service', {}));

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      service: 'import-service',
      status: 'ok'
    });
  });
});
