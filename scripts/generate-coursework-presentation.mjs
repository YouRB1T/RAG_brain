import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const yazl = require("yazl");

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outPath = path.join(rootDir, "docs", "presentation", "vibe-rag-coursework-defense.pptx");

const SLIDE_W = 12192000;
const SLIDE_H = 6858000;
const IN = 914400;

const C = {
  ink: "10231F",
  muted: "5F706B",
  line: "D8E2DD",
  bg: "F7FAF8",
  white: "FFFFFF",
  green: "146B5A",
  green2: "1F8C74",
  mint: "DFF3EC",
  pale: "EEF7F3",
  blue: "244C82",
  bluePale: "E8F0FA",
  orange: "B8651B",
  orangePale: "FFF0DD",
  red: "A53F3F",
  redPale: "FDEAEA",
  gray: "E9EEEC",
  dark: "0E1B18",
};

function emu(inches) {
  return Math.round(inches * IN);
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attr(value) {
  return xmlEscape(value);
}

function colorXml(color) {
  return `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;
}

function noFillXml() {
  return "<a:noFill/>";
}

function lineXml(color = C.line, width = 1) {
  return `<a:ln w="${Math.max(1, Math.round(width * 12700))}">${colorXml(color)}</a:ln>`;
}

function fontXml(font = "Arial") {
  return `<a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface="${font}"/>`;
}

function runXml(text, opts = {}) {
  const size = Math.round((opts.size ?? 18) * 100);
  const bold = opts.bold ? ' b="1"' : "";
  const italic = opts.italic ? ' i="1"' : "";
  const color = opts.color ?? C.ink;
  return `<a:r><a:rPr lang="ru-RU" sz="${size}"${bold}${italic}>${colorXml(color)}${fontXml(opts.font)}</a:rPr><a:t>${xmlEscape(text)}</a:t></a:r>`;
}

function paragraphXml(parts, opts = {}) {
  const align = opts.align ? `<a:jc val="${opts.align}"/>` : "";
  const level = opts.level ?? 0;
  const bullet = opts.bullet
    ? `<a:pPr marL="${emu(0.22 + level * 0.18)}" indent="-${emu(0.13)}">${align}<a:buChar char="•"/></a:pPr>`
    : opts.number
      ? `<a:pPr marL="${emu(0.28 + level * 0.18)}" indent="-${emu(0.18)}">${align}<a:buAutoNum type="arabicPeriod"/></a:pPr>`
      : `<a:pPr>${align}</a:pPr>`;
  const runs = Array.isArray(parts)
    ? parts.map((part) => (typeof part === "string" ? runXml(part, opts) : runXml(part.text, { ...opts, ...part }))).join("")
    : runXml(parts, opts);
  return `<a:p>${bullet}${runs}</a:p>`;
}

function bodyXml(paragraphs, opts = {}) {
  const bodyPr = `<a:bodyPr wrap="square" anchor="${opts.anchor ?? "t"}" lIns="${opts.lIns ?? emu(0.06)}" tIns="${opts.tIns ?? emu(0.04)}" rIns="${opts.rIns ?? emu(0.06)}" bIns="${opts.bIns ?? emu(0.04)}"><a:normAutofit/></a:bodyPr>`;
  return `<p:txBody>${bodyPr}<a:lstStyle/>${paragraphs.join("")}</p:txBody>`;
}

function pngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.slice(1, 4).toString("ascii") !== "PNG") {
    return { width: 16, height: 9 };
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

class Deck {
  constructor() {
    this.slides = [];
    this.media = new Map();
  }

  addSlide() {
    const slide = new Slide(this, this.slides.length + 1);
    this.slides.push(slide);
    return slide;
  }

  addMedia(filePath) {
    const abs = path.resolve(rootDir, filePath);
    if (!this.media.has(abs)) {
      const ext = path.extname(abs).toLowerCase().slice(1);
      const name = `image${this.media.size + 1}.${ext}`;
      this.media.set(abs, { abs, name, ext });
    }
    return this.media.get(abs);
  }
}

class Slide {
  constructor(deck, index) {
    this.deck = deck;
    this.index = index;
    this.shapes = [];
    this.rels = [];
    this.nextId = 2;
  }

  id() {
    return this.nextId++;
  }

  addRaw(xml) {
    this.shapes.push(xml);
  }

  rect(x, y, w, h, opts = {}) {
    const id = this.id();
    const fill = opts.fill ? colorXml(opts.fill) : noFillXml();
    const ln = opts.line === false ? "<a:ln><a:noFill/></a:ln>" : lineXml(opts.line ?? C.line, opts.lineWidth ?? 1);
    const geom = opts.radius ? "roundRect" : "rect";
    this.addRaw(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Rectangle ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="${geom}"><a:avLst/></a:prstGeom>${fill}${ln}</p:spPr></p:sp>`);
  }

  text(x, y, w, h, paragraphs, opts = {}) {
    const id = this.id();
    const fill = opts.fill ? colorXml(opts.fill) : noFillXml();
    const ln = opts.line ? lineXml(opts.line, opts.lineWidth ?? 1) : "<a:ln><a:noFill/></a:ln>";
    const paraXml = paragraphs.map((p) => {
      if (typeof p === "string") return paragraphXml(p, opts);
      return paragraphXml(p.parts ?? p.text ?? "", { ...opts, ...p });
    });
    this.addRaw(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill}${ln}</p:spPr>${bodyXml(paraXml, opts)}</p:sp>`);
  }

  title(text, kicker) {
    if (kicker) this.text(0.72, 0.44, 6.4, 0.32, [kicker], { size: 10, bold: true, color: C.green, lIns: 0, tIns: 0 });
    this.text(0.7, 0.78, 11.6, 0.82, [text], { size: 28, bold: true, color: C.ink, lIns: 0, tIns: 0 });
  }

  bulletList(x, y, w, h, items, opts = {}) {
    this.text(x, y, w, h, items.map((item) => ({ text: item, bullet: true, size: opts.size ?? 17, color: opts.color ?? C.ink })), opts);
  }

  card(x, y, w, h, title, body, opts = {}) {
    this.rect(x, y, w, h, { fill: opts.fill ?? C.white, line: opts.line ?? C.line, radius: true });
    this.text(x + 0.18, y + 0.14, w - 0.36, 0.36, [title], { size: opts.titleSize ?? 15, bold: true, color: opts.titleColor ?? C.ink, lIns: 0, tIns: 0 });
    const bodyParas = Array.isArray(body) ? body.map((text) => ({ text, bullet: true, size: opts.bodySize ?? 12.5, color: opts.bodyColor ?? C.muted })) : [body];
    this.text(x + 0.18, y + 0.58, w - 0.36, h - 0.66, bodyParas, { size: opts.bodySize ?? 12.5, color: opts.bodyColor ?? C.muted, lIns: 0, tIns: 0 });
  }

  line(x1, y1, x2, y2, opts = {}) {
    const id = this.id();
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);
    const head = opts.arrow ? '<a:headEnd type="triangle"/>' : "";
    this.addRaw(`<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="Connector ${id}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="${Math.round((opts.width ?? 2) * 12700)}">${colorXml(opts.color ?? C.green)}${head}</a:ln></p:spPr></p:cxnSp>`);
  }

  image(filePath, x, y, w, h, opts = {}) {
    const media = this.deck.addMedia(filePath);
    const rid = `rId${this.rels.length + 1}`;
    this.rels.push({ id: rid, target: `../media/${media.name}`, type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" });
    const id = this.id();
    this.addRaw(`<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${attr(media.name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${opts.line ? lineXml(opts.line, opts.lineWidth ?? 1) : ""}</p:spPr></p:pic>`);
  }

  imageFit(filePath, x, y, maxW, maxH, opts = {}) {
    const abs = path.resolve(rootDir, filePath);
    const size = pngSize(abs);
    const ratio = size.width / size.height;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    this.image(filePath, x + (maxW - w) / 2, y + (maxH - h) / 2, w, h, opts);
  }

  footer(num) {
    this.rect(0, 0, 13.333, 0.08, { fill: C.green, line: false });
    this.text(0.7, 7.08, 5.5, 0.25, ["Курсовая работа · проектный контекст"], { size: 8.5, color: C.muted, lIns: 0, tIns: 0 });
    this.text(12.35, 7.05, 0.4, 0.3, [String(num)], { size: 12, bold: true, color: C.muted, align: "r", lIns: 0, tIns: 0 });
  }

  xml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${SLIDE_W}" cy="${SLIDE_H}"/><a:chOff x="0" y="0"/><a:chExt cx="${SLIDE_W}" cy="${SLIDE_H}"/></a:xfrm></p:grpSpPr>${this.shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }

  relsXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${this.rels.map((rel) => `<Relationship Id="${rel.id}" Type="${rel.type}" Target="${attr(rel.target)}"/>`).join("")}</Relationships>`;
  }
}

function addBadge(slide, x, y, label, fill = C.mint, color = C.green) {
  slide.rect(x, y, 1.3, 0.34, { fill, line: false, radius: true });
  slide.text(x + 0.08, y + 0.07, 1.14, 0.18, [label], { size: 8.5, bold: true, color, align: "ctr", lIns: 0, tIns: 0 });
}

function addFlowNode(slide, x, y, w, title, body, fill = C.white) {
  slide.rect(x, y, w, 0.95, { fill, line: C.line, radius: true });
  slide.text(x + 0.14, y + 0.12, w - 0.28, 0.26, [title], { size: 13.5, bold: true, color: C.ink, lIns: 0, tIns: 0 });
  slide.text(x + 0.14, y + 0.46, w - 0.28, 0.34, [body], { size: 10.5, color: C.muted, lIns: 0, tIns: 0 });
}

function addTechRow(slide, y, name, role, color) {
  slide.rect(0.88, y, 11.55, 0.43, { fill: C.white, line: C.line });
  slide.rect(0.88, y, 2.35, 0.43, { fill: color, line: false });
  slide.text(1.02, y + 0.09, 2.05, 0.18, [name], { size: 11.5, bold: true, color: C.white, lIns: 0, tIns: 0 });
  slide.text(3.42, y + 0.09, 8.7, 0.18, [role], { size: 11.5, color: C.ink, lIns: 0, tIns: 0 });
}

function buildSlides(deck) {
  const dash = "–";

  {
    const s = deck.addSlide();
    s.rect(0, 0, 13.333, 7.5, { fill: C.bg, line: false });
    s.rect(0, 0, 13.333, 0.12, { fill: C.green, line: false });
    s.text(0.65, 0.36, 12.0, 0.9, [
      { text: "МИНОБРНАУКИ РОССИИ", size: 13, bold: true, align: "ctr" },
      { text: "ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ", size: 10.5, align: "ctr" },
      { text: "ВЫСШЕГО ОБРАЗОВАНИЯ «ВОРОНЕЖСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ»", size: 10.5, align: "ctr" },
    ], { color: C.ink, lIns: 0, tIns: 0 });
    s.text(0.75, 1.52, 11.8, 0.58, [
      { text: "Факультет компьютерных наук", size: 12, align: "ctr" },
      { text: "Кафедра информационных технологий управления персоналом", size: 12, align: "ctr" },
    ], { color: C.ink, lIns: 0, tIns: 0 });
    s.rect(1.22, 2.5, 10.9, 1.18, { fill: C.white, line: C.line, radius: true });
    s.text(1.52, 2.76, 10.3, 0.58, [
      "Разработка веб-системы ускоренного анализа программных проектов для поддержки адаптации ИТ-персонала",
    ], { size: 20, bold: true, color: C.ink, align: "ctr", lIns: 0, tIns: 0 });
    s.text(0.95, 4.0, 11.4, 0.45, [
      { text: "Курсовая работа", size: 14, bold: true, align: "ctr" },
      { text: "09.03.02 Информационные системы и технологии", size: 12, align: "ctr" },
    ], { color: C.ink, lIns: 0, tIns: 0 });
    s.text(7.1, 5.1, 4.9, 0.54, [
      { text: "Обучающийся: 4 курс, 4 группа", size: 11.5 },
      { text: "Руководитель: кафедра ИТУП", size: 11.5 },
    ], { color: C.ink, lIns: 0, tIns: 0 });
    s.text(0.7, 6.92, 12.0, 0.24, ["Воронеж 2026"], { size: 12, color: C.ink, align: "ctr", lIns: 0, tIns: 0 });
  }

  {
    const s = deck.addSlide();
    s.footer(2);
    s.title("Актуальность темы", "Проблема");
    s.card(0.85, 1.78, 3.6, 2.95, "Проектный контекст теряется", [
      "знания остаются в переписках, устных объяснениях и памяти отдельных сотрудников",
      "документация часто неполная или устаревшая",
    ], { fill: C.redPale, line: "F0B8B8", titleColor: C.red });
    s.card(4.85, 1.78, 3.6, 2.95, "Новый сотрудник стартует медленно", [
      "нужно вручную искать точки входа, конфигурации и важные файлы",
      "первичный обзор проекта занимает часы вместо минут",
    ], { fill: C.orangePale, line: "F0C18E", titleColor: C.orange });
    s.card(8.85, 1.78, 3.6, 2.95, "Наставник повторяет одно и то же", [
      "возникает нагрузка на опытных специалистов",
      "руководителю сложно быстро увидеть состояние кодовой базы",
    ], { fill: C.bluePale, line: "BFD0E8", titleColor: C.blue });
    s.rect(1.1, 5.34, 11.1, 0.95, { fill: C.dark, line: false, radius: true });
    s.text(1.42, 5.56, 10.48, 0.42, ["Идея работы: превратить исходный код проекта в проверяемую базу знаний, пригодную для адаптации ИТ-персонала."], { size: 17, bold: true, color: C.white, align: "ctr", lIns: 0, tIns: 0 });
  }

  {
    const s = deck.addSlide();
    s.footer(3);
    s.title("Постановка задачи", "Цель и задачи");
    s.rect(0.82, 1.75, 11.7, 0.95, { fill: C.mint, line: C.green, radius: true });
    s.text(1.05, 1.96, 11.18, 0.38, [{ parts: [{ text: "Цель ", bold: true }, { text: `${dash} разработать рабочий прототип веб-системы, ускоряющей первичное ознакомление сотрудников с программным проектом.` }] }], { size: 16, color: C.ink, lIns: 0, tIns: 0 });
    s.bulletList(1.05, 3.05, 5.5, 2.6, [
      "исследовать проблему потери проектного контекста",
      "описать применение RAG для работы с кодовой базой",
      "спроектировать сервисную архитектуру приложения",
      "реализовать импорт zip-архивов и Git-репозиториев",
    ], { size: 15 });
    s.bulletList(6.95, 3.05, 5.35, 2.6, [
      "создать быстрый и глубокий этапы индексирования",
      "добавить поиск по проекту и ответы с доказательствами",
      "сформировать автоматический проектный отчет",
      "подготовить демонстрационную оценку эффекта",
    ], { size: 15 });
  }

  {
    const s = deck.addSlide();
    s.footer(4);
    s.title("Объект, предмет и практическая значимость", "Исследовательская рамка");
    s.card(0.82, 1.8, 3.72, 2.05, "Объект", "процесс ввода ИТ-специалиста в существующий программный проект", { fill: C.white, titleColor: C.green, bodySize: 14 });
    s.card(4.82, 1.8, 3.72, 2.05, "Предмет", "веб-система, автоматизирующая получение проектного контекста", { fill: C.white, titleColor: C.blue, bodySize: 14 });
    s.card(8.82, 1.8, 3.72, 2.05, "Практическая ценность", "единый отчет и вопросы по проекту сокращают зависимость от наставника", { fill: C.white, titleColor: C.orange, bodySize: 14 });
    addFlowNode(s, 1.05, 4.65, 2.0, "Код проекта", "zip или Git", C.pale);
    addFlowNode(s, 3.55, 4.65, 2.0, "Индекс", "файлы, чанки", C.pale);
    addFlowNode(s, 6.05, 4.65, 2.0, "RAG", "поиск + ответ", C.pale);
    addFlowNode(s, 8.55, 4.65, 2.0, "Отчет", "evidence", C.pale);
    addFlowNode(s, 11.05, 4.65, 1.55, "Эффект", "быстрый старт", C.mint);
    for (const x of [3.05, 5.55, 8.05, 10.55]) s.line(x, 5.12, x + 0.38, 5.12, { arrow: true, color: C.green, width: 2.1 });
  }

  {
    const s = deck.addSlide();
    s.footer(5);
    s.title("RAG как основа проектной базы знаний", "Метод");
    const nodes = [
      [0.82, "1. Запрос", "естественный вопрос о проекте"],
      [3.25, "2. Retrieval", "лексика + векторы Qdrant"],
      [5.92, "3. Evidence", "файлы, строки, чанки"],
      [8.55, "4. Answer", "ответ без догадок"],
      [10.92, "5. Report", "обзор и unknowns"],
    ];
    for (const [x, title, body] of nodes) addFlowNode(s, x, 2.05, x > 10 ? 1.75 : 2.0, title, body, x === 10.92 ? C.mint : C.white);
    for (const x of [2.82, 5.25, 7.92, 10.55]) s.line(x, 2.52, x + 0.3, 2.52, { arrow: true, color: C.green, width: 2 });
    s.card(0.95, 4.05, 3.6, 1.55, "Проверяемость", "каждый ответ связан с найденными фрагментами проекта и строками кода", { fill: C.bluePale, titleColor: C.blue, bodySize: 13 });
    s.card(4.85, 4.05, 3.6, 1.55, "Устойчивость", "при недоступных эмбеддингах остается лексический поиск", { fill: C.orangePale, titleColor: C.orange, bodySize: 13 });
    s.card(8.75, 4.05, 3.6, 1.55, "Управленческий результат", "отчет фиксирует состояние проекта на момент анализа", { fill: C.mint, titleColor: C.green, bodySize: 13 });
  }

  {
    const s = deck.addSlide();
    s.footer(6);
    s.title("Сервисная архитектура приложения", "Проектирование");
    s.rect(0.68, 1.72, 2.05, 0.62, { fill: C.dark, line: false, radius: true });
    s.text(0.85, 1.91, 1.72, 0.16, ["Frontend"], { size: 12, bold: true, color: C.white, align: "ctr", lIns: 0, tIns: 0 });
    s.rect(3.2, 1.72, 2.05, 0.62, { fill: C.green, line: false, radius: true });
    s.text(3.38, 1.91, 1.68, 0.16, ["API Gateway"], { size: 12, bold: true, color: C.white, align: "ctr", lIns: 0, tIns: 0 });
    s.line(2.73, 2.03, 3.2, 2.03, { arrow: true, color: C.green });
    const services = [
      [0.95, 3.0, "Import", "zip/Git"],
      [3.0, 3.0, "Orchestrator", "jobs/status"],
      [5.45, 3.0, "Indexer", "scan/chunks"],
      [7.7, 3.0, "Embedding", "Ollama/GLM"],
      [9.95, 3.0, "Retrieval", "hybrid RAG"],
      [9.95, 4.42, "Report", "artifacts"],
    ];
    for (const [x, y, title, body] of services) addFlowNode(s, x, y, 1.9, title, body, C.white);
    for (const [x1, y1, x2, y2] of [[5.25,2.03,5.9,3.0],[5.25,2.03,10.35,3.0],[5.25,2.03,10.35,4.42],[5.25,2.03,1.3,3.0]]) {
      s.line(x1, y1, x2, y2, { arrow: true, color: C.line, width: 1.3 });
    }
    s.rect(0.95, 5.98, 2.2, 0.48, { fill: C.bluePale, line: "BFD0E8", radius: true });
    s.text(1.1, 6.11, 1.9, 0.16, ["Postgres"], { size: 11, bold: true, color: C.blue, align: "ctr", lIns: 0, tIns: 0 });
    s.rect(3.45, 5.98, 2.2, 0.48, { fill: C.orangePale, line: "F0C18E", radius: true });
    s.text(3.6, 6.11, 1.9, 0.16, ["Redis / BullMQ"], { size: 11, bold: true, color: C.orange, align: "ctr", lIns: 0, tIns: 0 });
    s.rect(5.95, 5.98, 2.2, 0.48, { fill: C.mint, line: "B8E2D2", radius: true });
    s.text(6.1, 6.11, 1.9, 0.16, ["Qdrant"], { size: 11, bold: true, color: C.green, align: "ctr", lIns: 0, tIns: 0 });
    s.rect(8.45, 5.98, 2.55, 0.48, { fill: C.gray, line: C.line, radius: true });
    s.text(8.6, 6.11, 2.25, 0.16, ["Local Storage"], { size: 11, bold: true, color: C.ink, align: "ctr", lIns: 0, tIns: 0 });
  }

  {
    const s = deck.addSlide();
    s.footer(7);
    s.title("Поток импорта, индексирования и отчета", "Процесс");
    const steps = [
      ["1", "Импорт", "zip-архив или Git-ссылка"],
      ["2", "Планирование", "quick-index и deep-index"],
      ["3", "Индекс", "файлы, хэши, чанки"],
      ["4", "Векторы", "эмбеддинги и Qdrant"],
      ["5", "Вопрос", "поиск по проекту"],
      ["6", "Отчет", "markdown + evidence.json"],
    ];
    steps.forEach(([n, title, body], i) => {
      const x = 0.85 + i * 2.05;
      s.rect(x, 2.0, 1.55, 2.45, { fill: i % 2 ? C.white : C.pale, line: C.line, radius: true });
      s.rect(x + 0.47, 2.2, 0.6, 0.6, { fill: i === 5 ? C.green : C.dark, line: false, radius: true });
      s.text(x + 0.61, 2.36, 0.32, 0.16, [n], { size: 12, bold: true, color: C.white, align: "ctr", lIns: 0, tIns: 0 });
      s.text(x + 0.12, 3.02, 1.3, 0.24, [title], { size: 13, bold: true, color: C.ink, align: "ctr", lIns: 0, tIns: 0 });
      s.text(x + 0.16, 3.5, 1.22, 0.42, [body], { size: 10.2, color: C.muted, align: "ctr", lIns: 0, tIns: 0 });
      if (i < steps.length - 1) s.line(x + 1.55, 3.2, x + 1.92, 3.2, { arrow: true, color: C.green });
    });
    s.rect(1.0, 5.35, 11.35, 0.75, { fill: C.dark, line: false, radius: true });
    s.text(1.28, 5.56, 10.78, 0.3, ["Длительные операции выполняются в очередях Redis/BullMQ, поэтому интерфейс показывает статус и не блокируется во время обработки проекта."], { size: 15, bold: true, color: C.white, align: "ctr", lIns: 0, tIns: 0 });
  }

  {
    const s = deck.addSlide();
    s.footer(8);
    s.title("Стек технологий", "Реализация");
    addTechRow(s, 1.75, "TypeScript", "единый язык backend-сервисов и frontend-кода", C.green);
    addTechRow(s, 2.25, "Fastify", "API Gateway и внутренние HTTP-сервисы", C.blue);
    addTechRow(s, 2.75, "Vite", "веб-интерфейс без тяжелого frontend-фреймворка", C.orange);
    addTechRow(s, 3.25, "Postgres", "метаданные проектов, jobs, файлы, чанки, отчеты", C.green);
    addTechRow(s, 3.75, "Redis / BullMQ", "фоновые очереди индексирования и генерации отчетов", C.blue);
    addTechRow(s, 4.25, "Qdrant", "векторное хранилище для смыслового поиска", C.orange);
    addTechRow(s, 4.75, "Ollama / GLM", "локальные или удаленные эмбеддинги и ответы", C.green);
    addTechRow(s, 5.25, "Docker Compose", "локальный запуск всего прототипа одной командой", C.blue);
  }

  {
    const s = deck.addSlide();
    s.footer(9);
    s.title("Хранилища данных", "Разделение ответственности");
    s.card(0.9, 1.85, 2.6, 3.0, "Postgres", [
      "projects, imports, jobs",
      "files, chunks, query history",
      "reports и evidence payloads",
    ], { fill: C.bluePale, titleColor: C.blue });
    s.card(3.85, 1.85, 2.6, 3.0, "Redis / BullMQ", [
      "quick-index очередь",
      "deep-index очередь",
      "report jobs",
    ], { fill: C.orangePale, titleColor: C.orange });
    s.card(6.8, 1.85, 2.6, 3.0, "Qdrant", [
      "embedding-векторы",
      "компактный payload",
      "поиск по смыслу",
    ], { fill: C.mint, titleColor: C.green });
    s.card(9.75, 1.85, 2.6, 3.0, "Local Storage", [
      "загруженные архивы",
      "source snapshots",
      "локальные артефакты",
    ], { fill: C.white, titleColor: C.ink });
    s.text(1.15, 5.55, 10.95, 0.5, ["Ключевое решение: Qdrant хранит векторы и компактные ссылки, а полный текст чанков и отчеты остаются в Postgres/хранилище."], { size: 16, bold: true, color: C.ink, align: "ctr", lIns: 0, tIns: 0 });
  }

  {
    const s = deck.addSlide();
    s.footer(10);
    s.title("Индексация и чанкинг исходного кода", "Backend-сервисы");
    s.card(0.95, 1.8, 3.65, 3.05, "Quick-index", [
      "сканирование файлов и расширений",
      "учет `.gitignore` для новых импортов",
      "пропуск vendor, build, binary и oversized файлов",
    ], { fill: C.pale, titleColor: C.green });
    s.card(4.85, 1.8, 3.65, 3.05, "Deep-index", [
      "line-aware chunking",
      "стабильные chunk id",
      "сохранение текстов чанков и line ranges",
    ], { fill: C.bluePale, titleColor: C.blue });
    s.card(8.75, 1.8, 3.65, 3.05, "Vector indexing", [
      "эмбеддинги через Ollama или GLM",
      "upsert compact payloads в Qdrant",
      "fallback к lexical-only режиму",
    ], { fill: C.orangePale, titleColor: C.orange });
    s.rect(1.05, 5.55, 11.25, 0.58, { fill: C.dark, line: false, radius: true });
    s.text(1.22, 5.72, 10.9, 0.2, ["Приоритет обработки: README и конфиги → точки входа и маршруты → исходный код → остальные текстовые файлы."], { size: 14.5, bold: true, color: C.white, align: "ctr", lIns: 0, tIns: 0 });
  }

  {
    const s = deck.addSlide();
    s.footer(11);
    s.title("Гибридный поиск и генерация ответов", "Ask Project");
    addFlowNode(s, 0.92, 2.0, 2.25, "Вопрос пользователя", "русский или английский", C.white);
    addFlowNode(s, 4.0, 1.45, 2.2, "Лексический поиск", "Postgres: точные слова", C.bluePale);
    addFlowNode(s, 4.0, 2.95, 2.2, "Векторный поиск", "Qdrant: смысл", C.mint);
    addFlowNode(s, 7.05, 2.0, 2.25, "Merge + rerank", "объединение evidence", C.white);
    addFlowNode(s, 10.05, 2.0, 2.25, "Ответ + цитаты", "файлы и строки", C.orangePale);
    s.line(3.17, 2.42, 4.0, 1.92, { arrow: true, color: C.blue });
    s.line(3.17, 2.42, 4.0, 3.42, { arrow: true, color: C.green });
    s.line(6.2, 1.92, 7.05, 2.42, { arrow: true, color: C.blue });
    s.line(6.2, 3.42, 7.05, 2.42, { arrow: true, color: C.green });
    s.line(9.3, 2.42, 10.05, 2.42, { arrow: true, color: C.orange });
    s.card(1.0, 5.0, 5.45, 1.08, "Контроль качества", "если evidence не найден, интерфейс показывает понятное состояние вместо выдуманного ответа", { fill: C.redPale, titleColor: C.red, bodySize: 12.5 });
    s.card(6.9, 5.0, 5.45, 1.08, "История запросов", "ответы сохраняются в Postgres и могут открываться повторно без нового запроса к модели", { fill: C.pale, titleColor: C.green, bodySize: 12.5 });
  }

  {
    const s = deck.addSlide();
    s.footer(12);
    s.title("Автоматический отчет", "Управленческий артефакт");
    const artifacts = ["overview.md", "architecture.md", "entrypoints.md", "data-flow.md", "important-files.md", "unknowns.md", "evidence.json"];
    artifacts.forEach((name, i) => {
      const x = 0.95 + (i % 4) * 3.02;
      const y = 2.0 + Math.floor(i / 4) * 0.9;
      s.rect(x, y, 2.55, 0.5, { fill: i === 6 ? C.dark : C.white, line: C.line, radius: true });
      s.text(x + 0.15, y + 0.14, 2.25, 0.16, [name], { size: 11.5, bold: true, color: i === 6 ? C.white : C.ink, align: "ctr", lIns: 0, tIns: 0 });
    });
    s.card(0.95, 4.25, 3.55, 1.45, "Для сотрудника", "быстрая карта проекта: что открывать первым и какие части важны", { fill: C.mint, titleColor: C.green, bodySize: 13 });
    s.card(4.9, 4.25, 3.55, 1.45, "Для наставника", "меньше повторных объяснений и единая стартовая база", { fill: C.bluePale, titleColor: C.blue, bodySize: 13 });
    s.card(8.85, 4.25, 3.55, 1.45, "Для руководителя", "обзор состояния кодовой базы и неизвестных зон", { fill: C.orangePale, titleColor: C.orange, bodySize: 13 });
  }

  {
    const s = deck.addSlide();
    s.footer(13);
    s.title("Пользовательский интерфейс: импорт и статус", "Демонстрация");
    s.imageFit("docs/coursework/screenshots/platform-dashboard.png", 0.75, 1.72, 7.05, 4.55, { line: C.line });
    s.card(8.15, 1.86, 4.25, 1.25, "Импорт проекта", [
      "Git URL или zip-архив",
      "создание проекта и запуск индексирования",
    ], { fill: C.white, titleColor: C.green, bodySize: 12 });
    s.card(8.15, 3.35, 4.25, 1.25, "Прогресс обработки", [
      "карточки импорта, индексации и поиска",
      "обновление состояния до ready",
    ], { fill: C.pale, titleColor: C.blue, bodySize: 12 });
    s.card(8.15, 4.84, 4.25, 1.25, "Переключение проектов", [
      "список последних проектов",
      "статусы сохраняются в Postgres",
    ], { fill: C.orangePale, titleColor: C.orange, bodySize: 12 });
  }

  {
    const s = deck.addSlide();
    s.footer(14);
    s.title("Пользовательский интерфейс: вопросы и отчет", "Демонстрация");
    s.imageFit("docs/coursework/screenshots/platform-query-report.png", 0.75, 1.72, 7.05, 4.55, { line: C.line });
    s.card(8.15, 1.82, 4.25, 1.2, "Ask Project", [
      "вопросы естественным языком",
      "ответы с найденными фрагментами кода",
    ], { fill: C.bluePale, titleColor: C.blue, bodySize: 12 });
    s.card(8.15, 3.26, 4.25, 1.2, "Отчет", [
      "структурированный Markdown",
      "evidence и сведения о хранении",
    ], { fill: C.mint, titleColor: C.green, bodySize: 12 });
    s.card(8.15, 4.7, 4.25, 1.2, "Проверяемость", [
      "источник каждого вывода можно открыть",
      "нет скрытого чтения файлов в обход RAG",
    ], { fill: C.white, titleColor: C.ink, bodySize: 12 });
  }

  {
    const s = deck.addSlide();
    s.footer(15);
    s.title("Оценка результата", "Демонстрационный сценарий");
    const bars = [
      ["Ручной обзор", 8, C.red, 1.95],
      ["Система", 2, C.green, 2.65],
      ["Ручные действия", 12, C.orange, 4.05],
      ["Система", 4, C.green, 4.75],
    ];
    s.text(0.95, 1.75, 5.2, 0.25, ["Время первичного обзора, часы"], { size: 14, bold: true, color: C.ink, lIns: 0, tIns: 0 });
    s.text(0.95, 3.85, 5.2, 0.25, ["Количество ручных действий"], { size: 14, bold: true, color: C.ink, lIns: 0, tIns: 0 });
    for (const [label, value, color, y] of bars) {
      s.text(0.95, y + 0.08, 1.8, 0.16, [label], { size: 10.5, color: C.muted, lIns: 0, tIns: 0 });
      s.rect(2.75, y, value * 0.38, 0.34, { fill: color, line: false, radius: true });
      s.text(2.75 + value * 0.38 + 0.12, y + 0.07, 0.6, 0.16, [String(value)], { size: 11, bold: true, color, lIns: 0, tIns: 0 });
    }
    s.card(7.2, 1.85, 4.85, 1.2, "Ожидаемый эффект", [
      "быстрее находится структура проекта",
      "меньше повторных вопросов наставнику",
    ], { fill: C.mint, titleColor: C.green, bodySize: 12.5 });
    s.card(7.2, 3.35, 4.85, 1.2, "Ограничение оценки", [
      "это демонстрационная проверка, а не промышленный эксперимент",
      "показан ожидаемый эффект от автоматизации",
    ], { fill: C.orangePale, titleColor: C.orange, bodySize: 12.5 });
    s.card(7.2, 4.85, 4.85, 1.2, "Итог", "прототип прошел полный путь: импорт → индекс → поиск → отчет", { fill: C.white, titleColor: C.ink, bodySize: 13 });
  }

  {
    const s = deck.addSlide();
    s.footer(16);
    s.title("Заключение", "Результаты работы");
    s.bulletList(1.0, 1.9, 5.8, 3.4, [
      "исследована проблема потери проектного контекста при адаптации ИТ-персонала",
      "спроектирована сервисная архитектура веб-системы",
      "реализованы импорт, индексирование, RAG-поиск и генерация отчета",
      "подготовлен локальный Docker Compose запуск",
    ], { size: 16 });
    s.bulletList(7.0, 1.9, 5.4, 3.4, [
      "используются Postgres, Redis/BullMQ и Qdrant",
      "поддержаны локальные Ollama-эмбеддинги и GLM-вариант",
      "интерфейс показывает статус проекта, ответы и отчет",
      "результат пригоден для демонстрации и дальнейшего развития",
    ], { size: 16 });
    s.rect(1.15, 5.7, 11.05, 0.55, { fill: C.dark, line: false, radius: true });
    s.text(1.35, 5.86, 10.65, 0.18, ["Спасибо за внимание"], { size: 16, bold: true, color: C.white, align: "ctr", lIns: 0, tIns: 0 });
  }
}

function contentTypes(slideCount) {
  const slideOverrides = Array.from({ length: slideCount }, (_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slideOverrides}</Types>`;
}

function rootRels() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;
}

