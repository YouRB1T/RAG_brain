export type BackendReportProgressSnapshot = {
  source: 'backend';
  stage: string;
  currentStep: string;
  percent: number;
  completedItems?: number;
  totalItems?: number;
};

export type ReportProgressStatus = {
  status: string;
  progress?: BackendReportProgressSnapshot;
} | null;

export type ReportProgress = {
  percent: number;
  title: string;
  detail: string;
  shouldPoll: boolean;
};

const activeReportStatuses = new Set(['queued', 'running']);

export function shouldPollReportStatus(status: string | undefined): boolean {
  return status ? activeReportStatuses.has(status) : false;
}

export function buildReportProgress(report: ReportProgressStatus): ReportProgress {
  if (!report) {
    return {
      percent: 0,
      title: 'Отчет не запускался',
      detail: 'Создайте отчет, чтобы увидеть ход формирования.',
      shouldPoll: false
    };
  }

  const shouldPoll = shouldPollReportStatus(report.status);
  if (report.progress) {
    return {
      percent: clampPercent(report.progress.percent),
      title: reportTitle(report.progress.stage, report.status),
      detail: reportDetail(report.progress),
      shouldPoll
    };
  }

  return {
    percent: reportPercent(report.status),
    title: reportTitle(report.status, report.status),
    detail: reportFallbackDetail(report.status),
    shouldPoll
  };
}

function reportTitle(stage: string, status: string): string {
  if (status === 'completed' || stage === 'completed') {
    return 'Отчет готов';
  }

  if (status === 'failed' || stage === 'failed') {
    return 'Ошибка формирования отчета';
  }

  return 'Формирование отчета';
}

function reportDetail(progress: BackendReportProgressSnapshot): string {
  if (
    progress.stage === 'collecting-evidence' &&
    typeof progress.completedItems === 'number' &&
    typeof progress.totalItems === 'number' &&
    progress.totalItems > 0
  ) {
    return `Собираем доказательства: ${progress.completedItems} из ${progress.totalItems}.`;
  }

  if (
    progress.stage === 'building-sections' &&
    typeof progress.completedItems === 'number' &&
    typeof progress.totalItems === 'number' &&
    progress.totalItems > 0
  ) {
    return `Собираем разделы отчета: ${progress.completedItems} из ${progress.totalItems}.`;
  }

  return reportFallbackDetail(progress.stage);
}

function reportFallbackDetail(status: string): string {
  const details: Record<string, string> = {
    queued: 'Задача отчета поставлена в очередь.',
    running: 'Report-service начал формирование отчета.',
    completed: 'Markdown-разделы и evidence сохранены.',
    failed: 'Report-service вернул ошибку.',
    'collecting-evidence': 'Собираем evidence через retrieval-service.',
    'building-sections': 'Собираем markdown-разделы отчета.'
  };

  return details[status] ?? 'Ожидаем обновление report-service.';
}

function reportPercent(status: string): number {
  const values: Record<string, number> = {
    queued: 8,
    running: 20,
    completed: 100,
    failed: 100
  };

  return values[status] ?? 0;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value)));
}
