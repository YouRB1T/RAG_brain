import { randomUUID } from 'node:crypto';

export type ProjectFileResult = {
  id: string;
  path: string;
  language: string | null;
  fileHash: string | null;
  sizeBytes: number | null;
};

export type ProjectFilesResult = {
  projectId: string;
  files: ProjectFileResult[];
};

export type ChunkDetail = {
  id: string;
  projectId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  text: string;
  chunkHash: string;
};

export type LexicalSearchInput = {
  projectId: string;
  query: string;
  limit: number;
};

export type LexicalSearchResultItem = {
  chunkId: string;
  fileId: string;
  filePath: string;
  language: string | null;
  startLine: number;
  endLine: number;
  text: string;
  score: number;
};

export type LexicalSearchResult = {
  projectId: string;
  mode: 'lexical';
  results: LexicalSearchResultItem[];
};

export type QueryHistoryItem = {
  id: string;
  projectId: string;
  query: string;
  mode: string | null;
  answerStatus: string | null;
  response: unknown;
  createdAt: Date;
};

export type RetrievalQueryClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

export type RetrievalRepositoryOptions = {
  createId?: () => string;
};

type FileRow = {
  id: string;
  path: string;
  language: string | null;
  file_hash: string | null;
  size_bytes: number | null;
};

type ChunkRow = {
  id: string;
  project_id: string;
  file_id: string;
  file_path: string;
  language: string | null;
  start_line: number;
  end_line: number;
  text_content: string;
  chunk_hash: string;
};

type ProjectStatsRow = {
  file_path: string;
  language: string | null;
  line_count: number | string | null;
  size_bytes: number | string | null;
};

type QueryHistoryRow = {
  id: string;
  project_id: string;
  query: string;
  mode: string | null;
  answer_status: string | null;
  response: unknown;
  created_at: Date;
};

const searchableFileSql = `
  AND files.path NOT ILIKE '.idea/%'
  AND files.path NOT ILIKE '.vscode/%'
  AND files.path NOT ILIKE '.git/%'
  AND lower(files.path) <> '.gitignore'
  AND lower(files.path) NOT LIKE '%/.gitignore'
  AND lower(files.path) <> '.gitattributes'
  AND lower(files.path) NOT LIKE '%/.gitattributes'
  AND lower(files.path) NOT LIKE '%/.mvn/%'
  AND lower(files.path) NOT LIKE '%/mvnw'
  AND lower(files.path) NOT LIKE '%/mvnw.cmd'
`;

export class RetrievalRepository {
  private readonly createId: () => string;

  public constructor(
    private readonly client: RetrievalQueryClient,
    options: RetrievalRepositoryOptions = {}
  ) {
    this.createId = options.createId ?? randomUUID;
  }

  public async listProjectFiles(projectId: string): Promise<ProjectFilesResult> {
    const result = await this.client.query<FileRow>(
      `
SELECT id, path, language, file_hash, size_bytes
FROM files
WHERE project_id = $1
ORDER BY path ASC
`,
      [projectId]
    );

    return {
      projectId,
      files: result.rows.map((row) => ({
        id: row.id,
        path: row.path,
        language: row.language,
        fileHash: row.file_hash,
        sizeBytes: row.size_bytes
      }))
    };
  }

  public async getChunk(input: { projectId: string; chunkId: string }): Promise<ChunkDetail | null> {
    const result = await this.client.query<ChunkRow>(
      `
SELECT
  chunks.id,
  chunks.project_id,
  chunks.file_id,
  files.path AS file_path,
  files.language,
  chunks.start_line,
  chunks.end_line,
  chunks.text_content,
  chunks.chunk_hash
FROM chunks
JOIN files ON files.id = chunks.file_id
WHERE chunks.project_id = $1 AND chunks.id = $2
`,
      [input.projectId, input.chunkId]
    );

    const row = result.rows[0];
    return row ? mapChunkRow(row) : null;
  }

