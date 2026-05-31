import { describe, expect, it } from 'vitest';
import { HttpReportServiceClient } from './report-client.js';

describe('HttpReportServiceClient', () => {
  it('creates and reads project reports through report-service', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const client = new HttpReportServiceClient('http://report-service:4060', async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(
        JSON.stringify({
          projectId: 'project_123',
          reportId: 'report_1',
          status: 'queued'
        }),
        { status: 202, headers: { 'content-type': 'application/json' } }
      );
    });

    const result = await client.createReport('project_123');

    expect(result).toMatchObject({ reportId: 'report_1', status: 'queued' });
    expect(calls[0]).toMatchObject({
      url: 'http://report-service:4060/internal/v1/projects/project_123/report',
      init: { method: 'POST' }
    });
  });
});
