import type { EmbeddingResult } from '../embedding-service/glm-embedding-provider.js';
import type { ChunkVectorPoint } from '../../shared/vector/qdrant-vector-store.js';
import type { DeepIndexedChunk, IndexedProjectFile } from '../../shared/database/indexer-repository.js';

export type ChunkVectorEmbeddingClient = {
  embed(texts: string[]): Promise<EmbeddingResult>;
};

export type ChunkVectorStore = {
  ensureCollection(dimensions: number): Promise<void>;
  upsertChunks(points: ChunkVectorPoint[]): Promise<void>;
};

export type ChunkVectorIndexerOptions = {
  batchSize?: number;
};

export type ChunkVectorIndexInput = {
  projectId: string;
  files: IndexedProjectFile[];
  chunks: DeepIndexedChunk[];
};

export type ChunkVectorIndexResult = {
  indexedChunkCount: number;
};

export class ChunkVectorIndexer {
  private readonly batchSize: number;

  public constructor(
    private readonly embeddingClient: ChunkVectorEmbeddingClient,
    private readonly vectorStore: ChunkVectorStore,
    options: ChunkVectorIndexerOptions = {}
  ) {
    this.batchSize = options.batchSize ?? 64;
  }

  public async indexChunks(input: ChunkVectorIndexInput): Promise<ChunkVectorIndexResult> {
    const fileById = new Map(input.files.map((file) => [file.id, file]));
    let ensuredCollection = false;
    let indexedChunkCount = 0;

    for (let start = 0; start < input.chunks.length; start += this.batchSize) {
      const batch = input.chunks.slice(start, start + this.batchSize);
      if (batch.length === 0) {
        continue;
      }

      const embedding = await this.embeddingClient.embed(batch.map((chunk) => chunk.text));
      if (!ensuredCollection) {
        await this.vectorStore.ensureCollection(embedding.dimensions);
        ensuredCollection = true;
      }

      const points: ChunkVectorPoint[] = [];
      for (const embedded of embedding.embeddings) {
        const chunk = batch[embedded.index];
        if (!chunk) {
          continue;
        }

        const file = fileById.get(chunk.fileId);
        if (!file) {
          continue;
        }

        points.push({
          projectId: input.projectId,
          chunkId: chunk.id,
          fileId: chunk.fileId,
          filePath: file.path,
          language: file.language,
          startLine: chunk.startLine,
          endLine: chunk.endLine,
          chunkHash: chunk.chunkHash,
          provider: embedding.provider,
          model: embedding.model,
          dimensions: embedding.dimensions,
          vector: embedded.vector
        });
      }

      await this.vectorStore.upsertChunks(points);
      indexedChunkCount += points.length;
    }

    return { indexedChunkCount };
  }
}
