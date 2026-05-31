import { randomUUID } from 'node:crypto';

export type ReportStatus = 'queued' | 'running' | 'completed' | 'failed';

export type ReportArtifacts = {
  overviewMd?: string;
  architectureMd?: string;
  entrypointsMd?: string;
  importantFilesMd?: string;
  unknownsMd?: string;
};

export type ReportEvidenceItem = Record<string, unknown>;

export type ReportRecord = {
  id: string;
  projectId: string;
  status: ReportStatus;
  artifacts: ReportArtifacts;
  evidence: ReportEvidenceItem[];
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ReportQueryClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

export type ReportRepositoryOptions = {
  createId?: () => string;
};

type ReportRow = {
  id: string;
  project_id: string;
  status: ReportStatus;
  artifacts: ReportArtifacts;
  evidence: ReportEvidenceItem[];
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
};

export class ReportRepository {
  private readonly createId: () => string;

  public constructor(
    private readonly client: ReportQueryClient,
    options: ReportRepositoryOptions = {}
  ) {
    this.createId = options.createId ?? randomUUID;
  }

  public async createReport(projectId: string): Promise<ReportRecord> {
    const reportId = `report_${this.createId()}`;
    const result = await this.client.query<ReportRow>(
      `
INSERT INTO reports (id, project_id, status, artifacts, evidence)
VALUES ($1, $2, $3, $4, $5)
RETURNING id, project_id, status, artifacts, evidence, error_message, created_at, updated_at
`,
      [reportId, projectId, 'queued', {}, []]
    );

    return mapReportRow(result.rows[0]);
  }

  public async markRunning(reportId: string): Promise<void> {
    await this.client.query(
      `
UPDATE reports
SET status = 'running', updated_at = now()
WHERE id = $1
`,
      [reportId]
    );
  }

  public async saveCompleted(input: {
    projectId: string;
    reportId: string;
    artifacts: ReportArtifacts;
    evidence: ReportEvidenceItem[];
  }): Promise<ReportRecord> {
    const result = await this.client.query<ReportRow>(
      `
UPDATE reports
SET status = $3, artifacts = $4, evidence = $5, error_message = NULL, updated_at = now()
WHERE id = $1 AND project_id = $2
RETURNING id, project_id, status, artifacts, evidence, error_message, created_at, updated_at
`,
      [input.reportId, input.projectId, 'completed', input.artifacts, input.evidence]
    );

    return mapReportRow(result.rows[0]);
  }

  public async markFailed(input: { reportId: string; errorMessage: string }): Promise<void> {
    await this.client.query(
      `
UPDATE reports
SET status = 'failed', error_message = $2, updated_at = now()
WHERE id = $1
`,
      [input.reportId, input.errorMessage]
    );
  }

  public async getLatestReport(projectId: string): Promise<ReportRecord | null> {
    const result = await this.client.query<ReportRow>(
      `
SELECT id, project_id, status, artifacts, evidence, error_message, created_at, updated_at
FROM reports
WHERE project_id = $1
ORDER BY created_at DESC
LIMIT 1
`,
      [projectId]
    );

    const row = result.rows[0];
    return row ? mapReportRow(row) : null;
  }
}

function mapReportRow(row: ReportRow): ReportRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    status: row.status,
    artifacts: row.artifacts ?? {},
    evidence: row.evidence ?? [],
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
