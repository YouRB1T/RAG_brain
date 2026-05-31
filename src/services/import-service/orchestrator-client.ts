export type PlanIndexingInput = {
  projectId: string;
  snapshotPath: string;
};

export type PlanIndexingResult = {
  jobs: Array<{
    id: string;
    type: string;
    status: string;
  }>;
};

export class HttpImportOrchestratorClient {
  public constructor(private readonly baseUrl: string) {}

  public async planIndexing(input: PlanIndexingInput): Promise<PlanIndexingResult> {
    const response = await fetch(`${this.baseUrl}/internal/v1/indexing/plan`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify(input)
    });

    if (!response.ok) {
      throw new Error(`Orchestrator service returned ${response.status}`);
    }

    return (await response.json()) as PlanIndexingResult;
  }
}
