import { describe, expect, it } from 'vitest';
import { RetrievalRepository, type RetrievalQueryClient } from './retrieval-repository.js';

class FakeRetrievalClient implements RetrievalQueryClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];
  public lexicalRows: unknown[] | undefined;
  public fallbackRows: unknown[] = [];
  public statsRows: unknown[] = [];

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });

    if (text.includes('project-code-statistics')) {
      return {
        rows: this.statsRows as T[]
      };
    }

    if (text.includes('FROM files')) {
      return {
        rows: [
          {
            id: 'file_1',
            path: 'src/index.ts',
            language: 'typescript',
            file_hash: 'a'.repeat(64),
            size_bytes: 42
          }
        ] as T[]
      };
    }

    if (text.includes('WHERE chunks.project_id = $1') && text.includes('chunks.id = $2')) {
      return {
        rows: [
          createChunkRow('chunk_1', 'src/index.ts')
        ] as T[]
      };
    }

    if (text.includes('chunks.id = ANY')) {
      return {
        rows: [createChunkRow('chunk_b', 'src/b.ts'), createChunkRow('chunk_a', 'src/a.ts')] as T[]
      };
    }

    if (text.includes('fallback-project-evidence')) {
      return {
        rows: this.fallbackRows as T[]
      };
    }

    if (text.includes('ILIKE')) {
      return {
        rows: (this.lexicalRows ?? [createChunkRow('chunk_1', 'src/index.ts')]) as T[]
      };
    }

    if (text.includes('FROM query_history')) {
      return {
        rows: [
          {
            id: 'query_1',
            project_id: 'project_123',
            query: 'router',
            mode: 'lexical',
            answer_status: 'generated',
            response: {
              projectId: 'project_123',
              mode: 'lexical',
              results: []
            },
            created_at: new Date('2026-06-27T07:00:00.000Z')
          }
        ] as T[]
      };
    }

    return { rows: [] };
  }
}

