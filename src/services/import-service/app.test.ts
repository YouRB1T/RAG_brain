import { describe, expect, it } from 'vitest';
import {
  createImportServiceApp,
  type ImportOrchestratorClient,
  type ImportProjectRepository,
  type GitSnapshotter,
  type ZipSnapshotter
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
      displayName: null,
      status: 'importing',
      createdAt: new Date('2026-05-31T00:00:00.000Z'),
      updatedAt: new Date('2026-05-31T00:00:00.000Z')
    };
  }
}

class FakeGitSnapshotter implements GitSnapshotter {
  public readonly inputs: Array<{ projectId: string; url: string }> = [];

  public async cloneGitProject(input: { projectId: string; url: string }): Promise<{ snapshotPath: string }> {
    this.inputs.push(input);
    return { snapshotPath: `/data/storage/projects/${input.projectId}/source` };
  }
}

class FakeZipSnapshotter implements ZipSnapshotter {
  public readonly inputs: Array<{ projectId: string; filename: string; content: Buffer }> = [];

  public async extractZipProject(input: {
    projectId: string;
    filename: string;
    content: Buffer;
  }): Promise<{ snapshotPath: string; archivePath: string; fileCount: number }> {
    this.inputs.push(input);
    return {
      snapshotPath: `/data/storage/projects/${input.projectId}/source`,
      archivePath: `/data/storage/projects/${input.projectId}/upload.zip`,
      fileCount: 2
    };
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
    const gitSnapshotter = new FakeGitSnapshotter();
    const orchestratorClient = new FakeOrchestratorClient();
    const app = createImportServiceApp({
      repository,
      gitSnapshotter,
      zipSnapshotter: new FakeZipSnapshotter(),
      orchestratorClient
    });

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
    expect(gitSnapshotter.inputs).toEqual([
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
      gitSnapshotter: new FakeGitSnapshotter(),
      zipSnapshotter: new FakeZipSnapshotter(),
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

  it('creates a project for an uploaded zip archive', async () => {
    const repository = new FakeImportRepository();
    const zipSnapshotter = new FakeZipSnapshotter();
    const orchestratorClient = new FakeOrchestratorClient();
    const app = createImportServiceApp({
      repository,
      gitSnapshotter: new FakeGitSnapshotter(),
      zipSnapshotter,
      orchestratorClient
    });
    const upload = createMultipartBody('file', 'demo.zip', Buffer.from('zip-bytes'));

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/import/zip',
      headers: upload.headers,
      payload: upload.payload
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      status: 'quick-indexing',
      sourceType: 'zip',
      sourceRef: 'demo.zip',
      snapshotPath: '/data/storage/projects/project_123/source',
      archivePath: '/data/storage/projects/project_123/upload.zip',
      fileCount: 2
    });
    expect(repository.inputs).toEqual([
      {
        sourceType: 'zip',
        sourceRef: 'demo.zip'
      }
    ]);
    expect(zipSnapshotter.inputs).toEqual([
      {
        projectId: 'project_123',
        filename: 'demo.zip',
        content: Buffer.from('zip-bytes')
      }
    ]);
    expect(orchestratorClient.inputs).toEqual([
      {
        projectId: 'project_123',
        snapshotPath: '/data/storage/projects/project_123/source'
      }
    ]);
  });

  it('rejects zip imports without a file upload', async () => {
    const app = createImportServiceApp({
      repository: new FakeImportRepository(),
      gitSnapshotter: new FakeGitSnapshotter(),
      zipSnapshotter: new FakeZipSnapshotter(),
      orchestratorClient: new FakeOrchestratorClient()
    });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/import/zip',
      payload: {}
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: 'invalid_request'
    });
  });
});

function createMultipartBody(fieldName: string, filename: string, content: Buffer) {
  const boundary = '----vibe-rag-test-boundary';
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: application/zip\r\n\r\n`
    ),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ]);

  return {
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`
    },
    payload
  };
}
