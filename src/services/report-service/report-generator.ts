import { makeProgressSnapshot, type ProgressSnapshot } from '../../shared/progress.js';
import type { ProjectQueryResult } from '../api-gateway/retrieval-client.js';
import { buildDocumentContent, documentRetrievalPlans, type DocumentContent } from './document-content-builder.js';
import { buildEvidenceSnippet, type EvidenceSnippet } from './evidence-snippets.js';
import type { PlantUmlRenderer } from './plantuml-renderer.js';
import {
  reportDocumentDefinitions,
  type ReportDocumentKey,
  type ReportDocumentMetadata
} from './report-documents.js';
import type { ReportArtifacts, ReportEvidenceItem } from './report-repository.js';

export type ReportRetrievalClient = {
  queryProject(input: {
    projectId: string;
    query: string;
    limit?: number;
    persistHistory?: boolean;
  }): Promise<ProjectQueryResult>;
};

export type ReportDocumentStorageWriter = {
  writeDocument(input: {
    projectId: string;
    reportId: string;
    fileName: string;
    content: Buffer;
  }): Promise<{
    storagePath: string;
    sizeBytes: number;
  }>;
};

export type ReportPdfRenderer = {
  render(content: DocumentContent): Promise<Buffer>;
};

export type GeneratedReport = {
  artifacts: ReportArtifacts;
  documents: ReportDocumentMetadata[];
  evidence: ReportEvidenceItem[];
};

type CollectedReportEvidence = {
  snippets: EvidenceSnippet[];
  answerTexts: string[];
};

export class EvidenceReportGenerator {
  public constructor(
    private readonly retrievalClient: ReportRetrievalClient,
    private readonly storage: ReportDocumentStorageWriter,
    private readonly pdfRenderer: ReportPdfRenderer,
    private readonly plantUmlRenderer: PlantUmlRenderer
  ) {}

  public async generate(input: {
    projectId: string;
    reportId: string;
    onProgress?: (progress: ProgressSnapshot) => Promise<void>;
    onDocument?: (documents: ReportDocumentMetadata[]) => Promise<void>;
  }): Promise<GeneratedReport> {
    const artifacts = buildLegacyArtifacts();
    const documents: ReportDocumentMetadata[] = [];
    const evidence: ReportEvidenceItem[] = [];

    for (const [index, definition] of reportDocumentDefinitions.entries()) {
      const collectingPercent = 15 + index * 10;
      const writingPercent =
        index === reportDocumentDefinitions.length - 1 ? 95 : collectingPercent + 5;

      await input.onProgress?.(
        makeProgressSnapshot({
          stage: 'collecting-evidence',
          currentStep: definition.key,
          percent: collectingPercent,
          completedItems: index,
          totalItems: reportDocumentDefinitions.length
        })
      );

      const collected = await this.collectEvidence({
        projectId: input.projectId,
        documentKey: definition.key,
        documentTitle: definition.title,
        evidence
      });
      const { diagramSvgs, diagramErrors } = await this.renderDiagrams(definition.key, definition.title);

      await input.onProgress?.(
        makeProgressSnapshot({
          stage: 'writing-documents',
          currentStep: definition.key,
          percent: writingPercent,
          completedItems: index + 1,
          totalItems: reportDocumentDefinitions.length
        })
      );

      try {
        const content = buildDocumentContent({
          key: definition.key,
          title: definition.title,
          snippets: collected.snippets,
          answerTexts: collected.answerTexts,
          diagramSvgs,
          diagramErrors
        });
        const pdf = await this.pdfRenderer.render(content);
        const stored = await this.storage.writeDocument({
          projectId: input.projectId,
          reportId: input.reportId,
          fileName: definition.fileName,
          content: pdf
        });
        documents.push({
          key: definition.key,
          title: definition.title,
          fileName: definition.fileName,
          mimeType: 'application/pdf',
          storagePath: stored.storagePath,
          sizeBytes: stored.sizeBytes,
          status: 'completed'
        });
      } catch (error) {
        documents.push({
          key: definition.key,
          title: definition.title,
          fileName: definition.fileName,
          mimeType: 'application/pdf',
          storagePath: null,
          sizeBytes: null,
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'unknown document generation error'
        });
      }

      await input.onDocument?.([...documents]);
    }

    return {
      artifacts,
      documents,
      evidence
    };
  }

