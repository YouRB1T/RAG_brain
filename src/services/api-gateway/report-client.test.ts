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

  it('reads generated report PDF documents as binary responses', async () => {
    const calls: string[] = [];
    const client = new HttpReportServiceClient('http://report-service:4060', async (url) => {
      calls.push(String(url));
      return new Response(Buffer.from('%PDF-1.7 client-test'), {
        status: 200,
        headers: { 'content-type': 'application/pdf' }
      });
    });

    const result = await client.getReportDocument({
      projectId: 'project_123',
      reportId: 'report_1',
      fileName: 'overview.pdf'
    });

    expect(result?.contentType).toContain('application/pdf');
    expect(result?.body.toString('utf8')).toContain('%PDF-1.7');
    expect(calls[0]).toBe('http://report-service:4060/internal/v1/projects/project_123/reports/report_1/documents/overview.pdf');
  });
});
