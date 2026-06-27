import { describe, expect, it } from 'vitest';
import { createReportWorkerProcessor, type ReportGenerator, type ReportWorkerStore } from './report-worker.js';

class FakeStore implements ReportWorkerStore {
  public readonly events: string[] = [];

  public async markRunning(reportId: string): Promise<void> {
    this.events.push(`running:${reportId}`);
  }

  public async updateProgress(input: { reportId: string; progress: { stage: string; percent: number } }): Promise<void> {
    this.events.push(`progress:${input.reportId}:${input.progress.stage}:${input.progress.percent}`);
  }

  public async updateDocuments(input: { reportId: string; documents: unknown[] }): Promise<void> {
    this.events.push(`documents:${input.reportId}:${input.documents.length}`);
  }

  public async saveCompleted(input: { reportId: string; documents: unknown[] }): Promise<unknown> {
    this.events.push(`completed:${input.reportId}:${input.documents.length}`);
    return {};
  }

  public async markFailed(input: { reportId: string; errorMessage: string }): Promise<void> {
    this.events.push(`failed:${input.reportId}:${input.errorMessage}`);
  }
}

class FakeGenerator implements ReportGenerator {
  public readonly inputs: Array<{ projectId: string; reportId: string }> = [];

  public async generate(input: {
    projectId: string;
    reportId: string;
    onProgress?: (progress: { stage: string; percent: number }) => Promise<void>;
    onDocument?: (documents: unknown[]) => Promise<void>;
  }) {
    this.inputs.push({ projectId: input.projectId, reportId: input.reportId });
    await input.onProgress?.({ stage: 'collecting-evidence', percent: 35 });
    await input.onDocument?.([
      {
        key: 'overview',
        title: 'Project overview',
        fileName: 'overview.pdf',
        mimeType: 'application/pdf',
        storagePath: 'reports/project_123/report_1/overview.pdf',
        sizeBytes: 128,
        status: 'completed'
      }
    ]);
    await input.onProgress?.({ stage: 'building-sections', percent: 75 });
    return {
      artifacts: {
        overviewMd: '# Overview',
        architectureMd: '# Architecture',
        entrypointsMd: '# Entrypoints',
        importantFilesMd: '# Important Files',
        unknownsMd: '# Unknowns'
      },
      documents: [
        {
          key: 'overview',
          title: 'Project overview',
          fileName: 'overview.pdf',
          mimeType: 'application/pdf',
          storagePath: 'reports/project_123/report_1/overview.pdf',
          sizeBytes: 128,
          status: 'completed'
        }
      ],
      evidence: [{ chunkId: 'chunk_1' }]
    };
  }
}

describe('createReportWorkerProcessor', () => {
  it('generates report artifacts for valid report jobs', async () => {
    const store = new FakeStore();
    const generator = new FakeGenerator();
    const processor = createReportWorkerProcessor(store, generator);

    await processor({
      name: 'report',
      data: { projectId: 'project_123', reportId: 'report_1' }
    });

    expect(store.events).toEqual([
      'running:report_1',
      'progress:report_1:collecting-evidence:35',
      'documents:report_1:1',
      'progress:report_1:building-sections:75',
      'completed:report_1:1'
    ]);
    expect(generator.inputs).toEqual([{ projectId: 'project_123', reportId: 'report_1' }]);
  });

  it('rejects invalid report jobs', async () => {
    const processor = createReportWorkerProcessor(new FakeStore(), new FakeGenerator());

    await expect(processor({ name: 'report', data: { projectId: '', reportId: '' } })).rejects.toThrow(
      'report job payload is invalid'
    );
  });
});
