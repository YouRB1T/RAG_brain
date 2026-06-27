import type {
  LexicalSearchResult,
  LexicalSearchResultItem
} from '../../shared/database/retrieval-repository.js';
import type { HybridQueryResult, HybridQueryResultItem } from './hybrid-retriever.js';

export type ProjectAnswerCitation = {
  chunkId: string;
  filePath: string;
  startLine: number;
  endLine: number;
};

export type ProjectAnswer = {
  provider: 'glm-coding';
  status: 'generated' | 'fallback' | 'skipped';
  model?: string;
  text: string;
  citations: ProjectAnswerCitation[];
  errorMessage?: string;
};

export type ProjectEvidenceItem = LexicalSearchResultItem & {
  source?: HybridQueryResultItem['source'];
};

export type ProjectQueryResultWithEvidence = LexicalSearchResult | HybridQueryResult;

export type ProjectQueryResultWithAnswer = ProjectQueryResultWithEvidence & {
  answer?: ProjectAnswer;
};

export type ProjectQueryService = {
  queryProject(input: { projectId: string; query: string; limit: number }): Promise<ProjectQueryResultWithEvidence>;
};

export type ProjectAnswerProvider = {
  answer(input: {
    projectId: string;
    query: string;
    evidence: ProjectEvidenceItem[];
  }): Promise<ProjectAnswer>;
};

export class AnsweringRetriever {
  public constructor(
    private readonly queryService: ProjectQueryService,
    private readonly answerProvider: ProjectAnswerProvider
  ) {}

  public async queryProject(input: {
    projectId: string;
    query: string;
    limit: number;
  }): Promise<ProjectQueryResultWithAnswer> {
    const result = await this.queryService.queryProject(input);
    const evidence = result.results.map((item) => ({
      ...item,
      source: 'source' in item ? item.source : undefined
    }));

    if (evidence.length === 0) {
      return {
        ...result,
        answer: {
          provider: 'glm-coding',
          status: 'skipped',
          text: 'Не найдено подходящих фрагментов в RAG-базе. Попробуйте переиндексировать проект или задать вопрос с названием файла, класса, маршрута или сущности.',
          citations: []
        }
      };
    }

    try {
      return {
        ...result,
        answer: await this.answerProvider.answer({
          projectId: input.projectId,
          query: input.query,
          evidence
        })
      };
    } catch (error) {
      return {
        ...result,
        answer: {
          provider: 'glm-coding',
          status: 'fallback',
          text: 'GLM answer generation is unavailable; showing retrieved evidence only.',
          citations: [],
          errorMessage: error instanceof Error ? error.message : 'GLM answer generation failed'
        }
      };
    }
  }
}
