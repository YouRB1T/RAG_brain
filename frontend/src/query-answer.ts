import { renderMarkdownToHtml } from './report-viewer';

export type QueryAnswer = {
  provider: 'glm-coding';
  status: 'generated' | 'fallback' | 'skipped';
  model?: string;
  text: string;
  citations: Array<{
    chunkId: string;
    filePath: string;
    startLine: number;
    endLine: number;
  }>;
  errorMessage?: string;
};

export function renderQueryAnswer(answer: QueryAnswer | undefined): string {
  if (!answer) {
    return '';
  }

  const statusLabel = getAnswerStatusLabel(answer.status);
  const statusClass = answer.status === 'skipped' ? 'no-evidence' : answer.status;
  const answerText = answer.status === 'skipped'
    ? 'Не найдено подходящих фрагментов в RAG-базе. Попробуйте переиндексировать проект или уточнить вопрос названием файла, класса, маршрута или сущности.'
    : answer.text;
  const model = answer.model ? `<span>${escapeHtml(answer.model)}</span>` : '';
  const citations =
    answer.citations.length > 0
      ? `<div class="answer-citations">${answer.citations
          .slice(0, 8)
          .map(
            (citation) =>
              `<span>${escapeHtml(citation.filePath)}:${citation.startLine}-${citation.endLine}</span>`
          )
          .join('')}</div>`
      : '';

  return `
    <article class="answer-card ${escapeHtml(statusClass)}">
      <div class="answer-meta">
        <strong>${escapeHtml(statusLabel)}</strong>
        ${model}
      </div>
      <div class="answer-text">${renderAnswerText(answerText)}</div>
      ${citations}
    </article>
  `;
}

function getAnswerStatusLabel(status: QueryAnswer['status']): string {
  const labels: Record<QueryAnswer['status'], string> = {
    generated: 'GLM Coding',
    fallback: 'Только найденные фрагменты',
    skipped: 'Нет доказательств'
  };

  return labels[status];
}

function renderAnswerText(text: string): string {
  return renderMarkdownToHtml(text);
}

function escapeHtml(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
