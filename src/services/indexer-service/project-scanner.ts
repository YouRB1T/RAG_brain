import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { opendir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

export type ProjectFileMetadata = {
  path: string;
  language: string | null;
  fileHash: string;
  sizeBytes: number;
};

const ignoredDirectoryNames = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.turbo',
  '.cache',
  'vendor'
]);

const languageByExtension = new Map<string, string>([
  ['.c', 'c'],
  ['.cc', 'cpp'],
  ['.cpp', 'cpp'],
  ['.cs', 'csharp'],
  ['.css', 'css'],
  ['.go', 'go'],
  ['.html', 'html'],
  ['.java', 'java'],
  ['.js', 'javascript'],
  ['.jsx', 'javascript'],
  ['.json', 'json'],
  ['.kt', 'kotlin'],
  ['.md', 'markdown'],
  ['.php', 'php'],
  ['.py', 'python'],
  ['.rb', 'ruby'],
  ['.rs', 'rust'],
  ['.sql', 'sql'],
  ['.swift', 'swift'],
  ['.ts', 'typescript'],
  ['.tsx', 'typescript'],
  ['.vue', 'vue'],
  ['.xml', 'xml'],
  ['.yaml', 'yaml'],
  ['.yml', 'yaml']
]);

export class FileSystemProjectScanner {
  public async scan(snapshotPath: string): Promise<ProjectFileMetadata[]> {
    const files: ProjectFileMetadata[] = [];
    await this.walk(snapshotPath, snapshotPath, files);
    return files.sort((left, right) => left.path.localeCompare(right.path));
  }

  private async walk(rootPath: string, currentPath: string, files: ProjectFileMetadata[]): Promise<void> {
    const directory = await opendir(currentPath);
    const entries = [];
    for await (const entry of directory) {
      entries.push(entry);
    }

    entries.sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      if (entry.isSymbolicLink()) {
        continue;
      }

      const absolutePath = join(currentPath, entry.name);
      if (entry.isDirectory()) {
        if (!ignoredDirectoryNames.has(entry.name)) {
          await this.walk(rootPath, absolutePath, files);
        }
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const metadata = await stat(absolutePath);
      files.push({
        path: toPortableRelativePath(rootPath, absolutePath),
        language: detectLanguage(entry.name),
        fileHash: await hashFile(absolutePath),
        sizeBytes: metadata.size
      });
    }
  }
}

function detectLanguage(fileName: string): string | null {
  const extensionStart = fileName.lastIndexOf('.');
  if (extensionStart < 0) {
    return null;
  }

  return languageByExtension.get(fileName.slice(extensionStart).toLowerCase()) ?? null;
}

function toPortableRelativePath(rootPath: string, absolutePath: string): string {
  return relative(rootPath, absolutePath).split(sep).join('/');
}

async function hashFile(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  const stream = createReadStream(filePath);

  return new Promise((resolve, reject) => {
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}