  private async collectEvidence(input: {
    projectId: string;
    documentKey: ReportDocumentKey;
    documentTitle: string;
    evidence: ReportEvidenceItem[];
  }): Promise<CollectedReportEvidence> {
    const plan = documentRetrievalPlans.find((item) => item.key === input.documentKey);
    const snippets: EvidenceSnippet[] = [];
    const answerTexts: string[] = [];

    for (const query of plan?.queries ?? []) {
      const result = await this.retrievalClient.queryProject({
        projectId: input.projectId,
        query,
        limit: 5,
        persistHistory: false
      });

      if (result.answer?.status === 'generated' && result.answer.text.trim()) {
        answerTexts.push(result.answer.text.trim());
      }

      for (const item of result.results.slice(0, 4)) {
        const snippet = buildEvidenceSnippet(item);
        snippets.push(snippet);
        input.evidence.push({
          topic: input.documentTitle,
          documentKey: input.documentKey,
          chunkId: snippet.chunkId,
          filePath: snippet.filePath,
          startLine: snippet.startLine,
          endLine: snippet.endLine,
          score: snippet.score,
          source: snippet.source
        });
      }
    }

    return {
      snippets: uniqueSnippets(snippets),
      answerTexts: uniqueStrings(answerTexts)
    };
  }

  private async renderDiagrams(
    key: ReportDocumentKey,
    title: string
  ): Promise<{ diagramSvgs: string[]; diagramErrors: string[] }> {
    const diagramSvgs: string[] = [];
    const diagramErrors: string[] = [];

    if (!needsDiagrams(key)) {
      return { diagramSvgs, diagramErrors };
    }

    try {
      const rendered = await this.plantUmlRenderer.render({
        title,
        source: buildPlantUmlSource(key)
      });
      if (rendered.ok) {
        diagramSvgs.push(rendered.svg);
      } else {
        diagramErrors.push(rendered.error);
      }
    } catch (error) {
      diagramErrors.push(error instanceof Error ? error.message : 'diagram rendering failed');
    }

    return { diagramSvgs, diagramErrors };
  }
}

function uniqueSnippets(snippets: EvidenceSnippet[]): EvidenceSnippet[] {
  const seen = new Set<string>();
  const unique: EvidenceSnippet[] = [];

  for (const snippet of snippets) {
    if (seen.has(snippet.chunkId)) {
      continue;
    }

    seen.add(snippet.chunkId);
    unique.push(snippet);
  }

  return unique;
}

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const value of values) {
    if (seen.has(value)) {
      continue;
    }

    seen.add(value);
    unique.push(value);
  }

  return unique;
}

function needsDiagrams(key: ReportDocumentKey): boolean {
  return key === 'architecture' || key === 'functional-flow' || key === 'deployment-operations';
}

function buildPlantUmlSource(key: ReportDocumentKey): string {
  if (key === 'functional-flow') {
    return `@startuml
actor "User" as User
component "Frontend" as Frontend
component "API Gateway" as Api
component "Project services" as Services
database "Indexed evidence" as Evidence
User --> Frontend
Frontend --> Api
Api --> Services
Services --> Evidence
@enduml`;
  }

  if (key === 'deployment-operations') {
    return `@startuml
component "Browser" as Browser
component "Frontend container" as Frontend
component "API Gateway" as Api
component "Backend services" as Backend
database "Postgres" as Postgres
queue "Redis/BullMQ" as Redis
database "Qdrant" as Qdrant
Browser --> Frontend
Frontend --> Api
Api --> Backend
Backend --> Postgres
Backend --> Redis
Backend --> Qdrant
@enduml`;
  }

  return `@startuml
actor "User" as User
component "Application entrypoints" as Entrypoints
component "Domain services" as Services
database "Data storage" as Storage
queue "Async work" as Queue
User --> Entrypoints
Entrypoints --> Services
Services --> Storage
Services --> Queue
@enduml`;
}

function buildLegacyArtifacts(): ReportArtifacts {
  return {
    overviewMd: '# Project documents\n\nGenerated PDF documents are available in the document list.',
    architectureMd: '# Architecture\n\nSee architecture.pdf.',
    unknownsMd: '# Risks and unknowns\n\nSee risks-unknowns.pdf.'
  };
}
