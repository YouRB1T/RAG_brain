import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import yauzl from 'yauzl';
import yazl from 'yazl';

const inputPath = path.resolve(process.argv[2] ?? 'docs/coursework/vibe-rag-coursework.md');
const outputPath = path.resolve(process.argv[3] ?? 'docs/coursework/vibe-rag-coursework.docx');
const defaultTemplatePath = process.platform === 'win32' ? 'D:/Documents/КурсачКристина.docx' : '';
const templatePath = process.argv[4] ?? process.env.COURSEWORK_TEMPLATE_DOCX ?? defaultTemplatePath;
const chartDefinitions = new Map([
  [
    'analysis_time',
    {
      number: 1,
      title: 'Время первичного анализа проекта',
      unit: 'часов',
      caption: 'Рисунок 1 - Сравнение времени первичного ознакомления с проектом',
      values: [
        { label: 'Ручной анализ', value: 6, color: '#8f8f8f' },
        { label: 'Веб-система', value: 1.5, color: '#2f75b5' },
      ],
    },
  ],
  [
    'manual_actions',
    {
      number: 2,
      title: 'Количество ручных действий в сценарии ознакомления',
      unit: 'действий',
      caption: 'Рисунок 2 - Сравнение количества ручных действий сотрудника',
      values: [
        { label: 'Ручной анализ', value: 18, color: '#8f8f8f' },
        { label: 'Веб-система', value: 7, color: '#70ad47' },
      ],
    },
  ],
  [
    'onboarding_effect',
    {
      number: 3,
      title: 'Срок выхода на продуктивный старт',
      unit: 'дней',
      caption: 'Рисунок 3 - Оценка влияния системы на адаптацию сотрудника',
      values: [
        { label: 'Без системы', value: 5, color: '#8f8f8f' },
        { label: 'С системой', value: 2, color: '#4472c4' },
      ],
    },
  ],
]);
const plantumlDefinitions = new Map([
  [
    'service_architecture',
    {
      number: 4,
      caption: 'Рисунок 4 - Сервисная архитектура разрабатываемой веб-системы',
      path: 'docs/coursework/generated/service-architecture.svg',
      mediaName: 'plantuml-service-architecture.png',
      widthEmu: '6400800',
      heightEmu: '2971800',
    },
  ],
  [
    'indexing_flow',
    {
      number: 5,
      caption: 'Рисунок 5 - Поток импорта, индексирования и формирования отчета',
      path: 'docs/coursework/generated/indexing-flow.svg',
      mediaName: 'plantuml-indexing-flow.png',
      widthEmu: '6400800',
      heightEmu: '2971800',
    },
  ],
  [
    'personnel_onboarding',
    {
      number: 6,
      caption: 'Рисунок 6 - Использование системы при адаптации ИТ-персонала',
      path: 'docs/coursework/generated/personnel-onboarding.svg',
      mediaName: 'plantuml-personnel-onboarding.png',
      widthEmu: '6400800',
      heightEmu: '2971800',
    },
  ],
]);
const screenshotDefinitions = new Map([
  [
    'dashboard',
    {
      number: 7,
      caption: 'Рисунок 7 - Главный экран веб-системы после загрузки проекта',
      path: 'docs/coursework/screenshots/platform-dashboard.png',
      mediaName: 'screenshot-dashboard.png',
      widthEmu: '6400800',
      heightEmu: '3600450',
    },
  ],
  [
    'query_report',
    {
      number: 8,
      caption: 'Рисунок 8 - Результаты поиска и блок отчета в интерфейсе',
      path: 'docs/coursework/screenshots/platform-query-report.png',
      mediaName: 'screenshot-query-report.png',
      widthEmu: '6400800',
      heightEmu: '3600450',
    },
  ],
]);

const source = fs.readFileSync(inputPath, 'utf8');
const coursework = parseCoursework(source);
const usedFigureIds = collectUsedFigureIds(coursework.bodyLines);
const usedPlantumlIds = collectMarkerIds(coursework.bodyLines, 'PLANTUML', plantumlDefinitions);
const usedScreenshotIds = collectMarkerIds(coursework.bodyLines, 'SCREENSHOT', screenshotDefinitions);
const templateStyles = templatePath ? await readDocxPart(templatePath, 'word/styles.xml') : null;
const templateNumbering = templatePath ? await readDocxPart(templatePath, 'word/numbering.xml') : null;
const preparedPngMedia = await preparePngMedia(usedFigureIds, usedPlantumlIds);
const documentBody = renderDocumentBody(coursework);

