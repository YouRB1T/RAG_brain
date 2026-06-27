import { describe, expect, it } from 'vitest';
import { DeepIndexer, type DeepIndexRepository, type SourceFileReader } from './deep-indexer.js';
import { LineChunker } from './line-chunker.js';
import type { DeepIndexedChunk, IndexedProjectFile } from '../../shared/database/indexer-repository.js';

class FakeRepository implements DeepIndexRepository {
  public readonly events: string[] = [];
  public readonly savedChunks: DeepIndexedChunk[] = [];
  public files: IndexedProjectFile[] = [
    {
      id: 'file_1',
      path: 'src/index.ts',
      language: 'typescript'
    }
  ];

  public async markJobRunning(jobId: string): Promise<void> {
    this.events.push(`running:${jobId}`);
  }

  public async listProjectFiles(projectId: string): Promise<IndexedProjectFile[]> {
    this.events.push(`list:${projectId}`);
    return this.files;
  }

  public async saveDeepIndexResult(input: {
    projectId: string;
    jobId: string;
    chunks: DeepIndexedChunk[];
  }): Promise<void> {
    this.events.push(`saved:${input.projectId}:${input.chunks.length}`);
    this.savedChunks.push(...input.chunks);
  }

  public async updateJobProgress(input: {
    progress: { currentStep: string; percent: number; completedItems?: number; totalItems?: number };
  }): Promise<void> {
    this.events.push(
      `progress:${input.progress.currentStep}:${input.progress.percent}:${input.progress.completedItems ?? 0}/${input.progress.totalItems ?? 0}`
    );
  }

  public async markDeepIndexFailed(input: { projectId: string; jobId: string }): Promise<void> {
    this.events.push(`failed:${input.projectId}:${input.jobId}`);
  }
}

class FakeReader implements SourceFileReader {
  public readonly paths: string[] = [];
  public failure: Error | null = null;

  public async readTextFile(snapshotPath: string, relativePath: string): Promise<string> {
    this.paths.push(`${snapshotPath}/${relativePath}`);
    if (this.failure) {
      throw this.failure;
    }
    return 'one\ntwo\nthree\n';
  }
}

class FakeVectorIndexer {
  public readonly calls: Array<{ projectId: string; fileCount: number; chunkCount: number }> = [];

  public async indexChunks(input: {
    projectId: string;
    files: IndexedProjectFile[];
    chunks: DeepIndexedChunk[];
  }): Promise<{ indexedChunkCount: number }> {
    this.calls.push({
      projectId: input.projectId,
      fileCount: input.files.length,
      chunkCount: input.chunks.length
    });
    return { indexedChunkCount: input.chunks.length };
  }
}

describe('DeepIndexer', () => {
  it('reads quick-indexed files, chunks text, and stores deep index records', async () => {
    const repository = new FakeRepository();
    const reader = new FakeReader();
    const indexer = new DeepIndexer(repository, reader, new LineChunker({ maxLinesPerChunk: 2 }));

    const result = await indexer.run({
      projectId: 'project_123',
      jobId: 'job_deep',
      snapshotPath: '/data/storage/projects/project_123/source'
    });

    expect(result).toEqual({ fileCount: 1, chunkCount: 2 });
    expect(reader.paths).toEqual(['/data/storage/projects/project_123/source/src/index.ts']);
    expect(repository.events).toEqual([
      'running:job_deep',
      'list:project_123',
      'progress:chunking-files:52:0/1',
      'progress:chunking-files:90:1/1',
      'saved:project_123:2'
    ]);
    expect(repository.savedChunks.map((chunk) => [chunk.fileId, chunk.startLine, chunk.endLine, chunk.text])).toEqual([
      ['file_1', 1, 2, 'one\ntwo'],
      ['file_1', 3, 3, 'three']
    ]);
  });

  it('indexes chunk vectors after storing deep index records', async () => {
    const repository = new FakeRepository();
    const reader = new FakeReader();
    const vectorIndexer = new FakeVectorIndexer();
    const indexer = new DeepIndexer(
      repository,
      reader,
      new LineChunker({ maxLinesPerChunk: 2 }),
      vectorIndexer
    );

    await indexer.run({
      projectId: 'project_123',
      jobId: 'job_deep',
      snapshotPath: '/data/storage/projects/project_123/source'
    });

    expect(repository.events).toEqual([
      'running:job_deep',
      'list:project_123',
      'progress:chunking-files:52:0/1',
      'progress:chunking-files:90:1/1',
      'saved:project_123:2'
    ]);
    expect(vectorIndexer.calls).toEqual([
      {
        projectId: 'project_123',
        fileCount: 1,
        chunkCount: 2
      }
    ]);
  });

  it('marks deep indexing partial when file reading fails', async () => {
    const repository = new FakeRepository();
    const reader = new FakeReader();
    reader.failure = new Error('cannot read file');
    const indexer = new DeepIndexer(repository, reader, new LineChunker({ maxLinesPerChunk: 2 }));

    await expect(
      indexer.run({
        projectId: 'project_123',
        jobId: 'job_deep',
        snapshotPath: '/snapshot'
      })
    ).rejects.toThrow('cannot read file');

    expect(repository.events).toEqual([
      'running:job_deep',
      'list:project_123',
      'progress:chunking-files:52:0/1',
      'failed:project_123:job_deep'
    ]);
  });
});
