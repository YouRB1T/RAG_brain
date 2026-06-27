import { describe, expect, it, vi } from 'vitest';
import { HttpRetrievalServiceClient } from './retrieval-client.js';

describe('HttpRetrievalServiceClient', () => {
  it('calls retrieval-service files, chunk, query, and query-history endpoints', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/files')) {
        return jsonResponse({ projectId: 'project_123', files: [] });
      }
      if (url.endsWith('/chunks/chunk_1')) {
        return jsonResponse({ id: 'chunk_1', text: 'hello' });
      }
      if (url.endsWith('/query')) {
        return jsonResponse({ projectId: 'project_123', mode: 'lexical', results: [] });
      }
      if (url.endsWith('/query-history')) {
        return jsonResponse({
          projectId: 'project_123',
          history: [
            {
              id: 'query_1',
              projectId: 'project_123',
              query: 'router',
              mode: 'lexical',
              answerStatus: null,
              response: { projectId: 'project_123', mode: 'lexical', results: [] },
              createdAt: '2026-06-27T07:00:00.000Z'
            }
          ]
        });
      }

      throw new Error(`unexpected url ${url}`);
    });
    const client = new HttpRetrievalServiceClient('http://retrieval-service:4050', fetchMock as typeof fetch);

    await expect(client.listProjectFiles('project_123')).resolves.toMatchObject({ files: [] });
    await expect(client.getChunk({ projectId: 'project_123', chunkId: 'chunk_1' })).resolves.toMatchObject({
      id: 'chunk_1'
    });
    await expect(client.queryProject({ projectId: 'project_123', query: 'router', limit: 5 })).resolves.toMatchObject({
      mode: 'lexical'
    });
    await expect(
      client.queryProject({
        projectId: 'project_123',
        query: 'report internal query',
        limit: 5,
        persistHistory: false
      })
    ).resolves.toMatchObject({
      mode: 'lexical'
    });
    await expect(client.listQueryHistory('project_123')).resolves.toMatchObject({
      history: [{ id: 'query_1', query: 'router' }]
    });

    expect(fetchMock).toHaveBeenCalledWith('http://retrieval-service:4050/internal/v1/projects/project_123/files');
    expect(fetchMock).toHaveBeenCalledWith('http://retrieval-service:4050/internal/v1/projects/project_123/chunks/chunk_1');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://retrieval-service:4050/internal/v1/projects/project_123/query',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ query: 'router', limit: 5 })
      })
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'http://retrieval-service:4050/internal/v1/projects/project_123/query',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ query: 'report internal query', limit: 5, persistHistory: false })
      })
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'http://retrieval-service:4050/internal/v1/projects/project_123/query-history'
    );
  });
});

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body
  } as Response;
}
