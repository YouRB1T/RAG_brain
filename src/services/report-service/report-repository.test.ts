import { describe, expect, it } from 'vitest';
import { ReportRepository, type ReportQueryClient } from './report-repository.js';

class FakeReportClient implements ReportQueryClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });

    if (text.includes('RETURNING id, project_id, status')) {
      return {
        rows: [
          {
            id: params?.[0],
            project_id: params?.[1],
            status: params?.[2] ?? 'queued',
            artifacts: params?.[3] ?? {},
            evidence: params?.[4] ?? [],
            error_message: null,
            created_at: new Date('2026-05-31T00:00:00.000Z'),
            updated_at: new Date('2026-05-31T00:00:00.000Z')
          }
        ] as T[]
      };
    }

    if (text.includes('SELECT id, project_id, status')) {
      return {
        rows: [
          {
            id: 'report_1',
            project_id: params?.[0],
            status: 'completed',
            artifacts: { overviewMd: '# Overview' },
            evidence: [{ chunkId: 'chunk_1' }],
            error_message: null,
            created_at: new Date('2026-05-31T00:00:00.000Z'),
            updated_at: new Date('2026-05-31T00:00:00.000Z')
          }
        ] as T[]
      };
    }

    return { rows: [] };
  }
}

describe('ReportRepository', () => {
  it('creates queued reports, stores completed artifacts, and reads the latest report', async () => {
    const client = new FakeReportClient();
    const repository = new ReportRepository(client, { createId: () => 'fixed-id' });

    const created = await repository.createReport('project_123');
    await repository.markRunning('report_fixed-id');
    const completed = await repository.saveCompleted({
      projectId: 'project_123',
      reportId: 'report_fixed-id',
      artifacts: { overviewMd: '# Overview' },
      evidence: [{ chunkId: 'chunk_1' }]
    });
    const latest = await repository.getLatestReport('project_123');

    expect(created).toMatchObject({
      id: 'report_fixed-id',
      projectId: 'project_123',
      status: 'queued'
    });
    expect(completed).toMatchObject({ status: 'completed' });
    expect(latest).toMatchObject({
      id: 'report_1',
      status: 'completed',
      artifacts: { overviewMd: '# Overview' }
    });
    expect(client.queries.some((query) => query.text.includes("status = 'running'"))).toBe(true);
  });
});
