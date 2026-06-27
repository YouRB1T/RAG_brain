import './styles.css';
import {
  buildIndexingProgress,
  isImportOperation,
  shouldPollProjectStatus
} from './indexing-progress';
import {
  buildReportProgress,
  shouldPollReportStatus
} from './report-progress';
import { renderReportDocument } from './report-viewer';
import { renderQueryAnswer, type QueryAnswer } from './query-answer';
import {
  buildProjectActivityCards,
  getProjectDisplayTitle,
  resolveProjectRowActivity,
  type ProjectActivity,
  type SearchStatus
} from './project-activity';

type BackendProgressSnapshot = {
  source: 'backend';
  stage: string;
  currentStep: string;
  percent: number;
  completedItems?: number;
  totalItems?: number;
};

type ProjectStatus = {
  projectId: string;
  sourceType: string;
  sourceRef: string;
  displayName: string | null;
  status: string;
  jobs: Record<string, number>;
  progress?: BackendProgressSnapshot;
};

type ProjectSummary = {
  projectId: string;
  sourceType: string;
  sourceRef: string;
  displayName: string | null;
  status: string;
  activity?: ProjectActivity;
  createdAt?: string;
  updatedAt?: string;
};

type ProjectFile = {
  id: string;
  path: string;
  language: string | null;
  sizeBytes: number | null;
};

type QueryResult = {
  projectId?: string;
  mode: 'lexical' | 'hybrid';
  answer?: QueryAnswer;
  results: Array<{
    chunkId: string;
    filePath: string;
    startLine: number;
    endLine: number;
    text: string;
    score: number;
    source?: string;
  }>;
};

type QueryHistoryItem = {
  id: string;
  projectId: string;
  query: string;
  mode: string | null;
  answerStatus: string | null;
  response: QueryResult;
  createdAt: string;
};

type ProjectReportDocument = {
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

type ProjectReport = {
  projectId?: string;
  status: string;
  artifacts: Record<string, string>;
  evidence: Array<Record<string, unknown>>;
  reportId?: string;
  documents?: ProjectReportDocument[];
  progress?: BackendProgressSnapshot;
  errorMessage?: string | null;
};

type CreateReportResponse = {
  projectId: string;
  reportId: string;
  status: string;
  progress?: BackendProgressSnapshot;
};

type AppState = {
  apiBase: string;
  projectId: string;
  projects: ProjectSummary[];
  projectFilter: string;
  status: ProjectStatus | null;
  files: ProjectFile[];
  query: string;
  queryResult: QueryResult | null;
  queryHistory: QueryHistoryItem[];
  searchStatus: SearchStatus;
  report: ProjectReport | null;
  busy: boolean;
  polling: boolean;
  reportPolling: boolean;
  message: string;
};

const state: AppState = {
  apiBase: localStorage.getItem('project-context-api-base') ?? localStorage.getItem('vibe-rag-api-base') ?? 'http://localhost:4000',
  projectId: localStorage.getItem('project-context-project-id') ?? localStorage.getItem('vibe-rag-project-id') ?? '',
  projects: [],
  projectFilter: '',
  status: null,
  files: [],
  query: 'Где находятся основные точки входа и маршруты?',
  queryResult: null,
  queryHistory: [],
  searchStatus: {
    state: 'idle',
    label: 'ожидание'
  },
  report: null,
  busy: false,
  polling: false,
  reportPolling: false,
  message: 'Готово'
};

const statusPollIntervalMs = 1500;
const reportPollIntervalMs = 1200;
let statusPollTimer: ReturnType<typeof window.setTimeout> | undefined;
let reportPollTimer: ReturnType<typeof window.setTimeout> | undefined;

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('App root is missing');
}

render();
void bootstrapFromUrl();

async function bootstrapFromUrl(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const apiBase = params.get('apiBase');
  const projectId = params.get('projectId');
  const query = params.get('query');

  if (apiBase) {
    state.apiBase = apiBase;
    localStorage.setItem('project-context-api-base', state.apiBase);
  }

  if (projectId) {
    setProjectId(projectId);
  }

  if (query) {
    state.query = query;
  }

  await loadProjects({ quiet: true });

  if (!state.projectId && state.projects.length > 0) {
    setProjectId(state.projects[0].projectId);
  }

  if (!apiBase && !projectId && !query) {
    if (state.projectId) {
      await loadProject();
    }
    return;
  }

  render();

  if (state.projectId) {
    await loadProject();
  }

  if (params.get('autoQuery') === '1') {
    await askProject();
  }

  if (params.get('autoReport') === '1') {
    await loadReport();
  }
}

