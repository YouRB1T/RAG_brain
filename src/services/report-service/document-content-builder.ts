import type { EvidenceSnippet } from './evidence-snippets.js';
import type { ReportDocumentKey } from './report-documents.js';

export type DocumentRetrievalPlan = {
  key: ReportDocumentKey;
  queries: string[];
};

export type DocumentSection = {
  heading: string;
  body: string[];
};

export type DocumentContent = {
  key: ReportDocumentKey;
  title: string;
  sections: DocumentSection[];
  diagramSvgs: string[];
};

export const documentRetrievalPlans: DocumentRetrievalPlan[] = [
  {
    key: 'overview',
    queries: [
      'На русском опиши назначение проекта по README документации package metadata основным модулям entrypoint',
      'Что делает этот проект README main modules services business domain source'
    ]
  },
  {
    key: 'functional-flow',
    queries: [
      'На русском опиши пользовательские сценарии workflow command handler route controller page screen',
      'Основной бизнес процесс use case service worker queue event'
    ]
  },
  {
    key: 'architecture',
    queries: [
      'На русском опиши архитектуру component service module package layer dependency storage queue',
      'database cache broker external service runtime topology architecture'
    ]
  },
  {
    key: 'data-models',
    queries: [
      'На русском опиши модели данных model entity schema DTO type interface struct dataclass migration table ORM',
      'request response payload validation serializer repository data models'
    ]
  },
  {
    key: 'api-integrations',
    queries: [
      'На русском опиши API endpoint route controller handler integration webhook client external service',
      'HTTP queue topic event producer consumer request response contract API integrations'
    ]
  },
  {
    key: 'deployment-operations',
    queries: [
      'На русском опиши запуск и эксплуатацию Docker docker-compose Kubernetes helm deploy CI environment variables ports healthcheck',
      'configuration secrets logging monitoring startup script production deployment operations'
    ]
  },
  {
    key: 'risks-unknowns',
    queries: [
      'На русском опиши риски FIXME deprecated workaround hack risk security error exception unknown',
      'missing tests failing branch unsafe default manual step risks unknowns'
    ]
  }
];

export function buildDocumentContent(input: {
  key: ReportDocumentKey;
  title: string;
  snippets: EvidenceSnippet[];
  answerTexts?: string[];
  diagramSvgs: string[];
  diagramErrors: string[];
}): DocumentContent {
  const rankedSnippets = prioritizeSnippets(input.key, input.snippets).slice(0, 6);
  const evidenceLines = rankedSnippets.length > 0
    ? rankedSnippets.map((snippet) => {
        const language = snippet.language ? `, ${snippet.language}` : '';
        return `Источник: ${snippet.filePath}:${snippet.startLine}-${snippet.endLine}${language}. ${snippet.excerpt}`;
      })
    : ['Недостаточно индексированных данных для уверенного вывода. Переиндексируйте проект или проверьте репозиторий вручную.'];

  const diagramLines = input.diagramErrors.length > 0
    ? input.diagramErrors.map((error) => `Диаграмма недоступна: ${error}`)
    : ['Если для документа нужна схема, она отображается выше как отдельный графический блок.'];
  const answerTexts = (input.answerTexts ?? []).map(cleanAnswerText).filter(Boolean);
  const usableAnswerTexts = answerTexts.filter((text) =>
    isUsableGeneratedText(input.key, text, rankedSnippets)
  );

  return {
    key: input.key,
    title: documentTitle(input.key),
    diagramSvgs: input.diagramSvgs,
    sections: [
      {
        heading: input.key === 'overview' ? 'Краткое описание проекта' : 'Краткое описание',
        body: [buildSummary(input.key, usableAnswerTexts, rankedSnippets)]
      },
      {
        heading: 'Ключевые выводы',
        body: buildFindings(input.key, usableAnswerTexts, rankedSnippets)
      },
      {
        heading: 'Что проверить дальше',
        body: [documentRecommendation(input.key)]
      },
      {
        heading: 'Подтверждающие фрагменты',
        body: evidenceLines
      },
      {
        heading: 'Диаграммы',
        body: diagramLines
      }
    ]
  };
}

