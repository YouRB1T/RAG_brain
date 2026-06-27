export type ReportArtifacts = {
  overviewMd?: string;
  architectureMd?: string;
  entrypointsMd?: string;
  dataFlowMd?: string;
  importantFilesMd?: string;
  unknownsMd?: string;
};

export type ReportDocumentView = {
  key: string;
  title: string;
  fileName: string;
  mimeType: string;
  status: string;
  storagePath?: string | null;
  sizeBytes?: number | null;
  url?: string;
  errorMessage?: string;
};

export type ProjectReportView = {
  projectId?: string;
  status: string;
  reportId?: string;
  artifacts: ReportArtifacts;
  evidence: Array<Record<string, unknown>>;
  documents?: ReportDocumentView[];
};

export type ReportSectionView = {
  key: keyof ReportArtifacts;
  title: string;
  html: string;
};

const reportSectionLabels: Array<{ key: keyof ReportArtifacts; title: string }> = [
  { key: 'overviewMd', title: 'Обзор' },
  { key: 'architectureMd', title: 'Архитектура' },
  { key: 'entrypointsMd', title: 'Точки входа' },
  { key: 'dataFlowMd', title: 'Поток данных' },
  { key: 'importantFilesMd', title: 'Важные файлы' },
  { key: 'unknownsMd', title: 'Неизвестные зоны' }
];

export function buildReportSections(artifacts: ReportArtifacts): ReportSectionView[] {
  return reportSectionLabels
    .map((section) => {
      const markdown = artifacts[section.key]?.trim();
      return markdown
        ? {
            key: section.key,
            title: section.title,
            html: renderMarkdownToHtml(markdown)
          }
        : null;
    })
    .filter((section): section is ReportSectionView => Boolean(section));
}

export function renderReportDocument(report: ProjectReportView | null): string {
  if (!report) {
    return '<p class="empty">Отчет пока не загружен.</p>';
  }

  const documents = report.documents ?? [];
  if (documents.length > 0) {
    return `
      <div class="report-document">
        ${renderReportLocation(report)}
        <section class="report-documents">
          <header>
            <strong>Документы проекта</strong>
            <span>${documents.length} PDF</span>
          </header>
          <div class="report-document-grid">
            ${documents.map(renderDocumentCard).join('')}
          </div>
        </section>
      </div>
    `;
  }

  const sections = buildReportSections(report.artifacts);
  if (sections.length === 0) {
    return `
      <div class="report-empty-state">
        <strong>Отчет еще формируется</strong>
        <span>Статус: ${escapeHtml(report.status)}</span>
      </div>
    `;
  }

  return `
    <div class="report-document">
      ${renderReportLocation(report)}
      ${sections
        .map(
          (section) => `
            <article class="report-section" data-report-section="${escapeHtml(section.key)}">
              <header>${escapeHtml(section.title)}</header>
              <div class="markdown-body">${section.html}</div>
            </article>
          `
        )
        .join('')}
    </div>
  `;
}

function renderReportLocation(report: ProjectReportView): string {
  if (!report.reportId) {
    return '';
  }

  const storagePath = report.projectId
    ? `STORAGE_ROOT/reports/${report.projectId}/${report.reportId}`
    : `STORAGE_ROOT/reports/${report.reportId}`;

  return `
    <aside class="report-location">
      <strong>Где сформировано</strong>
      <span>Хранилище: <code>${escapeHtml(storagePath)}</code></span>
      <small>${escapeHtml(report.reportId)}</small>
    </aside>
  `;
}

function renderDocumentCard(document: ReportDocumentView): string {
  const size = typeof document.sizeBytes === 'number' ? `${Math.ceil(document.sizeBytes / 1024)} KB` : 'размер ожидается';
  const disabled = document.status !== 'completed' || !document.url;
  const action = disabled
    ? `<span class="document-card-state">${escapeHtml(document.status)}</span>`
    : `<a href="${escapeHtml(document.url)}" target="_blank" rel="noopener">Открыть PDF</a>`;
  const error = document.errorMessage
    ? `<small class="document-card-error">${escapeHtml(document.errorMessage)}</small>`
    : '';

  return `
    <article class="document-card" data-document-key="${escapeHtml(document.key)}">
      <div>
        <strong>${escapeHtml(document.title)}</strong>
        <span>${escapeHtml(document.fileName)} - ${escapeHtml(size)}</span>
        ${error}
      </div>
      ${action}
    </article>
  `;
}

export function renderMarkdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let listOpen = false;
  let codeOpen = false;
  let codeLines: string[] = [];

  const closeList = () => {
    if (listOpen) {
      html.push('</ul>');
      listOpen = false;
    }
  };

  const closeCode = () => {
    if (codeOpen) {
      html.push(`<pre class="markdown-code"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      codeLines = [];
      codeOpen = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    if (line.startsWith('```')) {
      if (codeOpen) {
        closeCode();
      } else {
        closeList();
        codeOpen = true;
      }
      continue;
    }

    if (codeOpen) {
      codeLines.push(rawLine);
      continue;
    }

    if (!line.trim()) {
      closeList();
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      closeList();
      const level = heading[1]?.length ?? 1;
      html.push(`<h${level}>${renderInlineMarkdown(heading[2] ?? '')}</h${level}>`);
      continue;
    }

    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      if (!listOpen) {
        html.push('<ul>');
        listOpen = true;
      }
      html.push(`<li>${renderInlineMarkdown(bullet[1] ?? '')}</li>`);
      continue;
    }

    closeList();
    html.push(`<p>${renderInlineMarkdown(line)}</p>`);
  }

  closeList();
  closeCode();

  return html.join('\n');
}

function renderInlineMarkdown(value: string): string {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function escapeHtml(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
