import { describe, expect, it } from 'vitest';
import { JobRepository, type JobQueryClient } from './job-repository.js';

class FakeJobClient implements JobQueryClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });

    if (text.includes('RETURNING id, type, status, payload')) {
      return {
        rows: [
          {
            id: params?.[0],
            type: params?.[2],
            status: params?.[3],
            payload: params?.[4],
            created_at: new Date('2026-05-31T00:00:00.000Z')
          }
        ] as T[]
      };
    }

    return { rows: [] };
  }
}

describe('JobRepository', () => {
  it('plans quick and deep indexing jobs and moves project to quick-indexing', async () => {
    const client = new FakeJobClient();
    const repository = new JobRepository(client, {
      createId: () => 'fixed-id'
    });

    const jobs = await repository.createIndexingPlan({
      projectId: 'project_123',
      snapshotPath: '/data/storage/projects/project_123/source'
    });

    expect(jobs.map((job) => job.type)).toEqual(['quick-index', 'deep-index']);
    expect(jobs.map((job) => job.id)).toEqual(['job_fixed-id_quick', 'job_fixed-id_deep']);
    expect(jobs.map((job) => job.status)).toEqual(['queued', 'waiting']);
    expect(client.queries.map((query) => query.text)).toContain('BEGIN');
    expect(client.queries.some((query) => query.text.includes('UPDATE projects'))).toBe(true);
    expect(client.queries.filter((query) => query.text.includes('INSERT INTO jobs'))).toHaveLength(2);
    expect(client.queries.map((query) => query.text)).toContain('COMMIT');
  });
});
