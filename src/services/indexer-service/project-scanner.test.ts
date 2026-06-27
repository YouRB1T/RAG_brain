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
  }, 10_000);

  it('skips oversized and generated artifacts while prioritizing project context files', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vibe-rag-scan-'));
    await mkdir(join(root, 'src', 'routes'), { recursive: true });
    await mkdir(join(root, 'src', 'components'), { recursive: true });
    await mkdir(join(root, 'src', '__generated__'), { recursive: true });

    await writeFile(join(root, 'README.md'), '# Example\n');
    await writeFile(join(root, 'package.json'), '{"scripts":{}}\n');
    await writeFile(join(root, 'tsconfig.json'), '{"compilerOptions":{}}\n');
    await writeFile(join(root, 'src', 'routes', 'api.ts'), 'export const routes = [];\n');
    await writeFile(join(root, 'src', 'main.ts'), 'bootstrap();\n');
    await writeFile(join(root, 'src', 'components', 'view.ts'), 'export const view = true;\n');
    await writeFile(join(root, 'src', 'large.ts'), 'x'.repeat(40));
    await writeFile(join(root, 'src', 'app.min.js'), 'minified();\n');
    await writeFile(join(root, 'src', '__generated__', 'client.ts'), 'export type Generated = string;\n');

    const scanner = new FileSystemProjectScanner({ maxFileSizeBytes: 32 });

    const files = await scanner.scan(root);

    expect(files.map((file) => file.path)).toEqual([
      'README.md',
      'package.json',
      'tsconfig.json',
      'src/main.ts',
      'src/routes/api.ts',
      'src/components/view.ts'
    ]);
  }, 10_000);

  it('respects root gitignore rules before saving files for indexing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vibe-rag-scan-'));
    await mkdir(join(root, '.idea'), { recursive: true });
    await mkdir(join(root, '.vscode'), { recursive: true });
    await mkdir(join(root, 'logs'), { recursive: true });
    await mkdir(join(root, 'src', 'generated'), { recursive: true });
    await mkdir(join(root, 'src'), { recursive: true });

    await writeFile(
      join(root, '.gitignore'),
      ['.idea/', '.vscode/', 'logs/*.log', '/local.env', 'src/generated/'].join('\n')
    );
    await writeFile(join(root, '.idea', 'workspace.xml'), '<project />\n');
    await writeFile(join(root, '.vscode', 'settings.json'), '{}\n');
    await writeFile(join(root, 'logs', 'debug.log'), 'debug\n');
    await writeFile(join(root, 'local.env'), 'SECRET=true\n');
    await writeFile(join(root, 'src', 'generated', 'client.ts'), 'export type Generated = string;\n');
    await writeFile(join(root, 'src', 'main.ts'), 'bootstrap();\n');
    await writeFile(join(root, 'README.md'), '# Example\n');

    const scanner = new FileSystemProjectScanner();

    const files = await scanner.scan(root);

    expect(files.map((file) => file.path)).toEqual(['README.md', 'src/main.ts']);
  }, 10_000);
});
