export type EmbeddingVector = {
  index: number;
  vector: number[];
};

export type EmbeddingResult = {
  provider: 'glm';
  model: string;
  dimensions: number;
  embeddings: EmbeddingVector[];
};

export type GlmEmbeddingProviderOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  dimensions: number;
  fetchFn?: typeof fetch;
};

type GlmEmbeddingResponse = {
  data?: Array<{
    index?: number;
    embedding?: number[];
  }>;
};

export class GlmEmbeddingProvider {
  private readonly fetchFn: typeof fetch;

  public constructor(private readonly options: GlmEmbeddingProviderOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
  }

  public async embed(texts: string[]): Promise<EmbeddingResult> {
    if (!this.options.apiKey.trim()) {
      throw new Error('GLM API key is not configured');
    }

    const response = await this.fetchFn(`${this.options.baseUrl.replace(/\/$/, '')}/embeddings`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.options.apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: this.options.model,
        input: texts
      })
    });

    if (!response.ok) {
      throw new Error(`GLM embeddings request failed: ${response.status}`);
    }

    const payload = (await response.json()) as GlmEmbeddingResponse;
    const embeddings =
      payload.data?.map((item, fallbackIndex) => ({
        index: item.index ?? fallbackIndex,
        vector: item.embedding ?? []
      })) ?? [];

    return {
      provider: 'glm',
      model: this.options.model,
      dimensions: this.options.dimensions,
      embeddings
    };
  }
}
