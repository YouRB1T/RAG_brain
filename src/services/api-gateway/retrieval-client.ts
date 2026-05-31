export type ProjectFileResult = {
  id: string;
  path: string;
  language: string | null;
  fileHash: string | null;
  sizeBytes: number | null;
};

export type ProjectFilesResult = {
  projectId: string;
  files: ProjectFileResult[];
};

export type ProjectChunkResult = {
  id: string;
  projectId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  text: string;
  chunkHash: string;
};

export type ProjectQueryInput = {
  projectId: string;
  query: string;
  limit?: number;
};

export type ProjectQueryResult = {
  projectId: string;
  mode: 'lexical' | 'hybrid';
  results: Array<{
    chunkId: string;
    fileId: string;
    filePath: string;
    language: string | null;
    startLine: number;
    endLine: number;
    text: string;
    score: number;
    source?: 'lexical' | 'vector' | 'hybrid';
  }>;
};

export type RetrievalServiceClient = {
  listProjectFiles(projectId: string): Promise<ProjectFilesResult>;
  getChunk(input: { projectId: string; chunkId: string }): Promise<ProjectChunkResult | null>;
  queryProject(input: ProjectQueryInput): Promise<ProjectQueryResult>;
};

export class HttpRetrievalServiceClient implements RetrievalServiceClient {
  public constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  public async listProjectFiles(projectId: string): Promise<ProjectFilesResult> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${projectId}/files`);
    if (!response.ok) {
      throw new Error(`Retrieval service returned ${response.status}`);
    }

    return (await response.json()) as ProjectFilesResult;
  }

  public async getChunk(input: {
    projectId: string;
    chunkId: string;
  }): Promise<ProjectChunkResult | null> {
    const response = await this.fetchFn(
      `${this.baseUrl}/internal/v1/projects/${input.projectId}/chunks/${input.chunkId}`
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Retrieval service returned ${response.status}`);
    }

    return (await response.json()) as ProjectChunkResult;
  }

  public async queryProject(input: ProjectQueryInput): Promise<ProjectQueryResult> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${input.projectId}/query`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        query: input.query,
        limit: input.limit
      })
    });

    if (!response.ok) {
      throw new Error(`Retrieval service returned ${response.status}`);
    }

    return (await response.json()) as ProjectQueryResult;
  }
}