function documentTitle(key: ReportDocumentKey): string {
  const titles: Record<ReportDocumentKey, string> = {
    overview: 'Обзор проекта',
    'functional-flow': 'Функциональные сценарии',
    architecture: 'Архитектура',
    'data-models': 'Модели данных',
    'api-integrations': 'API и интеграции',
    'deployment-operations': 'Развертывание и эксплуатация',
    'risks-unknowns': 'Риски и неизвестные области'
  };

  return titles[key];
}

function buildSummary(
  key: ReportDocumentKey,
  answerTexts: string[],
  snippets: EvidenceSnippet[]
): string {
  const generated = answerTexts[0];
  if (generated) {
    return generated;
  }

  const lead = snippets[0];
  if (!lead) {
    return 'По текущему индексу недостаточно данных, чтобы надежно описать этот раздел. Документ создан как заготовка для ручной проверки.';
  }

  return `${documentPurpose(key)} ${buildEvidenceNarrative(key, snippets)}`;
}

function buildFindings(
  key: ReportDocumentKey,
  answerTexts: string[],
  snippets: EvidenceSnippet[]
): string[] {
  const extraGenerated = answerTexts.slice(1, 3);
  if (extraGenerated.length > 0) {
    return extraGenerated;
  }

  if (snippets.length === 0) {
    return ['Надежные выводы не сформированы: RAG не вернул достаточно релевантных фрагментов.'];
  }

  return snippets.slice(0, 3).map((snippet) => describeSnippetSignal(key, snippet));
}

function buildEvidenceNarrative(key: ReportDocumentKey, snippets: EvidenceSnippet[]): string {
  const signals = snippets.slice(0, 3).map((snippet) => describeSnippetSignal(key, snippet));
  return signals.join(' ');
}

function isUsableGeneratedText(
  key: ReportDocumentKey,
  text: string,
  snippets: EvidenceSnippet[]
): boolean {
  const normalized = text.toLowerCase();

  if (normalized.includes('what this document covers') || normalized.includes('no retrieved evidence')) {
    return false;
  }

  if (mentionsWeakAdminPath(key, normalized)) {
    return false;
  }

  const hasStrongEvidence = snippets.some((snippet) => getPathSignal(key, snippet.filePath) >= 60);
  if (!hasStrongEvidence) {
    return true;
  }

  return !mentionsInsufficientEvidence(normalized);
}

function mentionsWeakAdminPath(key: ReportDocumentKey, normalizedText: string): boolean {
  if (key === 'deployment-operations' || key === 'risks-unknowns') {
    return false;
  }

  return (
    normalizedText.includes('.github/') ||
    normalizedText.includes('issue_template') ||
    normalizedText.includes('pull_request_template')
  );
}

function mentionsInsufficientEvidence(normalizedText: string): boolean {
  return (
    normalizedText.includes('нельзя описать') ||
    normalizedText.includes('недостаточно данных') ||
    normalizedText.includes('недостаточно индексированных данных') ||
    normalizedText.includes('insufficient evidence')
  );
}

function documentPurpose(key: ReportDocumentKey): string {
  const purposes: Record<ReportDocumentKey, string> = {
    overview: 'Раздел описывает назначение проекта, его видимые возможности и основные репозиторные признаки.',
    'functional-flow': 'Раздел показывает, как пользовательские действия, команды, обработчики и фоновые процессы проходят через систему.',
    architecture: 'Раздел объясняет компоненты, границы модулей, хранилища, очереди и runtime-топологию.',
    'data-models': 'Раздел собирает сущности, схемы, DTO, интерфейсы, структуры, миграции и формы payload.',
    'api-integrations': 'Раздел описывает API-контракты, интеграционные точки, очереди и внешние зависимости.',
    'deployment-operations': 'Раздел фиксирует запуск, контейнеры, переменные окружения, порты, health-checks и эксплуатационные заметки.',
    'risks-unknowns': 'Раздел перечисляет слабодоказанные области, рискованные сигналы в коде и рекомендации по ручной проверке.'
  };

  return purposes[key];
}

