import { describe, expect, it } from 'vitest';
import { renderQueryAnswer } from './query-answer';

describe('query answer view', () => {
  it('renders a generated GLM answer with citations before evidence chunks', () => {
    const html = renderQueryAnswer({
      provider: 'glm-coding',
      status: 'generated',
      model: 'glm-5.2',
      text: 'Use `CalculatorController` for HTTP entrypoints.\n\n<script>alert(1)</script>',
      citations: [
        {
          chunkId: 'chunk_1',
          filePath: 'api/src/CalculatorController.java',
          startLine: 12,
          endLine: 48
        }
      ]
    });

    expect(html).toContain('GLM Coding');
    expect(html).toContain('glm-5.2');
    expect(html).toContain('<code>CalculatorController</code>');
    expect(html).toContain('api/src/CalculatorController.java:12-48');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('renders nothing when a query has no answer payload', () => {
    expect(renderQueryAnswer(undefined)).toBe('');
  });

  it('renders skipped answers as a Russian no-evidence state', () => {
    const html = renderQueryAnswer({
      provider: 'glm-coding',
      status: 'skipped',
      text: 'No retrieved evidence was available for GLM answer generation.',
      citations: []
    });

    expect(html).toContain('Нет доказательств');
    expect(html).toContain('Не найдено');
    expect(html).not.toContain('skipped');
    expect(html).not.toContain('No retrieved evidence');
  });
});