describe('RetrievalRepository', () => {
  it('lists files for a project', async () => {
    const repository = new RetrievalRepository(new FakeRetrievalClient());

    const result = await repository.listProjectFiles('project_123');

    expect(result).toEqual({
      projectId: 'project_123',
      files: [
        {
          id: 'file_1',
          path: 'src/index.ts',
          language: 'typescript',
          fileHash: 'a'.repeat(64),
          sizeBytes: 42
        }
      ]
    });
  });

  it('gets a chunk by id and runs lexical search', async () => {
    const client = new FakeRetrievalClient();
    const repository = new RetrievalRepository(client);

    const chunk = await repository.getChunk({
      projectId: 'project_123',
      chunkId: 'chunk_1'
    });
    const search = await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'router',
      limit: 5
    });

    expect(chunk).toMatchObject({
      id: 'chunk_1',
      filePath: 'src/index.ts',
      text: 'function router() {}'
    });
    expect(search).toMatchObject({
      projectId: 'project_123',
      mode: 'lexical',
      results: [
        {
          chunkId: 'chunk_1',
          filePath: 'src/index.ts',
          text: 'function router() {}'
        }
      ]
    });
    expect(client.queries.some((query) => Array.isArray(query.params?.[1]) && query.params[1].includes('%router%'))).toBe(true);
    expect(client.queries.find((query) => query.text.includes('ILIKE'))?.text).toContain("files.path NOT ILIKE '.idea/%'");
  });

  it('expands Russian natural-language entrypoint questions into source-code search patterns', async () => {
    const client = new FakeRetrievalClient();
    const repository = new RetrievalRepository(client);

    await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'Где находятся основные точки входа и маршруты?',
      limit: 5
    });

    const searchQuery = client.queries.find((query) => query.text.includes('ILIKE'));
    expect(searchQuery?.text).toContain('ILIKE ANY');
    expect(searchQuery?.text).toContain("lower(files.path) <> '.gitignore'");
    expect(searchQuery?.params?.[1]).toEqual(expect.arrayContaining([
      '%controller%',
      '%route%',
      '%requestmapping%',
      '%postmapping%'
    ]));
  });

  it('expands normal Unicode Russian entrypoint questions into source-code search patterns', async () => {
    const client = new FakeRetrievalClient();
    const repository = new RetrievalRepository(client);

    await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'Где находятся основные точки входа и маршруты?',
      limit: 5
    });

    const searchQuery = client.queries.find((query) => query.text.includes('ILIKE'));
    expect(searchQuery?.params?.[1]).toEqual(expect.arrayContaining([
      '%controller%',
      '%route%',
      '%requestmapping%',
      '%postmapping%'
    ]));
  });

  it('does not add broad main path matching for entrypoint questions', async () => {
    const client = new FakeRetrievalClient();
    const repository = new RetrievalRepository(client);

    await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'Где находятся основные точки входа и маршруты?',
      limit: 5
    });

    const searchQuery = client.queries.find((query) => query.text.includes('ILIKE'));
    expect(searchQuery?.params?.[1]).not.toContain('%main%');
  });

  it('falls back to high-signal project files for broad Russian overview questions', async () => {
    const client = new FakeRetrievalClient();
    client.lexicalRows = [];
    client.fallbackRows = [
      createChunkRow('chunk_readme', 'README.md', '# Perekraska Game\nJava desktop game.')
    ];
    const repository = new RetrievalRepository(client);

    const result = await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'Что этот проект из себя представляет?',
      limit: 5
    });

    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({
      chunkId: 'chunk_readme',
      filePath: 'README.md'
    });
    const fallbackQuery = client.queries.find((query) => query.text.includes('fallback-project-evidence'));
    expect(fallbackQuery?.params?.[1]).toEqual(expect.arrayContaining(['%readme%', '%src/%']));
  });

  it('falls back to classes and schema-like files for Russian data model questions', async () => {
    const client = new FakeRetrievalClient();
    client.lexicalRows = [];
    client.fallbackRows = [
      createChunkRow('chunk_logic', 'src/main/java/Logic.java', 'public class Logic { private int score; }')
    ];
    const repository = new RetrievalRepository(client);

    const result = await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'Какие есть модели данных?',
      limit: 5
    });

    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({
      chunkId: 'chunk_logic',
      filePath: 'src/main/java/Logic.java'
    });
    const fallbackQuery = client.queries.find((query) => query.text.includes('fallback-project-evidence'));
    expect(fallbackQuery?.params?.[1]).toEqual(expect.arrayContaining(['%model%', '%entity%', '%src/%']));
    expect(fallbackQuery?.params?.[2]).toEqual(expect.arrayContaining(['%class %', '%interface %']));
  });

  it('tops up weak Russian workflow answers with overview fallback evidence', async () => {
    const client = new FakeRetrievalClient();
    client.lexicalRows = [
      createChunkRow(
        'chunk_rate',
        'calculator/src/main/java/com/credithandler/calculator/service/impl/CalculateRateServiceImpl.java',
        'public class CalculateRateServiceImpl implements CalculateRateService {}'
      )
    ];
    client.fallbackRows = [
      createChunkRow('chunk_api_app', 'api/src/main/java/com/credithandler/api/ApiApplication.java', 'public class ApiApplication {}'),
      createChunkRow(
        'chunk_controller',
        'api/src/main/java/com/credithandler/api/controller/calculator/CalculatorController.java',
        '@RestController class CalculatorController {}'
      ),
      createChunkRow(
        'chunk_rate',
        'calculator/src/main/java/com/credithandler/calculator/service/impl/CalculateRateServiceImpl.java',
        'public class CalculateRateServiceImpl implements CalculateRateService {}'
      )
    ];
    const repository = new RetrievalRepository(client);

    const result = await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'Как работает этот проект?',
      limit: 8
    });

    expect(result.results.map((item) => item.filePath)).toEqual([
      'calculator/src/main/java/com/credithandler/calculator/service/impl/CalculateRateServiceImpl.java',
      'api/src/main/java/com/credithandler/api/ApiApplication.java',
      'api/src/main/java/com/credithandler/api/controller/calculator/CalculatorController.java'
    ]);
    const fallbackQuery = client.queries.find((query) => query.text.includes('fallback-project-evidence'));
    expect(fallbackQuery?.params?.[4]).toBe('overview');
  });

  it('returns computed index statistics evidence for Russian line-count questions', async () => {
    const client = new FakeRetrievalClient();
    client.lexicalRows = [];
    client.statsRows = [
      createStatsRow('api/src/main/java/App.java', 'java', 32, 512),
      createStatsRow('api/src/main/java/Controller.java', 'java', 88, 2048),
      createStatsRow('api/pom.xml', 'xml', 120, 2815)
    ];
    const repository = new RetrievalRepository(client);

    const result = await repository.lexicalSearch({
      projectId: 'project_123',
      query: 'Сколько тут строк кода?',
      limit: 8
    });

    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({
      chunkId: 'project_code_statistics',
      filePath: 'project://indexed-statistics',
      text: expect.stringContaining('Примерная сумма строк кода: 120')
    });
    expect(result.results[0]?.text).toContain('java: 120');
    expect(result.results[0]?.text).not.toContain('xml:');
    expect(client.queries.find((query) => query.text.includes('project-code-statistics'))).toBeTruthy();
  });

  it('gets chunks by ids in the requested vector result order', async () => {
    const client = new FakeRetrievalClient();
    const repository = new RetrievalRepository(client);

    const chunks = await repository.getChunksByIds({
      projectId: 'project_123',
      chunkIds: ['chunk_a', 'chunk_b']
    });

    expect(chunks.map((chunk) => chunk.id)).toEqual(['chunk_a', 'chunk_b']);
    expect(client.queries[0]?.params).toEqual(['project_123', ['chunk_a', 'chunk_b']]);
  });

  it('stores and lists project query history with the complete response payload', async () => {
    const client = new FakeRetrievalClient();
    const repository = new RetrievalRepository(client, {
      createId: () => 'history-id'
    });
    const response = {
      projectId: 'project_123',
      mode: 'lexical' as const,
      answer: {
        provider: 'glm-coding' as const,
        status: 'generated' as const,
        text: 'Use src/index.ts',
        citations: []
      },
      results: []
    };

    await repository.saveQueryHistory({
      projectId: 'project_123',
      query: 'router',
      response
    });
    const history = await repository.listQueryHistory('project_123', 10);

    expect(client.queries[0]?.text).toContain('INSERT INTO query_history');
    expect(client.queries[0]?.params).toEqual([
      'query_history-id',
      'project_123',
      'router',
      'lexical',
      'generated',
      response
    ]);
    expect(history).toEqual([
      {
        id: 'query_1',
        projectId: 'project_123',
        query: 'router',
        mode: 'lexical',
        answerStatus: 'generated',
        response: {
          projectId: 'project_123',
          mode: 'lexical',
          results: []
        },
        createdAt: new Date('2026-06-27T07:00:00.000Z')
      }
    ]);
  });
});

function createChunkRow(id: string, filePath: string, text = 'function router() {}') {
  return {
    id,
    project_id: 'project_123',
    file_id: 'file_1',
    file_path: filePath,
    language: 'typescript',
    start_line: 1,
    end_line: 3,
    text_content: text,
    chunk_hash: 'b'.repeat(64)
  };
}

function createStatsRow(filePath: string, language: string | null, lineCount: number, sizeBytes: number) {
  return {
    file_path: filePath,
    language,
    line_count: lineCount,
    size_bytes: sizeBytes
  };
}
