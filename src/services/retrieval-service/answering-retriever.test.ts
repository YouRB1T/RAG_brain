import { describe, expect, it } from 'vitest';
import { AnsweringRetriever, type ProjectAnswerProvider } from './answering-retriever.js';
import type { LexicalSearchResult } from '../../shared/database/retrieval-repository.js';

class FakeQueryService {
  public async queryProject(): Promise<LexicalSearchResult> {
    return {
      projectId: 'project_123',
      mode: 'lexical',
      results: [
        {
          chunkId: 'chunk_1',
          fileId: 'file_1',
          filePath: 'src/server.ts',
          language: 'typescript',
          startLine: 10,
          endLine: 20,
          text: 'fastify.get("/health", handler)',
          score: 1
        }
      ]
    };
  }
}

class EmptyQueryService {
  public async queryProject(): Promise<LexicalSearchResult> {
    return {
      projectId: 'project_123',
      mode: 'lexical',
      results: []
    };
  }
}

class FakeAnswerProvider implements ProjectAnswerProvider {
  public evidenceCount = 0;
  public failure: Error | null = null;

  public async answer(input: Parameters<ProjectAnswerProvider['answer']>[0]) {
    this.evidenceCount = input.evidence.length;
    if (this.failure) {
      throw this.failure;
    }

    return {
      provider: 'glm-coding' as const,
      status: 'generated' as const,
      model: 'glm-5.2',
      text: `Answer for ${input.query}`,
      citations: input.evidence.map((item) => ({
        chunkId: item.chunkId,
        filePath: item.filePath,
        startLine: item.startLine,
        endLine: item.endLine
      }))
    };
  }
}

describe('AnsweringRetriever', () => {
  it('adds a generated answer to retrieved project evidence', async () => {
    const provider = new FakeAnswerProvider();
    const retriever = new AnsweringRetriever(new FakeQueryService(), provider);

    const result = await retriever.queryProject({
      projectId: 'project_123',
      query: 'Where is the health route?',
      limit: 8
    });

    expect(provider.evidenceCount).toBe(1);
    expect(result.answer).toMatchObject({
      provider: 'glm-coding',
      status: 'generated',
      model: 'glm-5.2',
      text: 'Answer for Where is the health route?',
      citations: [{ filePath: 'src/server.ts', startLine: 10, endLine: 20 }]
    });
    expect(result.results).toHaveLength(1);
  });

  it('keeps evidence results when GLM answer generation fails', async () => {
    const provider = new FakeAnswerProvider();
    provider.failure = new Error('network unavailable');
    const retriever = new AnsweringRetriever(new FakeQueryService(), provider);

    const result = await retriever.queryProject({
      projectId: 'project_123',
      query: 'Where is the health route?',
      limit: 8
    });

    expect(result.results).toHaveLength(1);
    expect(result.answer).toMatchObject({
      provider: 'glm-coding',
      status: 'fallback',
      text: 'GLM answer generation is unavailable; showing retrieved evidence only.'
    });
  });

  it('returns a Russian no-evidence message instead of the raw GLM skipped text', async () => {
    const provider = new FakeAnswerProvider();
    const retriever = new AnsweringRetriever(new EmptyQueryService(), provider);

    const result = await retriever.queryProject({
      projectId: 'project_123',
      query: 'Что этот проект из себя представляет?',
      limit: 8
    });

    expect(provider.evidenceCount).toBe(0);
    expect(result.answer).toMatchObject({
      provider: 'glm-coding',
      status: 'skipped'
    });
    expect(result.answer?.text).toContain('Не найдено');
    expect(result.answer?.text).not.toContain('No retrieved evidence');
  });
});
