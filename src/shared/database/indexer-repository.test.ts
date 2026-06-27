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

  it('lists files and stores deep index chunks before marking the project ready', async () => {
    const client = new FakeIndexerClient();
    client.query = async <T = unknown>(text: string, params?: unknown[]) => {
      client.queries.push({ text, params });

      if (text.includes('SELECT id, path, language') && text.includes('FROM files')) {
        return {
          rows: [
            {
              id: 'file_1',
              path: 'src/index.ts',
              language: 'typescript'
            }
          ] as T[]
        };
      }

      return { rows: [] };
    };
    const repository = new IndexerRepository(client);

    const files = await repository.listProjectFiles('project_123');
    await repository.saveDeepIndexResult({
      projectId: 'project_123',
      jobId: 'job_deep',
      chunks: [
        {
          id: 'chunk_1',
          projectId: 'project_123',
          fileId: 'file_1',
          chunkHash: 'a'.repeat(64),
          startLine: 1,
          endLine: 2,
          text: 'one\ntwo'
        }
      ]
    });

    expect(files).toEqual([
      {
        id: 'file_1',
        path: 'src/index.ts',
        language: 'typescript'
      }
    ]);
    expect(
      client.queries.some(
        (query) => query.text.includes('CASE') && query.text.toLowerCase().includes('readme')
      )
    ).toBe(true);
    expect(client.queries.some((query) => query.text.includes('DELETE FROM chunks'))).toBe(true);
    expect(client.queries.some((query) => query.text.includes('INSERT INTO chunks'))).toBe(true);
    expect(client.queries.some((query) => query.text.includes('text_content'))).toBe(true);
    expect(client.queries.some((query) => query.text.includes("status = 'completed'"))).toBe(true);
    expect(client.queries.some((query) => query.text.includes("status = 'ready'"))).toBe(true);
  });

  it('queues waiting deep index jobs for a project', async () => {
    const client = new FakeIndexerClient();
    client.query = async <T = unknown>(text: string, params?: unknown[]) => {
      client.queries.push({ text, params });

      if (text.includes('RETURNING id, type, status, payload, created_at')) {
        return {
          rows: [
            {
              id: 'job_deep',
              type: 'deep-index',
              status: 'queued',
              payload: {
                projectId: 'project_123',
                snapshotPath: '/data/storage/projects/project_123/source'
              },
              created_at: new Date('2026-05-31T00:00:00.000Z')
            }
          ] as T[]
        };
      }

      return { rows: [] };
    };
    const repository = new IndexerRepository(client);

    const jobs = await repository.queueWaitingDeepIndexJobs('project_123');

    expect(jobs).toEqual([
      {
        id: 'job_deep',
        type: 'deep-index',
        status: 'queued',
        payload: {
          projectId: 'project_123',
          snapshotPath: '/data/storage/projects/project_123/source'
        },
        createdAt: new Date('2026-05-31T00:00:00.000Z')
      }
    ]);
    expect(client.queries.some((query) => query.text.includes("status = 'waiting'"))).toBe(true);
    expect(client.queries.some((query) => query.text.includes("status = 'queued'"))).toBe(true);
    expect(client.queries[0]?.params?.[0]).toBe('project_123');
    expect(JSON.parse(client.queries[0]?.params?.[1] as string)).toMatchObject({
      source: 'backend',
      stage: 'deep-indexing',
      currentStep: 'queued',
      percent: 50
    });
  });

  it('marks deep indexing failures as partial project state', async () => {
    const client = new FakeIndexerClient();
    const repository = new IndexerRepository(client);

    await repository.markDeepIndexFailed({
      projectId: 'project_123',
      jobId: 'job_deep'
    });

    expect(client.queries.some((query) => query.text.includes("status = 'failed'"))).toBe(true);
    expect(client.queries.some((query) => query.text.includes("status = 'partial'"))).toBe(true);
  });
});