const zip = new yazl.ZipFile();
zip.addBuffer(Buffer.from(contentTypesXml(), 'utf8'), '[Content_Types].xml');
zip.addBuffer(Buffer.from(rootRelsXml(), 'utf8'), '_rels/.rels');
zip.addBuffer(Buffer.from(documentRelsXml(usedFigureIds, usedPlantumlIds, usedScreenshotIds), 'utf8'), 'word/_rels/document.xml.rels');
zip.addBuffer(templateStyles ?? Buffer.from(fallbackStylesXml(), 'utf8'), 'word/styles.xml');
zip.addBuffer(Buffer.from(settingsXml(), 'utf8'), 'word/settings.xml');
zip.addBuffer(templateNumbering ?? Buffer.from(numberingXml(), 'utf8'), 'word/numbering.xml');
zip.addBuffer(Buffer.from(documentXml(documentBody), 'utf8'), 'word/document.xml');
for (const media of preparedPngMedia) {
  zip.addBuffer(fs.readFileSync(media.path), `word/media/${media.mediaName}`);
}
for (const screenshotId of usedScreenshotIds) {
  const definition = screenshotDefinitions.get(screenshotId);
  zip.addBuffer(fs.readFileSync(path.resolve(definition.path)), `word/media/${definition.mediaName}`);
}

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

function collectUsedFigureIds(lines) {
  return collectMarkerIds(lines, 'FIGURE', chartDefinitions);
}

function collectMarkerIds(lines, marker, definitions) {
  const ids = [];
  for (const line of lines) {
    const prefix = `[${marker}:`;
    if (!line.startsWith(prefix)) {
      continue;
    }

    const endIndex = line.indexOf(']');
    const id = endIndex === -1 ? '' : line.slice(prefix.length, endIndex).trim();
    if (definitions.has(id) && !ids.includes(id)) {
      ids.push(id);
    }
  }

  return ids;
}

async function preparePngMedia(figureIds, plantumlIds) {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'coursework-doc-assets-'));
  const media = [];

  for (const figureId of figureIds) {
    const svg = chartSvg(chartDefinitions.get(figureId));
    const mediaName = `figure-${figureId}.png`;
    const outputPath = path.join(tempRoot, mediaName);
    await renderSvgToPng({ svg, outputPath, width: 900, height: 450 });
    media.push({ mediaName, path: outputPath });
  }

  for (const plantumlId of plantumlIds) {
    const definition = plantumlDefinitions.get(plantumlId);
    const svg = fs.readFileSync(path.resolve(definition.path), 'utf8');
    const size = extractSvgSize(svg);
    const outputPath = path.join(tempRoot, definition.mediaName);
    await renderSvgToPng({ svg, outputPath, width: size.width, height: size.height });
    media.push({ mediaName: definition.mediaName, path: outputPath });
  }

  return media;
}

function renderSvgToPng({ svg, outputPath, width, height }) {
  const chromePath = findBrowserExecutable();
  const svgPath = `${outputPath}.svg`;
  const profileDir = `${outputPath}-profile`;

  fs.writeFileSync(svgPath, svg, 'utf8');
  fs.mkdirSync(profileDir, { recursive: true });

  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--disable-extensions',
    '--hide-scrollbars',
    `--user-data-dir=${profileDir}`,
    `--window-size=${Math.ceil(width)},${Math.ceil(height)}`,
    `--screenshot=${outputPath}`,
    pathToFileURL(svgPath).href,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(chromePath, args, { stdio: 'ignore' });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`SVG to PNG conversion failed with exit code ${code}`));
    });
  });
}

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);

  const executable = candidates.find((candidate) => fs.existsSync(candidate));
  if (!executable) {
    throw new Error('Chrome or Edge executable is required to render coursework images as PNG');
  }

  return executable;
}

