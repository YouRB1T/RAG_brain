import { describe, expect, it } from 'vitest';
import {
  deepIndexingQueueName,
  getIndexingQueueNameForJobType,
  quickIndexingQueueName
} from './indexing-queue.js';

describe('indexing queue routing', () => {
  it('routes quick and deep indexing jobs to separate queues', () => {
    expect(getIndexingQueueNameForJobType('quick-index')).toBe(quickIndexingQueueName);
    expect(getIndexingQueueNameForJobType('deep-index')).toBe(deepIndexingQueueName);
  });
});
