import fs from 'node:fs';
import path from 'node:path';
import yazl from 'yazl';

const inputPath = path.resolve(process.argv[2] ?? 'docs/coursework/vibe-rag-coursework.md');
const outputPath = path.resolve(process.argv[3] ?? 'docs/coursework/vibe-rag-coursework.docx');

const source = fs.readFileSync(inputPath, 'utf8');
const documentBody = source
  .split(/\r?\n/)
  .flatMap((line) => renderLine(line))
  .join('\n');

const zip = new yazl.ZipFile();
zip.addBuffer(Buffer.from(contentTypesXml(), 'utf8'), '[Content_Types].xml');
zip.addBuffer(Buffer.from(rootRelsXml(), 'utf8'), '_rels/.rels');
zip.addBuffer(Buffer.from(documentRelsXml(), 'utf8'), 'word/_rels/document.xml.rels');
zip.addBuffer(Buffer.from(stylesXml(), 'utf8'), 'word/styles.xml');
zip.addBuffer(Buffer.from(settingsXml(), 'utf8'), 'word/settings.xml');
zip.addBuffer(Buffer.from(documentXml(documentBody), 'utf8'), 'word/document.xml');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
zip.outputStream.pipe(fs.createWriteStream(outputPath));
zip.end();

function renderLine(line) {
  if (line === '[PAGE_BREAK]') {
    return ['<w:p><w:r><w:br w:type="page"/></w:r></w:p>'];
  }

  if (line.trim() === '') {
    return ['<w:p/>'];
  }

  if (line.startsWith('[CENTER_ARIAL]')) {
    return [paragraph(markerPayload(line, '[CENTER_ARIAL]'), { style: 'TitlePageTop' })];
  }

  if (line.startsWith('[CENTER]')) {
    return [paragraph(markerPayload(line, '[CENTER]'), { style: 'TitlePageCentered' })];
  }

  if (line.startsWith('[TITLE]')) {
    return [paragraph(markerPayload(line, '[TITLE]'), { style: 'WorkTitle' })];
  }

  if (line.startsWith('[BOTTOM_CENTER]')) {
    return [paragraph(markerPayload(line, '[BOTTOM_CENTER]'), { style: 'BottomCenter' })];
  }

  if (line === '[SIGNATURES]') {
    return [signatureTable()];
  }

  if (line.startsWith('[TOC_TITLE]')) {
    return [paragraph(markerPayload(line, '[TOC_TITLE]'), { style: 'TocTitle' })];
  }

  if (line.startsWith('[TOC1]')) {
    return [tocParagraph(markerPayload(line, '[TOC1]'), 1)];
  }

  if (line.startsWith('[TOC2]')) {
    return [tocParagraph(markerPayload(line, '[TOC2]'), 2)];
  }

  if (line.startsWith('### ')) {
    return [paragraph(line.slice(4), { style: 'Heading3' })];
  }

  if (line.startsWith('## ')) {
    return [paragraph(line.slice(3), { style: 'Heading2' })];
  }

  if (line.startsWith('# ')) {
    return [paragraph(line.slice(2), { style: 'Heading1' })];
  }

  if (line.startsWith('- ')) {
    return [paragraph(line.slice(2), { style: 'BodyText', bullet: true })];
  }

  return [paragraph(line, { style: 'BodyText' })];
}

function markerPayload(line, marker) {
  return line.slice(marker.length).trim();
}