function presentationXml(slideCount) {
  const sldIds = Array.from({ length: slideCount }, (_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sldIds}</p:sldIdLst><p:sldSz cx="${SLIDE_W}" cy="${SLIDE_H}" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="ru-RU"/></a:defPPr></p:defaultTextStyle></p:presentation>`;
}

function presentationRels(slideCount) {
  const slideRels = Array.from({ length: slideCount }, (_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>${slideRels}</Relationships>`;
}

function slideMasterXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${SLIDE_W}" cy="${SLIDE_H}"/><a:chOff x="0" y="0"/><a:chExt cx="${SLIDE_W}" cy="${SLIDE_H}"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`;
}

function slideMasterRels() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`;
}

function slideLayoutXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${SLIDE_W}" cy="${SLIDE_H}"/><a:chOff x="0" y="0"/><a:chExt cx="${SLIDE_W}" cy="${SLIDE_H}"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
}

function slideLayoutRels() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;
}

function themeXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Coursework Defense"><a:themeElements><a:clrScheme name="Coursework"><a:dk1><a:srgbClr val="${C.ink}"/></a:dk1><a:lt1><a:srgbClr val="${C.white}"/></a:lt1><a:dk2><a:srgbClr val="${C.dark}"/></a:dk2><a:lt2><a:srgbClr val="${C.bg}"/></a:lt2><a:accent1><a:srgbClr val="${C.green}"/></a:accent1><a:accent2><a:srgbClr val="${C.blue}"/></a:accent2><a:accent3><a:srgbClr val="${C.orange}"/></a:accent3><a:accent4><a:srgbClr val="${C.green2}"/></a:accent4><a:accent5><a:srgbClr val="${C.red}"/></a:accent5><a:accent6><a:srgbClr val="${C.muted}"/></a:accent6><a:hlink><a:srgbClr val="${C.blue}"/></a:hlink><a:folHlink><a:srgbClr val="${C.green}"/></a:folHlink></a:clrScheme><a:fontScheme name="Arial"><a:majorFont>${fontXml()}</a:majorFont><a:minorFont>${fontXml()}</a:minorFont></a:fontScheme><a:fmtScheme name="Coursework"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

function appXml(slideCount) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Codex OpenXML generator</Application><PresentationFormat>Widescreen</PresentationFormat><Slides>${slideCount}</Slides><Company></Company><AppVersion>16.0000</AppVersion></Properties>`;
}

