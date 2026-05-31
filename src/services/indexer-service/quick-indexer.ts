import type { ProjectFileMetadata } from './project-scanner.js';

export type QuickIndexInput = {
  projectId: string;
  jobId: string;
  snapshotPath: string;
};

export type QuickIndexResult = {
  fileCount: number;
};

export type ProjectScanner = {
  scan(snapshotPath: string): Promise<ProjectFileMetadata[]>;
};

export type QuickIndexRepository = {
  markJobRunning(jobId: string): Promise<void>;
  saveQuickIndexResult(input: {
    projectId: string;
    jobId: string;
    files: ProjectFileMetadata[];
  }): Promise<void>;
  markJobFailed(input: { projectId: string; jobId: string }): Promise<void>;
};

export type QuickIndexerRunner = {
  run(input: QuickIndexInput): Promise<QuickIndexResult>;
};

export class QuickIndexer implements QuickIndexerRunner {
  public constructor(
    private readonly scanner: ProjectScanner,
    private readonly repository: QuickIndexRepository
  ) {}

  public async run(input: QuickIndexInput): Promise<QuickIndexResult> {
    await this.repository.markJobRunning(input.jobId);

    try {
      const files = await this.scanner.scan(input.snapshotPath);
      await this.repository.saveQuickIndexResult({
        projectId: input.projectId,
        jobId: input.jobId,
        files
      });
      return { fileCount: files.length };
    } catch (error) {
      await this.repository.markJobFailed({
        projectId: input.projectId,
        jobId: input.jobId
      });
      throw error;
    }
  }
}
