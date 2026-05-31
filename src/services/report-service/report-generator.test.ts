import { describe, expect, it } from 'vitest';
import { EvidenceReportGenerator, type ReportRetrievalClient } from './report-generator.js';

class FakeRetrievalClient implements ReportRetrievalClient {
  public readonly queries: string[] = [];

  public async queryProject(input: { query: string }) {
    this.queries.push(input.query);
    return {
      projectId: 'project_123',
      mode: 'hybrid' as const,
      results: [
        {
          chunkId: `chunk_${this.queries.length}`,
          fileId: 'file_1',
          filePath: 'src/index.ts',
          language: 'typescript',
          startLine: 1,
          endLine: 4,
          text: `Evidence for ${input.query}`,
          score: 1.5,
          source: 'hybrid' as const
        }
      ]
    };
  }
}

describe('EvidenceReportGenerator', () => {
  it('builds markdown artifacts and evidence from retrieval results', async () => {
    const retrievalClient = new FakeRetrievalClient();
    const generator = new EvidenceReportGenerator(retrievalClient);

    const report = await generator.generate({ projectId: 'project_123' });

    expect(retrievalClient.queries).toEqual([
      'project overview architecture',
      'application entrypoints startup routes',
      'important files configuration data flow'
    ]);
    expect(report.overviewMd).toContain('Project Overview');
    expect(report.architectureMd).toContain('Architecture');
    expect(report.entrypointsMd).toContain('Entrypoints');
    expect(report.importantFilesMd).toContain('Important Files');
    expect(report.evidence).toHaveLength(3);
    expect(report.evidence[0]).toMatchObject({
      chunkId: 'chunk_1',
      filePath: 'src/index.ts',
      startLine: 1,
      endLine: 4
    });
  });
});
