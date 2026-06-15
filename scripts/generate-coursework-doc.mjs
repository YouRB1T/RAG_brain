import fs from 'node:fs';
import path from 'node:path';
import yazl from 'yazl';

const inputPath = path.resolve(process.argv[2] ?? 'docs/coursework/vibe-rag-coursework.md');
const outputPath = path.resolve(process.argv[3] ?? 'docs/coursework/vibe-rag-coursework.docx');

const source = fs.readFileSync(inputPath, 'utf8');
const documentBody = source
  .split(/\r?\n/)
  .map((line) => renderLine(line))
  .join('\n');

const zip = new yazl.ZipFile();
zip.addBuffer(Buffer.from(contentTypesXml()), '[Content_Types].xml');
zip.addBuffer(Buffer.from(rootRelsXml()), '_rels/.rels');
zip.addBuffer(Buffer.from(documentRelsXml()), 'word/_rels/document.xml.rels');
zip.addBuffer(Buffer.from(stylesXml()), 'word/styles.xml');
zip.addBuffer(Buffer.from(settingsXml()), 'word/settings.xml');
zip.addBuffer(Buffer.from(documentXml(documentBody)), 'word/document.xml');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
zip.outputStream.pipe(fs.createWriteStream(outputPath));
zip.end();

function renderLine(line) {
  if (line === '[PAGE_BREAK]') {
    return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  }

  if (line.trim() === '') {
    return '<w:p/>';
  }

  if (line.startsWith('[CENTER]')) {
    return paragraph(line.slice('[CENTER]'.length).trim(), { align: 'center', style: 'Normal' });
  }

  if (line.startsWith('### ')) {
    return paragraph(line.slice(4), { style: 'Heading3' });
  }

  if (line.startsWith('## ')) {
    return paragraph(line.slice(3), { style: 'Heading2' });
  }

  if (line.startsWith('# ')) {
    return paragraph(line.slice(2), { style: 'Heading1' });
  }

  if (line.startsWith('- ')) {
    return paragraph(`• ${line.slice(2)}`, { style: 'Normal', indent: 720 });
  }

  return paragraph(line, { style: 'Normal' });
}

function paragraph(text, options = {}) {
  const style = options.style ?? 'Normal';
  const align = options.align ? `<w:jc w:val="${options.align}"/>` : '';
  const indent = options.indent ? `<w:ind w:left="${options.indent}" w:hanging="360"/>` : '';
  const pageBreakBefore = options.pageBreakBefore ? '<w:pageBreakBefore/>' : '';
  const paragraphProperties = `<w:pPr><w:pStyle w:val="${style}"/>${align}${indent}${pageBreakBefore}</w:pPr>`;
  return `<w:p>${paragraphProperties}<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function documentXml(body) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
}

function stylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:spacing w:after="160" w:line="360" w:lineRule="auto"/>
      <w:jc w:val="both"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="240" w:after="160"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="32"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="200" w:after="120"/>
      <w:outlineLvl w:val="1"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="30"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="160" w:after="100"/>
      <w:outlineLvl w:val="2"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
</w:styles>`;
}

function contentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
</Types>`;
}

function rootRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
}

function documentRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`;
}

function settingsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:defaultTabStop w:val="708"/>
</w:settings>`;
}
