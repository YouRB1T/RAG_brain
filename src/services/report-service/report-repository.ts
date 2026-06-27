import { randomUUID } from 'node:crypto';
import {
  isProgressSnapshot,
  makeProgressSnapshot,
  type ProgressSnapshot
} from '../../shared/progress.js';
import {
  createPendingReportDocuments,
  normalizeReportDocuments,
  type ReportDocumentMetadata
} from './report-documents.js';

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
  progress: ProgressSnapshot;
  documents: ReportDocumentMetadata[];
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
  progress: ProgressSnapshot;
  documents: ReportDocumentMetadata[];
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
INSERT INTO reports (id, project_id, status, artifacts, evidence, progress, documents)
VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb)
RETURNING id, project_id, status, artifacts, evidence, progress, documents, error_message, created_at, updated_at
`,
      [
        reportId,
        projectId,
        'queued',
        stringifyJsonb({}),
        stringifyJsonb([]),
        stringifyJsonb(reportProgress('queued')),
        stringifyJsonb(createPendingReportDocuments())
      ]
    );

    return mapReportRow(result.rows[0]);
  }

  public async markRunning(reportId: string): Promise<void> {
    await this.client.query(
      `
UPDATE reports
SET status = 'running', progress = $2::jsonb, updated_at = now()
WHERE id = $1
`,
      [reportId, stringifyJsonb(reportProgress('running'))]
    );
  }

  public async updateProgress(input: { reportId: string; progress: ProgressSnapshot }): Promise<void> {
    await this.client.query(
      `
UPDATE reports
SET progress = $2::jsonb, updated_at = now()
WHERE id = $1
`,
      [input.reportId, stringifyJsonb(input.progress)]
    );
  }

  public async updateDocuments(input: {
    reportId: string;
    documents: ReportDocumentMetadata[];
  }): Promise<void> {
    await this.client.query(
      `
UPDATE reports
SET documents = $2::jsonb, updated_at = now()
WHERE id = $1
`,
      [input.reportId, stringifyJsonb(input.documents)]
    );
  }

  public async saveCompleted(input: {
    projectId: string;
    reportId: string;
    artifacts: ReportArtifacts;
    evidence: ReportEvidenceItem[];
    documents?: ReportDocumentMetadata[];
  }): Promise<ReportRecord> {
    const result = await this.client.query<ReportRow>(
      `
UPDATE reports
SET status = $3, artifacts = $4::jsonb, evidence = $5::jsonb, progress = $6::jsonb, documents = $7::jsonb, error_message = NULL, updated_at = now()
WHERE id = $1 AND project_id = $2
RETURNING id, project_id, status, artifacts, evidence, progress, documents, error_message, created_at, updated_at
`,
      [
        input.reportId,
        input.projectId,
        'completed',
        stringifyJsonb(input.artifacts),
        stringifyJsonb(input.evidence),
        stringifyJsonb(reportProgress('completed')),
        stringifyJsonb(input.documents ?? createPendingReportDocuments())
      ]
    );

    return mapReportRow(result.rows[0]);
  }

  public async markFailed(input: { reportId: string; errorMessage: string }): Promise<void> {
    await this.client.query(
      `
UPDATE reports
SET status = 'failed', error_message = $2, progress = $3::jsonb, updated_at = now()
WHERE id = $1
`,
      [input.reportId, input.errorMessage, stringifyJsonb(reportProgress('failed'))]
    );
  }

  public async getLatestReport(projectId: string): Promise<ReportRecord | null> {
    const result = await this.client.query<ReportRow>(
      `
SELECT id, project_id, status, artifacts, evidence, progress, documents, error_message, created_at, updated_at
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

  public async getReport(projectId: string, reportId: string): Promise<ReportRecord | null> {
    const result = await this.client.query<ReportRow>(
      `
SELECT id, project_id, status, artifacts, evidence, progress, documents, error_message, created_at, updated_at
FROM reports
WHERE project_id = $1 AND id = $2
LIMIT 1
`,
      [projectId, reportId]
    );

    const row = result.rows[0];
    return row ? mapReportRow(row) : null;
  }
}

function stringifyJsonb(value: unknown): string {
  return JSON.stringify(value);
}

function reportProgress(status: ReportStatus): ProgressSnapshot {
  const progressByStatus: Record<ReportStatus, ProgressSnapshot> = {
    queued: makeProgressSnapshot({
      stage: 'queued',
      currentStep: 'queued',
      percent: 8
    }),
    running: makeProgressSnapshot({
      stage: 'running',
      currentStep: 'starting',
      percent: 15
    }),
    completed: makeProgressSnapshot({
      stage: 'completed',
      currentStep: 'completed',
      percent: 100
    }),
    failed: makeProgressSnapshot({
      stage: 'failed',
      currentStep: 'failed',
      percent: 100
    })
  };

  return progressByStatus[status];
}

function mapReportRow(row: ReportRow): ReportRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    status: row.status,
    artifacts: row.artifacts ?? {},
    evidence: row.evidence ?? [],
    progress: isProgressSnapshot(row.progress) ? row.progress : reportProgress(row.status),
    documents: normalizeReportDocuments(row.documents),
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
