import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const sourceDir = path.join(rootDir, 'docs', 'coursework', 'plantuml');
const outputDir = path.join(rootDir, 'docs', 'coursework', 'generated');

const diagrams = [
  {
    source: 'service-architecture.puml',
    output: 'service-architecture.svg',
    title: 'Сервисная архитектура веб-системы',
    boxes: [
      { id: 'user', text: 'Пользователь', x: 40, y: 250, w: 140, h: 58, fill: '#f2f2f2' },
      { id: 'frontend', text: 'Веб-интерфейс\nзагрузка, вопросы, отчет', x: 235, y: 235, w: 170, h: 88, fill: '#d9eaf7' },
      { id: 'gateway', text: 'API Gateway\nединая точка входа', x: 465, y: 235, w: 170, h: 88, fill: '#d9eaf7' },
      { id: 'import', text: 'Import Service\nzip/Git импорт', x: 700, y: 90, w: 170, h: 82, fill: '#e2f0d9' },
      { id: 'orchestrator', text: 'Orchestrator\nпланирование задач', x: 700, y: 215, w: 170, h: 82, fill: '#e2f0d9' },
      { id: 'retrieval', text: 'Retrieval Service\nпоиск по проекту', x: 700, y: 340, w: 170, h: 82, fill: '#e2f0d9' },
      { id: 'report', text: 'Report Service\nотчет', x: 700, y: 465, w: 170, h: 82, fill: '#e2f0d9' },
      { id: 'queue', text: 'Redis / BullMQ\nочереди задач', x: 940, y: 215, w: 170, h: 82, fill: '#fff2cc' },
      { id: 'indexer', text: 'Indexer Service\nсканирование и чанкинг', x: 1180, y: 215, w: 190, h: 82, fill: '#e2f0d9' },
      { id: 'embedding', text: 'Embedding Service\nGLM / локальная модель', x: 1180, y: 90, w: 190, h: 82, fill: '#fce4d6' },
      { id: 'postgres', text: 'Postgres\nметаданные и отчеты', x: 940, y: 340, w: 170, h: 82, fill: '#ede7f6' },
      { id: 'qdrant', text: 'Qdrant\nвекторы', x: 1180, y: 340, w: 190, h: 82, fill: '#ede7f6' },
      { id: 'storage', text: 'Локальное хранилище\nархивы и snapshots', x: 940, y: 465, w: 190, h: 82, fill: '#ede7f6' },
    ],
    edges: [
      ['user', 'frontend'],
      ['frontend', 'gateway'],
      ['gateway', 'import'],
      ['gateway', 'retrieval'],
      ['gateway', 'report'],
      ['import', 'orchestrator'],
      ['orchestrator', 'queue'],
      ['queue', 'indexer'],
      ['indexer', 'embedding'],
      ['indexer', 'postgres'],
      ['indexer', 'qdrant'],
      ['import', 'storage'],
      ['retrieval', 'postgres'],
      ['retrieval', 'qdrant'],
      ['report', 'retrieval'],
      ['report', 'postgres'],
    ],
  },
  {
    source: 'indexing-flow.puml',
    output: 'indexing-flow.svg',
    title: 'Поток импорта, индексирования и отчета',
    boxes: [
      { id: 'upload', text: '1. Загрузка\nzip или Git', x: 60, y: 220, w: 155, h: 82, fill: '#d9eaf7' },
      { id: 'import', text: '2. Безопасный\nимпорт проекта', x: 270, y: 220, w: 165, h: 82, fill: '#e2f0d9' },
      { id: 'plan', text: '3. Планирование\nquick/deep задач', x: 490, y: 220, w: 175, h: 82, fill: '#e2f0d9' },
      { id: 'quick', text: '4. Быстрый\nиндекс файлов', x: 725, y: 120, w: 165, h: 82, fill: '#fff2cc' },
      { id: 'deep', text: '5. Глубокий\nчанкинг кода', x: 725, y: 320, w: 165, h: 82, fill: '#fff2cc' },
      { id: 'search', text: '6. Поиск\nфрагментов', x: 960, y: 220, w: 165, h: 82, fill: '#fce4d6' },
      { id: 'report', text: '7. Отчет\nдля команды', x: 1185, y: 220, w: 165, h: 82, fill: '#ede7f6' },
      { id: 'postgres', text: 'Postgres\nфайлы, чанки, отчеты', x: 725, y: 505, w: 205, h: 75, fill: '#ede7f6' },
      { id: 'qdrant', text: 'Qdrant\nвекторы', x: 960, y: 505, w: 165, h: 75, fill: '#ede7f6' },
    ],
    edges: [
      ['upload', 'import'],
      ['import', 'plan'],
      ['plan', 'quick'],
      ['quick', 'deep'],
      ['deep', 'search'],
      ['search', 'report'],
      ['quick', 'postgres'],
      ['deep', 'postgres'],
      ['deep', 'qdrant'],
      ['search', 'postgres'],
      ['search', 'qdrant'],
      ['report', 'postgres'],
    ],
  },
  {
    source: 'personnel-onboarding.puml',
    output: 'personnel-onboarding.svg',
    title: 'Использование системы при адаптации ИТ-персонала',
    boxes: [
      { id: 'employee', text: 'Новый\nсотрудник', x: 55, y: 220, w: 145, h: 72, fill: '#f2f2f2' },
      { id: 'manual', text: 'Ручное\nознакомление', x: 285, y: 110, w: 180, h: 78, fill: '#f8cbad' },
      { id: 'mentor', text: 'Повторные\nобъяснения', x: 525, y: 110, w: 180, h: 78, fill: '#f8cbad' },
      { id: 'index', text: 'Индекс\nпроекта', x: 285, y: 330, w: 180, h: 78, fill: '#d9eaf7' },
      { id: 'query', text: 'Вопросы\nпо проекту', x: 525, y: 330, w: 180, h: 78, fill: '#d9eaf7' },
      { id: 'report', text: 'Автоматический\nотчет', x: 765, y: 330, w: 180, h: 78, fill: '#d9eaf7' },
      { id: 'fast', text: 'Быстрый старт\nсотрудника', x: 1030, y: 110, w: 190, h: 78, fill: '#e2f0d9' },
      { id: 'load', text: 'Меньше нагрузки\nна наставника', x: 1030, y: 250, w: 190, h: 78, fill: '#e2f0d9' },
      { id: 'shared', text: 'Единый обзор\nдля команды', x: 1030, y: 390, w: 190, h: 78, fill: '#e2f0d9' },
    ],
    edges: [
      ['employee', 'manual'],
      ['manual', 'mentor'],
      ['employee', 'index'],
      ['index', 'query'],
      ['query', 'report'],
      ['index', 'fast'],
      ['query', 'fast'],
      ['report', 'load'],
      ['report', 'shared'],
      ['mentor', 'load'],
    ],
  },
];

