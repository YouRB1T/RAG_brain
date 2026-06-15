import fs from 'node:fs';
import path from 'node:path';
import yauzl from 'yauzl';
import yazl from 'yazl';

const inputPath = path.resolve(process.argv[2] ?? 'docs/coursework/vibe-rag-coursework.md');
const outputPath = path.resolve(process.argv[3] ?? 'docs/coursework/vibe-rag-coursework.docx');
const defaultTemplatePath = process.platform === 'win32' ? 'D:/Documents/КурсачКристина.docx' : '';
const templatePath = process.argv[4] ?? process.env.COURSEWORK_TEMPLATE_DOCX ?? defaultTemplatePath;

const source = fs.readFileSync(inputPath, 'utf8');
const coursework = parseCoursework(source);
const templateStyles = templatePath ? await readDocxPart(templatePath, 'word/styles.xml') : null;
const documentBody = renderDocumentBody(coursework);

const zip = new yazl.ZipFile();
zip.addBuffer(Buffer.from(contentTypesXml(), 'utf8'), '[Content_Types].xml');
zip.addBuffer(Buffer.from(rootRelsXml(), 'utf8'), '_rels/.rels');
zip.addBuffer(Buffer.from(documentRelsXml(), 'utf8'), 'word/_rels/document.xml.rels');
zip.addBuffer(templateStyles ?? Buffer.from(fallbackStylesXml(), 'utf8'), 'word/styles.xml');
zip.addBuffer(Buffer.from(settingsXml(), 'utf8'), 'word/settings.xml');
zip.addBuffer(Buffer.from(documentXml(documentBody), 'utf8'), 'word/document.xml');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
zip.outputStream.pipe(fs.createWriteStream(outputPath));
zip.end();

function parseCoursework(markdown) {
  const lines = markdown.split(/\r?\n/);
  const titlePage = {
    topLines: [],
    centerLines: [],
    title: 'Разработка веб-системы индексирования программных проектов с использованием RAG',
    city: 'Воронеж 2026',
  };
  const tocEntries = [];
  const bodyLines = [];
  let bodyStarted = false;

  for (const line of lines) {
    if (!bodyStarted && line.startsWith('# ')) {
      bodyStarted = true;
    }

    if (bodyStarted) {
      bodyLines.push(line);
      continue;
    }

    if (line.startsWith('[CENTER_ARIAL]')) {
      titlePage.topLines.push(markerPayload(line, '[CENTER_ARIAL]'));
    } else if (line.startsWith('[CENTER]')) {
      titlePage.centerLines.push(markerPayload(line, '[CENTER]'));
    } else if (line.startsWith('[TITLE]')) {
      titlePage.title = markerPayload(line, '[TITLE]');
    } else if (line.startsWith('[BOTTOM_CENTER]')) {
      titlePage.city = markerPayload(line, '[BOTTOM_CENTER]');
    } else if (line.startsWith('[TOC1]')) {
      tocEntries.push(parseTocEntry(markerPayload(line, '[TOC1]')));
    } else if (line.startsWith('[TOC2]')) {
      tocEntries.push(parseTocEntry(markerPayload(line, '[TOC2]')));
    }
  }

  return { titlePage, tocEntries, bodyLines };
}

function markerPayload(line, marker) {
  return line.slice(marker.length).trim();
}

function parseTocEntry(value) {
  const separatorIndex = value.lastIndexOf('|');
  return {
    title: separatorIndex === -1 ? value.trim() : value.slice(0, separatorIndex).trim(),
    page: separatorIndex === -1 ? '' : value.slice(separatorIndex + 1).trim(),
  };
}

function renderDocumentBody(coursework) {
  return [
    renderTitlePage(coursework.titlePage),
    renderTocBlock(coursework.tocEntries),
    pageBreakParagraph(),
    ...coursework.bodyLines.flatMap((line) => renderBodyLine(line)),
  ].join('\n');
}

