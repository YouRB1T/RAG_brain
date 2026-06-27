import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { opendir, readFile, stat } from 'node:fs/promises';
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
  '.angular',
  '.idea',
  '.vscode',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.turbo',
  '.cache',
  '.parcel-cache',
  '.svelte-kit',
  '.gradle',
  '.mypy_cache',
  '.pytest_cache',
  '.ruff_cache',
  '.venv',
  '__generated__',
  '__pycache__',
  'generated',
  'target',
  'vendor',
  'venv'
]);

const ignoredFileNames = new Set([
  '.ds_store',
  '.gitignore',
  'composer.lock',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock'
]);

const ignoredFileExtensions = new Set([
  '.7z',
  '.avif',
  '.bin',
  '.bmp',
  '.class',
  '.dll',
  '.exe',
  '.gif',
  '.gz',
  '.ico',
  '.jar',
  '.jpeg',
  '.jpg',
  '.lock',
  '.map',
  '.mp4',
  '.pdf',
  '.png',
  '.so',
  '.svg',
  '.tar',
  '.webp',
  '.zip'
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

export type FileSystemProjectScannerOptions = {
  maxFileSizeBytes?: number;
};

export class FileSystemProjectScanner {
  private readonly maxFileSizeBytes: number;

  public constructor(options: FileSystemProjectScannerOptions = {}) {
    this.maxFileSizeBytes = options.maxFileSizeBytes ?? 1_048_576;
  }

  public async scan(snapshotPath: string): Promise<ProjectFileMetadata[]> {
    const files: ProjectFileMetadata[] = [];
    const ignoreMatcher = await loadRootGitIgnoreMatcher(snapshotPath);
    await this.walk(snapshotPath, snapshotPath, files, ignoreMatcher);
    return files.sort(compareByIndexingPriority);
  }

  private async walk(
    rootPath: string,
    currentPath: string,
    files: ProjectFileMetadata[],
    ignoreMatcher: GitIgnoreMatcher
  ): Promise<void> {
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
      const relativePath = toPortableRelativePath(rootPath, absolutePath);
      if (entry.isDirectory()) {
        if (!ignoredDirectoryNames.has(entry.name) && !ignoreMatcher.ignores(relativePath, true)) {
          await this.walk(rootPath, absolutePath, files, ignoreMatcher);
        }
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const metadata = await stat(absolutePath);
      if (
        metadata.size > this.maxFileSizeBytes ||
        shouldIgnoreFile(relativePath) ||
        ignoreMatcher.ignores(relativePath, false)
      ) {
        continue;
      }

      files.push({
        path: relativePath,
        language: detectLanguage(entry.name),
        fileHash: await hashFile(absolutePath),
        sizeBytes: metadata.size
      });
    }
  }
}

type GitIgnoreRule = {
  pattern: string;
  negated: boolean;
  directoryOnly: boolean;
  anchored: boolean;
  hasSlash: boolean;
};

class GitIgnoreMatcher {
  public constructor(private readonly rules: GitIgnoreRule[]) {}

  public ignores(relativePath: string, isDirectory: boolean): boolean {
    const normalized = normalizePortablePath(relativePath);
    let ignored = false;

    for (const rule of this.rules) {
      if (matchesGitIgnoreRule(rule, normalized, isDirectory)) {
        ignored = !rule.negated;
      }
    }

    return ignored;
  }
}

async function loadRootGitIgnoreMatcher(snapshotPath: string): Promise<GitIgnoreMatcher> {
  try {
    const contents = await readFile(join(snapshotPath, '.gitignore'), 'utf8');
    return new GitIgnoreMatcher(parseGitIgnoreRules(contents));
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return new GitIgnoreMatcher([]);
    }

    throw error;
  }
}

function parseGitIgnoreRules(contents: string): GitIgnoreRule[] {
  return contents
    .split(/\r?\n/g)
    .map(parseGitIgnoreRule)
    .filter((rule): rule is GitIgnoreRule => Boolean(rule));
}

function parseGitIgnoreRule(rawLine: string): GitIgnoreRule | null {
  let line = rawLine.trim();
  if (!line || line.startsWith('#')) {
    return null;
  }

  let negated = false;
  if (line.startsWith('!')) {
    negated = true;
    line = line.slice(1).trim();
  }

  if (!line) {
    return null;
  }

  const directoryOnly = line.endsWith('/');
  line = line.replace(/\/+$/g, '');
  const anchored = line.startsWith('/');
  const pattern = anchored ? line.slice(1) : line;

  if (!pattern) {
    return null;
  }

  return {
    pattern: normalizePortablePath(pattern),
    negated,
    directoryOnly,
    anchored,
    hasSlash: pattern.includes('/')
  };
}

function matchesGitIgnoreRule(rule: GitIgnoreRule, relativePath: string, isDirectory: boolean): boolean {
  if (!rule.hasSlash && !rule.anchored) {
    return relativePath.split('/').some((segment, index, segments) => {
      const isLast = index === segments.length - 1;
      return matchesGlobSegment(rule.pattern, segment) && (!rule.directoryOnly || isDirectory || !isLast);
    });
  }

  const regex = new RegExp(
    rule.directoryOnly ? `^${globToRegexBody(rule.pattern)}(?:/|$)` : `^${globToRegexBody(rule.pattern)}$`
  );
  return regex.test(relativePath);
}

function matchesGlobSegment(pattern: string, segment: string): boolean {
  return new RegExp(`^${globToRegexBody(pattern)}$`).test(segment);
}

function globToRegexBody(pattern: string): string {
  let body = '';
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index];
    if (character === '*') {
      if (pattern[index + 1] === '*') {
        body += '.*';
        index += 1;
      } else {
        body += '[^/]*';
      }
      continue;
    }

    if (character === '?') {
      body += '[^/]';
      continue;
    }

    body += escapeRegexCharacter(character ?? '');
  }

  return body;
}

