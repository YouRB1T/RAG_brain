export type CreateReportResult = {
  projectId: string;
  reportId: string;
  status: string;
};

export type ProjectReportResult = {
  projectId: string;
  reportId: string;
  status: string;
  artifacts: Record<string, unknown>;
  evidence: Array<Record<string, unknown>>;
  errorMessage: string | null;
};

export type ReportServiceClient = {
  createReport(projectId: string): Promise<CreateReportResult>;
  getReport(projectId: string): Promise<ProjectReportResult | null>;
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
}