function coreXml() {
  const now = new Date().toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Разработка веб-системы ускоренного анализа программных проектов</dc:title><dc:creator>Codex</dc:creator><cp:lastModifiedBy>Codex</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
}

function addText(zip, name, content) {
  zip.addBuffer(Buffer.from(content, "utf8"), name);
}

async function writeDeck(deck) {
  await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
  const zip = new yazl.ZipFile();
  const slideCount = deck.slides.length;

  addText(zip, "[Content_Types].xml", contentTypes(slideCount));
  addText(zip, "_rels/.rels", rootRels());
  addText(zip, "docProps/app.xml", appXml(slideCount));
  addText(zip, "docProps/core.xml", coreXml());
  addText(zip, "ppt/presentation.xml", presentationXml(slideCount));
  addText(zip, "ppt/_rels/presentation.xml.rels", presentationRels(slideCount));
  addText(zip, "ppt/slideMasters/slideMaster1.xml", slideMasterXml());
  addText(zip, "ppt/slideMasters/_rels/slideMaster1.xml.rels", slideMasterRels());
  addText(zip, "ppt/slideLayouts/slideLayout1.xml", slideLayoutXml());
  addText(zip, "ppt/slideLayouts/_rels/slideLayout1.xml.rels", slideLayoutRels());
  addText(zip, "ppt/theme/theme1.xml", themeXml());

  deck.slides.forEach((slide, i) => {
    addText(zip, `ppt/slides/slide${i + 1}.xml`, slide.xml());
    addText(zip, `ppt/slides/_rels/slide${i + 1}.xml.rels`, slide.relsXml());
  });

  for (const media of deck.media.values()) {
    zip.addFile(media.abs, `ppt/media/${media.name}`);
  }

  const out = fs.createWriteStream(outPath);
  zip.outputStream.pipe(out);
  zip.end();
  await new Promise((resolve, reject) => {
    out.on("close", resolve);
    out.on("error", reject);
  });
}

const deck = new Deck();
buildSlides(deck);
await writeDeck(deck);
console.log(`Generated ${outPath}`);
