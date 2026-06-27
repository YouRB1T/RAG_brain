import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = "docs/presentation";
mkdirSync(outDir, { recursive: true });

const W = 2200;
const H = 1280;

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function text(cls, x, y, value, anchor = "middle") {
  return `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${esc(value)}</text>`;
}

function multiline(cls, x, y, lines, anchor = "middle", gap = 26) {
  return lines.map((line, index) => text(cls, x, y + index * gap, line, anchor)).join("\n");
}

function rect(cls, x, y, w, h, rx = 16) {
  return `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
}

function pill(x, y, w, label, kind = "green") {
  const cls = kind === "orange" ? "pill-orange-text" : kind === "gray" ? "pill-gray-text" : "pill-text";
  return `${rect("pill", x, y, w, 34, 10)}
${text(cls, x + w / 2, y + 23, label)}`;
}

function card({ x, y, w, h, title, body = [], kind = "box", num, titleSize = "card-title" }) {
  const hasNum = num !== undefined;
  const titleX = hasNum ? x + 66 : x + w / 2;
  const titleAnchor = hasNum ? "start" : "middle";
  const titleY = y + 46;
  const bodyY = y + 80;
  const circle = hasNum
    ? `<circle class="${kind === "queue" ? "num-orange" : "num"}" cx="${x + 34}" cy="${y + 38}" r="20"/>
${text("num-text", x + 34, y + 45, num)}`
    : "";
  return `${rect(kind, x, y, w, h)}
${circle}
${text(titleSize, titleX, titleY, title, titleAnchor)}
${multiline("card-body", x + w / 2, bodyY, body)}`;
}

function arrowPath(d, cls = "arrow") {
  return `<path class="${cls}" d="${d}"/>`;
}

function arrow(x1, y1, x2, y2, cls = "arrow") {
  return arrowPath(`M${x1} ${y1} H${x2}`, cls);
}

function lane(y, h, title, note) {
  return `${rect("lane", 36, y, 2128, h, 26)}
${text("lane-title", 76, y + 46, title, "start")}`;
}

function base(title, subtitle, body) {
  const content = body.trim();
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">
  <title id="title">${esc(title)}</title>
  <desc id="desc">${esc(subtitle)}</desc>
  <defs>
    <marker id="arrow-green" markerWidth="13" markerHeight="13" refX="11" refY="6" orient="auto" markerUnits="strokeWidth">
      <path d="M1,1 L12,6 L1,12 Z" fill="#0F6B5A"/>
    </marker>
    <marker id="arrow-orange" markerWidth="13" markerHeight="13" refX="11" refY="6" orient="auto" markerUnits="strokeWidth">
      <path d="M1,1 L12,6 L1,12 Z" fill="#B7671E"/>
    </marker>
    <marker id="arrow-gray" markerWidth="13" markerHeight="13" refX="11" refY="6" orient="auto" markerUnits="strokeWidth">
      <path d="M1,1 L12,6 L1,12 Z" fill="#65736F"/>
    </marker>
    <filter id="shadow" x="-10%" y="-16%" width="120%" height="132%">
      <feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#0E1B18" flood-opacity="0.14"/>
    </filter>
    <style>
      .bg { fill: #FFFFFF; }
      .lane { fill: #F7FAF8; stroke: #D7E4DE; stroke-width: 2; }
      .title { font: 800 34px Arial, sans-serif; fill: #0F241F; }
      .subtitle { font: 500 20px Arial, sans-serif; fill: #596A66; }
      .lane-title { font: 800 24px Arial, sans-serif; fill: #0F241F; }
      .lane-note { font: 500 17px Arial, sans-serif; fill: #596A66; }
      .box { fill: #FFFFFF; stroke: #D5E2DC; stroke-width: 2.6; filter: url(#shadow); }
      .soft { fill: #EAF7F2; stroke: #A7D9C7; stroke-width: 2.8; filter: url(#shadow); }
      .queue { fill: #FFF0DB; stroke: #E2A35B; stroke-width: 2.8; filter: url(#shadow); }
      .store { fill: #E8F1FB; stroke: #AFC6E8; stroke-width: 2.6; filter: url(#shadow); }
      .vector { fill: #F1ECFF; stroke: #C9BAF3; stroke-width: 2.6; filter: url(#shadow); }
      .result { fill: #E8F7F2; stroke: #9FD8C4; stroke-width: 2.8; filter: url(#shadow); }
      .model { fill: #0E1B18; stroke: #0E1B18; stroke-width: 2.6; filter: url(#shadow); }
      .note { fill: #FFFFFF; stroke: #D7E4DE; stroke-width: 2; filter: url(#shadow); }
      .num { fill: #0F6B5A; }
      .num-orange { fill: #B7671E; }
      .num-text { font: 800 18px Arial, sans-serif; fill: #FFFFFF; }
      .card-title { font: 800 24px Arial, sans-serif; fill: #0F241F; }
      .card-title-small { font: 800 21px Arial, sans-serif; fill: #0F241F; }
      .card-title-light { font: 800 24px Arial, sans-serif; fill: #FFFFFF; }
      .card-body { font: 400 18px Arial, sans-serif; fill: #4F615D; }
      .card-body-light { font: 400 17px Arial, sans-serif; fill: #DCE8E4; }
      .arrow { fill: none; stroke: #0F6B5A; stroke-width: 4; marker-end: url(#arrow-green); }
      .queue-arrow { fill: none; stroke: #B7671E; stroke-width: 4; marker-end: url(#arrow-orange); }
      .data-arrow { fill: none; stroke: #0F6B5A; stroke-width: 3.4; marker-end: url(#arrow-green); }
      .status-arrow { fill: none; stroke: #65736F; stroke-width: 3; stroke-dasharray: 10 9; marker-end: url(#arrow-gray); }
      .pill { fill: #FFFFFF; stroke: #D7E4DE; stroke-width: 1.6; }
      .pill-text { font: 800 16px Arial, sans-serif; fill: #0F6B5A; }
      .pill-orange-text { font: 800 16px Arial, sans-serif; fill: #B7671E; }
      .pill-gray-text { font: 800 16px Arial, sans-serif; fill: #596A66; }
      .legend-bg { fill: #F7FAF8; stroke: #D7E4DE; stroke-width: 1.8; }
      .legend { font: 500 19px Arial, sans-serif; fill: #384A46; }
    </style>
  </defs>
  <rect class="bg" x="0" y="0" width="${W}" height="${H}"/>
  ${text("title", 70, 70, title, "start")}
  ${text("subtitle", 70, 108, subtitle, "start")}
${content}
</svg>
`;
}