function extractSvgSize(svg) {
  const width = Number(/<svg[^>]+width="([0-9.]+)"/.exec(svg)?.[1] ?? 900);
  const height = Number(/<svg[^>]+height="([0-9.]+)"/.exec(svg)?.[1] ?? 450);
  return {
    width: Number.isFinite(width) && width > 0 ? width : 900,
    height: Number.isFinite(height) && height > 0 ? height : 450,
  };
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

  if (line.startsWith('[FIGURE:')) {
    const endIndex = line.indexOf(']');
    const id = endIndex === -1 ? '' : line.slice('[FIGURE:'.length, endIndex).trim();
    return chartDefinitions.has(id) ? [figureBlock(id)] : [];
  }

  if (line.startsWith('[PLANTUML:')) {
    const endIndex = line.indexOf(']');
    const id = endIndex === -1 ? '' : line.slice('[PLANTUML:'.length, endIndex).trim();
    return plantumlDefinitions.has(id) ? [assetBlock(id, plantumlDefinitions)] : [];
  }

  if (line.startsWith('[SCREENSHOT:')) {
    const endIndex = line.indexOf(']');
    const id = endIndex === -1 ? '' : line.slice('[SCREENSHOT:'.length, endIndex).trim();
    return screenshotDefinitions.has(id) ? [assetBlock(id, screenshotDefinitions)] : [];
  }

  if (line.startsWith('[CODE:')) {
    const endIndex = line.indexOf(']');
    const payload = endIndex === -1 ? '' : line.slice('[CODE:'.length, endIndex).trim();
    const listing = payload ? parseCodeListingPayload(payload) : null;
    return listing ? codeListingBlock(listing) : [];
  }

  if (line.startsWith('[CODE_SNIPPET:')) {
    const endIndex = line.indexOf(']');
    const payload = endIndex === -1 ? '' : line.slice('[CODE_SNIPPET:'.length, endIndex).trim();
    const listing = payload ? parseCodeSnippetPayload(payload) : null;
    return listing ? codeListingBlock(listing) : [];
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
    return [bulletParagraph(line.slice(2).trim())];
  }

  const numberedMatch = /^(\d+)\.\s+(.+)$/.exec(line);
  if (numberedMatch) {
    return [numberedParagraph(numberedMatch[2].trim())];
  }

  return [bodyParagraph(line)];
}

function figureBlock(id) {
  const definition = chartDefinitions.get(id);
  return [figureImageParagraph(id, definition), figureCaptionParagraph(definition.caption)].join('\n');
}

function figureImageParagraph(id, definition) {
  const relationshipId = chartRelationshipId(id);
  const filename = `figure-${id}.svg`;
  const cx = '5486400';
  const cy = '2743200';

  return imageParagraph({ relationshipId, filename, docPrId: definition.number, caption: definition.caption, cx, cy });
}

function assetBlock(id, definitions) {
  const definition = definitions.get(id);
  return [
    imageParagraph({
      relationshipId: assetRelationshipId(id, definition),
      filename: definition.mediaName,
      docPrId: definition.number,
      caption: definition.caption,
      cx: definition.widthEmu,
      cy: definition.heightEmu,
    }),
    figureCaptionParagraph(definition.caption),
  ].join('\n');
}

function imageParagraph({ relationshipId, filename, docPrId, caption, cx, cy }) {
  return `<w:p>
    <w:pPr><w:jc w:val="center"/></w:pPr>
    <w:r>
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="${cx}" cy="${cy}"/>
          <wp:docPr id="${docPrId}" name="${escapeXml(caption)}"/>
          <wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
          <a:graphic>
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:pic>
                <pic:nvPicPr>
                  <pic:cNvPr id="${docPrId}" name="${filename}"/>
                  <pic:cNvPicPr/>
                </pic:nvPicPr>
                <pic:blipFill>
                  <a:blip r:embed="${relationshipId}"/>
                  <a:stretch><a:fillRect/></a:stretch>
                </pic:blipFill>
                <pic:spPr>
                  <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
                  <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                </pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>
  </w:p>`;
}

function figureCaptionParagraph(caption) {
  const runProperties = `${timesRunProperties()}<w:sz w:val="24"/><w:szCs w:val="24"/>`;

  return `<w:p>
    <w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(caption)}</w:t></w:r>
  </w:p>`;
}

