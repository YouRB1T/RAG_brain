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
            display_name: null,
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

  it('reads project status with job counters and backend progress', async () => {
    const client = new FakeProjectClient();
    client.query = async <T = unknown>(text: string, params?: unknown[]) => {
      client.queries.push({ text, params });

      if (text.includes('FROM projects')) {
        return {
          rows: [
            {
              id: 'project_123',
              source_type: 'git',
              source_ref: 'https://github.com/example/project.git',
              display_name: 'Credit Handler',
              status: 'quick-indexing',
              created_at: new Date('2026-05-31T00:00:00.000Z'),
              updated_at: new Date('2026-05-31T00:00:00.000Z')
            }
          ] as T[]
        };
      }

      if (text.includes('FROM jobs')) {
        return {
          rows: [
            { type: 'quick-index', status: 'completed', count: '1', payload: { progress: { percent: 45 } } },
            {
              type: 'deep-index',
              status: 'running',
              count: '1',
              payload: {
                progress: {
                  source: 'backend',
                  stage: 'deep-indexing',
                  currentStep: 'chunking-files',
                  percent: 67,
                  completedItems: 7,
                  totalItems: 10
                }
              }
            }
          ] as T[]
        };
      }

      return { rows: [] };
    };

    const repository = new ProjectRepository(client);

    const status = await repository.getProjectStatus('project_123');

    expect(status).toMatchObject({
      projectId: 'project_123',
      displayName: 'Credit Handler',
      status: 'quick-indexing',
      jobs: {
        completed: 1,
        running: 1
      },
      progress: {
        source: 'backend',
        stage: 'deep-indexing',
        currentStep: 'chunking-files',
        percent: 67,
        completedItems: 7,
        totalItems: 10
      }
    });
  });

  it('lists recent projects for project switching', async () => {
    const client = new FakeProjectClient();
    client.query = async <T = unknown>(text: string, params?: unknown[]) => {
      client.queries.push({ text, params });

      if (text.includes('FROM projects')) {
        return {
          rows: [
            {
              id: 'project_new',
              source_type: 'zip',
              source_ref: 'demo.zip',
              display_name: 'Demo Archive',
              status: 'ready',
              report_status: 'running',
              report_progress: {
                source: 'backend',
                stage: 'collecting-evidence',
                currentStep: 'querying-project',
                percent: 42
              },
              created_at: new Date('2026-06-01T00:00:00.000Z'),
              updated_at: new Date('2026-06-01T00:10:00.000Z')
            },
            {
              id: 'project_old',
              source_type: 'git',
              source_ref: 'https://github.com/example/project.git',
              display_name: null,
              status: 'partial',
              report_status: null,
              report_progress: null,
              created_at: new Date('2026-05-31T00:00:00.000Z'),
              updated_at: new Date('2026-05-31T00:10:00.000Z')
            }
          ] as T[]
        };
      }

      return { rows: [] };
    };
    const repository = new ProjectRepository(client);

    const projects = await repository.listProjects();

    expect(projects).toEqual([
      {
        projectId: 'project_new',
        sourceType: 'zip',
        sourceRef: 'demo.zip',
        displayName: 'Demo Archive',
        status: 'ready',
        activity: {
          kind: 'report',
          status: 'running',
          label: 'формируется отчет',
          progress: {
            source: 'backend',
            stage: 'collecting-evidence',
            currentStep: 'querying-project',
            percent: 42
          }
        },
        createdAt: new Date('2026-06-01T00:00:00.000Z'),
        updatedAt: new Date('2026-06-01T00:10:00.000Z')
      },
      {
        projectId: 'project_old',
        sourceType: 'git',
        sourceRef: 'https://github.com/example/project.git',
        displayName: null,
        status: 'partial',
        activity: {
          kind: 'indexing',
          status: 'partial',
          label: 'частично готово'
        },
        createdAt: new Date('2026-05-31T00:00:00.000Z'),
        updatedAt: new Date('2026-05-31T00:10:00.000Z')
      }
    ]);
    expect(client.queries[0]?.text).toContain('LEFT JOIN LATERAL');
    expect(client.queries[0]?.text).toContain('ORDER BY p.updated_at DESC');
    expect(client.queries[0]?.text).toContain('LIMIT $1');
    expect(client.queries[0]?.params).toEqual([25]);
  });

  it('renames projects and returns the updated project summary', async () => {
    const client = new FakeProjectClient();
    client.query = async <T = unknown>(text: string, params?: unknown[]) => {
      client.queries.push({ text, params });

      if (text.includes('UPDATE projects')) {
        return {
          rows: [
            {
              id: 'project_123',
              source_type: 'git',
              source_ref: 'https://github.com/example/project.git',
              display_name: 'Credit Handler',
              status: 'ready',
              created_at: new Date('2026-05-31T00:00:00.000Z'),
              updated_at: new Date('2026-06-01T00:00:00.000Z')
            }
          ] as T[]
        };
      }

      return { rows: [] };
    };
    const repository = new ProjectRepository(client);

    const project = await repository.renameProject({
      projectId: 'project_123',
      displayName: '  Credit Handler  '
    });

    expect(project).toMatchObject({
      projectId: 'project_123',
      displayName: 'Credit Handler',
      status: 'ready'
    });
    expect(client.queries[0]?.text).toContain('UPDATE projects');
    expect(client.queries[0]?.params).toEqual(['project_123', 'Credit Handler']);
  });
});