function writeDiagram(fileName, title, subtitle, body) {
  writeFileSync(join(outDir, `${fileName}.svg`), base(title, subtitle, body), "utf8");
}

writeDiagram(
  "data-stores-diagram",
  "Хранилища данных",
  "Где лежат исходники, метаданные, очереди, векторы и готовые артефакты отчета.",
  `
${lane(145, 820, "Каждое хранилище отвечает за свой тип данных", "Сервисы не смешивают файлы, статусы, очереди и векторы.")}
${rect("note", 90, 240, 430, 255, 18)}
${text("card-title", 305, 282, "Local Storage")}
${pill(130, 315, 120, "Import")}
${pill(280, 315, 120, "Indexer")}
${pill(205, 375, 120, "Report")}
${text("card-body", 305, 455, "читает и записывает файлы проекта")}
${pill(212, 520, 185, "source files")}
${arrowPath("M305 495 V640", "data-arrow")}
${card({ x: 90, y: 640, w: 430, h: 210, title: "Local Storage", body: ["загруженные архивы", "source snapshots", "PDF/Markdown отчеты"], kind: "store" })}

${rect("note", 610, 240, 430, 255, 18)}
${text("card-title", 825, 282, "Postgres")}
${pill(650, 315, 120, "Import")}
${pill(800, 315, 120, "Indexer")}
${pill(950, 315, 120, "Report")}
${pill(690, 375, 160, "Orchestrator")}
${pill(870, 375, 140, "Retrieval")}
${text("card-body", 825, 455, "каноническое состояние и связи")}
${pill(735, 520, 180, "metadata")}
${arrowPath("M825 495 V640", "data-arrow")}
${card({ x: 610, y: 640, w: 430, h: 210, title: "Postgres", body: ["projects, imports, jobs", "files, chunks, reports", "query history, progress"], kind: "store" })}

${rect("note", 1130, 240, 430, 255, 18)}
${text("card-title", 1345, 282, "Redis/BullMQ")}
${pill(1185, 315, 160, "Orchestrator")}
${pill(1370, 315, 130, "Indexer")}
${pill(1280, 375, 120, "Report")}
${text("card-body", 1345, 455, "временные фоновые задания")}
${pill(1245, 520, 210, "background jobs", "orange")}
${arrowPath("M1345 495 V640", "queue-arrow")}
${card({ x: 1130, y: 640, w: 430, h: 210, title: "Redis/BullMQ", body: ["quick-index queue", "deep-index queue", "report queue"], kind: "queue" })}

${rect("note", 1650, 240, 430, 255, 18)}
${text("card-title", 1865, 282, "Qdrant")}
${pill(1755, 315, 130, "Indexer")}
${pill(1910, 315, 140, "Retrieval")}
${text("card-body", 1865, 455, "семантический поисковый слой")}
${pill(1780, 520, 170, "vectors")}
${arrowPath("M1865 495 V640", "data-arrow")}
${card({ x: 1650, y: 640, w: 430, h: 210, title: "Qdrant", body: ["chunk vectors", "compact payload", "project/file filters"], kind: "vector" })}

${lane(1040, 170, "Правило чтения данных", "Frontend не ходит напрямую в базы: пользователь работает через API Gateway.")}
${rect("legend-bg", 76, 1135, 2048, 44, 12)}
${text("legend", 102, 1164, "Итог: Postgres хранит состояние и связи, Local Storage хранит файлы, Redis/BullMQ держит временные задания, Qdrant ускоряет семантический поиск.", "start")}
`
);