function render(): void {
  const importOperationActive = isImportOperation(currentProgressRuntime());
  app.innerHTML = `
    <section class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">ПК</div>
          <div>
            <h1>Проектный контекст</h1>
            <p>Локальный анализ кода</p>
          </div>
        </div>

        <label class="field">
          <span>API Gateway</span>
          <input id="apiBase" value="${escapeHtml(state.apiBase)}" />
        </label>

        <section class="panel project-switcher">
          <div class="section-title">
            <h2>Проекты</h2>
            <span>${state.projects.length}</span>
          </div>
          <input id="projectFilter" value="${escapeHtml(state.projectFilter)}" placeholder="Поиск проекта" />
          <div class="project-list">${renderProjectList()}</div>
          <button id="reloadProjects" type="button" class="secondary">Обновить список</button>
        </section>

        <form id="gitForm" class="panel">
          <h2>Импорт Git</h2>
          <input id="gitUrl" placeholder="https://github.com/org/repo.git" />
          <button type="submit">Импортировать</button>
        </form>

        <form id="zipForm" class="panel">
          <h2>Импорт zip</h2>
          <input id="zipFile" type="file" accept=".zip,application/zip" />
          <button type="submit">Загрузить zip</button>
        </form>

        <label class="field">
          <span>ID проекта</span>
          <input id="projectId" value="${escapeHtml(state.projectId)}" placeholder="project_..." />
        </label>
        <div class="button-row">
          <button id="loadProject">Открыть</button>
          <button id="refreshStatus" class="secondary">Обновить</button>
        </div>

        <label class="field">
          <span>Название проекта</span>
          <input id="projectDisplayName" value="${escapeHtml(currentProjectDisplayName())}" placeholder="Название проекта" />
        </label>
        <button id="renameProject" type="button" class="secondary" ${state.projectId ? '' : 'disabled'}>Переименовать</button>

        <p class="message">${escapeHtml(state.message)}</p>
      </aside>

      <section class="workspace">
        <header class="topbar">
          <div>
            <h2>${importOperationActive ? 'Импорт нового проекта' : state.projectId ? escapeHtml(currentProjectTitle()) : 'Проект не выбран'}</h2>
            <p>${importOperationActive ? 'Клонируем репозиторий и создаем запись проекта.' : state.status ? `${escapeHtml(state.status.sourceType)} · ${escapeHtml(state.status.sourceRef)}` : 'Импортируйте репозиторий или загрузите zip-архив.'}</p>
          </div>
          <div class="status-pill ${state.status?.status ?? 'idle'}">${escapeHtml(statusLabel(state.status?.status ?? 'idle'))}</div>
        </header>

        ${renderProgressPanel()}

        ${renderActivityStrip()}

        <section class="main-grid">
          <section class="ask-panel">
            <div class="section-title">
              <h2>Вопрос по проекту</h2>
              <span>${escapeHtml(state.searchStatus.label)}</span>
            </div>
            <textarea id="queryInput">${escapeHtml(state.query)}</textarea>
            <button id="askProject">Найти ответ</button>
            ${renderQueryHistory()}
            <div class="results">${renderResults()}</div>
          </section>

          <aside class="right-rail">
            <section class="rail-panel">
              <div class="section-title">
                <h2>Проиндексированные файлы</h2>
                <span>${state.files.length}</span>
              </div>
              <div class="file-list">${renderFiles()}</div>
            </section>

            <section class="rail-panel">
              <div class="section-title">
                <h2>Отчет</h2>
                <span>${escapeHtml(state.report?.status ?? 'none')}</span>
              </div>
              <div class="button-row">
                <button id="createReport" ${state.reportPolling ? 'disabled' : ''}>${state.reportPolling ? 'Формируется' : 'Создать'}</button>
                <button id="loadReport" class="secondary">Открыть</button>
              </div>
              ${renderReportProgressPanel()}
              <div class="report-viewer">${renderReportPreview()}</div>
            </section>
          </aside>
        </section>
      </section>
    </section>
  `;

  bindEvents();
}

