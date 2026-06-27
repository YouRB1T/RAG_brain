export type ProgressSnapshot = {
  source: 'backend';
  stage: string;
  currentStep: string;
  percent: number;
  completedItems?: number;
  totalItems?: number;
};

export function makeProgressSnapshot(input: Omit<ProgressSnapshot, 'source'>): ProgressSnapshot {
  return {
    ...input,
    source: 'backend',
    percent: clampPercent(input.percent)
  };
}

export function isProgressSnapshot(value: unknown): value is ProgressSnapshot {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<ProgressSnapshot>;
  return (
    candidate.source === 'backend' &&
    typeof candidate.stage === 'string' &&
    typeof candidate.currentStep === 'string' &&
    typeof candidate.percent === 'number'
  );
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value)));
}
