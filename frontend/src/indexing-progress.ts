export type ProgressStatus = {
  status: string;
  jobs: Record<string, number>;
  progress?: BackendProgressSnapshot;
} | null;

export type ProgressRuntimeState = {
  busy: boolean;
  message: string;
  polling: boolean;
};

export type IndexingProgress = {
  percent: number;
  title: string;
  detail: string;
  shouldPoll: boolean;
};

export type BackendProgressSnapshot = {
  source: 'backend';
  stage: string;
  currentStep: string;
  percent: number;
  completedItems?: number;
  totalItems?: number;
};

const activeStatuses = new Set(['importing', 'quick-indexing', 'deep-indexing']);

export function shouldPollProjectStatus(status: string | undefined): boolean {
  return status ? activeStatuses.has(status) : false;
}

export function buildIndexingProgress(
  status: ProgressStatus,
  runtime: ProgressRuntimeState
): IndexingProgress {
  if (!status || isImportOperation(runtime)) {
    return {
      percent: runtime.busy ? 12 : 0,
      title: runtime.busy ? runtime.message : 'Проект не выбран',
      detail: runtime.busy ? 'Отправляем репозиторий в import-service.' : 'Запустите импорт Git или zip.',
      shouldPoll: false
    };
  }

  const shouldPoll = shouldPollProjectStatus(status.status);
  if (status.progress) {
    return {
      percent: clampPercent(status.progress.percent),
      title: progressTitle(status.progress.stage === 'completed' ? status.status : status.progress.stage),
      detail: summarizeBackendProgress(status.progress) ?? summarizeJobs(status.jobs),
      shouldPoll
    };
  }

  return {
    percent: progressPercent(status.status),
    title: progressTitle(status.status),
    detail: summarizeJobs(status.jobs),
    shouldPoll
  };
}

function summarizeBackendProgress(progress: BackendProgressSnapshot): string | null {
  if (
    typeof progress.completedItems === 'number' &&
    typeof progress.totalItems === 'number' &&
    progress.totalItems > 0
  ) {
    return `Обработано ${progress.completedItems} из ${progress.totalItems}.`;
  }

  return null;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value)));
}

export function isImportOperation(runtime: ProgressRuntimeState): boolean {
  if (!runtime.busy || runtime.polling) {
    return false;
  }

  return runtime.message.includes('Импорт') || runtime.message.includes('zip-проекта');
}

function progressPercent(status: string): number {
  const values: Record<string, number> = {
    importing: 18,
    'quick-indexing': 42,
    'deep-indexing': 74,
    ready: 100,
    partial: 86,
    failed: 100
  };

  return values[status] ?? 8;
}

function progressTitle(status: string): string {
  const labels: Record<string, string> = {
    importing: 'Импорт проекта',
    'quick-indexing': 'Быстрый индекс',
    'deep-indexing': 'Глубокий индекс',
    ready: 'Индексация завершена',
    failed: 'Индексация завершилась ошибкой',
    partial: 'Индексация завершена частично'
  };

  return labels[status] ?? status;
}

function summarizeJobs(jobs: Record<string, number>): string {
  const order: Array<[string, string]> = [
    ['running', 'в работе'],
    ['queued', 'в очереди'],
    ['waiting', 'ожидает'],
    ['completed', 'выполнено'],
    ['failed', 'с ошибкой']
  ];
  const parts = order
    .filter(([key]) => jobs[key])
    .map(([key, label]) => `${jobs[key]} ${label}`);

  if (parts.length === 0) {
    return 'Ожидаем первые задачи индексации.';
  }

  return `Задачи: ${parts.join(', ')}.`;
}