function bindEvents(): void {
  document.querySelector<HTMLInputElement>('#apiBase')?.addEventListener('change', (event) => {
    state.apiBase = (event.target as HTMLInputElement).value.trim() || 'http://localhost:4000';
    localStorage.setItem('project-context-api-base', state.apiBase);
    void loadProjects();
  });

  document.querySelector<HTMLInputElement>('#projectFilter')?.addEventListener('input', (event) => {
    state.projectFilter = (event.target as HTMLInputElement).value;
    render();
  });

  document.querySelector<HTMLButtonElement>('#reloadProjects')?.addEventListener('click', () => {
    void loadProjects();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-project-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const projectId = button.dataset.projectId;
      if (projectId) {
        void selectProject(projectId);
      }
    });
  });

  document.querySelector<HTMLInputElement>('#projectId')?.addEventListener('change', (event) => {
    setProjectId((event.target as HTMLInputElement).value.trim());
  });

  document.querySelector<HTMLFormElement>('#gitForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    void importGit();
  });

  document.querySelector<HTMLFormElement>('#zipForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    void importZip();
  });

  document.querySelector<HTMLButtonElement>('#loadProject')?.addEventListener('click', () => {
    const value = document.querySelector<HTMLInputElement>('#projectId')?.value.trim() ?? '';
    setProjectId(value);
    void loadProject();
  });
  document.querySelector<HTMLButtonElement>('#refreshStatus')?.addEventListener('click', () => void loadProject());
  document.querySelector<HTMLButtonElement>('#renameProject')?.addEventListener('click', () => void renameProject());
  document.querySelector<HTMLButtonElement>('#askProject')?.addEventListener('click', () => void askProject());
  document.querySelectorAll<HTMLButtonElement>('[data-query-history-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const historyId = button.dataset.queryHistoryId;
      if (historyId) {
        selectQueryHistory(historyId);
      }
    });
  });
  document.querySelector<HTMLButtonElement>('#createReport')?.addEventListener('click', () => void createReport());
  document.querySelector<HTMLButtonElement>('#loadReport')?.addEventListener('click', () => void loadReport());
}

async function importGit(): Promise<void> {
  const url = document.querySelector<HTMLInputElement>('#gitUrl')?.value.trim();
  if (!url) {
    setMessage('Укажите Git URL');
    return;
  }

  await run('Импорт Git-проекта', async () => {
    const result = await api<{ projectId: string }>('/api/projects/import/git', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url })
    });
    setProjectId(result.projectId);
    await refreshProjectData();
    await loadProjects({ quiet: true });
    startStatusPolling(result.projectId);
  });
}

async function importZip(): Promise<void> {
  const file = document.querySelector<HTMLInputElement>('#zipFile')?.files?.[0];
  if (!file) {
    setMessage('Выберите zip-файл');
    return;
  }

  await run('Загрузка zip-проекта', async () => {
    const form = new FormData();
    form.append('file', file);
    const result = await api<{ projectId: string }>('/api/projects/import/zip', {
      method: 'POST',
      body: form
    });
    setProjectId(result.projectId);
    await refreshProjectData();
    await loadProjects({ quiet: true });
    startStatusPolling(result.projectId);
  });
}

async function loadProjects(options: { quiet?: boolean } = {}): Promise<void> {
  const load = async () => {
    const result = await api<{ projects: ProjectSummary[] }>('/api/projects');
    state.projects = result.projects;
  };

  if (options.quiet) {
    try {
      await load();
    } catch (error) {
      state.message = error instanceof Error ? error.message : 'Request failed';
    } finally {
      render();
    }
    return;
  }

  await run('Загрузка списка проектов', load);
}

async function selectProject(projectId: string): Promise<void> {
  setProjectId(projectId);
  await loadProject();
}

async function loadProject(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  await run('Загрузка проекта', () => refreshProjectData({ includeHistory: true }));

  if (shouldPollProjectStatus(state.status?.status)) {
    startStatusPolling(state.projectId);
  }
}

