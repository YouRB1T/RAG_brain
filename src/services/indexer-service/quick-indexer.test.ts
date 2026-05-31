import { describe, expect, it } from 'vitest';
import {
  QuickIndexer,
  type DeepIndexJobPublisher,
  type ProjectScanner,
  type QuickIndexRepository
} from './quick-indexer.js';
import type { ProjectFileMetadata } from './project-scanner.js';
import type { JobRecord } from '../../shared/database/job-repository.js';

class FakeScanner implements ProjectScanner {
  public readonly scannedRoots: string[] = [];
  public files: ProjectFileMetadata[] = [];
  public failure: Error | null = null;

  public async scan(snapshotPath: string): Promise<ProjectFileMetadata[]> {
    this.scannedRoots.push(snapshotPath);
    if (this.failure) {
      throw this.failure;
    }
    return this.files;
  }
}

class FakeRepository implements QuickIndexRepository {
  public readonly events: string[] = [];
  public queuedDeepJobs: JobRecord[] = [];

  public async markJobRunning(jobId: string): Promise<void> {
    this.events.push(`running:${jobId}`);
  }

  public async saveQuickIndexResult(input: {
    projectId: string;
    jobId: string;
    files: ProjectFileMetadata[];
  }): Promise<void> {
    this.events.push(`saved:${input.projectId}:${input.files.length}`);
  }

  public async markJobFailed(input: { jobId: string; projectId: string }): Promise<void> {
    this.events.push(`failed:${input.projectId}:${input.jobId}`);
  }

  public async queueWaitingDeepIndexJobs(projectId: string): Promise<JobRecord[]> {
    this.events.push(`queued-deep:${projectId}:${this.queuedDeepJobs.length}`);
    return this.queuedDeepJobs;
  }
}

class FakePublisher implements DeepIndexJobPublisher {
  public readonly jobs: JobRecord[] = [];

  public async publishIndexingJobs(jobs: JobRecord[]): Promise<void> {
    this.jobs.push(...jobs);
  }
}

describe('QuickIndexer', () => {
  it('marks the job running, scans the snapshot, and stores file metadata', async () => {
    const scanner = new FakeScanner();
    scanner.files = [
      {
        path: 'src/index.ts',
        language: 'typescript',
        fileHash: 'a'.repeat(64),
        sizeBytes: 26
      }
    ];
    const repository = new FakeRepository();
    repository.queuedDeepJobs = [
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
    ];
    const publisher = new FakePublisher();
    const indexer = new QuickIndexer(scanner, repository, publisher);

    const result = await indexer.run({
      projectId: 'project_123',
      jobId: 'job_quick',
      snapshotPath: '/data/storage/projects/project_123/source'
    });

    expect(result).toEqual({ fileCount: 1, queuedDeepJobCount: 1 });
    expect(scanner.scannedRoots).toEqual(['/data/storage/projects/project_123/source']);
    expect(repository.events).toEqual([
      'running:job_quick',
      'saved:project_123:1',
      'queued-deep:project_123:1'
    ]);
    expect(publisher.jobs.map((job) => job.id)).toEqual(['job_deep']);
  });

  it('marks the job failed when scanning fails', async () => {
    const scanner = new FakeScanner();
    scanner.failure = new Error('cannot read snapshot');
    const repository = new FakeRepository();
    const publisher = new FakePublisher();
    const indexer = new QuickIndexer(scanner, repository, publisher);

    await expect(
      indexer.run({
        projectId: 'project_123',
        jobId: 'job_quick',
        snapshotPath: '/missing'
      })
    ).rejects.toThrow('cannot read snapshot');

    expect(repository.events).toEqual(['running:job_quick', 'failed:project_123:job_quick']);
    expect(publisher.jobs).toEqual([]);
  });
});
