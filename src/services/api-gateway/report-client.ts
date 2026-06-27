import type { ProgressSnapshot } from '../../shared/progress.js';

export type CreateReportResult = {
  projectId: string;
  reportId: string;
  status: string;
  progress?: ProgressSnapshot;
};

export type ProjectReportResult = {
  projectId: string;
  reportId: string;
  status: string;
  artifacts: Record<string, unknown>;
  evidence: Array<Record<string, unknown>>;
  documents?: Array<{
    key: string;
    title: string;
    fileName: string;
    mimeType: string;
    storagePath: string | null;
    sizeBytes: number | null;
    status: string;
    errorMessage?: string;
  }>;
  progress?: ProgressSnapshot;
  errorMessage: string | null;
};

export type ReportDocumentResponse = {
  contentType: string;
  body: Buffer;
};

export type ReportServiceClient = {
  createReport(projectId: string): Promise<CreateReportResult>;
  getReport(projectId: string): Promise<ProjectReportResult | null>;
  getReportDocument(input: {
    projectId: string;
    reportId: string;
    fileName: string;
  }): Promise<ReportDocumentResponse | null>;
};

export class HttpReportServiceClient implements ReportServiceClient {
  public constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  public async createReport(projectId: string): Promise<CreateReportResult> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${projectId}/report`, {
      method: 'POST'
    });
    if (!response.ok) {
      throw new Error(`Report service returned ${response.status}`);
    }

    return (await response.json()) as CreateReportResult;
  }

  public async getReport(projectId: string): Promise<ProjectReportResult | null> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${projectId}/report`);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Report service returned ${response.status}`);
    }

    return (await response.json()) as ProjectReportResult;
  }

  public async getReportDocument(input: {
    projectId: string;
    reportId: string;
    fileName: string;
  }): Promise<ReportDocumentResponse | null> {
    const response = await this.fetchFn(
      `${this.baseUrl}/internal/v1/projects/${input.projectId}/reports/${input.reportId}/documents/${input.fileName}`
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Report service returned ${response.status}`);
    }

    return {
      contentType: response.headers.get('content-type') ?? 'application/pdf',
      body: Buffer.from(await response.arrayBuffer())
    };
  }
}
