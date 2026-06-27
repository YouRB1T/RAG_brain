import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ReportDocumentStorage } from './report-document-storage.js';

describe('ReportDocumentStorage', () => {
  it('writes report PDFs under the configured storage root', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'vibe-report-storage-'));
    try {
      const storage = new ReportDocumentStorage(root);
      const saved = await storage.writeDocument({
        projectId: 'project_123',
        reportId: 'report_456',
        fileName: 'overview.pdf',
        content: Buffer.from('%PDF-1.7 test')
      });

      expect(saved.storagePath).toBe('reports/project_123/report_456/overview.pdf');
      expect(saved.absolutePath.endsWith(path.join('reports', 'project_123', 'report_456', 'overview.pdf'))).toBe(true);
      expect(saved.sizeBytes).toBeGreaterThan(0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
