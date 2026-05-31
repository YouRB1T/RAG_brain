import type { EmbeddingResult } from '../../services/embedding-service/glm-embedding-provider.js';

export type EmbeddingClient = {
  embed(texts: string[]): Promise<EmbeddingResult>;
};

export class HttpEmbeddingClient implements EmbeddingClient {
  public constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  public async embed(texts: string[]): Promise<EmbeddingResult> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/embed`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({ texts })
    });

    if (!response.ok) {
      throw new Error(`Embedding service returned ${response.status}`);
    }

    return (await response.json()) as EmbeddingResult;
  }
}
