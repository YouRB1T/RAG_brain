import type { ProgressSnapshot } from '../../shared/progress.js';

export type ProjectStatusResult = {
  projectId: string;
  sourceType: string;
  sourceRef: string;
  displayName: string | null;
  status: string;
  jobs: Record<string, number>;
  progress?: ProgressSnapshot;
};

export type ProjectActivityResult = {
  kind: string;
  status: string;
  label: string;
  progress?: ProgressSnapshot;
};

export type ProjectSummaryResult = {
  projectId: string;
  sourceType: string;
  sourceRef: string;
  displayName: string | null;
  status: string;
  activity?: ProjectActivityResult;
  createdAt?: string;
  updatedAt?: string;
};

export type ProjectListResult = {
  projects: ProjectSummaryResult[];
};

export type OrchestratorServiceClient = {
  listProjects(): Promise<ProjectListResult>;
  getProjectStatus(projectId: string): Promise<ProjectStatusResult | null>;
  renameProject(input: { projectId: string; displayName: string }): Promise<ProjectSummaryResult | null>;
};

export class HttpOrchestratorServiceClient implements OrchestratorServiceClient {
  public constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  public async listProjects(): Promise<ProjectListResult> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects`);

    if (!response.ok) {
      throw new Error(`Orchestrator service returned ${response.status}`);
    }

    return (await response.json()) as ProjectListResult;
  }

  public async getProjectStatus(projectId: string): Promise<ProjectStatusResult | null> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${projectId}/status`);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Orchestrator service returned ${response.status}`);
    }

    return (await response.json()) as ProjectStatusResult;
  }

  public async renameProject(input: {
    projectId: string;
    displayName: string;
  }): Promise<ProjectSummaryResult | null> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${input.projectId}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        displayName: input.displayName
      })
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Orchestrator service returned ${response.status}`);
    }

    return (await response.json()) as ProjectSummaryResult;
  }
}
