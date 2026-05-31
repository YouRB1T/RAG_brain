import type { ProjectFileMetadata } from './project-scanner.js';
import type { JobRecord } from '../../shared/database/job-repository.js';

export type QuickIndexInput = {
  projectId: string;
  jobId: string;
  snapshotPath: string;
};

export type QuickIndexResult = {
  fileCount: number;
  queuedDeepJobCount: number;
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
  queueWaitingDeepIndexJobs(projectId: string): Promise<JobRecord[]>;
  markJobFailed(input: { projectId: string; jobId: string }): Promise<void>;
};

export type QuickIndexerRunner = {
  run(input: QuickIndexInput): Promise<QuickIndexResult>;
};

export type DeepIndexJobPublisher = {
  publishIndexingJobs(jobs: JobRecord[]): Promise<void>;
};

export class QuickIndexer implements QuickIndexerRunner {
  public constructor(
    private readonly scanner: ProjectScanner,
    private readonly repository: QuickIndexRepository,
    private readonly deepIndexJobPublisher: DeepIndexJobPublisher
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
      const deepIndexJobs = await this.repository.queueWaitingDeepIndexJobs(input.projectId);
      if (deepIndexJobs.length > 0) {
        await this.deepIndexJobPublisher.publishIndexingJobs(deepIndexJobs);
      }
      return { fileCount: files.length, queuedDeepJobCount: deepIndexJobs.length };
    } catch (error) {
      await this.repository.markJobFailed({
        projectId: input.projectId,
        jobId: input.jobId
      });
      throw error;
    }
  }
}