  public async getChunksByIds(input: { projectId: string; chunkIds: string[] }): Promise<ChunkDetail[]> {
    if (input.chunkIds.length === 0) {
      return [];
    }

    const result = await this.client.query<ChunkRow>(
      `
SELECT
  chunks.id,
  chunks.project_id,
  chunks.file_id,
  files.path AS file_path,
  files.language,
  chunks.start_line,
  chunks.end_line,
  chunks.text_content,
  chunks.chunk_hash
FROM chunks
JOIN files ON files.id = chunks.file_id
WHERE chunks.project_id = $1 AND chunks.id = ANY($2::text[])
`,
      [input.projectId, input.chunkIds]
    );
    const chunkById = new Map(result.rows.map((row) => [row.id, mapChunkRow(row)]));

    return input.chunkIds
      .map((chunkId) => chunkById.get(chunkId))
      .filter((chunk): chunk is ChunkDetail => Boolean(chunk));
  }

  public async lexicalSearch(input: LexicalSearchInput): Promise<LexicalSearchResult> {
    const limit = Math.max(1, Math.min(input.limit, 50));
    const searchPatterns = buildLexicalSearchPatterns(input.query);
    const result = await this.client.query<ChunkRow>(
      `
SELECT
  chunks.id,
  chunks.project_id,
  chunks.file_id,
  files.path AS file_path,
  files.language,
  chunks.start_line,
  chunks.end_line,
  chunks.text_content,
  chunks.chunk_hash
FROM chunks
JOIN files ON files.id = chunks.file_id
WHERE chunks.project_id = $1
  ${searchableFileSql}
  AND (chunks.text_content ILIKE ANY($2::text[]) OR files.path ILIKE ANY($2::text[]))
ORDER BY files.path ASC, chunks.start_line ASC
LIMIT $3
`,
      [input.projectId, searchPatterns, limit]
    );
    let results = result.rows.map(mapSearchRow);

    if (isProjectStatisticsQuery(input.query)) {
      const statsResults = await this.projectStatisticsSearch({
        projectId: input.projectId,
        limit
      });
      if (statsResults.length > 0) {
        results = statsResults;
      }
    }

    if (results.length === 0) {
      results = (await this.fallbackProjectEvidenceSearch(input)).map(mapSearchRow);
    } else if (shouldTopUpWithFallback(input.query, results.length, limit)) {
      const seenChunkIds = new Set(results.map((item) => item.chunkId));
      const fallbackResults = (await this.fallbackProjectEvidenceSearch(input))
        .map(mapSearchRow)
        .filter((item) => !seenChunkIds.has(item.chunkId));
      results = [...results, ...fallbackResults].slice(0, limit);
    }

    return {
      projectId: input.projectId,
      mode: 'lexical',
      results
    };
  }

  private async fallbackProjectEvidenceSearch(input: {
    projectId: string;
    query: string;
    limit: number;
  }): Promise<ChunkRow[]> {
    const fallback = buildFallbackProjectEvidencePatterns(input.query);
    if (!fallback) {
      return [];
    }

    const result = await this.client.query<ChunkRow>(
      `
/* fallback-project-evidence */
SELECT
  chunks.id,
  chunks.project_id,
  chunks.file_id,
  files.path AS file_path,
  files.language,
  chunks.start_line,
  chunks.end_line,
  chunks.text_content,
  chunks.chunk_hash
FROM chunks
JOIN files ON files.id = chunks.file_id
WHERE chunks.project_id = $1
  ${searchableFileSql}
  AND (files.path ILIKE ANY($2::text[]) OR chunks.text_content ILIKE ANY($3::text[]))
ORDER BY
  CASE
    WHEN $5 = 'data-model' AND lower(files.path) LIKE '%/dto/%' THEN 0
    WHEN $5 = 'data-model' AND lower(files.path) LIKE '%/model/%' THEN 1
    WHEN $5 = 'data-model' AND lower(files.path) LIKE '%entity%' THEN 2
    WHEN $5 = 'data-model' AND lower(files.path) LIKE '%schema%' THEN 3
    WHEN $5 = 'overview' AND lower(files.path) LIKE 'readme%' THEN 0
    WHEN $5 = 'overview' AND lower(files.path) LIKE '%/readme%' THEN 0
    WHEN $5 = 'overview' AND (lower(files.path) IN ('package.json', 'pom.xml', 'build.gradle', 'docker-compose.yml') OR lower(files.path) LIKE '%/pom.xml') THEN 1
    WHEN $5 = 'overview' AND lower(files.path) LIKE '%application.%' THEN 2
    WHEN $5 = 'overview' AND lower(files.path) LIKE '%controller%' THEN 3
    WHEN $5 = 'overview' AND lower(files.path) LIKE '%service%' THEN 4
    WHEN $5 = 'overview' AND lower(files.path) LIKE '%config%' THEN 5
    WHEN lower(files.path) LIKE 'src/%' OR lower(files.path) LIKE '%/src/%' THEN 6
    ELSE 7
  END,
  files.path ASC,
  chunks.start_line ASC
LIMIT $4
`,
      [input.projectId, fallback.pathPatterns, fallback.textPatterns, input.limit, fallback.intent]
    );

    return result.rows;
  }