async function refreshProjectData(options: { includeHistory?: boolean } = {}): Promise<void> {
  state.status = await api<ProjectStatus>(`/api/projects/${state.projectId}/status`);
  state.files = (await api<{ files: ProjectFile[] }>(`/api/projects/${state.projectId}/files`)).files;
  if (options.includeHistory ?? false) {
    await loadQueryHistory();
  }
}

async function loadQueryHistory(): Promise<void> {
  if (!state.projectId) {
    state.queryHistory = [];
    return;
  }

  const result = await api<{ history: QueryHistoryItem[] }>(`/api/projects/${state.projectId}/query-history`);
  state.queryHistory = result.history;
}

function selectQueryHistory(historyId: string): void {
  const item = state.queryHistory.find((historyItem) => historyItem.id === historyId);
  if (!item) {
    return;
  }

  state.query = item.query;
  state.queryResult = item.response;
  state.searchStatus = {
    state: 'history',
    label: 'из истории'
  };
  state.message = 'Ответ загружен из истории';
  render();
}

async function renameProject(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  const displayName = document.querySelector<HTMLInputElement>('#projectDisplayName')?.value.trim() ?? '';
  await run('Переименование проекта', async () => {
    const project = await api<ProjectSummary>(`/api/projects/${state.projectId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ displayName })
    });
    state.projects = state.projects.map((item) => item.projectId === project.projectId ? project : item);
    if (state.status?.projectId === project.projectId) {
      state.status = {
        ...state.status,
        displayName: project.displayName
      };
    }
    await loadProjects({ quiet: true });
  });
}

async function askProject(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  const query = document.querySelector<HTMLTextAreaElement>('#queryInput')?.value.trim() ?? '';
  if (!query) {
    setMessage('Введите вопрос');
    return;
  }

  state.query = query;
  state.queryResult = null;
  state.searchStatus = {
    state: 'searching',
    label: 'ищем ответ'
  };
  state.busy = true;
  state.message = 'Поиск по проекту';
  render();

  try {
    state.queryResult = await api<QueryResult>(`/api/projects/${state.projectId}/query`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, limit: 8 })
    });
    state.searchStatus = {
      state: 'answered',
      label: 'ответ найден'
    };
    await loadQueryHistory();
    await loadProjects({ quiet: true });
    state.message = completionMessage();
  } catch (error) {
    state.searchStatus = {
      state: 'error',
      label: 'ошибка поиска'
    };
    state.message = error instanceof Error ? error.message : 'Request failed';
  } finally {
    state.busy = false;
    render();
  }
}

async function createReport(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  await run('Создание отчета', async () => {
    const created = await api<CreateReportResponse>(`/api/projects/${state.projectId}/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({})
    });
    state.report = {
      projectId: created.projectId,
      reportId: created.reportId,
      status: created.status,
      artifacts: {},
      evidence: [],
      progress: created.progress,
      errorMessage: null
    };
    await loadProjects({ quiet: true });
    startReportPolling(state.projectId);
  });
}

async function loadReport(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  await run('Загрузка отчета', async () => {
    state.report = withDocumentUrls(await api<ProjectReport>(`/api/projects/${state.projectId}/report`));
    if (shouldPollReportStatus(state.report.status)) {
      startReportPolling(state.projectId);
    } else {
      stopReportPolling();
    }
  });
}

function withDocumentUrls(report: ProjectReport): ProjectReport {
  const projectId = report.projectId ?? state.projectId;
  if (!projectId || !report.reportId || !report.documents) {
    return report;
  }

  const apiBase = state.apiBase.replace(/\/+$/, '');
  const encodedProjectId = encodeURIComponent(projectId);
  const encodedReportId = encodeURIComponent(report.reportId);

  return {
    ...report,
    projectId,
    documents: report.documents.map((document) => ({
      ...document,
      url:
        document.url ??
        `${apiBase}/api/projects/${encodedProjectId}/reports/${encodedReportId}/documents/${encodeURIComponent(document.fileName)}`
    }))
  };
}

