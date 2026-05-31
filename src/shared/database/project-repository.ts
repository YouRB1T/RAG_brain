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
