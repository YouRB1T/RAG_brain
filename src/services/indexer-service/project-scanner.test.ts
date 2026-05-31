import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { FileSystemProjectScanner } from './project-scanner.js';

describe('FileSystemProjectScanner', () => {
  it('discovers source files with hashes while skipping heavy generated folders', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vibe-rag-scan-'));
    await mkdir(join(root, 'src'), { recursive: true });
    await mkdir(join(root, 'node_modules', 'pkg'), { recursive: true });
    await mkdir(join(root, '.git'), { recursive: true });
    await mkdir(join(root, 'dist'), { recursive: true });

    await writeFile(join(root, 'src', 'index.ts'), 'export const answer = 42;\n');
    await writeFile(join(root, 'README.md'), '# Example\n');
    await writeFile(join(root, 'node_modules', 'pkg', 'index.js'), 'module.exports = {};\n');
    await writeFile(join(root, '.git', 'config'), '[core]\n');
    await writeFile(join(root, 'dist', 'bundle.js'), 'generated();\n');

    const scanner = new FileSystemProjectScanner();

    const files = await scanner.scan(root);

    expect(files.map((file) => file.path)).toEqual(['README.md', 'src/index.ts']);
    expect(files).toEqual([
      expect.objectContaining({
        path: 'README.md',
        language: 'markdown',
        sizeBytes: 10
      }),
      expect.objectContaining({
        path: 'src/index.ts',
        language: 'typescript',
        sizeBytes: 26
      })
    ]);
    expect(files.every((file) => /^[a-f0-9]{64}$/.test(file.fileHash))).toBe(true);
  });
});
