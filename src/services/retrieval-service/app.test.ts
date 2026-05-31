import { describe, expect, it } from 'vitest';
import { createRetrievalServiceApp, type RetrievalProjectRepository } from './app.js';
import type {
  ChunkDetail,
  LexicalSearchResult,
  ProjectFilesResult
} from '../../shared/database/retrieval-repository.js';

class FakeRetrievalRepository implements RetrievalProjectRepository {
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
}

describe('createRetrievalServiceApp', () => {
  it('serves files, chunks, and lexical query results', async () => {
    const app = createRetrievalServiceApp({ repository: new FakeRetrievalRepository() });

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
