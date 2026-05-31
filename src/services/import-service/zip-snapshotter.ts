import { createWriteStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import * as yauzl from 'yauzl';

export type ExtractZipProjectInput = {
  projectId: string;
  filename: string;
  content: Buffer;
};

export type ZipSnapshot = {
  snapshotPath: string;
  archivePath: string;
  fileCount: number;
};

export type ZipSnapshotterOptions = {
  maxFiles?: number;
  maxUncompressedBytes?: number;
};

const defaultOptions: Required<ZipSnapshotterOptions> = {
  maxFiles: 20_000,
  maxUncompressedBytes: 200 * 1024 * 1024
};

export class ZipSnapshotter {
  private readonly options: Required<ZipSnapshotterOptions>;

  public constructor(
    private readonly storageRoot: string,
    options: ZipSnapshotterOptions = {}
  ) {
    this.options = { ...defaultOptions, ...options };
  }

  public async extractZipProject(input: ExtractZipProjectInput): Promise<ZipSnapshot> {
    const projectRoot = path.join(this.storageRoot, 'projects', input.projectId);
    const snapshotPath = path.join(projectRoot, 'source');
    const archivePath = path.join(projectRoot, 'upload.zip');

    await mkdir(snapshotPath, { recursive: true });
    await writeFile(archivePath, input.content);

    const fileCount = await this.extractArchive(input.content, snapshotPath);

    return {
      snapshotPath,
      archivePath,
      fileCount
    };
  }

  private async extractArchive(content: Buffer, snapshotPath: string): Promise<number> {
    const zipFile = await openZip(content);
    const root = path.resolve(snapshotPath);
    let fileCount = 0;
    let totalUncompressedBytes = 0;

    return new Promise<number>((resolve, reject) => {
      let settled = false;

      const fail = (error: Error) => {
        if (settled) {
          return;
        }
        settled = true;
        zipFile.close();
        reject(normalizeZipOpenError(error));
      };

      zipFile.on('error', fail);
      zipFile.on('end', () => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(fileCount);
      });

      zipFile.on('entry', (entry: yauzl.Entry) => {
        void (async () => {
          try {
            if (isSymlink(entry)) {
              throw new Error('unsafe zip entry path');
            }

            const entryPath = normalizeZipEntryPath(entry.fileName);
            const targetPath = path.resolve(root, entryPath);
            ensureInsideRoot(root, targetPath);

            if (entry.fileName.endsWith('/')) {
              await mkdir(targetPath, { recursive: true });
              zipFile.readEntry();
              return;
            }

            fileCount += 1;
            if (fileCount > this.options.maxFiles) {
              throw new Error('zip file count limit exceeded');
            }

            totalUncompressedBytes += entry.uncompressedSize;
            if (totalUncompressedBytes > this.options.maxUncompressedBytes) {
              throw new Error('zip uncompressed size limit exceeded');
            }

            await mkdir(path.dirname(targetPath), { recursive: true });
            const readStream = await openEntryReadStream(zipFile, entry);
            await pipeline(readStream, createWriteStream(targetPath, { flags: 'wx' }));
            zipFile.readEntry();
          } catch (error) {
            fail(error instanceof Error ? error : new Error(String(error)));
          }
        })();
      });

      zipFile.readEntry();
    });
  }
}

function openZip(content: Buffer): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      content,
      {
        lazyEntries: true,
        validateEntrySizes: true,
        strictFileNames: false
      },
      (error, zipFile) => {
        if (error || !zipFile) {
          reject(normalizeZipOpenError(error));
          return;
        }

        resolve(zipFile);
      }
    );
  });
}

function normalizeZipOpenError(error: Error | null): Error {
  if (error?.message.includes('invalid relative path')) {
    return new Error('unsafe zip entry path');
  }

  return error ?? new Error('zip file could not be opened');
}

function openEntryReadStream(zipFile: yauzl.ZipFile, entry: yauzl.Entry) {
  return new Promise<NodeJS.ReadableStream>((resolve, reject) => {
    zipFile.openReadStream(entry, (error, stream) => {
      if (error || !stream) {
        reject(error ?? new Error('zip entry could not be read'));
        return;
      }

      resolve(stream);
    });
  });
}

function normalizeZipEntryPath(fileName: string): string {
  const unixPath = fileName.replaceAll('\\', '/');

  if (unixPath.includes('\0') || path.posix.isAbsolute(unixPath) || /^[A-Za-z]:/.test(unixPath)) {
    throw new Error('unsafe zip entry path');
  }

  const normalized = path.posix.normalize(unixPath);
  if (normalized === '.' || normalized === '..' || normalized.startsWith('../')) {
    throw new Error('unsafe zip entry path');
  }

  return normalized;
}

function ensureInsideRoot(root: string, targetPath: string): void {
  if (targetPath !== root && !targetPath.startsWith(root + path.sep)) {
    throw new Error('unsafe zip entry path');
  }
}

function isSymlink(entry: yauzl.Entry): boolean {
  const unixMode = (entry.externalFileAttributes >>> 16) & 0o170000;
  return unixMode === 0o120000;
}
