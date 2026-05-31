import { describe, expect, it } from 'vitest';
import { RetrievalRepository, type RetrievalQueryClient } from './retrieval-repository.js';

class FakeRetrievalClient implements RetrievalQueryClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });

    if (text.includes('FROM files')) {
      return {
        rows: [
          {
            id: 'file_1',
            path: 'src/index.ts',
            language: 'typescript',
            file_hash: 'a'.repeat(64),
            size_bytes: 42
          }
        ] as T[]
      };
    }

    if (text.includes('WHERE chunks.project_id = $1') && text.includes('chunks.id = $2')) {
      return {
        rows: [
          {
            id: 'chunk_1',
            project_id: 'project_123',
            file_id: 'file_1',
            file_path: 'src/index.ts',
            language: 'typescript',
            start_line: 1,
            end_line: 3,
            text_content: 'function router() {}',
            chunk_hash: 'b'.repeat(64)
          }
        ] as T[]
      };
    }

    if (text.includes('ILIKE')) {
      return {
        rows: [
          {
            id: 'chunk_1',
            project_id: 'project_123',
            file_id: 'file_1',
            file_path: 'src/index.ts',
            language: 'typescript',
            start_line: 1,
            end_line: 3,
            text_content: 'function router() {}',
            chunk_hash: 'b'.repeat(64)
          }
        ] as T[]
      };
    }

    return { rows: [] };
  }
}

describe('RetrievalRepository', () => {
  it('lists files for a project', async () => {
    const repository = new RetrievalRepository(new FakeRetrievalClient());

    const result = await repository.listProjectFiles('project_123');

    expect(result).toEqual({
      projectId: 'project_123',
      files: [
        {
          id: 'file_1',
          path: 'src/index.ts',
          language: 'typescript',
          fileHash: 'a'.repeat(64),
          sizeBytes: 42
        }
      ]
    });
  });

  it('gets a chunk by id and runs lexical search', async () => {
    const client = new FakeRetrievalClient();
    const repository = new RetrievalRepository(client);

    const chunk = await repository.getChunk({
      projectId: 'project_123',
      chunkId: 'chunk_1'
    });
    const search = await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'router',
      limit: 5
    });

    expect(chunk).toMatchObject({
      id: 'chunk_1',
      filePath: 'src/index.ts',
      text: 'function router() {}'
    });
    expect(search).toMatchObject({
      projectId: 'project_123',
      mode: 'lexical',
      results: [
        {
          chunkId: 'chunk_1',
          filePath: 'src/index.ts',
          text: 'function router() {}'
        }
      ]
    });
    expect(client.queries.some((query) => query.params?.includes('%router%'))).toBe(true);
  });
});
