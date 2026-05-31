import { describe, expect, it } from 'vitest';
import { LineChunker } from './line-chunker.js';

describe('LineChunker', () => {
  it('creates line-aware chunks with stable hashes', () => {
    const chunker = new LineChunker({ maxLinesPerChunk: 2 });

    const chunks = chunker.chunkFile({
      projectId: 'project_123',
      fileId: 'file_123',
      text: 'one\ntwo\nthree\nfour\nfive\n'
    });

    expect(chunks).toEqual([
      expect.objectContaining({
        projectId: 'project_123',
        fileId: 'file_123',
        startLine: 1,
        endLine: 2,
        text: 'one\ntwo'
      }),
      expect.objectContaining({
        projectId: 'project_123',
        fileId: 'file_123',
        startLine: 3,
        endLine: 4,
        text: 'three\nfour'
      }),
      expect.objectContaining({
        projectId: 'project_123',
        fileId: 'file_123',
        startLine: 5,
        endLine: 5,
        text: 'five'
      })
    ]);
    expect(chunks.every((chunk) => /^chunk_[a-f0-9]{32}$/.test(chunk.id))).toBe(true);
    expect(chunks.every((chunk) => /^[a-f0-9]{64}$/.test(chunk.chunkHash))).toBe(true);
  });

  it('splits very long lines by character budget', () => {
    const chunker = new LineChunker({ maxLinesPerChunk: 10, maxCharsPerChunk: 5 });

    const chunks = chunker.chunkFile({
      projectId: 'project_123',
      fileId: 'file_123',
      text: 'abcdefghij\nshort\n'
    });

    expect(chunks.map((chunk) => [chunk.startLine, chunk.endLine, chunk.text])).toEqual([
      [1, 1, 'abcde'],
      [1, 1, 'fghij'],
      [2, 2, 'short']
    ]);
  });
});