  private async projectStatisticsSearch(input: {
    projectId: string;
    limit: number;
  }): Promise<LexicalSearchResultItem[]> {
    const result = await this.client.query<ProjectStatsRow>(
      `
/* project-code-statistics */
SELECT
  files.path AS file_path,
  files.language,
  files.size_bytes,
  COALESCE(MAX(chunks.end_line), 0) AS line_count
FROM files
LEFT JOIN chunks ON chunks.file_id = files.id AND chunks.project_id = files.project_id
WHERE files.project_id = $1
  ${searchableFileSql}
GROUP BY files.id, files.path, files.language, files.size_bytes
ORDER BY COALESCE(MAX(chunks.end_line), 0) DESC, files.path ASC
LIMIT 2000
`,
      [input.projectId]
    );
    const codeRows = result.rows
      .filter(isCodeStatsRow)
      .map((row) => ({
        filePath: row.file_path,
        language: normalizeStatsLanguage(row.language, row.file_path),
        lineCount: toNumber(row.line_count),
        sizeBytes: toNumber(row.size_bytes)
      }))
      .filter((row) => row.lineCount > 0);

    if (codeRows.length === 0) {
      return [];
    }

    const totalLines = codeRows.reduce((sum, row) => sum + row.lineCount, 0);
    const totalBytes = codeRows.reduce((sum, row) => sum + row.sizeBytes, 0);
    const linesByLanguage = new Map<string, number>();
    for (const row of codeRows) {
      linesByLanguage.set(row.language, (linesByLanguage.get(row.language) ?? 0) + row.lineCount);
    }
    const languageSummary = [...linesByLanguage.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .map(([language, lines]) => `${language}: ${lines}`)
      .join(', ');
    const largestFiles = [...codeRows]
      .sort((left, right) => right.lineCount - left.lineCount || left.filePath.localeCompare(right.filePath))
      .slice(0, Math.min(8, input.limit))
      .map((row) => `- ${row.filePath}: ${row.lineCount} строк`)
      .join('\n');

    return [
      {
        chunkId: 'project_code_statistics',
        fileId: 'project_code_statistics',
        filePath: 'project://indexed-statistics',
        language: null,
        startLine: 1,
        endLine: codeRows.length,
        score: 1,
        text: [
          'Статистика индекса проекта:',
          `- Исходных файлов в расчете: ${codeRows.length}`,
          `- Примерная сумма строк кода: ${totalLines}`,
          `- Размер этих файлов: ${totalBytes} байт`,
          `- По языкам: ${languageSummary}`,
          'Самые крупные файлы:',
          largestFiles,
          'Данные рассчитаны по уже сохраненным таблицам files/chunks; если индекс неполный, статистика тоже будет неполной.'
        ].join('\n')
      }
    ];
  }

  public async saveQueryHistory(input: {
    projectId: string;
    query: string;
    response: unknown;
  }): Promise<void> {
    await this.client.query(
      `
INSERT INTO query_history (id, project_id, query, mode, answer_status, response)
VALUES ($1, $2, $3, $4, $5, $6)
`,
      [
        `query_${this.createId()}`,
        input.projectId,
        input.query,
        getResponseMode(input.response),
        getAnswerStatus(input.response),
        input.response
      ]
    );
  }

  public async listQueryHistory(projectId: string, limit = 20): Promise<QueryHistoryItem[]> {
    const normalizedLimit = Math.max(1, Math.min(limit, 50));
    const result = await this.client.query<QueryHistoryRow>(
      `
SELECT id, project_id, query, mode, answer_status, response, created_at
FROM query_history
WHERE project_id = $1
ORDER BY created_at DESC
LIMIT $2
`,
      [projectId, normalizedLimit]
    );

    return result.rows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      query: row.query,
      mode: row.mode,
      answerStatus: row.answer_status,
      response: row.response,
      createdAt: row.created_at
    }));
  }
}

