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
  maxCharsPerChunk?: number;
};

export class LineChunker {
  private readonly maxLinesPerChunk: number;
  private readonly maxCharsPerChunk: number;

  public constructor(options: LineChunkerOptions = {}) {
    this.maxLinesPerChunk = options.maxLinesPerChunk ?? 80;
    this.maxCharsPerChunk = options.maxCharsPerChunk ?? 16_000;
  }

  public chunkFile(input: ChunkFileInput): TextChunk[] {
    const lines = input.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (lines.at(-1) === '') {
      lines.pop();
    }

    const chunks: TextChunk[] = [];
    let currentLines: string[] = [];
    let currentStartLine = 1;
    let currentTextLength = 0;

    const flushCurrent = (endLine: number) => {
      if (currentLines.length === 0) {
        return;
      }

      chunks.push(createChunk(input, currentStartLine, endLine, currentLines.join('\n')));
      currentLines = [];
      currentTextLength = 0;
    };

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const line = lines[lineIndex] ?? '';
      const lineNumber = lineIndex + 1;

      if (line.length > this.maxCharsPerChunk) {
        flushCurrent(lineNumber - 1);
        for (let offset = 0; offset < line.length; offset += this.maxCharsPerChunk) {
          chunks.push(
            createChunk(input, lineNumber, lineNumber, line.slice(offset, offset + this.maxCharsPerChunk))
          );
        }
        continue;
      }

      const nextTextLength = currentLines.length === 0 ? line.length : currentTextLength + 1 + line.length;
      if (
        currentLines.length > 0 &&
        (currentLines.length >= this.maxLinesPerChunk || nextTextLength > this.maxCharsPerChunk)
      ) {
        flushCurrent(lineNumber - 1);
      }

      if (currentLines.length === 0) {
        currentStartLine = lineNumber;
        currentTextLength = line.length;
      } else {
        currentTextLength += 1 + line.length;
      }
      currentLines.push(line);
    }

    flushCurrent(lines.length);
    return chunks;
  }
}

function createChunk(input: ChunkFileInput, startLine: number, endLine: number, text: string): TextChunk {
  const chunkHash = createHash('sha256').update(text).digest('hex');
  const idHash = createHash('sha256')
    .update(`${input.projectId}:${input.fileId}:${startLine}:${endLine}:${chunkHash}`)
    .digest('hex');

  return {
    id: `chunk_${idHash.slice(0, 32)}`,
    projectId: input.projectId,
    fileId: input.fileId,
    chunkHash,
    startLine,
    endLine,
    text
  };
}
