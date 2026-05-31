import { createHash } from 'node:crypto';

export type ChunkFileInput = {
  projectId: string;
  fileId: string;
  text: string;
};

export type TextChunk = {
  id: string;
  projectId: string;
  fileId: string;
  chunkHash: string;
  startLine: number;
  endLine: number;
  text: string;
};

export type LineChunkerOptions = {
  maxLinesPerChunk?: number;
};

export class LineChunker {
  private readonly maxLinesPerChunk: number;

  public constructor(options: LineChunkerOptions = {}) {
    this.maxLinesPerChunk = options.maxLinesPerChunk ?? 80;
  }

  public chunkFile(input: ChunkFileInput): TextChunk[] {
    const lines = input.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (lines.at(-1) === '') {
      lines.pop();
    }

    const chunks: TextChunk[] = [];
    for (let startIndex = 0; startIndex < lines.length; startIndex += this.maxLinesPerChunk) {
      const chunkLines = lines.slice(startIndex, startIndex + this.maxLinesPerChunk);
      if (chunkLines.length === 0) {
        continue;
      }

      const startLine = startIndex + 1;
      const endLine = startIndex + chunkLines.length;
      const text = chunkLines.join('\n');
      const chunkHash = createHash('sha256').update(text).digest('hex');
      const idHash = createHash('sha256')
        .update(`${input.projectId}:${input.fileId}:${startLine}:${endLine}:${chunkHash}`)
        .digest('hex');

      chunks.push({
        id: `chunk_${idHash.slice(0, 32)}`,
        projectId: input.projectId,
        fileId: input.fileId,
        chunkHash,
        startLine,
        endLine,
        text
      });
    }

    return chunks;
  }
}
