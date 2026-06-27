import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import svgToPdf from 'svg-to-pdfkit';
import type { DocumentContent } from './document-content-builder.js';

export class PdfDocumentRenderer {
  public constructor(private readonly fonts: { regular?: string; bold?: string } = {}) {}

  public async render(content: Pick<DocumentContent, 'title' | 'sections' | 'diagramSvgs'>): Promise<Buffer> {
    const document = new PDFDocument({ size: 'A4', margin: 54, bufferPages: true, compress: false });
    const chunks: Buffer[] = [];

    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    const completed = new Promise<Buffer>((resolve) => {
      document.on('end', () => resolve(Buffer.concat(chunks)));
    });

    registerFonts(document, this.fonts);
    document.font('ReportRegular');
    document.fontSize(22).fillColor('#132238').text(content.title, { lineGap: 8 });
    document.moveDown(1.2);

    for (const [index, svg] of content.diagramSvgs.entries()) {
      renderDiagram(document, svg, index + 1);
    }

    for (const section of content.sections) {
      ensureSpace(document, 96);
      document.font('ReportBold').fontSize(14).fillColor('#1f2937').text(section.heading);
      document.moveDown(0.4);
      document.font('ReportRegular').fontSize(10).fillColor('#374151');
      for (const paragraph of section.body) {
        document.text(paragraph, { lineGap: 4 });
        document.moveDown(0.35);
      }
      document.moveDown(0.7);
    }

    addPageNumbers(document);
    document.end();
    return completed;
  }
}

function renderDiagram(document: PDFKit.PDFDocument, svg: string, index: number): void {
  const diagramWidth = document.page.width - document.page.margins.left - document.page.margins.right;
  const simpleLabels = extractSimpleDiagramLabels(svg);

  if (simpleLabels.length >= 2) {
    renderSimpleDiagram(document, simpleLabels, index, diagramWidth);
    return;
  }

  const svgSize = extractSvgSize(svg);
  const diagramHeight = Math.min(360, Math.max(170, diagramWidth * (svgSize.height / svgSize.width)));
  const blockHeight = diagramHeight + 44;

  ensureSpace(document, blockHeight);
  document.font('ReportBold').fontSize(12).fillColor('#1f2937').text(`Диаграмма ${index}`, {
    lineGap: 2
  });
  document.moveDown(0.3);

  const x = document.page.margins.left;
  const y = document.y;
  document.save();
  document.roundedRect(x, y, diagramWidth, diagramHeight, 10).fillAndStroke('#fbfdff', '#7aa2c7');
  document.restore();

  document.save();
  document.rect(x + 12, y + 12, diagramWidth - 24, diagramHeight - 24).clip();
  svgToPdf(document, svg, x + 12, y + 12, {
    width: diagramWidth - 24,
    height: diagramHeight - 24,
    assumePt: true,
    preserveAspectRatio: 'xMidYMid meet'
  });
  document.restore();
  document.y = y + diagramHeight + 16;
}

