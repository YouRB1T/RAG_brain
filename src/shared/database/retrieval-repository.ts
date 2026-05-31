export type ProjectFileResult = {
  id: string;
  path: string;
  language: string | null;
  fileHash: string | null;
  sizeBytes: number | null;
};

export type ProjectFilesResult = {
  projectId: string;
  files: ProjectFileResult[];
};

export type ChunkDetail = {
  id: string;
  projectId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  text: string;
  chunkHash: string;
};

export type LexicalSearchInput = {
  projectId: string;
  query: string;
  limit: number;
};

export type LexicalSearchResultItem = {
  chunkId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  text: string;
  score: number;
};

export type LexicalSearchResult = {
  projectId: string;
  mode: 'lexical';
  results: LexicalSearchResultItem[];
};

export type RetrievalQueryClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

type FileRow = {
  id: string;
  path: string;
  language: string | null;
  file_hash: string | null;
  size_bytes: number | null;
};

type ChunkRow = {
  id: string;
  project_id: string;
  file_id: string;
  file_path: string;
  language: string | null;
  start_line: number;
  end_line: number;
  text_content: string;
  chunk_hash: string;
};

export class RetrievalRepository {
  public constructor(private readonly client: RetrievalQueryClient) {}

  public async listProjectFiles(projectId: string): Promise<ProjectFilesResult> {
    const result = await this.client.query<FileRow>(
      `
SELECT id, path, language, file_hash, size_bytes
FROM files
WHERE project_id = $1
ORDER BY path ASC
`,
      [projectId]
    );

    return {
      projectId,
      files: result.rows.map((row) => ({
        id: row.id,
        path: row.path,
        language: row.language,
        fileHash: row.file_hash,
        sizeBytes: row.size_bytes
      }))
    };
  }

  public async getChunk(input: { projectId: string; chunkId: string }): Promise<ChunkDetail | null> {
    const result = await this.client.query<ChunkRow>(
      `
SELECT
  chunks.id,
  chunks.project_id,
  chunks.file_id,
  files.path AS file_path,
  files.language,
  chunks.start_line,
  chunks.end_line,
  chunks.text_content,
  chunks.chunk_hash
FROM chunks
JOIN files ON files.id = chunks.file_id
WHERE chunks.project_id = $1 AND chunks.id = $2
`,
      [input.projectId, input.chunkId]
    );

    const row = result.rows[0];
    return row ? mapChunkRow(row) : null;
  }

  public async getChunksByIds(input: { projectId: string; chunkIds: string[] }): Promise<ChunkDetail[]> {
    if (input.chunkIds.length === 0) {
      return [];
    }

    const result = await this.client.query<ChunkRow>(
      `
SELECT
  chunks.id,
  chunks.project_id,
  chunks.file_id,
  files.path AS file_path,
  files.language,
  chunks.start_line,
  chunks.end_line,
  chunks.text_content,
  chunks.chunk_hash
FROM chunks
JOIN files ON files.id = chunks.file_id
WHERE chunks.project_id = $1 AND chunks.id = ANY($2::text[])
`,
      [input.projectId, input.chunkIds]
    );
    const chunkById = new Map(result.rows.map((row) => [row.id, mapChunkRow(row)]));

    return input.chunkIds
      .map((chunkId) => chunkById.get(chunkId))
      .filter((chunk): chunk is ChunkDetail => Boolean(chunk));
  }

  public async lexicalSearch(input: LexicalSearchInput): Promise<LexicalSearchResult> {
    const limit = Math.max(1, Math.min(input.limit, 50));
    const result = await this.client.query<ChunkRow>(
      `
SELECT
  chunks.id,
  chunks.project_id,
  chunks.file_id,
  files.path AS file_path,
  files.language,
  chunks.start_line,
  chunks.end_line,
  chunks.text_content,
  chunks.chunk_hash
FROM chunks
JOIN files ON files.id = chunks.file_id
WHERE chunks.project_id = $1
  AND (chunks.text_content ILIKE $2 OR files.path ILIKE $2)
ORDER BY files.path ASC, chunks.start_line ASC
LIMIT $3
`,
      [input.projectId, `%${escapeLikePattern(input.query)}%`, limit]
    );

    return {
      projectId: input.projectId,
      mode: 'lexical',
      results: result.rows.map((row) => ({
        chunkId: row.id,
        fileId: row.file_id,
        filePath: row.file_path,
        language: row.language,
        startLine: row.start_line,
        endLine: row.end_line,
        text: row.text_content,
        score: 1
      }))
    };
  }
}

function mapChunkRow(row: ChunkRow): ChunkDetail {
  return {
    id: row.id,
    projectId: row.project_id,
    fileId: row.file_id,
    filePath: row.file_path,
    language: row.language,
    startLine: row.start_line,
    endLine: row.end_line,
    text: row.text_content,
    chunkHash: row.chunk_hash
  };
}

function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}