const lexicalStopWords = new Set([
  'and',
  'are',
  'the',
  'where',
  'где',
  'для',
  'или',
  'как',
  'какие',
  'какой',
  'мне',
  'найди',
  'найти',
  'находятся',
  'основные',
  'покажи',
  'что',
  'это'
]);

const lexicalExpansionRules: Array<{ tokens: string[]; expansions: string[] }> = [
  {
    tokens: [
      'entrypoint',
      'entrypoints',
      'endpoint',
      'endpoints',
      'route',
      'routes',
      'router',
      'вход',
      'входа',
      'маршрут',
      'маршруты'
    ],
    expansions: [
      'controller',
      'route',
      'router',
      'requestmapping',
      'getmapping',
      'postmapping',
      'putmapping',
      'deletemapping',
      'application'
    ]
  },
  {
    tokens: ['architecture', 'архитектура', 'архитектуру'],
    expansions: ['service', 'controller', 'repository', 'config', 'module']
  },
  {
    tokens: ['overview', 'purpose', 'about', 'workflow', 'обзор', 'назначен', 'представляет', 'работ', 'устро', 'логик'],
    expansions: ['readme', 'main', 'app', 'server', 'application', 'controller', 'service', 'package', 'config', 'class']
  },
  {
    tokens: ['config', 'configuration', 'конфиг', 'настройки'],
    expansions: ['config', 'properties', 'yaml', 'yml', 'docker-compose', 'pom.xml', 'package.json']
  },
  {
    tokens: ['data', 'flow', 'model', 'models', 'domain', 'данн', 'модел', 'сущност', 'класс', 'поток'],
    expansions: ['dto', 'entity', 'model', 'repository', 'migration', 'schema', 'domain', 'class', 'interface']
  },
  {
    tokens: ['test', 'tests', 'тест', 'тесты'],
    expansions: ['test', 'spec', 'assert', 'describe', 'it(']
  }
];

function buildLexicalSearchPatterns(query: string): string[] {
  const normalized = query.toLowerCase();
  const terms = new Set<string>();

  for (const token of normalized.match(/[\p{L}\p{N}_./()-]+/gu) ?? []) {
    const trimmed = token.replace(/^[./()-]+|[./()-]+$/g, '');
    if (trimmed.length >= 3 && !lexicalStopWords.has(trimmed)) {
      terms.add(trimmed);
    }
  }

  for (const rule of lexicalExpansionRules) {
    if (rule.tokens.some((token) => normalized.includes(token))) {
      for (const expansion of rule.expansions) {
        terms.add(expansion);
      }
    }
  }

  if (terms.size === 0) {
    terms.add(normalized.trim());
  }

  return [...terms].slice(0, 16).map((term) => `%${escapeLikePattern(term)}%`);
}

type FallbackProjectEvidencePatterns = {
  intent: 'overview' | 'data-model';
  pathPatterns: string[];
  textPatterns: string[];
};

