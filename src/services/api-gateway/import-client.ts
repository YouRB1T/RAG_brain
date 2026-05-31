export type ImportGitInput = {
  url: string;
};

export type ImportGitResult = {
  projectId: string;
  status: string;
  sourceType: 'git';
  sourceRef: string;
};

export type ImportServiceClient = {
  importGit(input: ImportGitInput): Promise<ImportGitResult>;
};

export class HttpImportServiceClient implements ImportServiceClient {
  public constructor(private readonly baseUrl: string) {}

  public async importGit(input: ImportGitInput): Promise<ImportGitResult> {
    const response = await fetch(`${this.baseUrl}/internal/v1/import/git`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify(input)
    });

    if (!response.ok) {
      throw new Error(`Import service returned ${response.status}`);
    }

    return (await response.json()) as ImportGitResult;
  }
}
