import type { ProjectQueryItem } from '../api-gateway/retrieval-client.js';

export type EvidenceSnippet = {
  chunkId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  score: number;
  source: string;
  excerpt: string;
};

const maxExcerptChars = 520;

export function buildEvidenceSnippet(item: ProjectQueryItem): EvidenceSnippet {
  return {
    chunkId: item.chunkId,
    filePath: item.filePath,
    language: item.language ?? null,
    startLine: item.startLine,
    endLine: item.endLine,
    score: item.score,
    source: item.source ?? 'retrieval',
    excerpt: normalizeExcerpt(item.text)
  };
}

export function normalizeExcerpt(value: string): string {
  const collapsed = value
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');

  if (collapsed.length <= maxExcerptChars) {
    return collapsed;
  }

  return `${collapsed.slice(0, maxExcerptChars - 3).trimEnd()}...`;
}
