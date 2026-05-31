import { describe, expect, it } from 'vitest';
import { createImportServiceApp, type ImportProjectRepository } from './app.js';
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

describe('createImportServiceApp', () => {
  it('creates a project for a Git URL', async () => {
    const repository = new FakeImportRepository();
    const app = createImportServiceApp({ repository });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/import/git',
      payload: { url: 'https://github.com/example/project.git' }
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      status: 'importing',
      sourceType: 'git'
    });
    expect(repository.inputs).toEqual([
      {
        sourceType: 'git',
        sourceRef: 'https://github.com/example/project.git'
      }
    ]);
  });

  it('rejects invalid Git URLs', async () => {
    const app = createImportServiceApp({ repository: new FakeImportRepository() });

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
