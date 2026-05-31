import { describe, expect, it } from 'vitest';
import { createDeepIndexWorkerProcessor, createQuickIndexWorkerProcessor } from './indexing-worker.js';
import type { DeepIndexerRunner } from './deep-indexer.js';
import type { QuickIndexerRunner } from './quick-indexer.js';

class FakeQuickIndexer implements QuickIndexerRunner {
  public readonly inputs: Array<{ projectId: string; jobId: string; snapshotPath: string }> = [];

  public async run(input: {
    projectId: string;
    jobId: string;
    snapshotPath: string;
  }): Promise<{ fileCount: number; queuedDeepJobCount: number }> {
    this.inputs.push(input);
    return { fileCount: 2, queuedDeepJobCount: 1 };
  }
}

class FakeDeepIndexer implements DeepIndexerRunner {
  public readonly inputs: Array<{ projectId: string; jobId: string; snapshotPath: string }> = [];

  public async run(input: {
    projectId: string;
    jobId: string;
    snapshotPath: string;
  }): Promise<{ fileCount: number; chunkCount: number }> {
    this.inputs.push(input);
    return { fileCount: 1, chunkCount: 2 };
  }
}

describe('createQuickIndexWorkerProcessor', () => {
  it('processes quick-index jobs with validated payload', async () => {
    const quickIndexer = new FakeQuickIndexer();
    const processor = createQuickIndexWorkerProcessor(quickIndexer);

    const result = await processor({
      id: 'job_quick',
      name: 'quick-index',
      data: {
        projectId: 'project_123',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    });

    expect(result).toEqual({ fileCount: 2, queuedDeepJobCount: 1 });
    expect(quickIndexer.inputs).toEqual([
      {
        projectId: 'project_123',
        jobId: 'job_quick',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    ]);
  });

  it('rejects jobs without a persisted id or valid payload', async () => {
    const processor = createQuickIndexWorkerProcessor(new FakeQuickIndexer());

    await expect(
      processor({
        name: 'quick-index',
        data: {
          projectId: '',
          snapshotPath: ''
        }
      })
    ).rejects.toThrow('quick-index job payload is invalid');
  });
});

describe('createDeepIndexWorkerProcessor', () => {
  it('processes deep-index jobs with validated payload', async () => {
    const deepIndexer = new FakeDeepIndexer();
    const processor = createDeepIndexWorkerProcessor(deepIndexer);

    const result = await processor({
      id: 'job_deep',
      name: 'deep-index',
      data: {
        projectId: 'project_123',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    });

    expect(result).toEqual({ fileCount: 1, chunkCount: 2 });
    expect(deepIndexer.inputs).toEqual([
      {
        projectId: 'project_123',
        jobId: 'job_deep',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    ]);
  });
});
