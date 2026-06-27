import type {
  ProjectAnswer,
  ProjectAnswerProvider,
  ProjectEvidenceItem
} from './answering-retriever.js';

export type GlmCodingAnswerProviderOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

type GlmChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

export class GlmCodingAnswerProvider implements ProjectAnswerProvider {
  public constructor(
    private readonly options: GlmCodingAnswerProviderOptions,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  public async answer(input: {
    projectId: string;
    query: string;
    evidence: ProjectEvidenceItem[];
  }): Promise<ProjectAnswer> {
    const apiKey = this.options.apiKey.trim();
    if (!apiKey) {
      throw new Error('GLM Coding API key is not configured');
    }

    const response = await this.fetchFn(`${trimTrailingSlash(this.options.baseUrl)}/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: this.options.model,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              'You answer questions about a source-code project. Use only the provided evidence, including computed project statistics when they are present. Cite files, line ranges, or project://indexed-statistics evidence. If evidence is insufficient, say what is missing. Answer in the user question language; prefer Russian when the question is Russian.'
          },
          {
            role: 'user',
            content: buildPrompt(input)
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`GLM Coding API request failed: ${response.status}`);
    }

    const payload = (await response.json()) as GlmChatCompletionResponse;
    const text = payload.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error('GLM Coding API returned an empty answer');
    }

    return {
      provider: 'glm-coding',
      status: 'generated',
      model: this.options.model,
      text,
      citations: input.evidence.map((item) => ({
        chunkId: item.chunkId,
        filePath: item.filePath,
        startLine: item.startLine,
        endLine: item.endLine
      }))
    };
  }
}

function buildPrompt(input: {
  projectId: string;
  query: string;
  evidence: ProjectEvidenceItem[];
}): string {
  const evidence = input.evidence
    .slice(0, 8)
    .map((item, index) => {
      const source = item.source ? `, source=${item.source}` : '';
      return [
        `[${index + 1}] ${item.filePath}:${item.startLine}-${item.endLine}${source}, score=${item.score.toFixed(2)}`,
        truncateEvidence(item.text)
      ].join('\n');
    })
    .join('\n\n');

  return [
    `Project id: ${input.projectId}`,
    `Question: ${input.query}`,
    'Evidence:',
    evidence,
    'Answer in the same language as the question when possible. Keep it concise and cite file:line references.'
  ].join('\n\n');
}

function truncateEvidence(text: string): string {
  const maxChars = 3_000;
  return text.length > maxChars ? `${text.slice(0, maxChars)}\n[truncated]` : text;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/g, '');
}
