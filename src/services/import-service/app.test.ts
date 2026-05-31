import { describe, expect, it } from 'vitest';
import {
  createImportServiceApp,
  type ImportOrchestratorClient,
  type ImportProjectRepository,
  type Snapshotter
} from './app.js';
import type { CreateProjectInput, ProjectRecord } from '../../shared/database/project-repository.js';

class FakeImportRepository implements ImportProjectRepository {
  public readonly inputs: CreateProjectInput[] = [];

  public async createProject(input: CreateProjectInput): Promise<ProjectRecord> {
    this.inputs.push(input);
    return {
      id: 'project_123',
      sourceType: input.sourceType,
      sourceRef: input.sourceRef,
      status: 'importing',
      createdAt: new Date('2026-05-31T00:00:00.000Z'),
      updatedAt: new Date('2026-05-31T00:00:00.000Z')
    };
  }
}

class FakeSnapshotter implements Snapshotter {
  public readonly inputs: Array<{ projectId: string; url: string }> = [];

  public async cloneGitProject(input: { projectId: string; url: string }): Promise<{ snapshotPath: string }> {
    this.inputs.push(input);
    return { snapshotPath: `/data/storage/projects/${input.projectId}/source` };
  }
}

class FakeOrchestratorClient implements ImportOrchestratorClient {
  public readonly inputs: Array<{ projectId: string; snapshotPath: string }> = [];

  public async planIndexing(input: {
    projectId: string;
    snapshotPath: string;
  }): Promise<{ jobs: Array<{ id: string; type: string; status: string }> }> {
    this.inputs.push(input);
    return {
      jobs: [
        { id: 'job_quick', type: 'quick-index', status: 'queued' },
        { id: 'job_deep', type: 'deep-index', status: 'queued' }
      ]
    };
  }
}

describe('createImportServiceApp', () => {
  it('creates a project for a Git URL', async () => {
    const repository = new FakeImportRepository();
    const snapshotter = new FakeSnapshotter();
    const orchestratorClient = new FakeOrchestratorClient();
    const app = createImportServiceApp({ repository, snapshotter, orchestratorClient });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/import/git',
      payload: { url: 'https://github.com/example/project.git' }
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      status: 'quick-indexing',
      sourceType: 'git',
      snapshotPath: '/data/storage/projects/project_123/source',
      jobs: [
        { id: 'job_quick', type: 'quick-index' },
        { id: 'job_deep', type: 'deep-index' }
      ]
    });
    expect(repository.inputs).toEqual([
      {
        sourceType: 'git',
        sourceRef: 'https://github.com/example/project.git'
      }
    ]);
    expect(snapshotter.inputs).toEqual([
      {
        projectId: 'project_123',
        url: 'https://github.com/example/project.git'
      }
    ]);
    expect(orchestratorClient.inputs).toEqual([
      {
        projectId: 'project_123',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    ]);
  });

  it('rejects invalid Git URLs', async () => {
    const app = createImportServiceApp({
      repository: new FakeImportRepository(),
      snapshotter: new FakeSnapshotter(),
      orchestratorClient: new FakeOrchestratorClient()
    });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/import/git',
      payload: { url: 'not-a-url' }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: 'invalid_request'
    });
  });
});
