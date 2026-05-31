import { describe, expect, it } from 'vitest';
import { GlmEmbeddingProvider } from './glm-embedding-provider.js';

describe('GlmEmbeddingProvider', () => {
  it('maps text batches to the GLM embeddings API without exposing the API key', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchFn = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(
        JSON.stringify({
          data: [
            { index: 0, embedding: [0.1, 0.2, 0.3] },
            { index: 1, embedding: [0.4, 0.5, 0.6] }
          ]
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };
    const provider = new GlmEmbeddingProvider({
      apiKey: 'secret-key',
      baseUrl: 'https://glm.example/v4',
      model: 'embedding-3',
      dimensions: 3,
      fetchFn
    });

    const result = await provider.embed(['first', 'second']);

    expect(result).toEqual({
      provider: 'glm',
      model: 'embedding-3',
      dimensions: 3,
      embeddings: [
        { index: 0, vector: [0.1, 0.2, 0.3] },
        { index: 1, vector: [0.4, 0.5, 0.6] }
      ]
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://glm.example/v4/embeddings');
    expect(calls[0]?.init.headers).toMatchObject({
      authorization: 'Bearer secret-key',
      'content-type': 'application/json'
    });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      model: 'embedding-3',
      input: ['first', 'second']
    });
  });

  it('fails with a provider error when GLM returns a non-2xx response', async () => {
    const provider = new GlmEmbeddingProvider({
      apiKey: 'secret-key',
      baseUrl: 'https://glm.example/v4',
      model: 'embedding-3',
      dimensions: 3,
      fetchFn: async () => new Response('rate limited', { status: 429 })
    });

    await expect(provider.embed(['first'])).rejects.toThrow('GLM embeddings request failed: 429');
  });
});
