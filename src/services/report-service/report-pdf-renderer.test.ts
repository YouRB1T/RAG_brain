import { describe, expect, it } from 'vitest';
import { PdfDocumentRenderer } from './report-pdf-renderer.js';

describe('PdfDocumentRenderer', () => {
  it('renders a non-empty PDF buffer from document content', async () => {
    const renderer = new PdfDocumentRenderer();
    const buffer = await renderer.render({
      title: 'Project overview',
      sections: [
        {
          heading: 'Evidence',
          body: ['src/index.ts:1-4 - import Fastify from fastify']
        }
      ],
      diagramSvgs: []
    });

    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(900);
  });

  it('renders diagram SVGs as visible framed blocks in the PDF body', async () => {
    const renderer = new PdfDocumentRenderer();
    const buffer = await renderer.render({
      title: 'Архитектура',
      sections: [
        {
          heading: 'Краткое описание',
          body: ['Текст после диаграммы не должен перекрывать схему.']
        }
      ],
      diagramSvgs: [
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="220" viewBox="0 0 600 220"><rect x="10" y="10" width="580" height="200" fill="#eef6ff" stroke="#1f2937"/><text x="300" y="115" text-anchor="middle" font-family="Arial" font-size="24">VISIBLE_DIAGRAM_MARKER</text></svg>'
      ]
    });

    const raw = buffer.toString('latin1');
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1800);
    expect(raw).toContain('0.984313725490196 0.9921568627450981 1 scn');
    expect(raw).toContain('0.47843137254901963 0.6352941176470588 0.7803921568627451 SCN');
    expect(raw).toContain('10 10 m');
    expect(raw).toContain('590 210 l');
  });

  it('fits generated diagram SVG content inside the PDF diagram block', async () => {
    const renderer = new PdfDocumentRenderer();
    const buffer = await renderer.render({
      title: 'Архитектура',
      sections: [
        {
          heading: 'Краткое описание',
          body: ['Текст должен начинаться после схемы, а не поверх нее.']
        }
      ],
      diagramSvgs: [
        '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="530" viewBox="0 0 900 530"><rect width="100%" height="100%" fill="#ffffff"/><text x="450" y="52" text-anchor="middle" font-family="Arial" font-size="24" font-weight="700">Architecture</text><rect x="80" y="120" width="740" height="40" rx="8" fill="#eef6ff" stroke="#4f6f93"/><text x="450" y="145" text-anchor="middle" font-family="Arial" font-size="16">User</text><rect x="80" y="178" width="740" height="40" rx="8" fill="#eef6ff" stroke="#4f6f93"/><text x="450" y="203" text-anchor="middle" font-family="Arial" font-size="16">Application entrypoints</text></svg>'
      ]
    });

    const raw = buffer.toString('latin1');
    expect(raw).not.toContain('900 0 l');
    expect(raw).not.toContain('820 128 c');
  });
});