async function run(label: string, task: () => Promise<void>): Promise<void> {
  state.busy = true;
  state.message = label;
  render();
  try {
    await task();
    state.message = completionMessage();
  } catch (error) {
    stopStatusPolling();
    state.message = error instanceof Error ? error.message : 'Request failed';
  } finally {
    state.busy = false;
    render();
  }
}

function startStatusPolling(projectId: string): void {
  stopStatusPolling();
  if (!projectId || !shouldPollProjectStatus(state.status?.status)) {
    return;
  }

  state.polling = true;
  state.message = 'Индексация запущена - статус обновляется автоматически';
  scheduleStatusPolling(projectId);
  render();
}

function stopStatusPolling(): void {
  if (statusPollTimer) {
    window.clearTimeout(statusPollTimer);
    statusPollTimer = undefined;
  }
  state.polling = false;
}

function startReportPolling(projectId: string): void {
  stopReportPolling();
  if (!projectId || !shouldPollReportStatus(state.report?.status)) {
    return;
  }

  state.reportPolling = true;
  scheduleReportPolling(projectId);
  render();
}

function stopReportPolling(): void {
  if (reportPollTimer) {
    window.clearTimeout(reportPollTimer);
    reportPollTimer = undefined;
  }
  state.reportPolling = false;
}

function scheduleReportPolling(projectId: string): void {
  reportPollTimer = window.setTimeout(() => {
    void pollReportStatus(projectId);
  }, reportPollIntervalMs);
}

async function pollReportStatus(projectId: string): Promise<void> {
  if (projectId !== state.projectId) {
    return;
  }

  try {
    state.report = withDocumentUrls(await api<ProjectReport>(`/api/projects/${projectId}/report`));
    await loadProjects({ quiet: true });
    if (projectId !== state.projectId) {
      return;
    }

    if (shouldPollReportStatus(state.report.status)) {
      state.reportPolling = true;
      scheduleReportPolling(projectId);
      render();
      return;
    }

    stopReportPolling();
  } catch (error) {
    stopReportPolling();
    state.message = error instanceof Error ? error.message : 'Request failed';
  } finally {
    render();
  }
}

function scheduleStatusPolling(projectId: string): void {
  statusPollTimer = window.setTimeout(() => {
    void pollProjectStatus(projectId);
  }, statusPollIntervalMs);
}

async function pollProjectStatus(projectId: string): Promise<void> {
  if (projectId !== state.projectId) {
    return;
  }

  try {
    await refreshProjectData();
    await loadProjects({ quiet: true });

    if (projectId !== state.projectId) {
      return;
    }

    if (shouldPollProjectStatus(state.status?.status)) {
      state.polling = true;
      state.message = `Индексация: ${statusLabel(state.status?.status ?? 'idle')}`;
      scheduleStatusPolling(projectId);
      render();
      return;
    }

    stopStatusPolling();
    state.message = completionMessage();
  } catch (error) {
    stopStatusPolling();
    state.message = error instanceof Error ? error.message : 'Request failed';
  } finally {
    render();
  }
}

