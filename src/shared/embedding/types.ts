export type EmbeddingProviderName = 'glm' | 'ollama';

export type EmbeddingVector = {
  index: number;
  vector: number[];
};

export type EmbeddingResult = {
  provider: EmbeddingProviderName;
  model: string;
  dimensions: number;
  embeddings: EmbeddingVector[];
};