function documentRecommendation(key: ReportDocumentKey): string {
  const recommendations: Record<ReportDocumentKey, string> = {
    overview: 'Проверьте README, package/build metadata и главный модуль проекта: эти источники обычно точнее всего объясняют назначение системы.',
    'functional-flow': 'Сверьте найденные сценарии с реальными пользовательскими действиями и тестами, потому что RAG видит только индексированные фрагменты.',
    architecture: 'Проверьте, совпадает ли схема компонентов с фактическим запуском, конфигурацией и зависимостями проекта.',
    'data-models': 'Сверьте перечисленные модели с миграциями, ORM-схемами, DTO и валидацией запросов.',
    'api-integrations': 'Проверьте контракты endpoint-ов, обработчиков очередей и внешних клиентов на актуальность.',
    'deployment-operations': 'Проверьте значения переменных окружения, порты, health-checks и инструкции запуска в целевой среде.',
    'risks-unknowns': 'Используйте этот раздел как список тем для ревью: часть рисков может быть ложноположительной из-за неполного индекса.'
  };

  return recommendations[key];
}

function prioritizeSnippets(key: ReportDocumentKey, snippets: EvidenceSnippet[]): EvidenceSnippet[] {
  const scored = snippets.map((snippet, index) => ({
    snippet,
    index,
    signal: getPathSignal(key, snippet.filePath)
  }));
  const shouldDropWeak =
    key !== 'deployment-operations' &&
    key !== 'risks-unknowns';

  return scored
    .filter((item) => !shouldDropWeak || item.signal > 0)
    .sort(
      (left, right) =>
        right.signal - left.signal ||
        right.snippet.score - left.snippet.score ||
        left.index - right.index
    )
    .map((item) => item.snippet);
}

function getPathSignal(key: ReportDocumentKey, filePath: string): number {
  const normalized = filePath.toLowerCase().replaceAll('\\', '/');
  if (key !== 'deployment-operations' && key !== 'risks-unknowns' && isLowSignalProjectAdminPath(normalized)) {
    return -100;
  }
  if (key !== 'deployment-operations' && key !== 'risks-unknowns' && normalized.startsWith('.github/')) {
    return -100;
  }

  if (normalized === 'readme.md' || normalized === 'readme.rst' || normalized.startsWith('readme')) {
    return 100;
  }
  if (normalized.startsWith('docs/')) {
    return 80;
  }
  if (['package.json', 'pyproject.toml', 'pom.xml', 'build.gradle', 'cargo.toml', 'go.mod'].includes(normalized)) {
    return 70;
  }
  if (normalized.startsWith('src/') || normalized.includes('/src/')) {
    return 60;
  }
  if (isSourceCodePath(normalized)) {
    return 55;
  }
  if (normalized.includes('model') || normalized.includes('schema') || normalized.includes('dto')) {
    return key === 'data-models' ? 90 : 45;
  }
  if (normalized.includes('route') || normalized.includes('controller') || normalized.includes('handler')) {
    return key === 'api-integrations' || key === 'functional-flow' ? 90 : 45;
  }
  if (normalized.includes('docker') || normalized.includes('.github/workflows/') || normalized.includes('deploy')) {
    return key === 'deployment-operations' ? 95 : 5;
  }
  if (normalized.startsWith('tests/') || normalized.includes('/tests/')) {
    return 10;
  }

  return 0;
}

function isLowSignalProjectAdminPath(normalizedPath: string): boolean {
  return (
    normalizedPath.includes('.github/issue_template') ||
    normalizedPath.includes('pull_request_template') ||
    normalizedPath.includes('.github/workflows/lock') ||
    normalizedPath.includes('.github/workflows/pre-commit') ||
    normalizedPath.includes('.github/workflows/publish')
  );
}

