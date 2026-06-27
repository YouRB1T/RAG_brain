import { randomUUID } from 'node:crypto';
import { makeProgressSnapshot } from '../progress.js';

export type JobType = 'quick-index' | 'deep-index' | 'report';
export type JobStatus = 'waiting' | 'queued' | 'running' | 'completed' | 'failed';

export type JobRecord = {
  id: string;
  type: JobType;
  status: JobStatus;
  payload: Record<string, unknown>;
  createdAt: Date;
};

export type CreateIndexingPlanInput = {
  projectId: string;
  snapshotPath: string;
};

export type JobQueryClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

type JobRow = {
  id: string;
  type: JobType;
  status: JobStatus;
  payload: Record<string, unknown>;
  created_at: Date;
};

export type JobRepositoryOptions = {
  createId?: () => string;
};

export class JobRepository {
  private readonly createId: () => string;

  public constructor(
    private readonly client: JobQueryClient,
    options: JobRepositoryOptions = {}
  ) {
    this.createId = options.createId ?? randomUUID;
  }

  public async createIndexingPlan(input: CreateIndexingPlanInput): Promise<JobRecord[]> {
    const idPart = this.createId();
    const jobInputs = [
      {
        id: `job_${idPart}_quick`,
        type: 'quick-index' as const,
        payload: {
          ...input,
          progress: makeProgressSnapshot({
            stage: 'quick-indexing',
            currentStep: 'queued',
            percent: 22
          })
        },
        status: 'queued' as const
      },
      {
        id: `job_${idPart}_deep`,
        type: 'deep-index' as const,
        payload: {
          ...input,
          progress: makeProgressSnapshot({
            stage: 'deep-indexing',
            currentStep: 'waiting-for-quick-index',
            percent: 45
          })
        },
        status: 'waiting' as const
      }
    ];

    await this.client.query('BEGIN');
    try {
      await this.client.query(
        `
UPDATE projects
SET status = $2, updated_at = now()
WHERE id = $1
`,
        [input.projectId, 'quick-indexing']
      );

      const jobs: JobRecord[] = [];
      for (const jobInput of jobInputs) {
        const result = await this.client.query<JobRow>(
          `
INSERT INTO jobs (id, project_id, type, status, payload)
VALUES ($1, $2, $3, $4, $5)
RETURNING id, type, status, payload, created_at
`,
          [jobInput.id, input.projectId, jobInput.type, jobInput.status, jobInput.payload]
        );
        jobs.push(mapJobRow(result.rows[0]));
      }

      await this.client.query('COMMIT');
      return jobs;
    } catch (error) {
      await this.client.query('ROLLBACK');
      throw error;
    }
  }
}

function mapJobRow(row: JobRow): JobRecord {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    payload: row.payload,
    createdAt: row.created_at
  };
}