function paragraph(text, options = {}) {
  const style = options.style ?? 'BodyText';
  const properties = [
    style ? `<w:pStyle w:val="${style}"/>` : '',
    options.align ? `<w:jc w:val="${options.align}"/>` : '',
    options.indent ? `<w:ind w:left="${options.indent}"/>` : '',
    options.firstLine ? `<w:ind w:firstLine="${options.firstLine}"/>` : '',
    options.pageBreakBefore ? '<w:pageBreakBefore/>' : '',
  ]
    .filter(Boolean)
    .join('');

  const paragraphProperties = properties ? `<w:pPr>${properties}</w:pPr>` : '';
  const prefixRun = options.bullet ? '<w:r><w:t xml:space="preserve">- </w:t></w:r>' : '';

  return `<w:p>${paragraphProperties}${prefixRun}<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function tocParagraph(value, level) {
  const separatorIndex = value.lastIndexOf('|');
  const title = separatorIndex === -1 ? value : value.slice(0, separatorIndex).trim();
  const page = separatorIndex === -1 ? '' : value.slice(separatorIndex + 1).trim();
  const style = level === 1 ? 'Toc1' : 'Toc2';
  const indent = level === 2 ? '<w:ind w:left="420"/>' : '';

  return `<w:p>
    <w:pPr>
      <w:pStyle w:val="${style}"/>
      ${indent}
      <w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9345"/></w:tabs>
    </w:pPr>
    <w:r><w:t xml:space="preserve">${escapeXml(title)}</w:t></w:r>
    <w:r><w:tab/></w:r>
    <w:r><w:t>${escapeXml(page)}</w:t></w:r>
  </w:p>`;
}

function signatureTable() {
  const rows = [
    ['Зав. кафедрой', '___________', '[ФИО]', 'канд. техн. наук, доцент'],
    ['Обучающийся', '___________', '[ФИО обучающегося]', ''],
    ['Руководитель', '___________', '[ФИО руководителя]', '[должность]'],
  ];
  const columnWidths = [2200, 1700, 2600, 2800];

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="9300" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/>
      </w:tblBorders>
      <w:tblCellMar>
        <w:top w:w="80" w:type="dxa"/>
        <w:left w:w="80" w:type="dxa"/>
        <w:bottom w:w="80" w:type="dxa"/>
        <w:right w:w="80" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
    <w:tblGrid>
      ${columnWidths.map((width) => `<w:gridCol w:w="${width}"/>`).join('')}
    </w:tblGrid>
    ${rows.map((row) => signatureRow(row, columnWidths)).join('\n')}
  </w:tbl>`;
}

function signatureRow(cells, columnWidths) {
  return `<w:tr>${cells.map((cell, index) => signatureCell(cell, columnWidths[index])).join('')}</w:tr>`;
}

function signatureCell(text, width) {
  return `<w:tc>
    <w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>
    ${paragraph(text, { style: 'SignatureText' })}
  </w:tc>`;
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
      <w:spacing w:after="0" w:line="360" w:lineRule="auto"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
      <w:lang w:val="ru-RU"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="BodyText">
    <w:name w:val="Body Text"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="BodyText"/>
    <w:pPr>
      <w:spacing w:after="120" w:line="360" w:lineRule="auto"/>
      <w:ind w:firstLine="708"/>
      <w:jc w:val="both"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="TitlePageTop">
    <w:name w:val="Title Page Top"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="0" w:line="300" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
      <w:sz w:val="24"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="TitlePageCentered">
    <w:name w:val="Title Page Centered"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="0" w:line="360" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="WorkTitle">
    <w:name w:val="Work Title"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="360" w:after="240" w:line="360" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:rPr>
      <w:i/>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="BottomCenter">
    <w:name w:val="Bottom Center"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="1440" w:after="0" w:line="360" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="TocTitle">
    <w:name w:val="TOC Title"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="240" w:line="360" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Toc1">
    <w:name w:val="TOC 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="80" w:line="360" w:lineRule="auto"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Toc2">
    <w:name w:val="TOC 2"/>
    <w:basedOn w:val="Toc1"/>
    <w:pPr>
      <w:spacing w:after="60" w:line="360" w:lineRule="auto"/>
      <w:ind w:left="420"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="SignatureText">
    <w:name w:val="Signature Text"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="0" w:line="276" w:lineRule="auto"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="24"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="BodyText"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="240" w:after="160" w:line="360" w:lineRule="auto"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="BodyText"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="200" w:after="120" w:line="360" w:lineRule="auto"/>
      <w:outlineLvl w:val="1"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="BodyText"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="160" w:after="100" w:line="360" w:lineRule="auto"/>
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
  <w:compat>
    <w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>
  </w:compat>
</w:settings>`;
}
