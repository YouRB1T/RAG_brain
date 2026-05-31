export type ProjectStatusResult = {
  projectId: string;
  sourceType: string;
  sourceRef: string;
  status: string;
  jobs: Record<string, number>;
};

export type OrchestratorServiceClient = {
  getProjectStatus(projectId: string): Promise<ProjectStatusResult | null>;
};

export class HttpOrchestratorServiceClient implements OrchestratorServiceClient {
  public constructor(private readonly baseUrl: string) {}

  public async getProjectStatus(projectId: string): Promise<ProjectStatusResult | null> {
    const response = await fetch(`${this.baseUrl}/internal/v1/projects/${projectId}/status`);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Orchestrator service returned ${response.status}`);
    }

    return (await response.json()) as ProjectStatusResult;
  }
}