function completionMessage(): string {
  if (state.polling && shouldPollProjectStatus(state.status?.status)) {
    return 'Индексация выполняется - статус обновляется автоматически';
  }

  if (state.status?.status === 'ready') {
    return 'Индексация завершена';
  }

  if (state.status?.status === 'failed') {
    return 'Индексация завершилась ошибкой';
  }

  if (state.status?.status === 'partial') {
    return 'Индексация завершена частично';
  }

  return 'Готово';
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${state.apiBase}${path}`, init);
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }

  return (await response.json()) as T;
}

function setProjectId(projectId: string): void {
  stopStatusPolling();
  stopReportPolling();
  state.projectId = projectId;
  state.status = null;
  state.files = [];
  state.queryResult = null;
  state.queryHistory = [];
  state.searchStatus = {
    state: 'idle',
    label: 'ожидание'
  };
  state.report = null;
  localStorage.setItem('project-context-project-id', projectId);
}

function setMessage(message: string): void {
  state.message = message;
  render();
}

function renderActivityStrip(): string {
  const cards = buildProjectActivityCards({
    projectStatus: state.status?.status,
    jobs: state.status?.jobs,
    searchStatus: state.searchStatus
  });

  return `
    <section class="activity-strip">
      ${cards.map((card) => `
        <div class="activity-card ${card.tone}">
          <span>${escapeHtml(card.title)}</span>
          <strong>${escapeHtml(card.status)}</strong>
        </div>
      `).join('')}
    </section>
  `;
}

function renderStep(status: string): string {
  const active = state.status?.status === status;
  const complete = status === 'ready' && state.status?.status === 'ready';
  const count = state.status?.jobs?.queued ?? 0;
  return `
    <div class="step ${active || complete ? 'active' : ''}">
      <span>${statusLabel(status)}</span>
      <strong>${complete ? 'готово' : active ? 'в работе' : count ? `${count} в очереди` : 'ожидание'}</strong>
    </div>
  `;
}

function renderProgressPanel(): string {
  const runtime = currentProgressRuntime();
  const progress = buildIndexingProgress(state.status, runtime);
  const importOperationActive = isImportOperation(runtime);
  const status = importOperationActive ? 'importing' : state.status?.status ?? 'idle';
  const fileCount = importOperationActive ? 0 : state.files.length;
  const projectMeta = importOperationActive
    ? 'projectId ожидается'
    : state.projectId
      ? escapeHtml(state.projectId)
      : 'projectId ожидается';
  const live = state.polling ? '<span class="live-indicator"><i></i>автообновление</span>' : '';

  return `
    <section class="progress-panel">
      <div class="progress-head">
        <div>
          <h3>${escapeHtml(progress.title)}</h3>
          <p>${escapeHtml(progress.detail)}</p>
        </div>
        <strong>${progress.percent}%</strong>
      </div>
      <div class="progress-track" aria-label="Прогресс индексации">
        <span style="width: ${progress.percent}%"></span>
      </div>
      <div class="progress-meta">
        <span>${escapeHtml(statusLabel(status))}</span>
        <span>${fileCount} файлов</span>
        <span>${projectMeta}</span>
        ${live}
      </div>
    </section>
  `;
}

function renderReportProgressPanel(): string {
  const progress = buildReportProgress(state.report);
  const live = state.reportPolling ? '<span class="live-indicator"><i></i>автообновление</span>' : '';
  return `
    <section class="report-progress-panel">
      <div class="progress-head">
        <div>
          <h3>${escapeHtml(progress.title)}</h3>
          <p>${escapeHtml(progress.detail)}</p>
        </div>
        <strong>${progress.percent}%</strong>
      </div>
      <div class="progress-track" aria-label="Прогресс формирования отчета">
        <span style="width: ${progress.percent}%"></span>
      </div>
      <div class="progress-meta">
        <span>${escapeHtml(state.report?.status ?? 'none')}</span>
        ${live}
      </div>
    </section>
  `;
}

function currentProgressRuntime() {
  return {
    busy: state.busy,
    message: state.message,
    polling: state.polling
  };
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    idle: 'ожидание',
    importing: 'импорт',
    'quick-indexing': 'быстрый индекс',
    'deep-indexing': 'глубокий индекс',
    ready: 'готово',
    failed: 'ошибка',
    partial: 'частично'
  };

  return labels[status] ?? status;
}

function currentProjectSummary(): ProjectSummary | undefined {
  return state.projects.find((project) => project.projectId === state.projectId);
}

function currentProjectDisplayName(): string {
  return state.status?.displayName ?? currentProjectSummary()?.displayName ?? '';
}

function currentProjectTitle(): string {
  const displayName = currentProjectDisplayName();
  return displayName || state.projectId;
}

function renderProjectList(): string {
  const filter = state.projectFilter.trim().toLowerCase();
  const projects = state.projects.filter((project) => {
    if (!filter) {
      return true;
    }

    return `${project.projectId} ${project.sourceType} ${project.sourceRef} ${project.displayName ?? ''} ${project.activity?.label ?? project.status}`
      .toLowerCase()
      .includes(filter);
  });

  if (projects.length === 0) {
    return '<p class="empty">Проекты не найдены.</p>';
  }

  return projects
    .map((project) => {
      const active = project.projectId === state.projectId;
      const activity = resolveProjectRowActivity(project, {
        selectedProjectId: state.projectId,
        searchStatus: state.searchStatus,
        reportPolling: state.reportPolling
      });
      return `
        <button class="project-row ${active ? 'active' : ''}" type="button" data-project-id="${escapeHtml(project.projectId)}">
          <span>
            <strong>${escapeHtml(getProjectDisplayTitle(project))}</strong>
            <small>${escapeHtml(shortSourceRef(project))} · ${escapeHtml(project.projectId)}</small>
          </span>
          <span class="project-meta">
            <em class="${escapeHtml(activity.kind)} ${escapeHtml(activity.status)}">${escapeHtml(activity.label)}</em>
            <small>${escapeHtml(formatDate(project.updatedAt))}</small>
          </span>
        </button>
      `;
    })
    .join('');
}

function shortSourceRef(project: ProjectSummary): string {
  if (project.sourceType === 'zip') {
    return project.sourceRef;
  }

  try {
    const url = new URL(project.sourceRef);
    return url.pathname.replace(/^\/|\.git$/g, '') || project.sourceRef;
  } catch {
    return project.sourceRef;
  }
}

function formatDate(value: string | undefined): string {
  if (!value) {
    return 'нет даты';
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value));
}

function renderQueryHistory(): string {
  if (state.queryHistory.length === 0) {
    return '<div class="query-history"><p class="empty">История запросов пока пустая.</p></div>';
  }

  return `
    <div class="query-history">
      <div class="query-history-head">
        <strong>История запросов</strong>
        <span>${state.queryHistory.length}</span>
      </div>
      <div class="query-history-list">
        ${state.queryHistory.slice(0, 8).map((item) => `
          <button type="button" class="query-history-item" data-query-history-id="${escapeHtml(item.id)}">
            <span>${escapeHtml(item.query)}</span>
            <small>${escapeHtml(formatDate(item.createdAt))} · ${escapeHtml(item.answerStatus ?? item.mode ?? 'lexical')}</small>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderResults(): string {
  if (!state.queryResult) {
    return '<p class="empty">Задайте вопрос, чтобы увидеть найденные фрагменты кода.</p>';
  }

  const answerHtml = renderQueryAnswer(state.queryResult.answer);
  if (state.queryResult.results.length === 0) {
    if (answerHtml) {
      return `${answerHtml}<p class="empty">No matching evidence chunks.</p>`;
    }
    return '<p class="empty">Подходящие фрагменты не найдены.</p>';
  }

  if (answerHtml) {
    return `${answerHtml}${renderCurrentResultItems()}`;
  }

  return state.queryResult.results
    .map(
      (item) => `
        <article class="result">
          <div>
            <strong>${escapeHtml(item.filePath)}:${item.startLine}-${item.endLine}</strong>
            <span>${escapeHtml(item.source ?? state.queryResult?.mode ?? 'lexical')} · ${item.score.toFixed(2)}</span>
          </div>
          <pre>${escapeHtml(item.text)}</pre>
        </article>
      `
    )
    .join('');
}

function renderCurrentResultItems(): string {
  if (!state.queryResult) {
    return '';
  }

  return state.queryResult.results
    .map(
      (item) => `
        <article class="result">
          <div>
            <strong>${escapeHtml(item.filePath)}:${item.startLine}-${item.endLine}</strong>
            <span>${escapeHtml(item.source ?? state.queryResult?.mode ?? 'lexical')} - ${item.score.toFixed(2)}</span>
          </div>
          <pre>${escapeHtml(item.text)}</pre>
        </article>
      `
    )
    .join('');
}

function renderFiles(): string {
  if (state.files.length === 0) {
    return '<p class="empty">Файлы пока не загружены.</p>';
  }

  return state.files
    .slice(0, 80)
    .map(
      (file) => `
        <div class="file-row">
          <span>${escapeHtml(file.path)}</span>
          <small>${escapeHtml(file.language ?? 'text')} · ${formatBytes(file.sizeBytes)}</small>
        </div>
      `
    )
    .join('');
}

function renderReportPreview(): string {
  return renderReportDocument(state.report);
}

function formatBytes(value: number | null): string {
  if (!value) {
    return '0 B';
  }

  if (value < 1024) {
    return `${value} B`;
  }

  return `${Math.round(value / 1024)} KB`;
}

function escapeHtml(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