function parseCodeListingPayload(payload) {
  const { location, caption } = splitListingPayload(payload);
  return { codePath: location, caption };
}

function parseCodeSnippetPayload(payload) {
  const { location, caption } = splitListingPayload(payload);
  const match = /^(.*):(\d+):(\d+)$/.exec(location);
  if (!match) {
    return null;
  }

  const startLine = Number(match[2]);
  const endLine = Number(match[3]);
  if (!Number.isInteger(startLine) || !Number.isInteger(endLine) || startLine < 1 || endLine < startLine) {
    return null;
  }

  return {
    codePath: match[1],
    startLine,
    endLine,
    caption
  };
}

function splitListingPayload(payload) {
  const separatorIndex = payload.indexOf('|');
  return {
    location: (separatorIndex === -1 ? payload : payload.slice(0, separatorIndex)).trim(),
    caption: separatorIndex === -1 ? '' : payload.slice(separatorIndex + 1).trim()
  };
}

function codeListingBlock({ codePath, startLine, endLine, caption }) {
  const absolutePath = path.resolve(codePath);
  if (!fs.existsSync(absolutePath)) {
    return [bodyParagraph(`Листинг не найден: ${codePath}`)];
  }

  const lines = fs.readFileSync(absolutePath, 'utf8').split(/\r?\n/);
  const selectedLines =
    startLine && endLine ? lines.slice(startLine - 1, Math.min(endLine, lines.length)) : lines;
  const title = codeListingTitle(caption || `Листинг - ${codePath.replaceAll('\\', '/')}`);
  const listing = selectedLines.map((line) => codeParagraph(line)).join('\n');
  return [title, listing];
}