function renderTitlePage(titlePage) {
  const topLines = titlePage.topLines;
  const centerLines = titlePage.centerLines;
  const ministryLines = topLines.slice(0, 3);
  const university = topLines[3] ?? '«ВОРОНЕЖСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ»';
  const shortName = topLines[4] ?? '(ФГБОУ ВО «ВГУ»)';
  const faculty = centerLines[0] ?? 'Факультет компьютерных наук';
  const department = centerLines[1] ?? 'Кафедра информационных систем';
  const workType = centerLines[2] ?? 'Курсовая работа';
  const specialty = centerLines[3] ?? '09.03.02 Информационные системы и технологии';

  return [
    titleTopMultilineParagraph(ministryLines),
    titleTopParagraph(university),
    titleTopParagraph(shortName),
    titleTopParagraph(faculty),
    titleTopParagraph(department, { after: 840 }),
    workTitleParagraph(titlePage.title),
    titleBodyParagraph(''),
    courseInfoParagraph(workType, specialty),
    titleBodyParagraph(''),
    titleBodyParagraph(''),
    titleBodyParagraph(''),
    signatureTable(),
    cityParagraph(titlePage.city),
    pageBreakParagraph(),
  ].join('\n');
}

function titleTopMultilineParagraph(lines) {
  const runProperties = arialRunProperties();
  const runs = lines
    .filter(Boolean)
    .flatMap((line, index) => {
      const textRun = `<w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(line)}</w:t></w:r>`;
      return index === lines.length - 1
        ? [textRun]
        : [textRun, `<w:r><w:rPr>${runProperties}</w:rPr><w:br/></w:r>`];
    })
    .join('');

  return `<w:p>
    <w:pPr><w:pStyle w:val="11"/><w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    ${runs}
  </w:p>`;
}