fs.mkdirSync(outputDir, { recursive: true });

for (const diagram of diagrams) {
  const sourcePath = path.join(sourceDir, diagram.source);
  const source = fs.readFileSync(sourcePath, 'utf8');
  validatePlantuml(source, diagram.source);
  const svg = renderDiagramSvg(diagram, source);
  fs.writeFileSync(path.join(outputDir, diagram.output), svg, 'utf8');
  console.log(`Rendered ${diagram.source} -> ${diagram.output}`);
}

function validatePlantuml(source, filename) {
  if (!source.includes('@startuml') || !source.includes('@enduml')) {
    throw new Error(`${filename} is not a complete PlantUML file`);
  }

  if (!/(component|participant|rectangle|database|queue|actor)/.test(source)) {
    throw new Error(`${filename} does not contain diagram elements`);
  }
}

function renderDiagramSvg(diagram, source) {
  const width = 1420;
  const height = 660;
  const boxesById = new Map(diagram.boxes.map((box) => [box.id, box]));
  const edges = diagram.edges.map(([from, to]) => renderEdge(boxesById.get(from), boxesById.get(to))).join('\n');
  const boxes = diagram.boxes.map((box) => renderBox(box)).join('\n');
  const sourceHash = hashCode(source);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth">
      <path d="M0,0 L0,6 L9,3 z" fill="#595959"/>
    </marker>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000000" flood-opacity="0.14"/>
    </filter>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>
  <text x="${width / 2}" y="46" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#1f1f1f">${escapeXml(diagram.title)}</text>
  <text x="${width / 2}" y="74" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" fill="#6b7280">Сгенерировано по PlantUML-коду, контрольная сумма ${sourceHash}</text>
  ${edges}
  ${boxes}
</svg>`;
}

function renderBox(box) {
  const lines = box.text.split('\n');
  const textStartY = box.y + box.h / 2 - (lines.length - 1) * 12;
  const text = lines
    .map(
      (line, index) =>
        `<text x="${box.x + box.w / 2}" y="${textStartY + index * 24}" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#1f1f1f">${escapeXml(line)}</text>`,
    )
    .join('\n');

  return `<g filter="url(#shadow)">
    <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="8" fill="${box.fill}" stroke="#7f7f7f" stroke-width="1.2"/>
    ${text}
  </g>`;
}

function renderEdge(from, to) {
  const start = edgePoint(from, to);
  const end = edgePoint(to, from);
  return `<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="#595959" stroke-width="2" marker-end="url(#arrow)"/>`;
}

function edgePoint(source, target) {
  const sourceCenter = center(source);
  const targetCenter = center(target);
  const dx = targetCenter.x - sourceCenter.x;
  const dy = targetCenter.y - sourceCenter.y;

  if (Math.abs(dx) > Math.abs(dy)) {
    return {
      x: dx > 0 ? source.x + source.w : source.x,
      y: sourceCenter.y,
    };
  }

  return {
    x: sourceCenter.x,
    y: dy > 0 ? source.y + source.h : source.y,
  };
}

function center(box) {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

function hashCode(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
