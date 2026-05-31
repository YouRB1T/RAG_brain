import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import yazl from 'yazl';
import { ZipSnapshotter } from './zip-snapshotter.js';

describe('ZipSnapshotter', () => {
  it('stores the uploaded archive and extracts safe files into a project snapshot', async () => {
    const storageRoot = await mkdtemp(join(tmpdir(), 'vibe-rag-zip-'));
    const archive = await createZipBuffer([
      { path: 'README.md', content: '# Demo\n' },
      { path: 'src/index.ts', content: 'export const answer = 42;\n' }
    ]);
    const snapshotter = new ZipSnapshotter(storageRoot);

    const snapshot = await snapshotter.extractZipProject({
      projectId: 'project_123',
      filename: 'demo.zip',
      content: archive
    });

    expect(snapshot).toMatchObject({
      snapshotPath: join(storageRoot, 'projects', 'project_123', 'source'),
      archivePath: join(storageRoot, 'projects', 'project_123', 'upload.zip'),
      fileCount: 2
    });
    await expect(readFile(join(snapshot.snapshotPath, 'src', 'index.ts'), 'utf8')).resolves.toBe(
      'export const answer = 42;\n'
    );
    await expect(stat(snapshot.archivePath)).resolves.toMatchObject({ size: archive.length });
  });

  it('rejects path traversal entries before writing outside the snapshot', async () => {
    const storageRoot = await mkdtemp(join(tmpdir(), 'vibe-rag-zip-'));
    const archive = createUnsafeStoredZipBuffer([{ path: '../evil.txt', content: 'oops\n' }]);
    const snapshotter = new ZipSnapshotter(storageRoot);

    await expect(
      snapshotter.extractZipProject({
        projectId: 'project_123',
        filename: 'evil.zip',
        content: archive
      })
    ).rejects.toThrow('unsafe zip entry path');

    await expect(stat(join(storageRoot, 'projects', 'evil.txt'))).rejects.toThrow();
  });

  it('enforces file count and uncompressed size limits', async () => {
    const storageRoot = await mkdtemp(join(tmpdir(), 'vibe-rag-zip-'));
    const tooManyFiles = await createZipBuffer([
      { path: 'a.txt', content: 'a' },
      { path: 'b.txt', content: 'b' }
    ]);
    const tooLarge = await createZipBuffer([{ path: 'big.txt', content: '12345' }]);

    await expect(
      new ZipSnapshotter(storageRoot, { maxFiles: 1 }).extractZipProject({
        projectId: 'project_many',
        filename: 'many.zip',
        content: tooManyFiles
      })
    ).rejects.toThrow('zip file count limit exceeded');

    await expect(
      new ZipSnapshotter(storageRoot, { maxUncompressedBytes: 4 }).extractZipProject({
        projectId: 'project_large',
        filename: 'large.zip',
        content: tooLarge
      })
    ).rejects.toThrow('zip uncompressed size limit exceeded');
  });
});

async function createZipBuffer(entries: Array<{ path: string; content: string }>): Promise<Buffer> {
  const zip = new yazl.ZipFile();
  const chunks: Buffer[] = [];

  const output = new Promise<Buffer>((resolve, reject) => {
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('error', reject);
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
  });

  for (const entry of entries) {
    zip.addBuffer(Buffer.from(entry.content), entry.path);
  }
  zip.end();

  return output;
}

function createUnsafeStoredZipBuffer(entries: Array<{ path: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.path);
    const content = Buffer.from(entry.content);
    const crc = crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(content.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, content);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(content.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + content.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

function crc32(content: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of content) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}
