import type { ProjectQueryResult } from '../api-gateway/retrieval-client.js';
import type { ReportArtifacts, ReportEvidenceItem } from './report-repository.js';

export type ReportRetrievalClient = {
  queryProject(input: { projectId: string; query: string; limit?: number }): Promise<ProjectQueryResult>;
};

export type GeneratedReport = ReportArtifacts & {
  evidence: ReportEvidenceItem[];
};

type ReportSection = {
  key: keyof ReportArtifacts;
  title: string;
  query: string;
};

const reportSections: ReportSection[] = [
  {
    key: 'overviewMd',
    title: 'Project Overview',
    query: 'project overview architecture'
  },
  {
    key: 'entrypointsMd',
    title: 'Entrypoints',
    query: 'application entrypoints startup routes'
  },
  {
    key: 'importantFilesMd',
    title: 'Important Files',
    query: 'important files configuration data flow'
  }
];

export class EvidenceReportGenerator {
  public constructor(private readonly retrievalClient: ReportRetrievalClient) {}

  public async generate(input: { projectId: string }): Promise<GeneratedReport> {
    const artifacts: ReportArtifacts = {};
    const evidence: ReportEvidenceItem[] = [];

    for (const section of reportSections) {
      const result = await this.retrievalClient.queryProject({
        projectId: input.projectId,
        query: section.query,
        limit: 5
      });
      artifacts[section.key] = renderSection(section.title, result);

      for (const item of result.results.slice(0, 3)) {
        evidence.push({
          topic: section.title,
          chunkId: item.chunkId,
          filePath: item.filePath,
          startLine: item.startLine,
          endLine: item.endLine,
          score: item.score,
          source: item.source ?? result.mode
        });
      }
    }

    artifacts.architectureMd = artifacts.overviewMd?.replace('Project Overview', 'Architecture') ?? '# Architecture\n\nNo evidence found.';
    artifacts.unknownsMd = '# Unknowns\n\n- Generated from retrieved evidence only; unanswered areas need more indexed context.\n';

    return {
      ...artifacts,
      evidence
    };
  }
}

function renderSection(title: string, result: ProjectQueryResult): string {
  if (result.results.length === 0) {
    return `# ${title}\n\nNo evidence found.\n`;
  }

  const bullets = result.results
    .slice(0, 5)
    .map(
      (item) =>
        `- ${item.filePath}:${item.startLine}-${item.endLine} (${item.source ?? result.mode}, score ${item.score}): ${summarize(
          item.text
        )}`
    )
    .join('\n');

  return `# ${title}\n\n${bullets}\n`;
}

function summarize(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 220);
}
