import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type StoredReportDocument = {
  storagePath: string;
  absolutePath: string;
  sizeBytes: number;
};

export class ReportDocumentStorage {
  public constructor(private readonly storageRoot: string) {}

  public async writeDocument(input: {
    projectId: string;
    reportId: string;
    fileName: string;
    content: Buffer;
  }): Promise<StoredReportDocument> {
    const storagePath = path.posix.join('reports', input.projectId, input.reportId, input.fileName);
    const absolutePath = this.resolveStoragePath(storagePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, input.content);
    const info = await stat(absolutePath);

    return {
      storagePath,
      absolutePath,
      sizeBytes: info.size
    };
  }

  public async readDocument(storagePath: string): Promise<Buffer> {
    return readFile(this.resolveStoragePath(storagePath));
  }

  private resolveStoragePath(storagePath: string): string {
    const normalized = storagePath.replaceAll('\\', '/');
    if (normalized.startsWith('/') || normalized.includes('..')) {
      throw new Error('report document storage path is invalid');
    }

    const resolvedRoot = path.resolve(this.storageRoot);
    const resolvedPath = path.resolve(resolvedRoot, normalized);
    if (!resolvedPath.startsWith(resolvedRoot)) {
      throw new Error('report document storage path escapes storage root');
    }

    return resolvedPath;
  }
}
