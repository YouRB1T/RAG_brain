import { describe, expect, it } from 'vitest';
import { buildEvidenceSnippet } from './evidence-snippets.js';

describe('buildEvidenceSnippet', () => {
  it('keeps source location metadata and bounds evidence excerpts', () => {
    const snippet = buildEvidenceSnippet({
      chunkId: 'chunk_1',
      fileId: 'file_1',
      filePath: 'src/controllers/accounts_controller.py',
      language: 'python',
      startLine: 10,
      endLine: 90,
      score: 1.7,
      source: 'hybrid',
      text: Array.from({ length: 80 }, (_, index) => `line ${index} class Account`).join('\n')
    });

    expect(snippet).toMatchObject({
      chunkId: 'chunk_1',
      filePath: 'src/controllers/accounts_controller.py',
      language: 'python',
      startLine: 10,
      endLine: 90,
      source: 'hybrid'
    });
    expect(snippet.excerpt.length).toBeLessThanOrEqual(520);
    expect(snippet.excerpt).not.toContain('\n\n\n');
  });
});