function titleTopParagraph(text, options = {}) {
  const runProperties = arialRunProperties();
  const after = options.after ?? 240;

  return `<w:p>
    <w:pPr><w:pStyle w:val="11"/><w:spacing w:before="240" w:after="${after}"/><w:jc w:val="center"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function workTitleParagraph(text) {
  const runProperties = `${timesRunProperties({ complexOnly: true })}<w:i/><w:sz w:val="28"/><w:szCs w:val="28"/>`;

  return `<w:p>
    <w:pPr><w:pStyle w:val="21"/><w:spacing w:before="120" w:after="0" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function titleBodyParagraph(text) {
  const runProperties = `${timesRunProperties({ complexOnly: true })}<w:sz w:val="28"/><w:szCs w:val="28"/>`;
  const textRun = text ? `<w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(text)}</w:t></w:r>` : '';

  return `<w:p>
    <w:pPr><w:pStyle w:val="21"/><w:spacing w:before="120" w:after="0" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    ${textRun}
  </w:p>`;
}

function courseInfoParagraph(workType, specialty) {
  const runProperties = `${timesRunProperties({ complexOnly: true })}<w:sz w:val="28"/><w:szCs w:val="28"/>`;

  return `<w:p>
    <w:pPr><w:pStyle w:val="21"/><w:spacing w:before="120" w:after="0" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(workType)}</w:t></w:r>
    <w:r><w:rPr>${runProperties}</w:rPr><w:br/><w:t>${escapeXml(specialty)}</w:t></w:r>
  </w:p>`;
}

function cityParagraph(text) {
  const runProperties = `${timesRunProperties()}<w:sz w:val="28"/><w:szCs w:val="28"/>`;

  return `<w:p>
    <w:pPr><w:spacing w:before="2040"/><w:jc w:val="center"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function signatureTable() {
  const rows = [
    ['Зав. кафедрой', '___________', '[ФИО]', 'канд.техн.наук, доцент', ''],
    ['Обучающийся', '___________', '[ФИО обучающегося]', '', ''],
    ['Руководитель', '___________', '[ФИО руководителя]', '[должность]', ''],
  ];
  const columnWidths = [2436, 1536, 1977, 1882, 1514];

  return `<w:tbl>
    <w:tblPr><w:tblStyle w:val="ae"/><w:tblW w:w="0" w:type="auto"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>
    <w:tblGrid>${columnWidths.map((width) => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>
    ${rows.map((row, index) => signatureRow(row, columnWidths, index)).join('\n')}
  </w:tbl>`;
}

function signatureRow(cells, columnWidths, rowIndex) {
  const rowProperties = rowIndex > 0 ? '<w:trPr><w:trHeight w:val="735"/></w:trPr>' : '';
  return `<w:tr>${rowProperties}${cells.map((cell, index) => signatureCell(cell, columnWidths[index])).join('')}</w:tr>`;
}

function signatureCell(text, width) {
  return `<w:tc>
    <w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>
    ${signatureCellParagraph(text)}
  </w:tc>`;
}

function signatureCellParagraph(text) {
  const runProperties = `${timesRunProperties()}<w:sz w:val="24"/><w:szCs w:val="24"/>`;
  const textRun = text ? `<w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(text)}</w:t></w:r>` : '';

  return `<w:p>
    <w:pPr><w:spacing w:before="240" w:line="276" w:lineRule="auto"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    ${textRun}
  </w:p>`;
}

function renderTocBlock(entries) {
  return `<w:sdt>
    <w:sdtPr>
      <w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:eastAsiaTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorBidi"/><w:color w:val="auto"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:eastAsia="en-US"/></w:rPr>
      <w:id w:val="104010585"/>
      <w:docPartObj><w:docPartGallery w:val="Table of Contents"/><w:docPartUnique/></w:docPartObj>
    </w:sdtPr>
    <w:sdtEndPr><w:rPr><w:b/><w:bCs/></w:rPr></w:sdtEndPr>
    <w:sdtContent>
      ${tocTitleParagraph()}
      ${entries.map((entry) => tocEntryParagraph(entry)).join('\n')}
      <w:p/>
    </w:sdtContent>
  </w:sdt>`;
}

function tocTitleParagraph() {
  return `<w:p>
    <w:pPr><w:pStyle w:val="a8"/><w:spacing w:line="360" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>
    <w:r><w:rPr>${timesRunProperties()}<w:b/><w:color w:val="auto"/></w:rPr><w:t>Содержание</w:t></w:r>
  </w:p>`;
}

function tocEntryParagraph(entry) {
  const runProperties = `${timesRunProperties()}<w:noProof/><w:sz w:val="28"/><w:szCs w:val="28"/>`;

  return `<w:p>
    <w:pPr>
      <w:pStyle w:val="31"/>
      <w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9345"/></w:tabs>
      <w:spacing w:line="360" w:lineRule="auto"/>
      <w:rPr>${runProperties}<w:lang w:eastAsia="ru-RU"/></w:rPr>
    </w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(entry.title)}</w:t></w:r>
    <w:r><w:rPr>${runProperties}<w:webHidden/></w:rPr><w:tab/></w:r>
    <w:r><w:rPr>${runProperties}<w:webHidden/></w:rPr><w:t>${escapeXml(entry.page)}</w:t></w:r>
  </w:p>`;
}

function pageBreakParagraph() {
  return `<w:p>
    <w:pPr><w:pStyle w:val="3"/><w:spacing w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:rPr><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:pPr>
    <w:r><w:rPr><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:br w:type="page"/></w:r>
  </w:p>`;
}

function renderBodyLine(line) {
  if (line.trim() === '') {
    return [];
  }

  if (line.startsWith('### ')) {
    return [headingParagraph(line.slice(4))];
  }

  if (line.startsWith('## ')) {
    return [headingParagraph(line.slice(3))];
  }

  if (line.startsWith('# ')) {
    const heading = line.slice(2);
    return [majorHeadingParagraph(heading)];
  }

  if (line.startsWith('- ')) {
    return [bodyParagraph(line)];
  }

  return [bodyParagraph(line)];
}

function majorHeadingParagraph(text) {
  const centered = text === 'Введение';
  const paragraphExtras = centered ? '<w:jc w:val="center"/>' : '<w:ind w:firstLine="708"/>';
  const runProperties = '<w:sz w:val="28"/><w:szCs w:val="28"/>';

  return `<w:p>
    <w:pPr><w:pStyle w:val="3"/><w:spacing w:line="360" w:lineRule="auto"/>${paragraphExtras}<w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function headingParagraph(text) {
  const runProperties = '<w:sz w:val="28"/><w:szCs w:val="28"/>';

  return `<w:p>
    <w:pPr><w:pStyle w:val="3"/><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLine="708"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function bodyParagraph(text) {
  const runProperties = `${timesRunProperties()}<w:sz w:val="28"/><w:szCs w:val="28"/>`;

  return `<w:p>
    <w:pPr><w:pStyle w:val="a3"/><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLine="708"/><w:jc w:val="both"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function arialRunProperties() {
  return '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>';
}

function timesRunProperties(options = {}) {
  if (options.complexOnly) {
    return '<w:rFonts w:cs="Times New Roman"/>';
  }

  return '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
}

function documentXml(body) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/>
      <w:cols w:space="708"/>
      <w:docGrid w:linePitch="360"/>
    </w:sectPr>
  </w:body>
</w:document>`;
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

async function readDocxPart(docxPath, partName) {
  if (!fs.existsSync(docxPath)) {
    return null;
  }

  return new Promise((resolve, reject) => {
    yauzl.open(docxPath, { lazyEntries: true }, (openError, zipFile) => {
      if (openError) {
        resolve(null);
        return;
      }

      zipFile.readEntry();
      zipFile.on('entry', (entry) => {
        if (entry.fileName !== partName) {
          zipFile.readEntry();
          return;
        }

        zipFile.openReadStream(entry, (streamError, stream) => {
          if (streamError) {
            zipFile.close();
            reject(streamError);
            return;
          }

          const chunks = [];
          stream.on('data', (chunk) => chunks.push(chunk));
          stream.on('end', () => {
            zipFile.close();
            resolve(Buffer.concat(chunks));
          });
          stream.on('error', reject);
        });
      });
      zipFile.on('end', () => resolve(null));
      zipFile.on('error', reject);
    });
  });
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

function fallbackStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="a">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="11">
    <w:name w:val="Текст1"/>
    <w:basedOn w:val="a"/>
    <w:pPr><w:suppressAutoHyphens/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Courier New" w:eastAsia="NSimSun" w:hAnsi="Courier New" w:cs="Courier New"/><w:kern w:val="2"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="21">
    <w:name w:val="Основной текст 21"/>
    <w:basedOn w:val="a"/>
    <w:pPr><w:suppressAutoHyphens/><w:spacing w:after="120" w:line="480" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="NSimSun" w:hAnsi="Times New Roman" w:cs="Arial"/><w:kern w:val="2"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="a"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:before="100" w:beforeAutospacing="1" w:after="100" w:afterAutospacing="1" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="2"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:b/><w:bCs/><w:sz w:val="27"/><w:szCs w:val="27"/><w:lang w:eastAsia="ru-RU"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="a3">
    <w:name w:val="Normal (Web)"/>
    <w:basedOn w:val="a"/>
    <w:pPr><w:spacing w:before="100" w:beforeAutospacing="1" w:after="100" w:afterAutospacing="1" w:line="240" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:eastAsia="ru-RU"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="a8">
    <w:name w:val="TOC Heading"/>
    <w:basedOn w:val="a"/>
    <w:pPr><w:outlineLvl w:val="9"/></w:pPr>
    <w:rPr><w:lang w:eastAsia="ru-RU"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="31">
    <w:name w:val="toc 3"/>
    <w:basedOn w:val="a"/>
    <w:pPr><w:spacing w:after="100"/><w:ind w:left="440"/></w:pPr>
  </w:style>
  <w:style w:type="character" w:styleId="a9">
    <w:name w:val="Hyperlink"/>
    <w:basedOn w:val="a"/>
    <w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr>
  </w:style>
  <w:style w:type="table" w:styleId="ae">
    <w:name w:val="Table Grid"/>
    <w:tblPr><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr>
  </w:style>
</w:styles>`;
}
