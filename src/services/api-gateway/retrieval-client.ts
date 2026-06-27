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
  persistHistory?: boolean;
};

export type ProjectQueryItem = {
  chunkId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  text: string;
  score: number;
  source?: 'lexical' | 'vector' | 'hybrid';
};

export type ProjectQueryResult = {
  projectId: string;
  mode: 'lexical' | 'hybrid';
  answer?: {
    provider: 'glm-coding';
    status: 'generated' | 'fallback' | 'skipped';
    model?: string;
    text: string;
    citations: Array<{
      chunkId: string;
      filePath: string;
      startLine: number;
      endLine: number;
    }>;
    errorMessage?: string;
  };
  results: ProjectQueryItem[];
};

export type QueryHistoryItemResult = {
  id: string;
  projectId: string;
  query: string;
  mode: string | null;
  answerStatus: string | null;
  response: ProjectQueryResult;
  createdAt: string;
};

export type QueryHistoryResult = {
  projectId: string;
  history: QueryHistoryItemResult[];
};

export type RetrievalServiceClient = {
  listProjectFiles(projectId: string): Promise<ProjectFilesResult>;
  getChunk(input: { projectId: string; chunkId: string }): Promise<ProjectChunkResult | null>;
  queryProject(input: ProjectQueryInput): Promise<ProjectQueryResult>;
  listQueryHistory(projectId: string): Promise<QueryHistoryResult>;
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
    const body: {
      query: string;
      limit?: number;
      persistHistory?: boolean;
    } = {
      query: input.query,
      limit: input.limit
    };
    if (input.persistHistory !== undefined) {
      body.persistHistory = input.persistHistory;
    }

    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${input.projectId}/query`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      throw new Error(`Retrieval service returned ${response.status}`);
    }

    return (await response.json()) as ProjectQueryResult;
  }

  public async listQueryHistory(projectId: string): Promise<QueryHistoryResult> {
    const response = await this.fetchFn(`${this.baseUrl}/internal/v1/projects/${projectId}/query-history`);
    if (!response.ok) {
      throw new Error(`Retrieval service returned ${response.status}`);
    }

    return (await response.json()) as QueryHistoryResult;
  }
}
