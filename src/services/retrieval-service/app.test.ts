import { describe, expect, it } from 'vitest';
import { createRetrievalServiceApp, type RetrievalProjectRepository } from './app.js';
import type {
  ChunkDetail,
  LexicalSearchResult,
  QueryHistoryItem,
  ProjectFilesResult
} from '../../shared/database/retrieval-repository.js';

class FakeRetrievalRepository implements RetrievalProjectRepository {
  public readonly savedHistory: Array<{
    projectId: string;
    query: string;
    response: LexicalSearchResult & { answer?: { status?: string } };
  }> = [];

  public async listProjectFiles(projectId: string): Promise<ProjectFilesResult> {
    return {
      projectId,
      files: [
        {
          id: 'file_1',
          path: 'src/index.ts',
          language: 'typescript',
          fileHash: 'a'.repeat(64),
          sizeBytes: 42
        }
      ]
    };
  }

  public async getChunk(input: { projectId: string; chunkId: string }): Promise<ChunkDetail | null> {
    if (input.chunkId === 'missing') {
      return null;
    }

    return {
      id: input.chunkId,
      projectId: input.projectId,
      fileId: 'file_1',
      filePath: 'src/index.ts',
      language: 'typescript',
      startLine: 1,
      endLine: 3,
      text: 'function router() {}',
      chunkHash: 'b'.repeat(64)
    };
  }

  public async lexicalSearch(input: {
    projectId: string;
    query: string;
    limit: number;
  }): Promise<LexicalSearchResult> {
    return {
      projectId: input.projectId,
      mode: 'lexical',
      results: [
        {
          chunkId: 'chunk_1',
          fileId: 'file_1',
          filePath: 'src/index.ts',
          language: 'typescript',
          startLine: 1,
          endLine: 3,
          text: `matched ${input.query}`,
          score: 1
        }
      ]
    };
  }

  public async saveQueryHistory(input: {
    projectId: string;
    query: string;
    response: LexicalSearchResult & { answer?: { status?: string } };
  }): Promise<void> {
    this.savedHistory.push(input);
  }

  public async listQueryHistory(projectId: string): Promise<QueryHistoryItem[]> {
    return this.savedHistory
      .filter((item) => item.projectId === projectId)
      .map((item, index) => ({
        id: `query_${index + 1}`,
        projectId: item.projectId,
        query: item.query,
        mode: item.response.mode,
        answerStatus: item.response.answer?.status ?? null,
        response: item.response,
        createdAt: new Date('2026-06-27T07:00:00.000Z')
      }));
  }
}

describe('createRetrievalServiceApp', () => {
  it('serves files, chunks, and lexical query results', async () => {
    const repository = new FakeRetrievalRepository();
    const app = createRetrievalServiceApp({ repository });

    const files = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/project_123/files'
    });
    const chunk = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/project_123/chunks/chunk_1'
    });
    const query = await app.inject({
      method: 'POST',
      url: '/internal/v1/projects/project_123/query',
      payload: { query: 'router', limit: 3 }
    });

    expect(files.statusCode).toBe(200);
    expect(files.json()).toMatchObject({ projectId: 'project_123', files: [{ path: 'src/index.ts' }] });
    expect(chunk.statusCode).toBe(200);
    expect(chunk.json()).toMatchObject({ id: 'chunk_1', text: 'function router() {}' });
    expect(query.statusCode).toBe(200);
    expect(query.json()).toMatchObject({
      projectId: 'project_123',
      mode: 'lexical',
      results: [{ text: 'matched router' }]
    });
    expect(repository.savedHistory).toHaveLength(1);
    expect(repository.savedHistory[0]).toMatchObject({
      projectId: 'project_123',
      query: 'router',
      response: {
        mode: 'lexical',
        results: [{ text: 'matched router' }]
      }
    });
  });

  it('serves saved query history for a project', async () => {
    const repository = new FakeRetrievalRepository();
    const app = createRetrievalServiceApp({ repository });
    await app.inject({
      method: 'POST',
      url: '/internal/v1/projects/project_123/query',
      payload: { query: 'router', limit: 3 }
    });

    const response = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/project_123/query-history'
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      projectId: 'project_123',
      history: [
        {
          id: 'query_1',
          query: 'router',
          response: {
            mode: 'lexical',
            results: [{ text: 'matched router' }]
          }
        }
      ]
    });
  });

  it('does not persist internal queries when history persistence is disabled', async () => {
    const repository = new FakeRetrievalRepository();
    const app = createRetrievalServiceApp({ repository });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/projects/project_123/query',
      payload: { query: 'report internal evidence query', limit: 3, persistHistory: false }
    });

    expect(response.statusCode).toBe(200);
    expect(repository.savedHistory).toHaveLength(0);
  });

  it('returns 404 for missing chunks and rejects empty queries', async () => {
    const app = createRetrievalServiceApp({ repository: new FakeRetrievalRepository() });

    const missing = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/project_123/chunks/missing'
    });
    const invalid = await app.inject({
      method: 'POST',
      url: '/internal/v1/projects/project_123/query',
      payload: { query: '' }
    });

    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toMatchObject({ error: 'not_found' });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toMatchObject({ error: 'invalid_request' });
  });
});
