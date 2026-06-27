import { describe, expect, it } from 'vitest';
import { buildDocumentContent, documentRetrievalPlans } from './document-content-builder.js';

describe('document content builder', () => {
  it('defines seven language-neutral retrieval plans without Java-only assumptions', () => {
    expect(documentRetrievalPlans.map((plan) => plan.key)).toEqual([
      'overview',
      'functional-flow',
      'architecture',
      'data-models',
      'api-integrations',
      'deployment-operations',
      'risks-unknowns'
    ]);
    expect(documentRetrievalPlans.some((plan) => plan.queries.join(' ').includes('struct'))).toBe(true);
    expect(documentRetrievalPlans.some((plan) => plan.queries.join(' ').includes('Docker'))).toBe(true);
    expect(documentRetrievalPlans.every((plan) => !plan.queries.join(' ').match(/\bJava\b/))).toBe(true);
  });

  it('builds customer-readable sections from compact evidence snippets', () => {
    const content = buildDocumentContent({
      key: 'data-models',
      title: 'Data models',
      snippets: [
        {
          chunkId: 'chunk_1',
          filePath: 'src/schema.ts',
          language: 'typescript',
          startLine: 1,
          endLine: 20,
          score: 2,
          source: 'hybrid',
          excerpt: 'export interface User { id: string; email: string }'
        }
      ],
      diagramSvgs: [],
      diagramErrors: []
    });

    expect(content.title).toBe('Модели данных');
    expect(content.sections[0]?.heading).toBe('Краткое описание');
    expect(content.sections.some((section) => section.heading === 'Подтверждающие фрагменты')).toBe(true);
    expect(JSON.stringify(content)).toContain('src/schema.ts:1-20');
  });

  it('builds a Russian overview narrative before compact high-signal evidence', () => {
    const content = buildDocumentContent({
      key: 'overview',
      title: 'Project overview',
      answerTexts: [
        'MarkupSafe - это Python-библиотека для безопасного экранирования строк при выводе HTML и XML.'
      ],
      snippets: [
        {
          chunkId: 'chunk_issue',
          filePath: '.github/ISSUE_TEMPLATE/bug-report.md',
          language: 'markdown',
          startLine: 1,
          endLine: 27,
          score: 2,
          source: 'vector',
          excerpt: 'Report a bug in MarkupSafe.'
        },
        {
          chunkId: 'chunk_readme',
          filePath: 'README.rst',
          language: 'markdown',
          startLine: 1,
          endLine: 20,
          score: 1.4,
          source: 'hybrid',
          excerpt: 'MarkupSafe implements a text object that escapes characters so it is safe to use in HTML and XML.'
        },
        {
          chunkId: 'chunk_source',
          filePath: 'src/markupsafe/__init__.py',
          language: 'python',
          startLine: 1,
          endLine: 80,
          score: 1.2,
          source: 'hybrid',
          excerpt: 'class Markup(str):'
        }
      ],
      diagramSvgs: [],
      diagramErrors: []
    });

    expect(content.title).toBe('Обзор проекта');
    expect(content.sections.map((section) => section.heading)).toEqual([
      'Краткое описание проекта',
      'Ключевые выводы',
      'Что проверить дальше',
      'Подтверждающие фрагменты',
      'Диаграммы'
    ]);
    expect(JSON.stringify(content)).not.toContain('What this document covers');
    expect(content.sections[0]?.body.join('\n')).toContain('Python-библиотека');
    expect(content.sections[3]?.body[0]).toContain('README.rst:1-20');
    expect(content.sections[3]?.body.join('\n')).not.toContain('.github/ISSUE_TEMPLATE');
  });

  it('paraphrases structured documentation snippets instead of using raw directive dumps as narrative', () => {
    const content = buildDocumentContent({
      key: 'overview',
      title: 'Project overview',
      snippets: [
        {
          chunkId: 'chunk_docs',
          filePath: 'docs/escaping.rst',
          language: 'rst',
          startLine: 1,
          endLine: 21,
          score: 1.8,
          source: 'hybrid',
          excerpt: [
            '.. module:: markupsafe',
            'Working With Safe Text',
            '.. autofunction:: escape',
            '.. autoclass:: Markup',
            ':members: escape, unescape, striptags',
            '.. autofunction:: escape_silent',
            '.. autofunction:: soft_str'
          ].join('\n')
        }
      ],
      diagramSvgs: [],
      diagramErrors: []
    });

    const summary = content.sections[0]?.body.join('\n') ?? '';
    expect(summary).toContain('публичный API');
    expect(summary).toContain('escape');
    expect(summary).not.toContain('.. autofunction::');
  });

  it('uses Russian fallback text when evidence is missing', () => {
    const content = buildDocumentContent({
      key: 'architecture',
      title: 'Architecture',
      snippets: [],
      diagramSvgs: [],
      diagramErrors: ['diagram failed']
    });

    expect(content.title).toBe('Архитектура');
    expect(JSON.stringify(content)).toContain('Недостаточно индексированных данных');
    expect(JSON.stringify(content)).toContain('Диаграмма недоступна');
  });

  it('cleans markdown formatting from generated answer text before PDF rendering', () => {
    const content = buildDocumentContent({
      key: 'data-models',
      title: 'Data models',
      answerTexts: [
        '## Описание моделей\n\n**Важно:** класс `Markup` является строковой оберткой.'
      ],
      snippets: [],
      diagramSvgs: [],
      diagramErrors: []
    });

    const summary = content.sections[0]?.body.join('\n') ?? '';
    expect(summary).toContain('Описание моделей');
    expect(summary).toContain('Важно: класс Markup');
    expect(summary).not.toContain('##');
    expect(summary).not.toContain('**');
    expect(summary).not.toContain('`Markup`');
  });

  it('rejects generated narrative that is anchored to weak admin files when stronger evidence exists', () => {
    const content = buildDocumentContent({
      key: 'overview',
      title: 'Project overview',
      answerTexts: [
        'Проект нельзя описать без README. Косвенно это видно по .github/ISSUE_TEMPLATE/bug-report.md и .github/workflows/publish.yaml.'
      ],
      snippets: [
        {
          chunkId: 'chunk_issue',
          filePath: '.github/ISSUE_TEMPLATE/bug-report.md',
          language: 'markdown',
          startLine: 1,
          endLine: 27,
          score: 2,
          source: 'vector',
          excerpt: 'Report a bug in MarkupSafe.'
        },
        {
          chunkId: 'chunk_docs',
          filePath: 'docs/escaping.rst',
          language: 'rst',
          startLine: 1,
          endLine: 20,
          score: 1.8,
          source: 'hybrid',
          excerpt: 'Working With Safe Text. MarkupSafe escapes characters so text is safe to use in HTML and XML.'
        },
        {
          chunkId: 'chunk_source',
          filePath: 'src/markupsafe/__init__.py',
          language: 'python',
          startLine: 1,
          endLine: 80,
          score: 1.2,
          source: 'hybrid',
          excerpt: 'class Markup(str):'
        }
      ],
      diagramSvgs: [],
      diagramErrors: []
    });

    const contentText = JSON.stringify(content);
    expect(content.sections[0]?.body.join('\n')).toContain('docs/escaping.rst:1-20');
    expect(content.sections[0]?.body.join('\n')).toContain('safe to use in HTML and XML');
    expect(contentText).not.toContain('.github/ISSUE_TEMPLATE');
    expect(contentText).not.toContain('.github/workflows/publish.yaml');
  });

  it('does not turn GitHub templates into product flow documentation', () => {
    const content = buildDocumentContent({
      key: 'functional-flow',
      title: 'Functional flow',
      answerTexts: [
        'Пользовательский сценарий можно описать по .github/ISSUE_TEMPLATE/bug-report.md и .github/workflows/pre-commit.yaml.'
      ],
      snippets: [
        {
          chunkId: 'chunk_issue',
          filePath: '.github/ISSUE_TEMPLATE/bug-report.md',
          language: 'markdown',
          startLine: 1,
          endLine: 27,
          score: 2,
          source: 'vector',
          excerpt: 'Report a bug in MarkupSafe.'
        },
        {
          chunkId: 'chunk_workflow',
          filePath: '.github/workflows/pre-commit.yaml',
          language: 'yaml',
          startLine: 1,
          endLine: 25,
          score: 1.8,
          source: 'hybrid',
          excerpt: 'name: pre-commit'
        },
        {
          chunkId: 'chunk_manifest',
          filePath: 'MANIFEST.in',
          language: 'text',
          startLine: 1,
          endLine: 8,
          score: 1.6,
          source: 'hybrid',
          excerpt: 'include CHANGES.rst'
        }
      ],
      diagramSvgs: [],
      diagramErrors: []
    });

    const contentText = JSON.stringify(content);
    expect(content.sections[0]?.body.join('\n')).toContain('недостаточно данных');
    expect(contentText).not.toContain('.github/ISSUE_TEMPLATE');
    expect(contentText).not.toContain('.github/workflows/pre-commit.yaml');
    expect(contentText).not.toContain('MANIFEST.in');
  });
});
