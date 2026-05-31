import type { EmbeddingResult } from '../embedding-service/glm-embedding-provider.js';
import type {
  ChunkDetail,
  LexicalSearchResult,
  LexicalSearchResultItem
} from '../../shared/database/retrieval-repository.js';

export type HybridQueryInput = {
  projectId: string;
  query: string;
  limit: number;
};

export type HybridQueryResultItem = LexicalSearchResultItem & {
  source: 'lexical' | 'vector' | 'hybrid';
};

export type HybridQueryResult = {
  projectId: string;
  mode: 'hybrid';
  results: HybridQueryResultItem[];
};

export type HybridRepository = {
  lexicalSearch(input: HybridQueryInput): Promise<LexicalSearchResult>;
  getChunksByIds(input: { projectId: string; chunkIds: string[] }): Promise<ChunkDetail[]>;
};

export type HybridEmbeddingClient = {
  embed(texts: string[]): Promise<EmbeddingResult>;
};

export type HybridVectorStore = {
  search(input: { projectId: string; vector: number[]; limit: number }): Promise<
    Array<{
      chunkId: string;
      score: number;
    }>
  >;
};

export class HybridRetriever {
  public constructor(
    private readonly repository: HybridRepository,
    private readonly embeddingClient: HybridEmbeddingClient,
    private readonly vectorStore: HybridVectorStore
  ) {}

  public async queryProject(input: HybridQueryInput): Promise<HybridQueryResult | LexicalSearchResult> {
    const lexical = await this.repository.lexicalSearch(input);
    let embedding: EmbeddingResult;
    try {
      embedding = await this.embeddingClient.embed([input.query]);
    } catch {
      return lexical;
    }
    const queryVector = embedding.embeddings[0]?.vector ?? [];
    let vectorMatches: Array<{ chunkId: string; score: number }> = [];
    try {
      vectorMatches =
        queryVector.length > 0
          ? await this.vectorStore.search({
              projectId: input.projectId,
              vector: queryVector,
              limit: input.limit
            })
          : [];
    } catch {
      return lexical;
    }
    const vectorChunks = await this.repository.getChunksByIds({
      projectId: input.projectId,
      chunkIds: vectorMatches.map((match) => match.chunkId)
    });
    const vectorScores = new Map(vectorMatches.map((match) => [match.chunkId, match.score]));
    const merged = new Map<string, HybridQueryResultItem>();

    for (const item of lexical.results) {
      merged.set(item.chunkId, {
        ...item,
        source: 'lexical'
      });
    }

    for (const chunk of vectorChunks) {
      const vectorScore = vectorScores.get(chunk.id) ?? 0;
      const existing = merged.get(chunk.id);
      if (existing) {
        merged.set(chunk.id, {
          ...existing,
          score: existing.score + vectorScore,
          source: 'hybrid'
        });
        continue;
      }

      merged.set(chunk.id, {
        chunkId: chunk.id,
        fileId: chunk.fileId,
        filePath: chunk.filePath,
        language: chunk.language,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        text: chunk.text,
        score: vectorScore,
        source: 'vector'
      });
    }

    return {
      projectId: input.projectId,
      mode: 'hybrid',
      results: [...merged.values()]
        .sort(
          (a, b) =>
            getSourceRank(a.source) - getSourceRank(b.source) ||
            b.score - a.score ||
            a.filePath.localeCompare(b.filePath)
        )
        .slice(0, input.limit)
    };
  }
}

function getSourceRank(source: HybridQueryResultItem['source']): number {
  if (source === 'hybrid') {
    return 0;
  }

  if (source === 'vector') {
    return 1;
  }

  return 2;
}
