import { describe, expect, it } from 'vitest';
import {
  buildProjectActivityCards,
  getProjectDisplayTitle,
  resolveProjectRowActivity
} from './project-activity';

describe('project activity helpers', () => {
  it('builds the three live activity cards requested for the main workspace', () => {
    expect(
      buildProjectActivityCards({
        projectStatus: 'deep-indexing',
        jobs: { running: 1 },
        searchStatus: { state: 'searching', label: 'ищем ответ' }
      })
    ).toEqual([
      {
        key: 'import',
        title: 'Импорт',
        status: 'завершен',
        tone: 'done'
      },
      {
        key: 'indexing',
        title: 'Индексация',
        status: 'глубокий индекс',
        tone: 'active'
      },
      {
        key: 'search',
        title: 'Поиск',
        status: 'ищем ответ',
        tone: 'active'
      }
    ]);
  });

  it('uses display names and local active work for project rows', () => {
    const project = {
      projectId: 'project_123',
      sourceType: 'git',
      sourceRef: 'https://github.com/YouRB1T/Credit-Handler-Project.git',
      displayName: 'Credit Handler',
      status: 'ready',
      activity: {
        kind: 'idle',
        status: 'ready',
        label: 'готово'
      }
    };

    expect(getProjectDisplayTitle(project)).toBe('Credit Handler');
    expect(
      resolveProjectRowActivity(project, {
        selectedProjectId: 'project_123',
        searchStatus: { state: 'searching', label: 'ищем ответ' },
        reportPolling: false
      })
    ).toEqual({
      kind: 'search',
      status: 'searching',
      label: 'поиск ответа'
    });
  });
});
