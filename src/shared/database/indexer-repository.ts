import { createHash } from 'node:crypto';
import type { JobRecord, JobStatus, JobType } from './job-repository.js';
import { makeProgressSnapshot, type ProgressSnapshot } from '../progress.js';

export type IndexedFileMetadata = {
  path: string;
  language: string | null;
  fileHash: string;
  sizeBytes: number;
};

export type IndexedProjectFile = {
  id: string;
  path: string;
  language: string | null;
};

export type DeepIndexedChunk = {
  id: string;
  projectId: string;
  fileId: string;
  chunkHash: string;
  startLine: number;
  endLine: number;
  text: string;
};

export type SaveQuickIndexResultInput = {
  projectId: string;
  jobId: string;
  files: IndexedFileMetadata[];
};

export type SaveDeepIndexResultInput = {
  projectId: string;
  jobId: string;
  chunks: DeepIndexedChunk[];
};

export type MarkJobFailedInput = {
  projectId: string;
  jobId: string;
};

export type UpdateJobProgressInput = {
  projectId: string;
  jobId: string;
  progress: ProgressSnapshot;
};

export type IndexerQueryClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

type FileRow = {
  id: string;
  path: string;
  language: string | null;
};

type JobRow = {
  id: string;
  type: JobType;
  status: JobStatus;
  payload: Record<string, unknown>;
  created_at: Date;
};

export class IndexerRepository {
  public constructor(private readonly client: IndexerQueryClient) {}

  public async markJobRunning(jobId: string): Promise<void> {
    await this.client.query(
      `
UPDATE jobs
SET
  status = 'running',
  attempts = attempts + 1,
  payload = jsonb_set(
    payload,
    '{progress}',
    jsonb_build_object(
      'source', 'backend',
      'stage', CASE WHEN type = 'quick-index' THEN 'quick-indexing' ELSE 'deep-indexing' END,
      'currentStep', CASE WHEN type = 'quick-index' THEN 'scanning-files' ELSE 'chunking-files' END,
      'percent', CASE WHEN type = 'quick-index' THEN 28 ELSE 52 END
    ),
    true
  ),
  updated_at = now()
WHERE id = $1
`,
      [jobId]
    );
  }