function isSourceCodePath(normalizedPath: string): boolean {
  return /\.(c|cc|cpp|cs|go|java|js|jsx|kt|mjs|php|py|rb|rs|swift|ts|tsx)$/.test(normalizedPath);
}

function describePathRole(filePath: string): string {
  const normalized = filePath.toLowerCase();
  if (normalized.includes('readme')) {
    return 'Документация проекта';
  }
  if (normalized.startsWith('docs/') || normalized.includes('/docs/')) {
    return 'Документация';
  }
  if (normalized.includes('package') || normalized.includes('pyproject') || normalized.includes('pom.xml')) {
    return 'Метаданные сборки';
  }
  if (normalized.startsWith('src/') || normalized.includes('/src/')) {
    return 'Исходный код';
  }
  if (normalized.includes('docker') || normalized.includes('deploy')) {
    return 'Развертывание';
  }

  return 'Индексированный фрагмент';
}

function describeSnippetSignal(key: ReportDocumentKey, snippet: EvidenceSnippet): string {
  const location = `${snippet.filePath}:${snippet.startLine}-${snippet.endLine}`;
  const role = describePathRole(snippet.filePath);
  const symbols = extractSymbols(snippet.excerpt);

  if (symbols.length > 0) {
    if (role.includes('Документация')) {
      return `${role} ${location} описывает публичный API и возможности: ${symbols.join(', ')}.`;
    }

    if (role === 'Исходный код') {
      return `${role} ${location} показывает реализацию или типы, важные для раздела: ${symbols.join(', ')}.`;
    }

    return `${role} ${location} дает релевантные признаки для раздела: ${symbols.join(', ')}.`;
  }

  const readablePhrase = extractReadablePhrase(snippet.excerpt);
  if (readablePhrase) {
    return `${role} ${location} содержит смысловой фрагмент: ${readablePhrase}.`;
  }

  if (key === 'overview') {
    return `${role} ${location} помогает определить назначение проекта без использования служебных шаблонов.`;
  }

  return `${role} ${location} подтверждает вывод по разделу.`;
}

function extractSymbols(value: string): string[] {
  const found = new Set<string>();
  const patterns = [
    /\b(?:autofunction|autoclass|automodule)::\s*([A-Za-z_][\w.]*)/g,
    /\b(?:class|def|interface|type|struct|enum|function|component|service)\s+([A-Za-z_$][\w$]*)/g,
    /\b([A-Za-z_][\w]*)\s*\(/g
  ];

  for (const pattern of patterns) {
    for (const match of value.matchAll(pattern)) {
      addSymbol(found, match[1]);
    }
  }

  for (const match of value.matchAll(/:members:\s*([^\n]+)/g)) {
    for (const member of match[1]?.split(',') ?? []) {
      addSymbol(found, member.trim());
    }
  }

  return [...found].slice(0, 6);
}

function addSymbol(target: Set<string>, value: string | undefined): void {
  if (!value) {
    return;
  }

  const symbol = value.trim().replace(/[^\w.$]/g, '');
  const normalized = symbol.toLowerCase();
  const ignored = new Set([
    'assert',
    'case',
    'const',
    'from',
    'if',
    'import',
    'null',
    'return',
    'static',
    'switch',
    'void'
  ]);

  if (symbol.length < 2 || ignored.has(normalized)) {
    return;
  }

  target.add(symbol);
}

function extractReadablePhrase(value: string): string | null {
  const lines = value
    .split(/\r?\n|(?<=\.)\s+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .filter((line) => !line.startsWith('.. '))
    .filter((line) => !line.startsWith(':'))
    .filter((line) => !/^[=\-`~#* ]+$/.test(line));
  const phrase = lines.find((line) => line.split(/\s+/).length >= 6);

  if (!phrase) {
    return null;
  }

  return phrase.length <= 260 ? phrase : `${phrase.slice(0, 257)}...`;
}

function cleanAnswerText(value: string): string {
  return value
    .trim()
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\n{3,}/g, '\n\n');
}
