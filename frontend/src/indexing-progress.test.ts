import { describe, expect, it } from 'vitest';
import {
  buildIndexingProgress,
  shouldPollProjectStatus
} from './indexing-progress';

describe('indexing progress view model', () => {
  it('shows an active import before the project id is returned', () => {
    const progress = buildIndexingProgress(null, {
      busy: true,
      message: 'Импорт Git-проекта',
      polling: false
    });

    expect(progress).toMatchObject({
      percent: 12,
      title: 'Импорт Git-проекта',
      detail: 'Отправляем репозиторий в import-service.',
      shouldPoll: false
    });
  });

  it('shows an active import instead of stale previous project progress', () => {
    const progress = buildIndexingProgress(
      {
        status: 'ready',
        jobs: {
          completed: 2
        }
      },
      {
        busy: true,
        message: 'Импорт Git-проекта',
        polling: false
      }
    );

    expect(progress).toMatchObject({
      percent: 12,
      title: 'Импорт Git-проекта',
      detail: 'Отправляем репозиторий в import-service.',
      shouldPoll: false
    });
  });

  it('keeps polling and summarizes jobs while indexing is active', () => {
    const progress = buildIndexingProgress(
      {
        status: 'quick-indexing',
        jobs: {
          queued: 1,
          waiting: 1
        }
      },
      {
        busy: false,
        message: '',
        polling: true
      }
    );

    expect(progress).toMatchObject({
      percent: 42,
      title: 'Быстрый индекс',
      detail: 'Задачи: 1 в очереди, 1 ожидает.',
      shouldPoll: true
    });
  });

  it('prefers backend progress snapshots when the status API returns them', () => {
    const progress = buildIndexingProgress(
      {
        status: 'deep-indexing',
        jobs: {
          running: 1
        },
        progress: {
          source: 'backend',
          stage: 'deep-indexing',
          currentStep: 'chunking-files',
          percent: 67,
          completedItems: 7,
          totalItems: 10
        }
      },
      {
        busy: false,
        message: '',
        polling: true
      }
    );

    expect(progress).toMatchObject({
      percent: 67,
      title: 'Глубокий индекс',
      detail: 'Обработано 7 из 10.',
      shouldPoll: true
    });
  });

  it('marks ready projects as complete and stops polling', () => {
    const progress = buildIndexingProgress(
      {
        status: 'ready',
        jobs: {
          completed: 2
        }
      },
      {
        busy: false,
        message: '',
        polling: true
      }
    );

    expect(progress).toMatchObject({
      percent: 100,
      title: 'Индексация завершена',
      detail: 'Задачи: 2 выполнено.',
      shouldPoll: false
    });
    expect(shouldPollProjectStatus('ready')).toBe(false);
  });

  it('polls only non-terminal indexing statuses', () => {
    expect(shouldPollProjectStatus('importing')).toBe(true);
    expect(shouldPollProjectStatus('quick-indexing')).toBe(true);
    expect(shouldPollProjectStatus('deep-indexing')).toBe(true);
    expect(shouldPollProjectStatus('failed')).toBe(false);
    expect(shouldPollProjectStatus('partial')).toBe(false);
  });
});
