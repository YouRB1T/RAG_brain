import { describe, expect, it } from 'vitest';
import { EvidenceReportGenerator, type ReportRetrievalClient } from './report-generator.js';
import type { DocumentContent } from './document-content-builder.js';
import type { PlantUmlRenderInput } from './plantuml-renderer.js';

class FakeRetrievalClient implements ReportRetrievalClient {
  public readonly queries: Array<{ query: string; persistHistory?: boolean }> = [];

  public async queryProject(input: { query: string; persistHistory?: boolean }) {
    this.queries.push({ query: input.query, persistHistory: input.persistHistory });
    const language = input.query.includes('struct') ? 'go' : 'typescript';
    const filePath = input.query.includes('README')
      ? 'README.md'
      : language === 'go'
        ? 'internal/model/user.go'
        : 'src/index.ts';

    return {
      projectId: 'project_123',
      mode: 'hybrid' as const,
      answer: {
        provider: 'glm-coding' as const,
        status: 'generated' as const,
        model: 'glm-test',
        text: `Русское описание для запроса: ${input.query}`,
        citations: []
      },
      results: [
        {
          chunkId: `chunk_${this.queries.length}`,
          fileId: 'file_1',
          filePath,
          language,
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

class FakeStorage {
  public readonly writes: Array<{ fileName: string; content: Buffer }> = [];

  public async writeDocument(input: {
    projectId: string;
    reportId: string;
    fileName: string;
    content: Buffer;
  }) {
    this.writes.push({ fileName: input.fileName, content: input.content });
    return {
      storagePath: `reports/${input.projectId}/${input.reportId}/${input.fileName}`,
      absolutePath: `C:/tmp/${input.fileName}`,
      sizeBytes: input.content.length
    };
  }
}

class FakePdfRenderer {
  public readonly contents: DocumentContent[] = [];

  public async render(content: DocumentContent): Promise<Buffer> {
    this.contents.push(content);
    return Buffer.from(`%PDF-1.7 ${content.key}`);
  }
}

class FakePlantUmlRenderer {
  public readonly inputs: PlantUmlRenderInput[] = [];

  public async render(input: PlantUmlRenderInput) {
    this.inputs.push(input);
    return {
      ok: true as const,
      svg: `<svg><text>${input.title}</text></svg>`
    };
  }
}

describe('EvidenceReportGenerator', () => {
  it('generates seven PDF documents from language-neutral retrieval evidence', async () => {
    const retrievalClient = new FakeRetrievalClient();
    const storage = new FakeStorage();
    const pdfRenderer = new FakePdfRenderer();
    const plantUmlRenderer = new FakePlantUmlRenderer();
    const generator = new EvidenceReportGenerator(retrievalClient, storage, pdfRenderer, plantUmlRenderer);
    const progress: Array<{ stage: string; currentStep: string; percent: number }> = [];
    const documentSnapshots: number[] = [];

    const report = await generator.generate({
      projectId: 'project_123',
      reportId: 'report_456',
      onProgress: async (snapshot) => {
        progress.push({
          stage: snapshot.stage,
          currentStep: snapshot.currentStep,
          percent: snapshot.percent
        });
      },
      onDocument: async (documents) => {
        documentSnapshots.push(documents.length);
      }
    });

    expect(report.documents.map((document) => document.fileName)).toEqual([
      'overview.pdf',
      'functional-flow.pdf',
      'architecture.pdf',
      'data-models.pdf',
      'api-integrations.pdf',
      'deployment-operations.pdf',
      'risks-unknowns.pdf'
    ]);
    expect(report.documents.every((document) => document.status === 'completed')).toBe(true);
    expect(report.evidence.length).toBeGreaterThanOrEqual(7);
    expect(report.evidence.some((item) => item.filePath === 'internal/model/user.go')).toBe(true);
    expect(storage.writes).toHaveLength(7);
    expect(pdfRenderer.contents).toHaveLength(7);
    expect(plantUmlRenderer.inputs.map((input) => input.title)).toEqual([
      'Functional flow',
      'Architecture',
      'Deployment and operations'
    ]);
    expect(report.artifacts.overviewMd).toContain('Project documents');
    expect(retrievalClient.queries.every((query) => query.persistHistory === false)).toBe(true);
    expect(pdfRenderer.contents[0]?.title).toBe('Обзор проекта');
    expect(pdfRenderer.contents[0]?.sections[0]?.heading).toBe('Краткое описание проекта');
    expect(pdfRenderer.contents[0]?.sections[0]?.body.join('\n')).toContain('Русское описание');
    expect(progress.map((snapshot) => snapshot.percent)).toEqual(
      [...progress].map((snapshot) => snapshot.percent).sort((left, right) => left - right)
    );
    expect(documentSnapshots).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(progress.at(-1)).toMatchObject({
      stage: 'writing-documents',
      currentStep: 'risks-unknowns',
      percent: 95
    });
  });
});
