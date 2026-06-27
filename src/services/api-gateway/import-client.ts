import type { ProgressSnapshot } from '../../shared/progress.js';

export type ImportGitInput = {
  url: string;
};

export type ImportGitResult = {
  projectId: string;
  status: string;
  sourceType: 'git';
  sourceRef: string;
  progress?: ProgressSnapshot;
};

export type ImportZipInput = {
  filename: string;
  content: Buffer;
};

export type ImportZipResult = {
  projectId: string;
  status: string;
  sourceType: 'zip';
  sourceRef: string;
  snapshotPath: string;
  archivePath: string;
  fileCount: number;
  progress?: ProgressSnapshot;
};

export type ImportServiceClient = {
  importGit(input: ImportGitInput): Promise<ImportGitResult>;
  importZip(input: ImportZipInput): Promise<ImportZipResult>;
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

  public async importZip(input: ImportZipInput): Promise<ImportZipResult> {
    const form = new FormData();
    const file = new Blob([new Uint8Array(input.content)], { type: 'application/zip' });
    form.append('file', file, input.filename);

    const response = await fetch(`${this.baseUrl}/internal/v1/import/zip`, {
      method: 'POST',
      body: form
    });

    if (!response.ok) {
      throw new Error(`Import service returned ${response.status}`);
    }

    return (await response.json()) as ImportZipResult;
  }
}
