import { describe, expect, it } from 'vitest';
import { createReportWorkerProcessor, type ReportGenerator, type ReportWorkerStore } from './report-worker.js';

class FakeStore implements ReportWorkerStore {
  public readonly events: string[] = [];

  public async markRunning(reportId: string): Promise<void> {
    this.events.push(`running:${reportId}`);
  }

  public async saveCompleted(input: { reportId: string }): Promise<unknown> {
    this.events.push(`completed:${input.reportId}`);
    return {};
  }

  public async markFailed(input: { reportId: string; errorMessage: string }): Promise<void> {
    this.events.push(`failed:${input.reportId}:${input.errorMessage}`);
  }
}

class FakeGenerator implements ReportGenerator {
  public async generate() {
    return {
      overviewMd: '# Overview',
      architectureMd: '# Architecture',
      entrypointsMd: '# Entrypoints',
      importantFilesMd: '# Important Files',
      unknownsMd: '# Unknowns',
      evidence: [{ chunkId: 'chunk_1' }]
    };
  }
}

describe('createReportWorkerProcessor', () => {
  it('generates report artifacts for valid report jobs', async () => {
    const store = new FakeStore();
    const processor = createReportWorkerProcessor(store, new FakeGenerator());

    await processor({
      name: 'report',
      data: { projectId: 'project_123', reportId: 'report_1' }
    });

    expect(store.events).toEqual(['running:report_1', 'completed:report_1']);
  });

  it('rejects invalid report jobs', async () => {
    const processor = createReportWorkerProcessor(new FakeStore(), new FakeGenerator());

    await expect(processor({ name: 'report', data: { projectId: '', reportId: '' } })).rejects.toThrow(
      'report job payload is invalid'
    );
  });
});
