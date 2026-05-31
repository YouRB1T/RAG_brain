import { createHash } from 'node:crypto';

export type IndexedFileMetadata = {
  path: string;
  language: string | null;
  fileHash: string;
  sizeBytes: number;
};

export type SaveQuickIndexResultInput = {
  projectId: string;
  jobId: string;
  files: IndexedFileMetadata[];
};

export type MarkJobFailedInput = {
  projectId: string;
  jobId: string;
};

export type IndexerQueryClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

export class IndexerRepository {
  public constructor(private readonly client: IndexerQueryClient) {}

  public async markJobRunning(jobId: string): Promise<void> {
    await this.client.query(
      `
UPDATE jobs
SET status = 'running', attempts = attempts + 1, updated_at = now()
WHERE id = $1
`,
      [jobId]
    );
  }

  public async saveQuickIndexResult(input: SaveQuickIndexResultInput): Promise<void> {
    await this.client.query('BEGIN');
    try {
      await this.client.query('DELETE FROM files WHERE project_id = $1', [input.projectId]);

      for (const file of input.files) {
        await this.client.query(
          `
INSERT INTO files (id, project_id, path, language, file_hash, size_bytes)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (project_id, path)
DO UPDATE SET
  language = EXCLUDED.language,
  file_hash = EXCLUDED.file_hash,
  size_bytes = EXCLUDED.size_bytes,
  updated_at = now()
`,
          [
            createFileId(input.projectId, file.path),
            input.projectId,
            file.path,
            file.language,
            file.fileHash,
            file.sizeBytes
          ]
        );
      }

      await this.client.query(
        `
UPDATE jobs
SET status = 'completed', updated_at = now()
WHERE id = $1 AND project_id = $2
`,
        [input.jobId, input.projectId]
      );

      await this.client.query(
        `
UPDATE projects
SET status = 'deep-indexing', updated_at = now()
WHERE id = $1
`,
        [input.projectId]
      );

      await this.client.query('COMMIT');
    } catch (error) {
      await this.client.query('ROLLBACK');
      throw error;
    }
  }

  public async markJobFailed(input: MarkJobFailedInput): Promise<void> {
    await this.client.query('BEGIN');
    try {
      await this.client.query(
        `
UPDATE jobs
SET status = 'failed', updated_at = now()
WHERE id = $1 AND project_id = $2
`,
        [input.jobId, input.projectId]
      );
      await this.client.query(
        `
UPDATE projects
SET status = 'failed', updated_at = now()
WHERE id = $1
`,
        [input.projectId]
      );
      await this.client.query('COMMIT');
    } catch (error) {
      await this.client.query('ROLLBACK');
      throw error;
    }
  }
}

function createFileId(projectId: string, filePath: string): string {
  const digest = createHash('sha256').update(`${projectId}:${filePath}`).digest('hex');
  return `file_${digest.slice(0, 32)}`;
}
