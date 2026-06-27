import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  DeepIndexedChunk,
  IndexedProjectFile
} from '../../shared/database/indexer-repository.js';
import { makeProgressSnapshot } from '../../shared/progress.js';
import type { LineChunker } from './line-chunker.js';

export type DeepIndexInput = {
  projectId: string;
  jobId: string;
  snapshotPath: string;
};

export type DeepIndexResult = {
  fileCount: number;
  chunkCount: number;
};

export type DeepIndexRepository = {
  markJobRunning(jobId: string): Promise<void>;
  listProjectFiles(projectId: string): Promise<IndexedProjectFile[]>;
  saveDeepIndexResult(input: {
    projectId: string;
    jobId: string;
    chunks: DeepIndexedChunk[];
  }): Promise<void>;
  updateJobProgress(input: {
    projectId: string;
    jobId: string;
    progress: ReturnType<typeof makeProgressSnapshot>;
  }): Promise<void>;
  markDeepIndexFailed(input: { projectId: string; jobId: string }): Promise<void>;
};

export type SourceFileReader = {
  readTextFile(snapshotPath: string, relativePath: string): Promise<string>;
};

export type DeepIndexerRunner = {
  run(input: DeepIndexInput): Promise<DeepIndexResult>;
};

export type DeepChunkVectorIndexer = {
  indexChunks(input: {
    projectId: string;
    files: IndexedProjectFile[];
    chunks: DeepIndexedChunk[];
  }): Promise<{ indexedChunkCount: number }>;
};

export class FileSystemSourceFileReader implements SourceFileReader {
  public async readTextFile(snapshotPath: string, relativePath: string): Promise<string> {
    const root = path.resolve(snapshotPath);
    const filePath = path.resolve(root, relativePath);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      throw new Error('file path escapes snapshot root');
    }

    return readFile(filePath, 'utf8');
  }
}

export class DeepIndexer implements DeepIndexerRunner {
  public constructor(
    private readonly repository: DeepIndexRepository,
    private readonly reader: SourceFileReader,
    private readonly chunker: LineChunker,
    private readonly vectorIndexer?: DeepChunkVectorIndexer
  ) {}

  public async run(input: DeepIndexInput): Promise<DeepIndexResult> {
    await this.repository.markJobRunning(input.jobId);

    try {
      const files = await this.repository.listProjectFiles(input.projectId);
      const chunks: DeepIndexedChunk[] = [];
      await this.repository.updateJobProgress({
        projectId: input.projectId,
        jobId: input.jobId,
        progress: makeProgressSnapshot({
          stage: 'deep-indexing',
          currentStep: 'chunking-files',
          percent: files.length === 0 ? 90 : 52,
          completedItems: 0,
          totalItems: files.length
        })
      });

      for (const [index, file] of files.entries()) {
        const text = await this.reader.readTextFile(input.snapshotPath, file.path);
        chunks.push(
          ...this.chunker.chunkFile({
            projectId: input.projectId,
            fileId: file.id,
            text
          })
        );
        const completedItems = index + 1;
        await this.repository.updateJobProgress({
          projectId: input.projectId,
          jobId: input.jobId,
          progress: makeProgressSnapshot({
            stage: 'deep-indexing',
            currentStep: 'chunking-files',
            percent: 52 + Math.round(38 * (completedItems / Math.max(files.length, 1))),
            completedItems,
            totalItems: files.length
          })
        });
      }

      await this.repository.saveDeepIndexResult({
        projectId: input.projectId,
        jobId: input.jobId,
        chunks
      });
      await this.vectorIndexer?.indexChunks({
        projectId: input.projectId,
        files,
        chunks
      });

      return {
        fileCount: files.length,
        chunkCount: chunks.length
      };
    } catch (error) {
      await this.repository.markDeepIndexFailed({
        projectId: input.projectId,
        jobId: input.jobId
      });
      throw error;
    }
  }
}
