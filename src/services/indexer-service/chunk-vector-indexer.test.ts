import { describe, expect, it } from 'vitest';
import { ChunkVectorIndexer, type ChunkVectorEmbeddingClient, type ChunkVectorStore } from './chunk-vector-indexer.js';
import type { DeepIndexedChunk, IndexedProjectFile } from '../../shared/database/indexer-repository.js';

class FakeEmbeddingClient implements ChunkVectorEmbeddingClient {
  public readonly batches: string[][] = [];

  public async embed(texts: string[]) {
    this.batches.push(texts);
    return {
      provider: 'glm' as const,
      model: 'embedding-3',
      dimensions: 3,
      embeddings: texts.map((_, index) => ({
        index,
        vector: [index + 0.1, index + 0.2, index + 0.3]
      }))
    };
  }
}

class FakeVectorStore implements ChunkVectorStore {
  public ensuredDimensions: number[] = [];
  public points: Array<{ chunkId: string; filePath: string; vector: number[] }> = [];

  public async ensureCollection(dimensions: number): Promise<void> {
    this.ensuredDimensions.push(dimensions);
  }

  public async upsertChunks(points: Array<{ chunkId: string; filePath: string; vector: number[] }>): Promise<void> {
    this.points.push(...points);
  }
}

describe('ChunkVectorIndexer', () => {
  it('embeds chunks in batches and upserts qdrant-ready payloads', async () => {
    const embeddingClient = new FakeEmbeddingClient();
    const vectorStore = new FakeVectorStore();
    const indexer = new ChunkVectorIndexer(embeddingClient, vectorStore, { batchSize: 1 });
    const files: IndexedProjectFile[] = [
      {
        id: 'file_1',
        path: 'src/index.ts',
        language: 'typescript'
      }
    ];
    const chunks: DeepIndexedChunk[] = [
      {
        id: 'chunk_1',
        projectId: 'project_123',
        fileId: 'file_1',
        chunkHash: 'a'.repeat(64),
        startLine: 1,
        endLine: 2,
        text: 'one\ntwo'
      },
      {
        id: 'chunk_2',
        projectId: 'project_123',
        fileId: 'file_1',
        chunkHash: 'b'.repeat(64),
        startLine: 3,
        endLine: 4,
        text: 'three\nfour'
      }
    ];

    const result = await indexer.indexChunks({ projectId: 'project_123', files, chunks });

    expect(result).toEqual({ indexedChunkCount: 2 });
    expect(embeddingClient.batches).toEqual([['one\ntwo'], ['three\nfour']]);
    expect(vectorStore.ensuredDimensions).toEqual([3]);
    expect(
      vectorStore.points.map((point) => ({
        chunkId: point.chunkId,
        filePath: point.filePath,
        vector: point.vector
      }))
    ).toEqual([
      { chunkId: 'chunk_1', filePath: 'src/index.ts', vector: [0.1, 0.2, 0.3] },
      { chunkId: 'chunk_2', filePath: 'src/index.ts', vector: [0.1, 0.2, 0.3] }
    ]);
  });
});
