import { randomUUID } from 'node:crypto';
import {
  isProgressSnapshot,
  makeProgressSnapshot,
  type ProgressSnapshot
} from '../progress.js';

export type SourceType = 'git' | 'zip' | 'local_path';
export type ProjectStatus = 'importing' | 'quick-indexing' | 'deep-indexing' | 'ready' | 'failed' | 'partial';

export type ProjectRecord = {
  id: string;
  sourceType: SourceType;
  sourceRef: string;
  displayName: string | null;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectActivity = {
  kind: 'import' | 'indexing' | 'report' | 'idle' | 'error';
  status: string;
  label: string;
  progress?: ProgressSnapshot;
};

export type ProjectStatusSummary = {
  projectId: string;
  sourceType: SourceType;
  sourceRef: string;
  displayName: string | null;
  status: ProjectStatus;
  jobs: Record<string, number>;
  progress: ProgressSnapshot;
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectSummary = {
  projectId: string;
  sourceType: SourceType;
  sourceRef: string;
  displayName: string | null;
  status: ProjectStatus;
  activity: ProjectActivity;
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
  display_name: string | null;
  status: ProjectStatus;
  created_at: Date;
  updated_at: Date;
};

type ProjectListRow = ProjectRow & {
  report_status: string | null;
  report_progress: unknown;
};

type JobCountRow = {
  type: string;
  status: string;
  payload: Record<string, unknown>;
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
RETURNING id, source_type, source_ref, display_name, status, created_at, updated_at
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
SELECT id, source_type, source_ref, display_name, status, created_at, updated_at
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
SELECT type, status, payload, updated_at
FROM jobs
WHERE project_id = $1
ORDER BY created_at ASC
`,
      [projectId]
    );
    const jobs = summarizeJobStatuses(jobResult.rows);

    return {
      projectId: project.id,
      sourceType: project.source_type,
      sourceRef: project.source_ref,
      displayName: project.display_name,
      status: project.status,
      jobs,
      progress: buildProjectProgress(project.status, jobResult.rows),
      createdAt: project.created_at,
      updatedAt: project.updated_at
    };
  }

  public async listProjects(limit = 25): Promise<ProjectSummary[]> {
    const result = await this.client.query<ProjectListRow>(
      `
SELECT
  p.id,
  p.source_type,
  p.source_ref,
  p.display_name,
  p.status,
  p.created_at,
  p.updated_at,
  latest_report.status AS report_status,
  latest_report.progress AS report_progress
FROM projects p
LEFT JOIN LATERAL (
  SELECT status, progress
  FROM reports
  WHERE project_id = p.id
  ORDER BY created_at DESC
  LIMIT 1
) AS latest_report ON true
ORDER BY p.updated_at DESC, p.created_at DESC
LIMIT $1
`,
      [limit]
    );

    return result.rows.map(mapProjectSummaryRow);
  }

  public async renameProject(input: {
    projectId: string;
    displayName: string;
  }): Promise<ProjectSummary | null> {
    const displayName = normalizeDisplayName(input.displayName);
    const result = await this.client.query<ProjectRow>(
      `
UPDATE projects
SET display_name = $2, updated_at = now()
WHERE id = $1
RETURNING id, source_type, source_ref, display_name, status, created_at, updated_at
`,
      [input.projectId, displayName]
    );
    const row = result.rows[0];

    return row ? mapProjectSummaryRow(row) : null;
  }
}

function summarizeJobStatuses(rows: JobCountRow[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }

  return counts;
}

function buildProjectProgress(status: ProjectStatus, rows: JobCountRow[]): ProgressSnapshot {
  const activeRow =
    rows.find((row) => row.status === 'running' && getPayloadProgress(row)) ??
    rows.find((row) => row.status === 'queued' && getPayloadProgress(row)) ??
    rows.find((row) => row.status === 'waiting' && getPayloadProgress(row));
  const activeProgress = activeRow ? getPayloadProgress(activeRow) : null;
  if (activeProgress) {
    return activeProgress;
  }

  const defaults: Record<ProjectStatus, ProgressSnapshot> = {
    importing: makeProgressSnapshot({
      stage: 'importing',
      currentStep: 'import-request',
      percent: 10
    }),
    'quick-indexing': makeProgressSnapshot({
      stage: 'quick-indexing',
      currentStep: 'quick-index',
      percent: 35
    }),
    'deep-indexing': makeProgressSnapshot({
      stage: 'deep-indexing',
      currentStep: 'chunking-files',
      percent: 65
    }),
    ready: makeProgressSnapshot({
      stage: 'completed',
      currentStep: 'ready',
      percent: 100
    }),
    partial: makeProgressSnapshot({
      stage: 'partial',
      currentStep: 'partial',
      percent: 100
    }),
    failed: makeProgressSnapshot({
      stage: 'failed',
      currentStep: 'failed',
      percent: 100
    })
  };

  return defaults[status];
}

function getPayloadProgress(row: JobCountRow): ProgressSnapshot | null {
  const progress = row.payload?.progress;
  return isProgressSnapshot(progress) ? progress : null;
}

function mapProjectRow(row: ProjectRow): ProjectRecord {
  return {
    id: row.id,
    sourceType: row.source_type,
    sourceRef: row.source_ref,
    displayName: row.display_name,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapProjectSummaryRow(row: ProjectRow | ProjectListRow): ProjectSummary {
  return {
    projectId: row.id,
    sourceType: row.source_type,
    sourceRef: row.source_ref,
    displayName: row.display_name,
    status: row.status,
    activity: buildProjectActivity(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function buildProjectActivity(row: ProjectRow | ProjectListRow): ProjectActivity {
  if (row.status === 'importing') {
    return {
      kind: 'import',
      status: row.status,
      label: 'импортируется'
    };
  }

  if (row.status === 'quick-indexing') {
    return {
      kind: 'indexing',
      status: row.status,
      label: 'быстрый индекс'
    };
  }

  if (row.status === 'deep-indexing') {
    return {
      kind: 'indexing',
      status: row.status,
      label: 'глубокий индекс'
    };
  }

  if (row.status === 'partial') {
    return {
      kind: 'indexing',
      status: row.status,
      label: 'частично готово'
    };
  }

  if (row.status === 'failed') {
    return {
      kind: 'error',
      status: row.status,
      label: 'ошибка'
    };
  }

  const reportStatus = 'report_status' in row ? row.report_status : null;
  if (reportStatus === 'queued' || reportStatus === 'running') {
    const reportProgress = 'report_progress' in row && isProgressSnapshot(row.report_progress)
      ? row.report_progress
      : undefined;
    return {
      kind: 'report',
      status: reportStatus,
      label: 'формируется отчет',
      ...(reportProgress ? { progress: reportProgress } : {})
    };
  }

  return {
    kind: 'idle',
    status: row.status,
    label: row.status === 'ready' ? 'готово' : statusLabel(row.status)
  };
}

function normalizeDisplayName(displayName: string): string | null {
  const trimmed = displayName.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function statusLabel(status: ProjectStatus): string {
  const labels: Record<ProjectStatus, string> = {
    importing: 'импортируется',
    'quick-indexing': 'быстрый индекс',
    'deep-indexing': 'глубокий индекс',
    ready: 'готово',
    failed: 'ошибка',
    partial: 'частично готово'
  };

  return labels[status];
}