function escapeRegexCharacter(value: string): string {
  return value.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
}

function compareByIndexingPriority(left: ProjectFileMetadata, right: ProjectFileMetadata): number {
  const priorityDiff = getIndexingPriority(left.path) - getIndexingPriority(right.path);
  if (priorityDiff !== 0) {
    return priorityDiff;
  }

  return left.path.localeCompare(right.path);
}

function getIndexingPriority(filePath: string): number {
  const normalized = filePath.toLowerCase();
  const fileName = normalized.split('/').at(-1) ?? normalized;

  if (fileName.startsWith('readme.')) {
    return 0;
  }

  if (isPackageOrConfigFile(normalized, fileName)) {
    return 1;
  }

  if (isSourceEntrypoint(normalized, fileName)) {
    return 2;
  }

  if (normalized.includes('/routes/') || fileName.includes('route')) {
    return 3;
  }

  if (normalized.startsWith('src/')) {
    return 4;
  }

  return 5;
}

function isPackageOrConfigFile(filePath: string, fileName: string): boolean {
  return (
    fileName === 'package.json' ||
    fileName === 'tsconfig.json' ||
    fileName === 'jsconfig.json' ||
    fileName === 'docker-compose.yml' ||
    fileName === 'docker-compose.yaml' ||
    fileName === 'vite.config.ts' ||
    fileName === 'vite.config.js' ||
    fileName === 'next.config.js' ||
    fileName === 'next.config.mjs' ||
    fileName === 'nuxt.config.ts' ||
    fileName === 'pyproject.toml' ||
    fileName === 'cargo.toml' ||
    fileName === 'go.mod' ||
    filePath.endsWith('.config.ts') ||
    filePath.endsWith('.config.js') ||
    filePath.endsWith('.config.mjs') ||
    filePath.endsWith('.config.cjs')
  );
}

function isSourceEntrypoint(filePath: string, fileName: string): boolean {
  return (
    fileName.startsWith('main.') ||
    fileName.startsWith('index.') ||
    fileName.startsWith('app.') ||
    fileName.startsWith('server.') ||
    filePath.includes('/main.') ||
    filePath.includes('/index.') ||
    filePath.includes('/app.') ||
    filePath.includes('/server.')
  );
}

function shouldIgnoreFile(filePath: string): boolean {
  const normalized = filePath.toLowerCase();
  const fileName = normalized.split('/').at(-1) ?? normalized;
  const extensionStart = fileName.lastIndexOf('.');
  const extension = extensionStart >= 0 ? fileName.slice(extensionStart) : '';

  return (
    ignoredFileNames.has(fileName) ||
    ignoredFileExtensions.has(extension) ||
    fileName.endsWith('.min.js') ||
    fileName.endsWith('.min.css')
  );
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

function normalizePortablePath(filePath: string): string {
  return filePath.replaceAll('\\', '/').replace(/^\/+/g, '').replace(/\/+/g, '/');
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
