export const reportDocumentDefinitions = [
  {
    key: 'overview',
    fileName: 'overview.pdf',
    title: 'Project overview',
    description: 'Purpose, scope, users, and high-level behavior.'
  },
  {
    key: 'functional-flow',
    fileName: 'functional-flow.pdf',
    title: 'Functional flow',
    description: 'Main user and system scenarios.'
  },
  {
    key: 'architecture',
    fileName: 'architecture.pdf',
    title: 'Architecture',
    description: 'Components, boundaries, storage, and runtime topology.'
  },
  {
    key: 'data-models',
    fileName: 'data-models.pdf',
    title: 'Data models',
    description: 'Entities, schemas, DTOs, structs, and relationships.'
  },
  {
    key: 'api-integrations',
    fileName: 'api-integrations.pdf',
    title: 'API and integrations',
    description: 'HTTP routes, queues, external services, and contracts.'
  },
  {
    key: 'deployment-operations',
    fileName: 'deployment-operations.pdf',
    title: 'Deployment and operations',
    description: 'Launch, Docker, environment, ports, and health checks.'
  },
  {
    key: 'risks-unknowns',
    fileName: 'risks-unknowns.pdf',
    title: 'Risks and unknowns',
    description: 'Weak evidence, unclear areas, and manual checks.'
  }
] as const;

export type ReportDocumentKey = (typeof reportDocumentDefinitions)[number]['key'];
export type ReportDocumentStatus = 'pending' | 'completed' | 'failed';

export type ReportDocumentMetadata = {
  key: ReportDocumentKey;
  title: string;
  fileName: string;
  mimeType: 'application/pdf';
  storagePath: string | null;
  sizeBytes: number | null;
  status: ReportDocumentStatus;
  errorMessage?: string;
};

export function createPendingReportDocuments(): ReportDocumentMetadata[] {
  return reportDocumentDefinitions.map((definition) => ({
    key: definition.key,
    title: definition.title,
    fileName: definition.fileName,
    mimeType: 'application/pdf',
    storagePath: null,
    sizeBytes: null,
    status: 'pending'
  }));
}

export function normalizeReportDocuments(value: unknown): ReportDocumentMetadata[] {
  if (!Array.isArray(value) || value.length === 0) {
    return createPendingReportDocuments();
  }

  const seenKeys = new Set<ReportDocumentKey>();
  const documents: ReportDocumentMetadata[] = [];

  for (const item of value) {
    if (!isReportDocumentMetadata(item) || seenKeys.has(item.key)) {
      return createPendingReportDocuments();
    }

    seenKeys.add(item.key);
    documents.push(item);
  }

  return documents;
}

function isReportDocumentMetadata(value: unknown): value is ReportDocumentMetadata {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<ReportDocumentMetadata>;
  const definition = reportDocumentDefinitions.find((item) => item.key === candidate.key);
  if (!definition) {
    return false;
  }

  return (
    candidate.title === definition.title &&
    candidate.fileName === definition.fileName &&
    candidate.mimeType === 'application/pdf' &&
    isStoragePath(candidate.storagePath) &&
    isSizeBytes(candidate.sizeBytes) &&
    isReportDocumentStatus(candidate.status) &&
    (candidate.errorMessage === undefined || typeof candidate.errorMessage === 'string')
  );
}

function isStoragePath(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isSizeBytes(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}

function isReportDocumentStatus(value: unknown): value is ReportDocumentStatus {
  return value === 'pending' || value === 'completed' || value === 'failed';
}