writeDiagram(
  "code-indexing-chunking-diagram",
  "Индексация и чанкинг исходного кода",
  "Как проект превращается из архива или Git snapshot в файлы, чанки, эмбеддинги и векторный индекс.",
  `
${lane(145, 400, "Quick index: быстро понять состав проекта", "На первом этапе сервис читает snapshot, применяет правила исключения и сохраняет карту файлов.")}
${card({ x: 90, y: 265, w: 260, h: 116, title: "Redis/BullMQ", body: ["quick-index", "job"], kind: "queue", num: 1 })}
${card({ x: 430, y: 265, w: 270, h: 116, title: "Local Storage", body: ["source snapshot", "zip/Git import"], kind: "store", num: 2 })}
${card({ x: 780, y: 265, w: 290, h: 116, title: "Scanner", body: ["ignore rules", "size/binary filters"], kind: "box", num: 3 })}
${card({ x: 1150, y: 265, w: 300, h: 116, title: "File metadata", body: ["path, language", "hash, priority"], kind: "box", num: 4 })}
${card({ x: 1530, y: 265, w: 300, h: 116, title: "Postgres", body: ["files table", "job progress"], kind: "store", num: 5 })}
${arrow(350, 323, 430, 323, "queue-arrow")}
${pill(356, 220, 120, "job", "orange")}
${arrow(700, 323, 780, 323)}
${pill(708, 220, 142, "read files")}
${arrow(1070, 323, 1150, 323)}
${pill(1082, 220, 134, "scan result")}
${arrow(1450, 323, 1530, 323)}
${pill(1460, 220, 118, "upsert")}

${lane(595, 510, "Deep index: сделать чанки и векторы", "После quick-index worker режет исходный код на стабильные чанки с line ranges и индексирует только изменившиеся фрагменты.")}
${card({ x: 90, y: 735, w: 260, h: 116, title: "Redis/BullMQ", body: ["deep-index", "job"], kind: "queue", num: 1 })}
${card({ x: 430, y: 735, w: 270, h: 116, title: "Read files", body: ["приоритет README,", "config, entrypoints"], kind: "box", num: 2 })}
${card({ x: 780, y: 735, w: 290, h: 116, title: "Line chunker", body: ["line budget", "char budget"], kind: "box", num: 3 })}
${card({ x: 1150, y: 735, w: 300, h: 116, title: "Chunks", body: ["stable id", "text + line range"], kind: "box", num: 4 })}
${card({ x: 1530, y: 735, w: 300, h: 116, title: "Embedding", body: ["Ollama/GLM", "changed chunks only"], kind: "box", num: 5 })}
${card({ x: 1900, y: 735, w: 210, h: 116, title: "Qdrant", body: ["vectors", "payload"], kind: "vector", num: 6 })}
${arrow(350, 793, 430, 793, "queue-arrow")}
${pill(356, 690, 120, "job", "orange")}
${arrow(700, 793, 780, 793)}
${pill(704, 690, 148, "file content")}
${arrow(1070, 793, 1150, 793)}
${pill(1088, 690, 116, "chunks")}
${arrow(1450, 793, 1530, 793)}
${pill(1456, 690, 152, "texts batch")}
${arrow(1830, 793, 1900, 793)}
${pill(1834, 690, 100, "vectors")}
${arrowPath("M1300 851 V960 H1680 V851", "data-arrow")}
${pill(1378, 943, 214, "save chunks in Postgres")}

${rect("legend-bg", 76, 1160, 2048, 44, 12)}
${text("legend", 102, 1189, "Итог: quick-index дает карту проекта, deep-index делает чанки с устойчивыми id, затем эмбеддинги попадают в Qdrant, а текст и статус остаются в Postgres.", "start")}
`
);