  public async updateJobProgress(input: UpdateJobProgressInput): Promise<void> {
    await this.client.query(
      `
UPDATE jobs
SET payload = jsonb_set(payload, '{progress}', $3::jsonb, true), updated_at = now()
WHERE id = $1 AND project_id = $2
`,
      [input.jobId, input.projectId, stringifyJsonb(input.progress)]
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
SET
  status = 'completed',
  payload = jsonb_set(payload, '{progress}', $3::jsonb, true),
  updated_at = now()
WHERE id = $1 AND project_id = $2
`,
        [
          input.jobId,
          input.projectId,
          stringifyJsonb(
            makeProgressSnapshot({
              stage: 'quick-indexing',
              currentStep: 'quick-index-completed',
              percent: 45,
              completedItems: input.files.length,
              totalItems: input.files.length
            })
          )
        ]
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

  public async queueWaitingDeepIndexJobs(projectId: string): Promise<JobRecord[]> {
    const result = await this.client.query<JobRow>(
      `
UPDATE jobs
SET
  status = 'queued',
  payload = jsonb_set(
    payload,
    '{progress}',
    $2::jsonb,
    true
  ),
  updated_at = now()
WHERE project_id = $1
  AND type = 'deep-index'
  AND status = 'waiting'
RETURNING id, type, status, payload, created_at
`,
      [
        projectId,
        stringifyJsonb(
          makeProgressSnapshot({
            stage: 'deep-indexing',
            currentStep: 'queued',
            percent: 50
          })
        )
      ]
    );

    return result.rows.map((row) => ({
      id: row.id,
      type: row.type,
      status: row.status,
      payload: row.payload,
      createdAt: row.created_at
    }));
  }

  public async listProjectFiles(projectId: string): Promise<IndexedProjectFile[]> {
    const result = await this.client.query<FileRow>(
      `
SELECT id, path, language
FROM files
WHERE project_id = $1
ORDER BY
  CASE
    WHEN lower(path) LIKE 'readme.%' THEN 0
    WHEN lower(path) LIKE '%/readme.%' THEN 0
    WHEN lower(path) IN (
      'package.json',
      'tsconfig.json',
      'jsconfig.json',
      'docker-compose.yml',
      'docker-compose.yaml',
      'vite.config.ts',
      'vite.config.js',
      'next.config.js',
      'next.config.mjs',
      'nuxt.config.ts',
      'pyproject.toml',
      'cargo.toml',
      'go.mod'
    ) THEN 1
    WHEN lower(path) LIKE '%.config.ts'
      OR lower(path) LIKE '%.config.js'
      OR lower(path) LIKE '%.config.mjs'
      OR lower(path) LIKE '%.config.cjs' THEN 1
    WHEN lower(path) LIKE '%/main.%'
      OR lower(path) LIKE '%/index.%'
      OR lower(path) LIKE '%/app.%'
      OR lower(path) LIKE '%/server.%'
      OR lower(path) LIKE 'main.%'
      OR lower(path) LIKE 'index.%'
      OR lower(path) LIKE 'app.%'
      OR lower(path) LIKE 'server.%' THEN 2
    WHEN lower(path) LIKE '%/routes/%'
      OR lower(path) LIKE '%route%' THEN 3
    WHEN lower(path) LIKE 'src/%' THEN 4
    ELSE 5
  END,
  path ASC
`,
      [projectId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      path: row.path,
      language: row.language
    }));
  }

  public async saveDeepIndexResult(input: SaveDeepIndexResultInput): Promise<void> {
    await this.client.query('BEGIN');
    try {
      await this.client.query('DELETE FROM chunks WHERE project_id = $1', [input.projectId]);

      for (const chunk of input.chunks) {
        await this.client.query(
          `
INSERT INTO chunks (
  id,
  project_id,
  file_id,
  chunk_hash,
  start_line,
  end_line,
  text_ref,
  text_content
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
`,
          [
            chunk.id,
            input.projectId,
            chunk.fileId,
            chunk.chunkHash,
            chunk.startLine,
            chunk.endLine,
            `postgres:chunks:${chunk.id}:text_content`,
            chunk.text
          ]
        );
      }

      await this.client.query(
        `
UPDATE jobs
SET
  status = 'completed',
  payload = jsonb_set(payload, '{progress}', $3::jsonb, true),
  updated_at = now()
WHERE id = $1 AND project_id = $2
`,
        [
          input.jobId,
          input.projectId,
          stringifyJsonb(
            makeProgressSnapshot({
              stage: 'completed',
              currentStep: 'ready',
              percent: 100,
              completedItems: input.chunks.length,
              totalItems: input.chunks.length
            })
          )
        ]
      );

      await this.client.query(
        `
UPDATE projects
SET status = 'ready', updated_at = now()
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

  public async markDeepIndexFailed(input: MarkJobFailedInput): Promise<void> {
    await this.client.query('BEGIN');
    try {
      await this.client.query(
        `
UPDATE jobs
SET
  status = 'failed',
  payload = jsonb_set(
    payload,
    '{progress}',
    $3::jsonb,
    true
  ),
  updated_at = now()
WHERE id = $1 AND project_id = $2
`,
        [
          input.jobId,
          input.projectId,
          stringifyJsonb(
            makeProgressSnapshot({
              stage: 'partial',
              currentStep: 'deep-index-failed',
              percent: 100
            })
          )
        ]
      );
      await this.client.query(
        `
UPDATE projects
SET status = 'partial', updated_at = now()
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
SET
  status = 'failed',
  payload = jsonb_set(
    payload,
    '{progress}',
    $3::jsonb,
    true
  ),
  updated_at = now()
WHERE id = $1 AND project_id = $2
`,
        [
          input.jobId,
          input.projectId,
          stringifyJsonb(
            makeProgressSnapshot({
              stage: 'failed',
              currentStep: 'quick-index-failed',
              percent: 100
            })
          )
        ]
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

function stringifyJsonb(value: unknown): string {
  return JSON.stringify(value);
}

function createFileId(projectId: string, filePath: string): string {
  const digest = createHash('sha256').update(`${projectId}:${filePath}`).digest('hex');
  return `file_${digest.slice(0, 32)}`;
}
