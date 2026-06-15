import './styles.css';

type ProjectStatus = {
  projectId: string;
  sourceType: string;
  sourceRef: string;
  status: string;
  jobs: Record<string, number>;
};

type ProjectFile = {
  id: string;
  path: string;
  language: string | null;
  sizeBytes: number | null;
};

type QueryResult = {
  mode: 'lexical' | 'hybrid';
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

type ProjectReport = {
  status: string;
  artifacts: Record<string, string>;
  evidence: Array<Record<string, unknown>>;
};

type AppState = {
  apiBase: string;
  projectId: string;
  status: ProjectStatus | null;
  files: ProjectFile[];
  query: string;
  queryResult: QueryResult | null;
  report: ProjectReport | null;
  busy: boolean;
  message: string;
};

const state: AppState = {
  apiBase: localStorage.getItem('project-context-api-base') ?? localStorage.getItem('vibe-rag-api-base') ?? 'http://localhost:4000',
  projectId: localStorage.getItem('project-context-project-id') ?? localStorage.getItem('vibe-rag-project-id') ?? '',
  status: null,
  files: [],
  query: 'Где находятся основные точки входа и маршруты?',
  queryResult: null,
  report: null,
  busy: false,
  message: 'Готово'
};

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

  if (!apiBase && !projectId && !query) {
    return;
  }

  render();

  if (params.get('autoLoad') === '1') {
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

        <p class="message">${escapeHtml(state.message)}</p>
      </aside>

      <section class="workspace">
        <header class="topbar">
          <div>
            <h2>${state.projectId ? escapeHtml(state.projectId) : 'Проект не выбран'}</h2>
            <p>${state.status ? `${escapeHtml(state.status.sourceType)} · ${escapeHtml(state.status.sourceRef)}` : 'Импортируйте репозиторий или загрузите zip-архив.'}</p>
          </div>
          <div class="status-pill ${state.status?.status ?? 'idle'}">${escapeHtml(statusLabel(state.status?.status ?? 'idle'))}</div>
        </header>

        <section class="timeline">
          ${renderStep('importing')}
          ${renderStep('quick-indexing')}
          ${renderStep('deep-indexing')}
          ${renderStep('ready')}
        </section>

        <section class="main-grid">
          <section class="ask-panel">
            <div class="section-title">
              <h2>Вопрос по проекту</h2>
              <span>${escapeHtml(state.queryResult?.mode ?? 'lexical')}</span>
            </div>
            <textarea id="queryInput">${escapeHtml(state.query)}</textarea>
            <button id="askProject">Найти ответ</button>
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
                <button id="createReport">Создать</button>
                <button id="loadReport" class="secondary">Открыть</button>
              </div>
              <pre class="report-preview">${escapeHtml(renderReportPreview())}</pre>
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
  document.querySelector<HTMLButtonElement>('#askProject')?.addEventListener('click', () => void askProject());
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
    await loadProject();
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
    await loadProject();
  });
}

async function loadProject(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  await run('Загрузка проекта', async () => {
    state.status = await api<ProjectStatus>(`/api/projects/${state.projectId}/status`);
    state.files = (await api<{ files: ProjectFile[] }>(`/api/projects/${state.projectId}/files`)).files;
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
  await run('Поиск по проекту', async () => {
    state.queryResult = await api<QueryResult>(`/api/projects/${state.projectId}/query`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, limit: 8 })
    });
  });
}

async function createReport(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  await run('Создание отчета', async () => {
    await api(`/api/projects/${state.projectId}/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({})
    });
    await loadReport();
  });
}

async function loadReport(): Promise<void> {
  if (!state.projectId) {
    setMessage('Укажите ID проекта');
    return;
  }

  await run('Загрузка отчета', async () => {
    state.report = await api<ProjectReport>(`/api/projects/${state.projectId}/report`);
  });
}

async function run(label: string, task: () => Promise<void>): Promise<void> {
  state.busy = true;
  state.message = label;
  render();
  try {
    await task();
    state.message = 'Готово';
  } catch (error) {
    state.message = error instanceof Error ? error.message : 'Request failed';
  } finally {
    state.busy = false;
    render();
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${state.apiBase}${path}`, init);
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }

  return (await response.json()) as T;
}

function setProjectId(projectId: string): void {
  state.projectId = projectId;
  localStorage.setItem('project-context-project-id', projectId);
}

function setMessage(message: string): void {
  state.message = message;
  render();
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

function renderResults(): string {
  if (!state.queryResult) {
    return '<p class="empty">Задайте вопрос, чтобы увидеть найденные фрагменты кода.</p>';
  }

  if (state.queryResult.results.length === 0) {
    return '<p class="empty">Подходящие фрагменты не найдены.</p>';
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
  if (!state.report) {
    return 'Отчет пока не загружен.';
  }

  return state.report.artifacts.overviewMd ?? JSON.stringify(state.report.artifacts, null, 2);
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