writeDiagram(
  "hybrid-search-answer-diagram",
  "Гибридный поиск и генерация ответов",
  "Как вопрос пользователя превращается в evidence, объединяющий лексические совпадения и векторный поиск.",
  `
${lane(145, 360, "Запрос пользователя", "Frontend отправляет вопрос через API Gateway, а Retrieval Service решает, какие источники evidence использовать.")}
${card({ x: 90, y: 260, w: 260, h: 116, title: "Frontend", body: ["вопрос по проекту", "или истории"], kind: "soft", num: 1 })}
${card({ x: 430, y: 260, w: 270, h: 116, title: "API Gateway", body: ["POST /query", "projectId"], kind: "box", num: 2 })}
${card({ x: 780, y: 260, w: 300, h: 116, title: "Retrieval", body: ["нормализация", "и стратегия поиска"], kind: "box", num: 3 })}
${card({ x: 1190, y: 215, w: 300, h: 96, title: "Embedding", body: ["query vector", "если включено"], kind: "box", num: 4 })}
${card({ x: 1600, y: 260, w: 420, h: 116, title: "Evidence candidates", body: ["результаты двух поисков", "готовы к объединению"], kind: "result" })}
${arrow(350, 318, 430, 318)}
${pill(360, 215, 100, "HTTP")}
${arrow(700, 318, 780, 318)}
${pill(714, 215, 126, "request")}
${arrowPath("M1080 300 H1190", "data-arrow")}
${pill(1092, 215, 116, "embed")}
${arrowPath("M1490 264 C1545 264, 1545 318, 1600 318", "data-arrow")}
${pill(1506, 215, 142, "query vector")}

${lane(555, 360, "Два источника поиска", "Лексический поиск работает по Postgres, векторный поиск работает по Qdrant; при отсутствии эмбеддингов остается lexical fallback.")}
${card({ x: 250, y: 675, w: 430, h: 130, title: "Postgres lexical", body: ["chunk text + metadata", "path, language, line range"], kind: "store" })}
${card({ x: 880, y: 675, w: 430, h: 130, title: "Qdrant vector", body: ["semantic nearest chunks", "compact payload filters"], kind: "vector" })}
${card({ x: 1510, y: 675, w: 430, h: 130, title: "Merge + rerank", body: ["убрать дубли", "отсортировать evidence"], kind: "box" })}
${arrowPath("M930 376 V625 H465 V675", "data-arrow")}
${pill(588, 610, 160, "lexical terms")}
${arrowPath("M1340 311 V625 H1095 V675", "data-arrow")}
${pill(1128, 610, 154, "vector query")}
${arrow(680, 740, 880, 740)}
${pill(710, 642, 138, "fallback path")}
${arrow(1310, 740, 1510, 740)}
${pill(1350, 642, 126, "matches")}

${lane(965, 190, "Ответ и сохранение истории", "Ответ генерируется только на основе найденных evidence; исходные чанки остаются видимыми в интерфейсе.")}
${card({ x: 250, y: 1030, w: 430, h: 100, title: "Evidence", body: ["файлы, строки, фрагменты"], kind: "result" })}
${card({ x: 880, y: 1030, w: 430, h: 100, title: "GLM answer", body: ["краткий ответ + citations"], kind: "box" })}
${card({ x: 1510, y: 1030, w: 430, h: 100, title: "UI + history", body: ["ответ, chunks, query history"], kind: "soft" })}
${arrowPath("M1725 805 V1030", "data-arrow")}
${pill(1745, 900, 124, "evidence")}
${arrow(680, 1080, 880, 1080)}
${arrow(1310, 1080, 1510, 1080)}
${rect("legend-bg", 76, 1198, 2048, 44, 12)}
${text("legend", 102, 1227, "Итог: гибридный поиск объединяет точные совпадения из Postgres и смысловые совпадения из Qdrant, а ответ формируется только с привязкой к найденным фрагментам.", "start")}
`
);

