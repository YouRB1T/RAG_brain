import { describe, expect, it } from 'vitest';
import { HybridRetriever, type HybridEmbeddingClient, type HybridVectorStore } from './hybrid-retriever.js';
import type { RetrievalProjectRepository } from './app.js';
import type { ChunkDetail, LexicalSearchResult } from '../../shared/database/retrieval-repository.js';

class FakeRepository implements RetrievalProjectRepository {
  public readonly chunks = new Map<string, ChunkDetail>();

  public async listProjectFiles() {
    return { projectId: 'project_123', files: [] };
  }

  public async getChunk(input: { chunkId: string }) {
    return this.chunks.get(input.chunkId) ?? null;
  }

  public async getChunksByIds(input: { chunkIds: string[] }) {
    return input.chunkIds
      .map((chunkId) => this.chunks.get(chunkId))
      .filter((chunk): chunk is ChunkDetail => Boolean(chunk));
  }

  public async lexicalSearch(): Promise<LexicalSearchResult> {
    return {
      projectId: 'project_123',
      mode: 'lexical',
      results: [
        {
          chunkId: 'chunk_lexical',
          fileId: 'file_1',
          filePath: 'src/lexical.ts',
          language: 'typescript',
          startLine: 1,
          endLine: 2,
          text: 'lexical match',
          score: 1
        },
        {
          chunkId: 'chunk_shared',
          fileId: 'file_2',
          filePath: 'src/shared.ts',
          language: 'typescript',
          startLine: 5,
          endLine: 6,
          text: 'shared match',
          score: 1
        }
      ]
    };
  }
}

class FakeEmbeddingClient implements HybridEmbeddingClient {
  public failure: Error | null = null;

  public async embed() {
    if (this.failure) {
      throw this.failure;
    }

    return {
      provider: 'glm' as const,
      model: 'embedding-3',
      dimensions: 3,
      embeddings: [{ index: 0, vector: [0.1, 0.2, 0.3] }]
    };
  }
}

class FakeVectorStore implements HybridVectorStore {
  public async search() {
    return [
      { chunkId: 'chunk_shared', score: 0.9 },
      { chunkId: 'chunk_vector', score: 0.8 }
    ];
  }
}

describe('HybridRetriever', () => {
  it('merges vector and lexical results without duplicate chunks', async () => {
    const repository = new FakeRepository();
    repository.chunks.set('chunk_shared', {
      id: 'chunk_shared',
      projectId: 'project_123',
      fileId: 'file_2',
      filePath: 'src/shared.ts',
      language: 'typescript',
      startLine: 5,
      endLine: 6,
      text: 'shared match',
      chunkHash: 'b'.repeat(64)
    });
    repository.chunks.set('chunk_vector', {
      id: 'chunk_vector',
      projectId: 'project_123',
      fileId: 'file_3',
      filePath: 'src/vector.ts',
      language: 'typescript',
      startLine: 9,
      endLine: 10,
      text: 'vector match',
      chunkHash: 'c'.repeat(64)
    });
    const retriever = new HybridRetriever(repository, new FakeEmbeddingClient(), new FakeVectorStore());

    const result = await retriever.queryProject({
      projectId: 'project_123',
      query: 'match',
      limit: 3
    });

    expect(result.mode).toBe('hybrid');
    expect(result.results.map((item) => item.chunkId)).toEqual([
      'chunk_shared',
      'chunk_vector',
      'chunk_lexical'
    ]);
    expect(result.results[0]).toMatchObject({
      source: 'hybrid',
      score: 1.9
    });
  });

  it('falls back to lexical results when vector retrieval is unavailable', async () => {
    const repository = new FakeRepository();
    const embeddingClient = new FakeEmbeddingClient();
    embeddingClient.failure = new Error('embedding unavailable');
    const retriever = new HybridRetriever(repository, embeddingClient, new FakeVectorStore());

    const result = await retriever.queryProject({
      projectId: 'project_123',
      query: 'match',
      limit: 2
    });

    expect(result).toEqual({
      projectId: 'project_123',
      mode: 'lexical',
      results: [
        {
          chunkId: 'chunk_lexical',
          fileId: 'file_1',
          filePath: 'src/lexical.ts',
          language: 'typescript',
          startLine: 1,
          endLine: 2,
          text: 'lexical match',
          score: 1
        },
        {
          chunkId: 'chunk_shared',
          fileId: 'file_2',
          filePath: 'src/shared.ts',
          language: 'typescript',
          startLine: 5,
          endLine: 6,
          text: 'shared match',
          score: 1
        }
      ]
    });
  });
});
