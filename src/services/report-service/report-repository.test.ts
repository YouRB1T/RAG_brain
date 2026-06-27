import { describe, expect, it } from 'vitest';
import { ReportRepository, type ReportQueryClient } from './report-repository.js';

function parseJsonbParam(value: unknown, fallback: unknown): unknown {
  if (typeof value !== 'string') {
    return value ?? fallback;
  }

  return JSON.parse(value);
}

class FakeReportClient implements ReportQueryClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];

  public constructor(private readonly latestDocuments: unknown = []) {}

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });

    if (text.includes('RETURNING id, project_id, status')) {
      return {
        rows: [
          {
            id: params?.[0],
            project_id: params?.[1],
            status: params?.[2] ?? 'queued',
            artifacts: params?.[3] ?? {},
            evidence: params?.[4] ?? [],
            progress: params?.[5] ?? {
              source: 'backend',
              stage: 'queued',
              currentStep: 'queued',
              percent: 8
            },
            documents: parseJsonbParam(params?.[6], []),
            error_message: null,
            created_at: new Date('2026-05-31T00:00:00.000Z'),
            updated_at: new Date('2026-05-31T00:00:00.000Z')
          }
        ] as T[]
      };
    }

    if (text.includes('SELECT id, project_id, status')) {
      return {
        rows: [
          {
            id: 'report_1',
            project_id: params?.[0],
            status: 'completed',
            artifacts: { overviewMd: '# Overview' },
            evidence: [{ chunkId: 'chunk_1' }],
            progress: {
              source: 'backend',
              stage: 'completed',
              currentStep: 'completed',
              percent: 100
            },
            documents: this.latestDocuments,
            error_message: null,
            created_at: new Date('2026-05-31T00:00:00.000Z'),
            updated_at: new Date('2026-05-31T00:00:00.000Z')
          }
        ] as T[]
      };
    }

    return { rows: [] };
  }
}

