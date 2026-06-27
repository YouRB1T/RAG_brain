import { describe, expect, it } from 'vitest';
import {
  buildReportSections,
  renderMarkdownToHtml,
  renderReportDocument
} from './report-viewer';

describe('report viewer', () => {
  it('renders markdown headings, lists, paragraphs, and escaped inline code', () => {
    const html = renderMarkdownToHtml(`# Overview

Project summary with \`api\`.

- src/index.ts:1-3
- src/app.ts:4-8

<script>alert('x')</script>`);

    expect(html).toContain('<h1>Overview</h1>');
    expect(html).toContain('<p>Project summary with <code>api</code>.</p>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>src/index.ts:1-3</li>');
    expect(html).toContain('&lt;script&gt;alert(&#039;x&#039;)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('builds readable report sections from generated artifacts', () => {
    const sections = buildReportSections({
      overviewMd: '# Overview\n\n- src/index.ts:1-3',
      architectureMd: '# Architecture\n\n- src/app.ts:4-9',
      unknownsMd: '# Unknowns\n\n- More evidence needed'
    });

    expect(sections.map((section) => section.title)).toEqual([
      'Обзор',
      'Архитектура',
      'Неизвестные зоны'
    ]);
    expect(sections[0]?.html).toContain('<h1>Overview</h1>');
  });

  it('renders a clear state for reports that are still being generated', () => {
    const html = renderReportDocument({
      status: 'queued',
      reportId: 'report_queued',
      artifacts: {},
      evidence: []
    });

    expect(html).toContain('Отчет еще формируется');
    expect(html).toContain('queued');
  });

  it('renders PDF document cards with browser-openable links', () => {
    const html = renderReportDocument({
      projectId: 'project_123',
      status: 'completed',
      reportId: 'report_123',
      artifacts: {},
      evidence: [],
      documents: [
        {
          key: 'overview',
          title: 'Project overview',
          fileName: 'overview.pdf',
          mimeType: 'application/pdf',
          status: 'completed',
          sizeBytes: 2048,
          url: '/api/projects/project_123/reports/report_123/documents/overview.pdf'
        }
      ]
    });

    expect(html).toContain('Документы проекта');
    expect(html).toContain('STORAGE_ROOT/reports/project_123/report_123');
    expect(html).toContain('overview.pdf');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('/api/projects/project_123/reports/report_123/documents/overview.pdf');
  });
});
