import { describe, expect, it } from 'vitest';
import { ProjectRepository, type QueryClient } from './project-repository.js';

class FakeProjectClient implements QueryClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });

    if (text.includes('RETURNING id, source_type')) {
      return {
        rows: [
          {
            id: params?.[0],
            source_type: params?.[1],
            source_ref: params?.[2],
            status: params?.[3],
            created_at: new Date('2026-05-31T00:00:00.000Z'),
            updated_at: new Date('2026-05-31T00:00:00.000Z')
          }
        ] as T[]
      };
    }

    return { rows: [] };
  }
}

describe('ProjectRepository', () => {
  it('creates a git project and matching import record', async () => {
    const client = new FakeProjectClient();
    const repository = new ProjectRepository(client, {
      createId: () => 'fixed-id'
    });

    const project = await repository.createProject({
      sourceType: 'git',
      sourceRef: 'https://github.com/example/project.git'
    });

    expect(project).toMatchObject({
      id: 'project_fixed-id',
      sourceType: 'git',
      sourceRef: 'https://github.com/example/project.git',
      status: 'importing'
    });
    expect(client.queries.map((query) => query.text)).toContain('BEGIN');
    expect(client.queries.some((query) => query.text.includes('INSERT INTO projects'))).toBe(true);
    expect(client.queries.some((query) => query.text.includes('INSERT INTO imports'))).toBe(true);
    expect(client.queries.map((query) => query.text)).toContain('COMMIT');
  });
});
