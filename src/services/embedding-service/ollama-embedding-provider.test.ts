import { describe, expect, it } from 'vitest';
import { OllamaEmbeddingProvider } from './ollama-embedding-provider.js';

describe('OllamaEmbeddingProvider', () => {
  it('maps text batches to the Ollama embed API', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchFn = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(
        JSON.stringify({
          model: 'nomic-embed-text',
          embeddings: [
            [0.1, 0.2, 0.3],
            [0.4, 0.5, 0.6]
          ]
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };
    const provider = new OllamaEmbeddingProvider({
      baseUrl: 'http://ollama:11434',
      model: 'nomic-embed-text',
      dimensions: 3,
      fetchFn
    });

    const result = await provider.embed(['first', 'second']);

    expect(result).toEqual({
      provider: 'ollama',
      model: 'nomic-embed-text',
      dimensions: 3,
      embeddings: [
        { index: 0, vector: [0.1, 0.2, 0.3] },
        { index: 1, vector: [0.4, 0.5, 0.6] }
      ]
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://ollama:11434/api/embed');
    expect(calls[0]?.init.headers).toMatchObject({
      'content-type': 'application/json'
    });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      model: 'nomic-embed-text',
      input: ['first', 'second']
    });
  });

  it('fails with a provider error when Ollama returns a non-2xx response', async () => {
    const provider = new OllamaEmbeddingProvider({
      baseUrl: 'http://ollama:11434',
      model: 'nomic-embed-text',
      dimensions: 768,
      fetchFn: async () => new Response('missing model', { status: 404 })
    });

    await expect(provider.embed(['first'])).rejects.toThrow('Ollama embeddings request failed: 404');
  });
});
