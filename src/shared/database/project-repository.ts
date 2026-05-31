import { randomUUID } from 'node:crypto';

export type SourceType = 'git' | 'zip' | 'local_path';
export type ProjectStatus = 'importing' | 'quick-indexing' | 'deep-indexing' | 'ready' | 'failed' | 'partial';

export type ProjectRecord = {
  id: string;
  sourceType: SourceType;
  sourceRef: string;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectStatusSummary = {
  projectId: string;
  sourceType: SourceType;
  sourceRef: string;
  status: ProjectStatus;
  jobs: Record<string, number>;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateProjectInput = {
  sourceType: SourceType;
  sourceRef: string;
};

export type QueryClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

type ProjectRow = {
  id: string;
  source_type: SourceType;
  source_ref: string;
  status: ProjectStatus;
  created_at: Date;
  updated_at: Date;
};

type JobCountRow = {
  status: string;
  count: string;
};

export type ProjectRepositoryOptions = {
  createId?: () => string;
};

export class ProjectRepository {
  private readonly createId: () => string;

  public constructor(
    private readonly client: QueryClient,
    options: ProjectRepositoryOptions = {}
  ) {
    this.createId = options.createId ?? randomUUID;
  }

  public async createProject(input: CreateProjectInput): Promise<ProjectRecord> {
    const idPart = this.createId();
    const projectId = `project_${idPart}`;
    const importId = `import_${idPart}`;
    const status: ProjectStatus = 'importing';

    await this.client.query('BEGIN');
    try {
      const result = await this.client.query<ProjectRow>(
        `
INSERT INTO projects (id, source_type, source_ref, status)
VALUES ($1, $2, $3, $4)
RETURNING id, source_type, source_ref, status, created_at, updated_at
`,
        [projectId, input.sourceType, input.sourceRef, status]
      );

      await this.client.query(
        `
INSERT INTO imports (id, project_id, source_type, source_ref, status)
VALUES ($1, $2, $3, $4, $5)
`,
        [importId, projectId, input.sourceType, input.sourceRef, status]
      );

      await this.client.query('COMMIT');
      return mapProjectRow(result.rows[0]);
    } catch (error) {
      await this.client.query('ROLLBACK');
      throw error;
    }
  }

  public async getProjectStatus(projectId: string): Promise<ProjectStatusSummary | null> {
    const projectResult = await this.client.query<ProjectRow>(
      `
SELECT id, source_type, source_ref, status, created_at, updated_at
FROM projects
WHERE id = $1
`,
      [projectId]
    );

    const project = projectResult.rows[0];
    if (!project) {
      return null;
    }

    const jobResult = await this.client.query<JobCountRow>(
      `
SELECT status, count(*)::text AS count
FROM jobs
WHERE project_id = $1
GROUP BY status
`,
      [projectId]
    );

    return {
      projectId: project.id,
      sourceType: project.source_type,
      sourceRef: project.source_ref,
      status: project.status,
      jobs: Object.fromEntries(jobResult.rows.map((row) => [row.status, Number(row.count)])),
      createdAt: project.created_at,
      updatedAt: project.updated_at
    };
  }
}

function mapProjectRow(row: ProjectRow): ProjectRecord {
  return {
    id: row.id,
    sourceType: row.source_type,
    sourceRef: row.source_ref,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
