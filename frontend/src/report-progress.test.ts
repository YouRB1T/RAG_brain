import { describe, expect, it } from 'vitest';
import {
  buildReportProgress,
  shouldPollReportStatus
} from './report-progress';

describe('report progress view model', () => {
  it('shows backend report progress while generation is running', () => {
    const progress = buildReportProgress({
      status: 'running',
      progress: {
        source: 'backend',
        stage: 'collecting-evidence',
        currentStep: 'entrypoints',
        percent: 48,
        completedItems: 2,
        totalItems: 5
      }
    });

    expect(progress).toMatchObject({
      percent: 48,
      title: 'Формирование отчета',
      detail: 'Собираем доказательства: 2 из 5.',
      shouldPoll: true
    });
  });

  it('falls back to status-based report progress for older backend responses', () => {
    expect(buildReportProgress({ status: 'queued' })).toMatchObject({
      percent: 8,
      shouldPoll: true
    });
    expect(buildReportProgress({ status: 'completed' })).toMatchObject({
      percent: 100,
      shouldPoll: false
    });
  });

  it('polls only active report statuses', () => {
    expect(shouldPollReportStatus('queued')).toBe(true);
    expect(shouldPollReportStatus('running')).toBe(true);
    expect(shouldPollReportStatus('completed')).toBe(false);
    expect(shouldPollReportStatus('failed')).toBe(false);
  });
});
