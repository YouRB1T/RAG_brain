import { describe, expect, it } from 'vitest';
import { GlmCodingAnswerProvider } from './glm-coding-answer-provider.js';

describe('GlmCodingAnswerProvider', () => {
  it('maps project evidence to the GLM Coding API chat completions request', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchMock = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: 'Use CalculatorController as the HTTP entrypoint.'
              }
            }
          ]
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const provider = new GlmCodingAnswerProvider(
      {
        apiKey: 'secret-key',
        baseUrl: 'https://api.z.ai/api/coding/paas/v4',
        model: 'glm-5.2'
      },
      fetchMock
    );

    const answer = await provider.answer({
      projectId: 'project_123',
      query: 'Where are the entrypoints?',
      evidence: [
        {
          chunkId: 'chunk_1',
          filePath: 'api/src/CalculatorController.java',
          startLine: 12,
          endLine: 48,
          language: 'java',
          text: '@RestController class CalculatorController {}',
          score: 1.9,
          source: 'hybrid'
        }
      ]
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.z.ai/api/coding/paas/v4/chat/completions');
    expect(calls[0]?.init.headers).toMatchObject({
      authorization: 'Bearer secret-key',
      'content-type': 'application/json'
    });
    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body).toMatchObject({
      model: 'glm-5.2',
      temperature: 0.2
    });
    expect(JSON.stringify(body.messages)).toContain('api/src/CalculatorController.java:12-48');
    expect(JSON.stringify(body.messages)).toContain('Where are the entrypoints?');
    expect(JSON.stringify(body.messages)).toContain('prefer Russian');
    expect(JSON.stringify(body.messages)).toContain('computed project statistics');
    expect(JSON.stringify(body.messages)).not.toContain('secret-key');
    expect(answer).toMatchObject({
      provider: 'glm-coding',
      status: 'generated',
      model: 'glm-5.2',
      text: 'Use CalculatorController as the HTTP entrypoint.',
      citations: [
        {
          chunkId: 'chunk_1',
          filePath: 'api/src/CalculatorController.java',
          startLine: 12,
          endLine: 48
        }
      ]
    });
  });

  it('fails with a safe provider error when GLM returns a non-2xx response', async () => {
    const fetchMock = (async () =>
      new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 })) as typeof fetch;
    const provider = new GlmCodingAnswerProvider(
      {
        apiKey: 'secret-key',
        baseUrl: 'https://api.z.ai/api/coding/paas/v4',
        model: 'glm-5.2'
      },
      fetchMock
    );

    await expect(
      provider.answer({
        projectId: 'project_123',
        query: 'Explain routes',
        evidence: []
      })
    ).rejects.toThrow('GLM Coding API request failed: 429');
  });
});