function buildFallbackProjectEvidencePatterns(query: string): FallbackProjectEvidencePatterns | null {
  const normalized = query.toLowerCase();
  const dataModelIntent = containsAny(normalized, [
    'data',
    'model',
    'models',
    'schema',
    'entity',
    'entities',
    'dto',
    'domain',
    'данн',
    'модел',
    'сущност',
    'класс'
  ]);

  if (dataModelIntent) {
    return {
      intent: 'data-model',
      pathPatterns: ['%model%', '%entity%', '%dto%', '%schema%', '%domain%', '%src/%'],
      textPatterns: ['%class %', '%interface %', '%record %', '%enum %', '%@Entity%', '%schema%']
    };
  }

  const overviewIntent =
    containsAny(normalized, ['overview', 'about', 'purpose', 'architecture', 'workflow', 'обзор', 'назначен', 'архитектур', 'работ', 'устро', 'логик']) ||
    (containsAny(normalized, ['project', 'проект']) && containsAny(normalized, ['что', 'представляет', 'из себя']));

  if (overviewIntent) {
    return {
      intent: 'overview',
      pathPatterns: ['%readme%', '%package.json%', '%pom.xml%', '%build.gradle%', '%docker-compose%', '%application.%', '%controller%', '%service%', '%config%', '%src/%'],
      textPatterns: ['%class %', '%function %', '%interface %', '%service%', '%controller%', '%application%', '%@RestController%', '%@Service%']
    };
  }

  return null;
}

function containsAny(value: string, fragments: string[]): boolean {
  return fragments.some((fragment) => value.includes(fragment));
}

function shouldTopUpWithFallback(query: string, resultCount: number, limit: number): boolean {
  return resultCount < Math.min(4, limit) && Boolean(buildFallbackProjectEvidencePatterns(query));
}

function isProjectStatisticsQuery(query: string): boolean {
  const normalized = query.toLowerCase();
  return (
    containsAny(normalized, ['строк', 'строки', 'строка', 'lines of code', 'loc']) &&
    containsAny(normalized, ['код', 'кода', 'code', 'сколько', 'count'])
  );
}

const codeStatsLanguages = new Set([
  'c',
  'cpp',
  'csharp',
  'go',
  'java',
  'javascript',
  'kotlin',
  'php',
  'python',
  'ruby',
  'rust',
  'swift',
  'typescript',
  'vue'
]);

function isCodeStatsRow(row: ProjectStatsRow): boolean {
  return codeStatsLanguages.has(normalizeStatsLanguage(row.language, row.file_path));
}

function normalizeStatsLanguage(language: string | null, filePath: string): string {
  if (language && codeStatsLanguages.has(language)) {
    return language;
  }

  const normalized = filePath.toLowerCase();
  if (normalized.endsWith('.ts') || normalized.endsWith('.tsx')) {
    return 'typescript';
  }
  if (normalized.endsWith('.js') || normalized.endsWith('.jsx')) {
    return 'javascript';
  }
  if (normalized.endsWith('.java')) {
    return 'java';
  }
  if (normalized.endsWith('.py')) {
    return 'python';
  }
  if (normalized.endsWith('.go')) {
    return 'go';
  }

  return language ?? 'text';
}

function toNumber(value: number | string | null): number {
  if (typeof value === 'number') {
    return value;
  }

  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapSearchRow(row: ChunkRow): LexicalSearchResultItem {
  return {
    chunkId: row.id,
    fileId: row.file_id,
    filePath: row.file_path,
    language: row.language,
    startLine: row.start_line,
    endLine: row.end_line,
    text: row.text_content,
    score: 1
  };
}

function mapChunkRow(row: ChunkRow): ChunkDetail {
  return {
    id: row.id,
    projectId: row.project_id,
    fileId: row.file_id,
    filePath: row.file_path,
    language: row.language,
    startLine: row.start_line,
    endLine: row.end_line,
    text: row.text_content,
    chunkHash: row.chunk_hash
  };
}

function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function getResponseMode(response: unknown): string | null {
  if (!response || typeof response !== 'object') {
    return null;
  }

  const mode = (response as { mode?: unknown }).mode;
  return typeof mode === 'string' ? mode : null;
}

function getAnswerStatus(response: unknown): string | null {
  if (!response || typeof response !== 'object') {
    return null;
  }

  const answer = (response as { answer?: unknown }).answer;
  if (!answer || typeof answer !== 'object') {
    return null;
  }

  const status = (answer as { status?: unknown }).status;
  return typeof status === 'string' ? status : null;
}