describe('ReportRepository', () => {
  it('creates queued reports, stores completed artifacts, and reads the latest report', async () => {
    const client = new FakeReportClient();
    const repository = new ReportRepository(client, { createId: () => 'fixed-id' });

    const created = await repository.createReport('project_123');
    await repository.markRunning('report_fixed-id');
    const completed = await repository.saveCompleted({
      projectId: 'project_123',
      reportId: 'report_fixed-id',
      artifacts: { overviewMd: '# Overview' },
      evidence: [{ chunkId: 'chunk_1' }]
    });
    const latest = await repository.getLatestReport('project_123');

    expect(created).toMatchObject({
      id: 'report_fixed-id',
      projectId: 'project_123',
      status: 'queued'
    });
    expect(completed).toMatchObject({ status: 'completed' });
    expect(latest).toMatchObject({
      id: 'report_1',
      status: 'completed',
      artifacts: { overviewMd: '# Overview' },
      progress: {
        source: 'backend',
        stage: 'completed',
        percent: 100
      }
    });
    expect(client.queries.some((query) => query.text.includes("status = 'running'"))).toBe(true);
  });

  it('initializes and stores seven report document metadata records', async () => {
    const client = new FakeReportClient();
    const repository = new ReportRepository(client, { createId: () => 'fixed-id' });

    const created = await repository.createReport('project_123');
    const completed = await repository.saveCompleted({
      projectId: 'project_123',
      reportId: 'report_fixed-id',
      artifacts: {},
      evidence: [{ chunkId: 'chunk_1' }],
      documents: [
        {
          key: 'overview',
          title: 'Project overview',
          fileName: 'overview.pdf',
          mimeType: 'application/pdf',
          storagePath: 'reports/project_123/report_fixed-id/overview.pdf',
          sizeBytes: 128,
          status: 'completed'
        }
      ]
    });

    expect(created.documents.map((document) => document.fileName)).toEqual([
      'overview.pdf',
      'functional-flow.pdf',
      'architecture.pdf',
      'data-models.pdf',
      'api-integrations.pdf',
      'deployment-operations.pdf',
      'risks-unknowns.pdf'
    ]);
    expect(completed.documents).toEqual([
      expect.objectContaining({
        key: 'overview',
        fileName: 'overview.pdf',
        status: 'completed'
      })
    ]);
  });

  it('falls back to pending document metadata for migrated reports with empty documents', async () => {
    const repository = new ReportRepository(new FakeReportClient([]), { createId: () => 'fixed-id' });

    const latest = await repository.getLatestReport('project_123');

    expect(latest?.documents.map((document) => document.fileName)).toEqual([
      'overview.pdf',
      'functional-flow.pdf',
      'architecture.pdf',
      'data-models.pdf',
      'api-integrations.pdf',
      'deployment-operations.pdf',
      'risks-unknowns.pdf'
    ]);
    expect(latest?.documents.every((document) => document.status === 'pending')).toBe(true);
  });

  it('falls back to pending document metadata for malformed stored documents', async () => {
    const repository = new ReportRepository(
      new FakeReportClient([
        {
          key: 'overview',
          fileName: 'overview.pdf'
        }
      ]),
      { createId: () => 'fixed-id' }
    );

    const latest = await repository.getLatestReport('project_123');

    expect(latest?.documents).toHaveLength(7);
    expect(latest?.documents[0]).toMatchObject({
      key: 'overview',
      fileName: 'overview.pdf',
      status: 'pending',
      storagePath: null
    });
  });

  it('serializes report artifacts, evidence, and progress as jsonb parameters', async () => {
    const client = new FakeReportClient();
    const repository = new ReportRepository(client, { createId: () => 'fixed-id' });

    await repository.createReport('project_123');
    await repository.saveCompleted({
      projectId: 'project_123',
      reportId: 'report_fixed-id',
      artifacts: { overviewMd: '# Overview' },
      evidence: [{ chunkId: 'chunk_1' }]
    });

    const insertQuery = client.queries.find((query) => query.text.includes('INSERT INTO reports'));
    const updateQuery = client.queries.find((query) => query.text.includes('UPDATE reports') && query.text.includes('artifacts'));

    expect(insertQuery?.text).toContain('$4::jsonb');
    expect(insertQuery?.text).toContain('$5::jsonb');
    expect(insertQuery?.text).toContain('$6::jsonb');
    expect(insertQuery?.text).toContain('$7::jsonb');
    expect(insertQuery?.params?.[3]).toBe('{}');
    expect(insertQuery?.params?.[4]).toBe('[]');
    expect(JSON.parse(insertQuery?.params?.[5] as string)).toMatchObject({
      source: 'backend',
      stage: 'queued',
      percent: 8
    });
    expect(JSON.parse(insertQuery?.params?.[6] as string)).toHaveLength(7);
    expect(updateQuery?.text).toContain('$4::jsonb');
    expect(updateQuery?.text).toContain('$5::jsonb');
    expect(updateQuery?.text).toContain('$6::jsonb');
    expect(updateQuery?.text).toContain('$7::jsonb');
    expect(updateQuery?.params?.[3]).toBe(JSON.stringify({ overviewMd: '# Overview' }));
    expect(updateQuery?.params?.[4]).toBe(JSON.stringify([{ chunkId: 'chunk_1' }]));
    expect(JSON.parse(updateQuery?.params?.[5] as string)).toMatchObject({
      source: 'backend',
      stage: 'completed',
      percent: 100
    });
    expect(JSON.parse(updateQuery?.params?.[6] as string)).toHaveLength(7);
  });

  it('updates report progress while a report is being generated', async () => {
    const client = new FakeReportClient();
    const repository = new ReportRepository(client, { createId: () => 'fixed-id' });

    await repository.updateProgress({
      reportId: 'report_fixed-id',
      progress: {
        source: 'backend',
        stage: 'collecting-evidence',
        currentStep: 'entrypoints',
        percent: 58,
        completedItems: 2,
        totalItems: 5
      }
    });

    const progressQuery = client.queries.find((query) => query.text.includes('progress = $2::jsonb'));
    expect(progressQuery?.params?.[0]).toBe('report_fixed-id');
    expect(JSON.parse(progressQuery?.params?.[1] as string)).toMatchObject({
      source: 'backend',
      stage: 'collecting-evidence',
      currentStep: 'entrypoints',
      percent: 58,
      completedItems: 2,
      totalItems: 5
    });
  });

  it('updates report documents while a report is being generated', async () => {
    const client = new FakeReportClient();
    const repository = new ReportRepository(client, { createId: () => 'fixed-id' });

    await repository.updateDocuments({
      reportId: 'report_fixed-id',
      documents: [
        {
          key: 'overview',
          title: 'Project overview',
          fileName: 'overview.pdf',
          mimeType: 'application/pdf',
          storagePath: 'reports/project_123/report_fixed-id/overview.pdf',
          sizeBytes: 128,
          status: 'completed'
        }
      ]
    });

    const documentsQuery = client.queries.find((query) => query.text.includes('documents = $2::jsonb'));
    expect(documentsQuery?.text).not.toContain("status = 'completed'");
    expect(documentsQuery?.params?.[0]).toBe('report_fixed-id');
    expect(JSON.parse(documentsQuery?.params?.[1] as string)).toEqual([
      expect.objectContaining({
        key: 'overview',
        fileName: 'overview.pdf',
        status: 'completed'
      })
    ]);
  });
});
