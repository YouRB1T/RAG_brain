import { describe, expect, it } from 'vitest';
import { HttpEmbeddingClient } from './embedding-client.js';

describe('HttpEmbeddingClient', () => {
  it('posts texts to embedding-service', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const client = new HttpEmbeddingClient('http://embedding-service:4040', async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(
        JSON.stringify({
          provider: 'glm',
          model: 'embedding-3',
          dimensions: 3,
          embeddings: [{ index: 0, vector: [0.1, 0.2, 0.3] }]
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    const result = await client.embed(['hello']);

    expect(result.embeddings[0]?.vector).toEqual([0.1, 0.2, 0.3]);
    expect(calls[0]?.url).toBe('http://embedding-service:4040/internal/v1/embed');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ texts: ['hello'] });
  });
});
