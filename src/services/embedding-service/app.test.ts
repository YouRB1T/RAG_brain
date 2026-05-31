import { describe, expect, it } from 'vitest';
import { createEmbeddingServiceApp, type EmbeddingProvider } from './app.js';

class FakeEmbeddingProvider implements EmbeddingProvider {
  public readonly batches: string[][] = [];

  public async embed(texts: string[]) {
    this.batches.push(texts);
    return {
      provider: 'glm' as const,
      model: 'embedding-3',
      dimensions: 3,
      embeddings: texts.map((_, index) => ({
        index,
        vector: [index, index + 1, index + 2]
      }))
    };
  }
}

describe('createEmbeddingServiceApp', () => {
  it('serves internal embedding requests', async () => {
    const provider = new FakeEmbeddingProvider();
    const app = createEmbeddingServiceApp({ provider });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/embed',
      payload: { texts: ['one', 'two'] }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      provider: 'glm',
      model: 'embedding-3',
      dimensions: 3,
      embeddings: [
        { index: 0, vector: [0, 1, 2] },
        { index: 1, vector: [1, 2, 3] }
      ]
    });
    expect(provider.batches).toEqual([['one', 'two']]);
  });

  it('rejects empty embedding batches', async () => {
    const app = createEmbeddingServiceApp({ provider: new FakeEmbeddingProvider() });

    const response = await app.inject({
      method: 'POST',
      url: '/internal/v1/embed',
      payload: { texts: [] }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_request' });
  });
});
