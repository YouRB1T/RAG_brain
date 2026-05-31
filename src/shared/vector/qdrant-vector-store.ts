import { createHash } from 'node:crypto';

export type ChunkVectorPoint = {
  projectId: string;
  chunkId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  chunkHash: string;
  provider: string;
  model: string;
  dimensions: number;
  vector: number[];
};

export type VectorSearchInput = {
  projectId: string;
  vector: number[];
  limit: number;
};

export type VectorSearchResult = {
  chunkId: string;
  score: number;
};

export type QdrantVectorStoreOptions = {
  baseUrl: string;
  collectionName: string;
  fetchFn?: typeof fetch;
};

type QdrantSearchResponse = {
  result?: Array<{
    score?: number;
    payload?: {
      chunkId?: string;
    };
  }>;
};

export class QdrantVectorStore {
  private readonly fetchFn: typeof fetch;

  public constructor(private readonly options: QdrantVectorStoreOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
  }

  public async ensureCollection(dimensions: number): Promise<void> {
    await this.request(`/collections/${this.options.collectionName}`, {
      method: 'PUT',
      body: {
        vectors: {
          size: dimensions,
          distance: 'Cosine'
        }
      }
    });
  }

  public async upsertChunks(points: ChunkVectorPoint[]): Promise<void> {
    if (points.length === 0) {
      return;
    }

    await this.request(`/collections/${this.options.collectionName}/points?wait=true`, {
      method: 'PUT',
      body: {
        points: points.map((point) => ({
          id: createPointId(point.chunkId),
          vector: point.vector,
          payload: {
            projectId: point.projectId,
            chunkId: point.chunkId,
            fileId: point.fileId,
            filePath: point.filePath,
            language: point.language,
            startLine: point.startLine,
            endLine: point.endLine,
            chunkHash: point.chunkHash,
            provider: point.provider,
            model: point.model,
            dimensions: point.dimensions
          }
        }))
      }
    });
  }

  public async search(input: VectorSearchInput): Promise<VectorSearchResult[]> {
    const payload = await this.request<QdrantSearchResponse>(
      `/collections/${this.options.collectionName}/points/search`,
      {
        method: 'POST',
        body: {
          vector: input.vector,
          limit: Math.max(1, Math.min(input.limit, 50)),
          with_payload: true,
          filter: {
            must: [
              {
                key: 'projectId',
                match: {
                  value: input.projectId
                }
              }
            ]
          }
        }
      }
    );

    return (payload.result ?? [])
      .map((item) => ({
        chunkId: item.payload?.chunkId,
        score: item.score ?? 0
      }))
      .filter((item): item is VectorSearchResult => Boolean(item.chunkId));
  }

  private async request<T = unknown>(
    path: string,
    options: { method: string; body: unknown }
  ): Promise<T> {
    const response = await this.fetchFn(`${this.options.baseUrl}${path}`, {
      method: options.method,
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify(options.body)
    });

    if (!response.ok) {
      throw new Error(`Qdrant request failed: ${response.status}`);
    }

    return (await response.json()) as T;
  }
}

function createPointId(chunkId: string): string {
  const digest = createHash('sha256').update(chunkId).digest('hex');
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}-${digest.slice(
    16,
    20
  )}-${digest.slice(20, 32)}`;
}
