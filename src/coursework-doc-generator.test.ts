import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import yauzl from 'yauzl';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('coursework document generator', () => {
  it('renders source-code listings, Word lists, and bibliography numbering', async () => {
    const outputDir = path.join(tmpdir(), 'vibe-rag-coursework-doc-tests');
    mkdirSync(outputDir, { recursive: true });
    const outputPath = path.join(outputDir, `${randomUUID()}.docx`);

    execFileSync(
      process.execPath,
      ['scripts/generate-coursework-doc.mjs', 'docs/coursework/vibe-rag-coursework.md', outputPath, ''],
      {
        cwd: repoRoot,
        stdio: 'pipe'
      }
    );

    const documentXml = await readDocxPart(outputPath, 'word/document.xml');
    const documentRelsXml = await readDocxPart(outputPath, 'word/_rels/document.xml.rels');
    const numberingXml = await readDocxPart(outputPath, 'word/numbering.xml');
    const packageEntries = await listDocxEntries(outputPath);

    expect(documentXml).not.toContain('@startuml');
    expect(documentXml).not.toContain('docs/coursework/plantuml');
    expect(documentXml).toContain('Листинг А.1 - Безопасная обработка zip-архива');
    expect(documentXml).toContain('export class ZipSnapshotter');
    expect(packageEntries.filter((entry) => entry.startsWith('word/media/') && entry.endsWith('.svg'))).toHaveLength(0);
    expect(packageEntries.filter((entry) => entry.startsWith('word/media/') && entry.endsWith('.png'))).toHaveLength(8);

    const relationshipTargets = imageRelationshipTargets(documentRelsXml);
    expect(relationshipTargets).toHaveLength(8);
    expect(relationshipTargets.every((target) => target.endsWith('.png'))).toBe(true);
    for (const relationshipId of embeddedRelationshipIds(documentXml)) {
      expect(documentRelsXml).toContain(`Id="${relationshipId}"`);
    }

    expect(numberingXml).toContain('<w:numFmt w:val="bullet"');
    expect(numberingXml).toContain('<w:numFmt w:val="decimal"');

    const taskParagraph = paragraphContaining(documentXml, 'исследовать проблему потери проектного контекста');
    expect(taskParagraph).toContain('<w:numPr>');
    expect(taskParagraph).toContain('<w:numId w:val="1"');

    const sourceParagraph = paragraphContaining(documentXml, 'ISO/IEC/IEEE 12207:2017');
    expect(sourceParagraph).toContain('<w:numPr>');
    expect(sourceParagraph).toContain('<w:numId w:val="10"');
    expect(sourceParagraph).not.toContain('1. ISO/IEC/IEEE');
    expect(paragraphContaining(documentXml, 'Qdrant Documentation')).toContain('Текст: электронный // Qdrant Documentation [сайт]. – URL:');
  }, 30_000);
});

function paragraphContaining(xml: string, text: string): string {
  const paragraph = (xml.match(/<w:p[\s\S]*?<\/w:p>/g) ?? []).find((item) => item.includes(text));
  if (!paragraph) {
    throw new Error(`Expected paragraph containing "${text}"`);
  }

  return paragraph;
}

function embeddedRelationshipIds(documentXml: string): string[] {
  return [...documentXml.matchAll(/r:embed="([^"]+)"/g)].map((match) => match[1]);
}

function imageRelationshipTargets(documentRelsXml: string): string[] {
  return [...documentRelsXml.matchAll(/Type="http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships\/image" Target="([^"]+)"/g)].map(
    (match) => match[1]
  );
}

function listDocxEntries(docxPath: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    yauzl.open(docxPath, { lazyEntries: true }, (openError, zipFile) => {
      if (openError || !zipFile) {
        reject(openError ?? new Error('docx could not be opened'));
        return;
      }

      const entries: string[] = [];
      zipFile.readEntry();
      zipFile.on('entry', (entry) => {
        entries.push(entry.fileName);
        zipFile.readEntry();
      });
      zipFile.on('end', () => resolve(entries));
      zipFile.on('error', reject);
    });
  });
}

function readDocxPart(docxPath: string, partName: string): Promise<string> {
  return new Promise((resolve, reject) => {
    yauzl.open(docxPath, { lazyEntries: true }, (openError, zipFile) => {
      if (openError || !zipFile) {
        reject(openError ?? new Error('docx could not be opened'));
        return;
      }

      zipFile.readEntry();
      zipFile.on('entry', (entry) => {
        if (entry.fileName !== partName) {
          zipFile.readEntry();
          return;
        }

        zipFile.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            zipFile.close();
            reject(streamError ?? new Error(`${partName} could not be read`));
            return;
          }

          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('end', () => {
            zipFile.close();
            resolve(Buffer.concat(chunks).toString('utf8'));
          });
          stream.on('error', reject);
        });
      });
      zipFile.on('end', () => reject(new Error(`${partName} was not found in docx`)));
      zipFile.on('error', reject);
    });
  });
}
