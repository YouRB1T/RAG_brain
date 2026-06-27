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

type QdrantCollectionResponse = {
  result?: {
    config?: {
      params?: {
        vectors?:
          | {
              size?: number;
            }
          | Record<string, { size?: number }>;
      };
    };
  };
};

export class QdrantVectorStore {
  private readonly fetchFn: typeof fetch;

  public constructor(private readonly options: QdrantVectorStoreOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
  }

  public async ensureCollection(dimensions: number): Promise<void> {
    const response = await this.requestRaw(`/collections/${this.options.collectionName}`, {
      method: 'PUT',
      body: {
        vectors: {
          size: dimensions,
          distance: 'Cosine'
        }
      }
    });

    if (response.ok) {
      return;
    }

    if (response.status !== 409) {
      throw new Error(`Qdrant request failed: ${response.status}`);
    }

    const existing = await this.request<QdrantCollectionResponse>(`/collections/${this.options.collectionName}`, {
      method: 'GET'
    });
    const existingSize = getCollectionVectorSize(existing);
    if (existingSize !== dimensions) {
      throw new Error(
        `Qdrant collection ${this.options.collectionName} has vector size ${existingSize ?? 'unknown'}, expected ${dimensions}`
      );
    }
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
    options: { method: string; body?: unknown }
  ): Promise<T> {
    const response = await this.requestRaw(path, options);

    if (!response.ok) {
      throw new Error(`Qdrant request failed: ${response.status}`);
    }

    return (await response.json()) as T;
  }

  private async requestRaw(
    path: string,
    options: { method: string; body?: unknown }
  ): Promise<Response> {
    return this.fetchFn(`${this.options.baseUrl}${path}`, {
      method: options.method,
      headers: {
        'content-type': 'application/json'
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
  }
}

function createPointId(chunkId: string): string {
  const digest = createHash('sha256').update(chunkId).digest('hex');
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}-${digest.slice(
    16,
    20
  )}-${digest.slice(20, 32)}`;
}

function getCollectionVectorSize(payload: QdrantCollectionResponse): number | undefined {
  const vectors = payload.result?.config?.params?.vectors;
  if (!vectors) {
    return undefined;
  }

  const unnamedSize = (vectors as { size?: unknown }).size;
  if (typeof unnamedSize === 'number') {
    return unnamedSize;
  }

  const firstVector = Object.values(vectors).find(
    (value): value is { size?: number } => typeof value === 'object' && value !== null
  );
  return typeof firstVector?.size === 'number' ? firstVector.size : undefined;
}
