import { describe, expect, it } from 'vitest';
import { IndexerRepository, type IndexerQueryClient } from './indexer-repository.js';

class FakeIndexerClient implements IndexerQueryClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });
    return { rows: [] };
  }
}

describe('IndexerRepository', () => {
  it('stores quick index files and moves the project toward deep indexing', async () => {
    const client = new FakeIndexerClient();
    const repository = new IndexerRepository(client);

    await repository.saveQuickIndexResult({
      projectId: 'project_123',
      jobId: 'job_quick',
      files: [
        {
          path: 'README.md',
          language: 'markdown',
          fileHash: 'a'.repeat(64),
          sizeBytes: 10
        },
        {
          path: 'src/index.ts',
          language: 'typescript',
          fileHash: 'b'.repeat(64),
          sizeBytes: 26
        }
      ]
    });

    expect(client.queries.map((query) => query.text)).toContain('BEGIN');
    expect(client.queries.some((query) => query.text.includes('DELETE FROM files'))).toBe(true);
    expect(client.queries.filter((query) => query.text.includes('INSERT INTO files'))).toHaveLength(2);
    expect(client.queries.some((query) => query.text.includes("status = 'completed'"))).toBe(true);
    expect(client.queries.some((query) => query.text.includes("status = 'deep-indexing'"))).toBe(true);
    expect(client.queries.map((query) => query.text)).toContain('COMMIT');
  });

  it('marks quick index jobs as running and failed', async () => {
    const client = new FakeIndexerClient();
    const repository = new IndexerRepository(client);

    await repository.markJobRunning('job_quick');
    await repository.markJobFailed({
      jobId: 'job_quick',
      projectId: 'project_123'
    });

    expect(client.queries.some((query) => query.text.includes("status = 'running'"))).toBe(true);
    expect(client.queries.some((query) => query.text.includes("status = 'failed'"))).toBe(true);
    expect(client.queries.some((query) => query.text.includes("status = 'failed'"))).toBe(true);
  });
});