function codeListingTitle(text) {
  const runProperties = `${timesRunProperties()}<w:b/><w:sz w:val="24"/><w:szCs w:val="24"/>`;

  return `<w:p>
    <w:pPr><w:spacing w:before="120" w:after="80" w:line="300" w:lineRule="auto"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t>${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function codeParagraph(line) {
  const runProperties = '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="18"/><w:szCs w:val="18"/>';

  return `<w:p>
    <w:pPr><w:spacing w:after="0" w:line="220" w:lineRule="auto"/><w:rPr>${runProperties}</w:rPr></w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>
  </w:p>`;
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

function bulletParagraph(text) {
  const runProperties = `${timesRunProperties()}<w:sz w:val="28"/><w:szCs w:val="28"/>`;

  return `<w:p>
    <w:pPr>
      <w:pStyle w:val="a3"/>
      <w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>
      <w:spacing w:line="360" w:lineRule="auto"/>
      <w:jc w:val="both"/>
      <w:rPr>${runProperties}</w:rPr>
    </w:pPr>
    <w:r><w:rPr>${runProperties}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>
  </w:p>`;
}

function numberedParagraph(text) {
  const runProperties = `${timesRunProperties()}<w:sz w:val="28"/><w:szCs w:val="28"/>`;

  return `<w:p>
    <w:pPr>
      <w:pStyle w:val="af"/>
      <w:numPr><w:ilvl w:val="0"/><w:numId w:val="10"/></w:numPr>
      <w:spacing w:line="360" w:lineRule="auto"/>
      <w:jc w:val="both"/>
      <w:rPr>${runProperties}</w:rPr>
    </w:pPr>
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

function chartRelationshipId(id) {
  return `rIdFigure${chartDefinitions.get(id).number}`;
}

function assetRelationshipId(id, definition) {
  return `rIdAsset${definition.number}${id.replaceAll('_', '')}`;
}

function chartSvg(definition) {
  const width = 900;
  const height = 450;
  const chartX = 110;
  const chartY = 90;
  const chartWidth = 670;
  const chartHeight = 240;
  const maxValue = Math.max(...definition.values.map((item) => item.value));
  const scaleMax = Math.ceil(maxValue * 1.2);
  const barWidth = 170;
  const gap = 130;
  const firstX = chartX + 105;
  const baseline = chartY + chartHeight;
  const gridLines = [0, 0.25, 0.5, 0.75, 1];

  const grid = gridLines
    .map((ratio) => {
      const y = baseline - chartHeight * ratio;
      const value = Math.round(scaleMax * ratio * 10) / 10;
      return `<line x1="${chartX}" y1="${y}" x2="${chartX + chartWidth}" y2="${y}" stroke="#d9d9d9" stroke-width="1"/>
        <text x="${chartX - 12}" y="${y + 5}" text-anchor="end" font-size="18" fill="#595959">${escapeXml(formatNumber(value))}</text>`;
    })
    .join('\n');

  const bars = definition.values
    .map((item, index) => {
      const barHeight = (item.value / scaleMax) * chartHeight;
      const x = firstX + index * (barWidth + gap);
      const y = baseline - barHeight;
      const labelLines = splitChartLabel(item.label);
      const label = labelLines
        .map((line, lineIndex) => `<tspan x="${x + barWidth / 2}" dy="${lineIndex === 0 ? 0 : 22}">${escapeXml(line)}</tspan>`)
        .join('');

      return `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" fill="${item.color}" rx="4"/>
        <text x="${x + barWidth / 2}" y="${y - 12}" text-anchor="middle" font-size="24" font-weight="700" fill="#1f1f1f">${escapeXml(formatNumber(item.value))}</text>
        <text x="${x + barWidth / 2}" y="${baseline + 32}" text-anchor="middle" font-size="20" fill="#333333">${label}</text>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>
  <text x="${width / 2}" y="42" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="#1f1f1f">${escapeXml(definition.title)}</text>
  <text x="${width / 2}" y="72" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#595959">Сравнение ручного сценария и сценария с веб-системой, ${escapeXml(definition.unit)}</text>
  <g font-family="Arial, sans-serif">
    ${grid}
    <line x1="${chartX}" y1="${baseline}" x2="${chartX + chartWidth}" y2="${baseline}" stroke="#595959" stroke-width="2"/>
    <line x1="${chartX}" y1="${chartY}" x2="${chartX}" y2="${baseline}" stroke="#595959" stroke-width="2"/>
    ${bars}
  </g>
</svg>`;
}

function splitChartLabel(label) {
  const words = label.split(' ');
  if (words.length <= 1) {
    return [label];
  }

  const midpoint = Math.ceil(words.length / 2);
  return [words.slice(0, midpoint).join(' '), words.slice(midpoint).join(' ')];
}

function formatNumber(value) {
  return Number.isInteger(value) ? String(value) : String(value).replace('.', ',');
}

function documentXml(body) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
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
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`;
}

function rootRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
}

function documentRelsXml(figureIds, plantumlIds, screenshotIds) {
  const imageRelationships = figureIds
    .map(
      (id) =>
        `  <Relationship Id="${chartRelationshipId(id)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/figure-${id}.png"/>`,
    )
    .concat(
      plantumlIds.map((id) => {
        const definition = plantumlDefinitions.get(id);
        return `  <Relationship Id="${assetRelationshipId(id, definition)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${definition.mediaName}"/>`;
      }),
    )
    .concat(
      screenshotIds.map((id) => {
        const definition = screenshotDefinitions.get(id);
        return `  <Relationship Id="${assetRelationshipId(id, definition)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${definition.mediaName}"/>`;
      }),
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${imageRelationships}
  <Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>`;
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

function numberingXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0">
    <w:multiLevelType w:val="multilevel"/>
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val=""/>
      <w:lvlJc w:val="left"/>
      <w:pPr>
        <w:tabs><w:tab w:val="num" w:pos="720"/></w:tabs>
        <w:ind w:left="720" w:hanging="360"/>
      </w:pPr>
      <w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol" w:hint="default"/><w:b/><w:sz w:val="20"/></w:rPr>
    </w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="8">
    <w:multiLevelType w:val="hybridMultilevel"/>
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="decimal"/>
      <w:lvlText w:val="%1."/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>
    </w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="10"><w:abstractNumId w:val="8"/></w:num>
</w:numbering>`;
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
  <w:style w:type="paragraph" w:styleId="af">
    <w:name w:val="List Paragraph"/>
    <w:basedOn w:val="a"/>
    <w:pPr><w:spacing w:line="360" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:eastAsia="ru-RU"/></w:rPr>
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
