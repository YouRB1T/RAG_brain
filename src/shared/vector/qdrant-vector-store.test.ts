import { describe, expect, it } from 'vitest';
import { QdrantVectorStore } from './qdrant-vector-store.js';

describe('QdrantVectorStore', () => {
  it('creates the collection and upserts chunk vectors with compact payloads', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const store = new QdrantVectorStore({
      baseUrl: 'http://qdrant:6333',
      collectionName: 'vibe_chunks',
      fetchFn: async (url, init) => {
        calls.push({ url: String(url), init: init ?? {} });
        return new Response(JSON.stringify({ result: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }
    });

    await store.ensureCollection(3);
    await store.upsertChunks([
      {
        projectId: 'project_123',
        chunkId: 'chunk_abc',
        fileId: 'file_1',
        filePath: 'src/index.ts',
        language: 'typescript',
        startLine: 1,
        endLine: 3,
        chunkHash: 'a'.repeat(64),
        provider: 'glm',
        model: 'embedding-3',
        dimensions: 3,
        vector: [0.1, 0.2, 0.3]
      }
    ]);

    expect(calls[0]?.url).toBe('http://qdrant:6333/collections/vibe_chunks');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      vectors: { size: 3, distance: 'Cosine' }
    });
    expect(calls[1]?.url).toBe('http://qdrant:6333/collections/vibe_chunks/points?wait=true');
    const body = JSON.parse(String(calls[1]?.init.body));
    expect(body.points).toHaveLength(1);
    expect(body.points[0].payload).toMatchObject({
      projectId: 'project_123',
      chunkId: 'chunk_abc',
      filePath: 'src/index.ts',
      provider: 'glm',
      model: 'embedding-3'
    });
  });

  it('searches project-scoped vectors and returns chunk ids with scores', async () => {
    const store = new QdrantVectorStore({
      baseUrl: 'http://qdrant:6333',
      collectionName: 'vibe_chunks',
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            result: [
              { score: 0.82, payload: { chunkId: 'chunk_1' } },
              { score: 0.61, payload: { chunkId: 'chunk_2' } }
            ]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
    });

    const results = await store.search({
      projectId: 'project_123',
      vector: [0.1, 0.2, 0.3],
      limit: 2
    });

    expect(results).toEqual([
      { chunkId: 'chunk_1', score: 0.82 },
      { chunkId: 'chunk_2', score: 0.61 }
    ]);
  });

  it('accepts an existing collection with the requested vector dimensions', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const store = new QdrantVectorStore({
      baseUrl: 'http://qdrant:6333',
      collectionName: 'vibe_chunks',
      fetchFn: async (url, init) => {
        calls.push({ url: String(url), init: init ?? {} });
        if (String(url).endsWith('/collections/vibe_chunks') && init?.method === 'PUT') {
          return new Response(JSON.stringify({ status: { error: 'already exists' } }), {
            status: 409,
            headers: { 'content-type': 'application/json' }
          });
        }

        return new Response(
          JSON.stringify({
            result: {
              config: {
                params: {
                  vectors: {
                    size: 768,
                    distance: 'Cosine'
                  }
                }
              }
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    await expect(store.ensureCollection(768)).resolves.toBeUndefined();

    expect(calls.map((call) => `${call.init.method} ${call.url}`)).toEqual([
      'PUT http://qdrant:6333/collections/vibe_chunks',
      'GET http://qdrant:6333/collections/vibe_chunks'
    ]);
  });

  it('rejects an existing collection with incompatible vector dimensions', async () => {
    const store = new QdrantVectorStore({
      baseUrl: 'http://qdrant:6333',
      collectionName: 'vibe_chunks',
      fetchFn: async (url, init) => {
        if (String(url).endsWith('/collections/vibe_chunks') && init?.method === 'PUT') {
          return new Response(JSON.stringify({ status: { error: 'already exists' } }), {
            status: 409,
            headers: { 'content-type': 'application/json' }
          });
        }

        return new Response(
          JSON.stringify({
            result: {
              config: {
                params: {
                  vectors: {
                    size: 384,
                    distance: 'Cosine'
                  }
                }
              }
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    await expect(store.ensureCollection(768)).rejects.toThrow(
      'Qdrant collection vibe_chunks has vector size 384, expected 768'
    );
  });
});
