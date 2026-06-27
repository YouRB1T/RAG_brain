import { describe, expect, it } from 'vitest';
import { createReportServiceApp, type ReportQueuePublisher, type ReportStore } from './app.js';
import type { ReportRecord } from './report-repository.js';

class FakeReportStore implements ReportStore {
  public readonly createdProjectIds: string[] = [];

  public async createReport(projectId: string): Promise<ReportRecord> {
    this.createdProjectIds.push(projectId);
    return createReportRecord(projectId, 'queued');
  }

  public async getLatestReport(projectId: string): Promise<ReportRecord | null> {
    if (projectId === 'missing') {
      return null;
    }

    return {
      ...createReportRecord(projectId, 'completed'),
      artifacts: { overviewMd: '# Overview' },
      evidence: [{ chunkId: 'chunk_1' }]
    };
  }

  public async getReport(projectId: string, reportId: string): Promise<ReportRecord | null> {
    if (projectId !== 'project_123' || reportId !== 'report_1') {
      return null;
    }

    return {
      ...createReportRecord(projectId, 'completed'),
      id: reportId,
      documents: [
        {
          key: 'overview',
          title: 'Project overview',
          fileName: 'overview.pdf',
          mimeType: 'application/pdf',
          storagePath: 'reports/project_123/report_1/overview.pdf',
          sizeBytes: 20,
          status: 'completed'
        }
      ]
    };
  }
}

class FakeReportQueue implements ReportQueuePublisher {
  public readonly jobs: Array<{ projectId: string; reportId: string }> = [];

  public async publishReportJob(input: { projectId: string; reportId: string }): Promise<void> {
    this.jobs.push(input);
  }
}

describe('createReportServiceApp', () => {
  it('creates report jobs and returns latest reports', async () => {
    const store = new FakeReportStore();
    const queue = new FakeReportQueue();
    const app = createReportServiceApp({ store, queue });

    const created = await app.inject({
      method: 'POST',
      url: '/internal/v1/projects/project_123/report'
    });
    const latest = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/project_123/report'
    });

    expect(created.statusCode).toBe(202);
    expect(created.json()).toMatchObject({
      projectId: 'project_123',
      reportId: 'report_1',
      status: 'queued',
      progress: {
        source: 'backend',
        stage: 'queued',
        percent: 8
      }
    });
    expect(queue.jobs).toEqual([{ projectId: 'project_123', reportId: 'report_1' }]);
    expect(latest.statusCode).toBe(200);
    expect(latest.json()).toMatchObject({
      projectId: 'project_123',
      status: 'completed',
      artifacts: { overviewMd: '# Overview' },
      progress: {
        source: 'backend',
        stage: 'completed',
        percent: 100
      }
    });
  });

  it('returns 404 when no report exists yet', async () => {
    const app = createReportServiceApp({
      store: new FakeReportStore(),
      queue: new FakeReportQueue()
    });

    const response = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/missing/report'
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: 'not_found' });
  });

  it('streams a completed PDF document by report id and file name', async () => {
    const app = createReportServiceApp({
      store: new FakeReportStore(),
      queue: new FakeReportQueue(),
      documentStorage: {
        readDocument: async () => Buffer.from('%PDF-1.7 route-test')
      }
    });

    const response = await app.inject({
      method: 'GET',
      url: '/internal/v1/projects/project_123/reports/report_1/documents/overview.pdf'
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.body).toContain('%PDF-1.7');
  });
});

function createReportRecord(projectId: string, status: ReportRecord['status']): ReportRecord {
  return {
    id: 'report_1',
    projectId,
    status,
    artifacts: {},
    evidence: [],
    documents: [],
    progress: {
      source: 'backend',
      stage: status,
      currentStep: status,
      percent: status === 'completed' ? 100 : 8
    },
    errorMessage: null,
    createdAt: new Date('2026-05-31T00:00:00.000Z'),
    updatedAt: new Date('2026-05-31T00:00:00.000Z')
  };
}
