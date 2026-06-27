import type { EmbeddingResult } from '../../shared/embedding/types.js';

export type OllamaEmbeddingProviderOptions = {
  baseUrl: string;
  model: string;
  dimensions: number;
  fetchFn?: typeof fetch;
};

type OllamaEmbedResponse = {
  model?: string;
  embeddings?: number[][];
  embedding?: number[];
};

export class OllamaEmbeddingProvider {
  private readonly fetchFn: typeof fetch;

  public constructor(private readonly options: OllamaEmbeddingProviderOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
  }

  public async embed(texts: string[]): Promise<EmbeddingResult> {
    const response = await this.fetchFn(`${this.options.baseUrl.replace(/\/$/, '')}/api/embed`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: this.options.model,
        input: texts
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama embeddings request failed: ${response.status}`);
    }

    const payload = (await response.json()) as OllamaEmbedResponse;
    const vectors = payload.embeddings ?? (payload.embedding ? [payload.embedding] : []);

    return {
      provider: 'ollama',
      model: payload.model ?? this.options.model,
      dimensions: this.options.dimensions,
      embeddings: vectors.map((vector, index) => ({
        index,
        vector
      }))
    };
  }
}