function renderSimpleDiagram(
  document: PDFKit.PDFDocument,
  labels: string[],
  index: number,
  diagramWidth: number
): void {
  const title = labels[0] ?? `Diagram ${index}`;
  const nodes = labels.slice(1, 9);
  const nodeHeight = 34;
  const nodeGap = 14;
  const diagramHeight = Math.min(360, Math.max(180, 82 + nodes.length * (nodeHeight + nodeGap)));
  const blockHeight = diagramHeight + 44;

  ensureSpace(document, blockHeight);
  document.font('ReportBold').fontSize(12).fillColor('#1f2937').text(`Диаграмма ${index}`, {
    lineGap: 2
  });
  document.moveDown(0.3);

  const x = document.page.margins.left;
  const y = document.y;
  document.save();
  document.roundedRect(x, y, diagramWidth, diagramHeight, 10).fillAndStroke('#fbfdff', '#7aa2c7');
  document.restore();

  document.font('ReportBold').fontSize(12).fillColor('#132238');
  document.text(title, x + 20, y + 18, {
    width: diagramWidth - 40,
    align: 'center',
    lineBreak: false,
    ellipsis: true
  });

  const nodeX = x + 32;
  const nodeWidth = diagramWidth - 64;
  const firstNodeY = y + 58;

  nodes.forEach((node, nodeIndex) => {
    const nodeY = firstNodeY + nodeIndex * (nodeHeight + nodeGap);
    document.save();
    document.roundedRect(nodeX, nodeY, nodeWidth, nodeHeight, 7).fillAndStroke('#eef6ff', '#4f6f93');
    document.restore();

    document.font('ReportRegular').fontSize(9.5).fillColor('#1f2937');
    document.text(node, nodeX + 14, nodeY + 10, {
      width: nodeWidth - 28,
      align: 'center',
      lineBreak: false,
      ellipsis: true
    });

    if (nodeIndex < nodes.length - 1) {
      const startY = nodeY + nodeHeight;
      const endY = nodeY + nodeHeight + nodeGap;
      const centerX = x + diagramWidth / 2;
      document
        .save()
        .strokeColor('#7aa2c7')
        .lineWidth(1)
        .moveTo(centerX, startY)
        .lineTo(centerX, endY - 4)
        .stroke()
        .path(`M ${centerX - 3} ${endY - 6} L ${centerX} ${endY - 1} L ${centerX + 3} ${endY - 6}`)
        .fill('#7aa2c7')
        .restore();
    }
  });

  document.y = y + diagramHeight + 16;
}

function registerFonts(document: PDFKit.PDFDocument, fonts: { regular?: string; bold?: string }): void {
  const regular = fonts.regular ?? findFontPath([
    'C:/Windows/Fonts/arial.ttf',
    '/usr/share/fonts/noto/NotoSans-Regular.ttf',
    '/usr/share/fonts/noto/NotoSans-Regular.ttc'
  ]);
  const bold = fonts.bold ?? findFontPath([
    'C:/Windows/Fonts/arialbd.ttf',
    '/usr/share/fonts/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/noto/NotoSans-Bold.ttc'
  ]);

  if (regular && fs.existsSync(regular)) {
    document.registerFont('ReportRegular', regular);
  } else {
    document.registerFont('ReportRegular', 'Helvetica');
  }

  if (bold && fs.existsSync(bold)) {
    document.registerFont('ReportBold', bold);
  } else {
    document.registerFont('ReportBold', regular && fs.existsSync(regular) ? regular : 'Helvetica-Bold');
  }
}

function findFontPath(candidates: string[]): string | undefined {
  return candidates.map((candidate) => path.normalize(candidate)).find((candidate) => fs.existsSync(candidate));
}

function ensureSpace(document: PDFKit.PDFDocument, minHeight: number): void {
  if (document.y + minHeight > document.page.height - document.page.margins.bottom) {
    document.addPage();
  }
}

function extractSvgSize(svg: string): { width: number; height: number } {
  const viewBoxMatch = svg.match(/viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (viewBoxMatch?.[1] && viewBoxMatch[2]) {
    return {
      width: Number(viewBoxMatch[1]) || 900,
      height: Number(viewBoxMatch[2]) || 420
    };
  }

  const width = Number(svg.match(/width=["']([\d.]+)["']/i)?.[1]) || 900;
  const height = Number(svg.match(/height=["']([\d.]+)["']/i)?.[1]) || 420;
  return { width, height };
}

function extractSimpleDiagramLabels(svg: string): string[] {
  const matches = Array.from(svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi));

  return matches
    .map((match) => decodeXml(stripXmlTags(match[1] ?? '')).trim())
    .filter((label) => label.length > 0);
}

function stripXmlTags(value: string): string {
  return value.replace(/<[^>]*>/g, '');
}

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function addPageNumbers(document: PDFKit.PDFDocument): void {
  const range = document.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    document.switchToPage(index);
    document.font('ReportRegular').fontSize(8).fillColor('#6b7280');
    document.text(`Page ${index + 1 - range.start} of ${range.count}`, 54, document.page.height - 36, {
      align: 'center'
    });
  }
}
