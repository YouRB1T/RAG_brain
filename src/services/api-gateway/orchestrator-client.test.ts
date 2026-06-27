import { describe, expect, it } from 'vitest';
import { HttpOrchestratorServiceClient } from './orchestrator-client.js';

describe('HttpOrchestratorServiceClient', () => {
  it('calls orchestrator-service project list, status, and rename endpoints', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const client = new HttpOrchestratorServiceClient('http://orchestrator-service:4020', async (url, init) => {
      calls.push({ url: String(url), init });

      if (String(url).endsWith('/internal/v1/projects')) {
        return jsonResponse({
          projects: [
            {
              projectId: 'project_123',
              sourceType: 'git',
              sourceRef: 'https://github.com/example/project.git',
              displayName: 'Credit Handler',
              status: 'ready',
              activity: {
                kind: 'idle',
                status: 'ready',
                label: 'готово'
              }
            }
          ]
        });
      }

      if (init?.method === 'PATCH') {
        return jsonResponse({
          projectId: 'project_123',
          displayName: 'Credit Handler',
          status: 'ready'
        });
      }

      return jsonResponse({
        projectId: 'project_123',
        sourceType: 'git',
        sourceRef: 'https://github.com/example/project.git',
        displayName: 'Credit Handler',
        status: 'ready',
        jobs: { completed: 2 }
      });
    });

    await expect(client.listProjects()).resolves.toMatchObject({
      projects: [{ projectId: 'project_123', displayName: 'Credit Handler', status: 'ready' }]
    });
    await expect(client.getProjectStatus('project_123')).resolves.toMatchObject({
      projectId: 'project_123',
      jobs: { completed: 2 }
    });
    await expect(
      client.renameProject({ projectId: 'project_123', displayName: 'Credit Handler' })
    ).resolves.toMatchObject({
      projectId: 'project_123',
      displayName: 'Credit Handler'
    });
    expect(calls).toEqual([
      { url: 'http://orchestrator-service:4020/internal/v1/projects', init: undefined },
      { url: 'http://orchestrator-service:4020/internal/v1/projects/project_123/status', init: undefined },
      {
        url: 'http://orchestrator-service:4020/internal/v1/projects/project_123',
        init: expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ displayName: 'Credit Handler' })
        })
      }
    ]);
  });
});

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body
  } as Response;
}