writeDiagram(
  "automatic-report-diagram",
  "Автоматический отчет",
  "Как отчет создается фоновым заданием, собирает evidence и превращается в готовые документы.",
  `
${lane(145, 345, "Создание задания", "Пользователь запускает отчет, backend сразу возвращает reportId, а тяжелая работа уходит в очередь.")}
${card({ x: 90, y: 260, w: 260, h: 116, title: "Frontend", body: ["кнопка", "создать отчет"], kind: "soft", num: 1 })}
${card({ x: 430, y: 260, w: 270, h: 116, title: "API Gateway", body: ["POST /report", "projectId"], kind: "box", num: 2 })}
${card({ x: 780, y: 260, w: 300, h: 116, title: "Report Service", body: ["создает запись", "и progress"], kind: "box", num: 3 })}
${card({ x: 1190, y: 260, w: 300, h: 116, title: "Postgres", body: ["reports row", "pending status"], kind: "store", num: 4 })}
${card({ x: 1600, y: 260, w: 300, h: 116, title: "Redis/BullMQ", body: ["report job", "background work"], kind: "queue", num: 5 })}
${arrow(350, 318, 430, 318)}
${pill(360, 215, 100, "HTTP")}
${arrow(700, 318, 780, 318)}
${pill(712, 215, 128, "create")}
${arrow(1080, 318, 1190, 318)}
${pill(1092, 215, 120, "status")}
${arrow(1490, 318, 1600, 318, "queue-arrow")}
${pill(1500, 215, 116, "enqueue", "orange")}

${lane(535, 375, "Выполнение отчета", "Worker последовательно вызывает Retrieval Service по темам отчета и передает найденные evidence в генератор документов.")}
${card({ x: 90, y: 665, w: 280, h: 116, title: "Report Worker", body: ["читает job", "из очереди"], kind: "queue", num: 1 })}
${card({ x: 470, y: 665, w: 300, h: 116, title: "Retrieval", body: ["overview", "architecture, API"], kind: "box", num: 2 })}
${card({ x: 870, y: 665, w: 320, h: 116, title: "Evidence set", body: ["chunks, file paths", "line ranges"], kind: "result", num: 3 })}
${card({ x: 1290, y: 665, w: 320, h: 116, title: "Generator", body: ["Markdown/PDF", "с короткими цитатами"], kind: "box", num: 4 })}
${card({ x: 1710, y: 665, w: 320, h: 116, title: "Progress", body: ["completed/total", "document metadata"], kind: "store", num: 5 })}
${arrow(370, 723, 470, 723, "queue-arrow")}
${pill(388, 620, 100, "run", "orange")}
${arrow(770, 723, 870, 723)}
${pill(790, 620, 128, "queries")}
${arrow(1190, 723, 1290, 723)}
${pill(1210, 620, 122, "evidence")}
${arrow(1610, 723, 1710, 723)}
${pill(1630, 620, 116, "update")}

${lane(955, 190, "Готовые артефакты", "Документы сохраняются в storage, а Postgres хранит статусы, ссылки и список файлов для UI.")}
${card({ x: 90, y: 1020, w: 390, h: 100, title: "Local Storage", body: ["reports/project/reportId/*.pdf"], kind: "store" })}
${card({ x: 620, y: 1020, w: 390, h: 100, title: "Postgres", body: ["artifacts, progress, document list"], kind: "store" })}
${card({ x: 1150, y: 1020, w: 430, h: 100, title: "7 документов", body: ["overview, flow, architecture, data, API, deploy, risks"], kind: "result" })}
${card({ x: 1720, y: 1020, w: 330, h: 100, title: "UI", body: ["карточки PDF", "и открытие документа"], kind: "soft" })}
${arrowPath("M1450 781 V970 H440 V1020", "data-arrow")}
${pill(430, 952, 140, "write files")}
${arrowPath("M1870 781 V970 H815 V1020", "data-arrow")}
${pill(960, 952, 164, "save metadata")}
${arrow(1580, 1070, 1720, 1070)}
${pill(1600, 982, 130, "document links")}
${rect("legend-bg", 76, 1198, 2048, 44, 12)}
${text("legend", 102, 1227, "Итог: отчет не блокирует интерфейс: Redis/BullMQ выполняет работу в фоне, Retrieval дает evidence, а UI показывает прогресс и готовые PDF-документы.", "start")}
`
);

console.log("Generated 4 presentation diagram SVG files.");
