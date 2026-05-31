import { describe, expect, it } from 'vitest';
import {
  createOrchestratorServiceApp,
  type IndexingJobRepository,
  type ProjectStatusRepository,
  type QueuePublisher
} from './app.js';
import type { CreateIndexingPlanInput, JobRecord } from '../../shared/database/job-repository.js';
import type { ProjectStatusSummary } from '../../shared/database/project-repository.js';

class FakeJobRepository implements IndexingJobRepository {
  public readonly inputs: CreateIndexingPlanInput[] = [];

  public async createIndexingPlan(input: CreateIndexingPlanInput): Promise<JobRecord[]> {
    this.inputs.push(input);
    return [
      {
        id: 'job_quick',
        type: 'quick-index',
        status: 'queued',
        payload: input,
        createdAt: new Date('2026-05-31T00:00:00.000Z')
      },
      {
        id: 'job_deep',
        type: 'deep-index',
        status: 'waiting',
        payload: input,
        createdAt: new Date('2026-05-31T00:00:00.000Z')
      }
    ];
  }

}

class FakeProjectRepository implements ProjectStatusRepository {
  public async getProjectStatus(projectId: string): Promise<ProjectStatusSummary | null> {
    if (projectId === 'missing') {
      return null;
    }

    return {
      projectId,
      sourceType: 'git',
      sourceRef: 'https://github.com/example/project.git',
      status: 'quick-indexing',
      jobs: { queued: 1, waiting: 1 },
      createdAt: new Date('2026-05-31T00:00:00.000Z'),
      updatedAt: new Date('2026-05-31T00:00:00.000Z')
    };
  }
}

class FakeQueuePublisher implements QueuePublisher {
  public readonly jobs: JobRecord[] = [];

  public async publishIndexingJobs(jobs: JobRecord[]): Promise<void> {
    this.jobs.push(...jobs);
  }
}

describe('createOrchestratorServiceApp', () => {
  it('plans indexing jobs and publishes them to the queue', async () => {
    const jobRepository = new FakeJobRepository();
    const publisher = new FakeQueuePublisher();
    const app = createOrchestratorServiceApp({
      jobRepository,
      projectRepository: new FakeProjectRepository(),
      queuePublisher: publisher
    });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/indexing/plan',
      payload: {
        projectId: 'project_123',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      jobs: [
        { id: 'job_quick', type: 'quick-index', status: 'queued' },
        { id: 'job_deep', type: 'deep-index', status: 'waiting' }
      ]
    });
    expect(jobRepository.inputs).toEqual([
      {
        projectId: 'project_123',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    ]);
    expect(publisher.jobs.map((job) => job.id)).toEqual(['job_quick']);
  });

  it('rejects invalid plan requests', async () => {
    const app = createOrchestratorServiceApp({
      jobRepository: new FakeJobRepository(),
      projectRepository: new FakeProjectRepository(),
      queuePublisher: new FakeQueuePublisher()
    });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/indexing/plan',
      payload: { projectId: '', snapshotPath: '' }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_request' });
  });

  it('returns project status', async () => {
    const app = createOrchestratorServiceApp({
      jobRepository: new FakeJobRepository(),
      projectRepository: new FakeProjectRepository(),
      queuePublisher: new FakeQueuePublisher()
    });

    const response = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/project_123/status'
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      status: 'quick-indexing',
      jobs: { queued: 1, waiting: 1 }
    });
  });

  it('returns 404 when project status is missing', async () => {
    const app = createOrchestratorServiceApp({
      jobRepository: new FakeJobRepository(),
      projectRepository: new FakeProjectRepository(),
      queuePublisher: new FakeQueuePublisher()
    });

    const response = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/missing/status'
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: 'not_found' });
  });
});
