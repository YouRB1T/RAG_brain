import type { FastifyInstance } from 'fastify';
import type { FastifyRequest } from 'fastify';
import multipart from '@fastify/multipart';
import { z } from 'zod';
import { createServiceApp, loadServiceConfig } from '../../shared/index.js';
import { makeProgressSnapshot } from '../../shared/progress.js';
import type {
  CreateProjectInput,
  ProjectRecord
} from '../../shared/database/project-repository.js';

export type ImportProjectRepository = {
  createProject(input: CreateProjectInput): Promise<ProjectRecord>;
};

export type GitSnapshotter = {
  cloneGitProject(input: { projectId: string; url: string }): Promise<{ snapshotPath: string }>;
};

export type ZipSnapshotter = {
  extractZipProject(input: {
    projectId: string;
    filename: string;
    content: Buffer;
  }): Promise<{ snapshotPath: string; archivePath: string; fileCount: number }>;
};

export type ImportOrchestratorClient = {
  planIndexing(input: {
    projectId: string;
    snapshotPath: string;
  }): Promise<{ jobs: Array<{ id: string; type: string; status: string }> }>;
};

export type CreateImportServiceAppOptions = {
  repository: ImportProjectRepository;
  gitSnapshotter: GitSnapshotter;
  zipSnapshotter: ZipSnapshotter;
  orchestratorClient: ImportOrchestratorClient;
  env?: NodeJS.ProcessEnv;
};

const gitImportBodySchema = z.object({
  url: z.string().url()
});

export function createImportServiceApp(options: CreateImportServiceAppOptions): FastifyInstance {
  const app = createServiceApp(loadServiceConfig('import-service', options.env));
  void app.register(multipart, {
    limits: {
      files: 1,
      fileSize: 50 * 1024 * 1024
    }
  });

  app.post('/internal/v1/import/git', async (request, reply) => {
    const parsed = gitImportBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'url must be a valid URL'
      });
    }

    const project = await options.repository.createProject({
      sourceType: 'git',
      sourceRef: parsed.data.url
    });
    const snapshot = await options.gitSnapshotter.cloneGitProject({
      projectId: project.id,
      url: parsed.data.url
    });
    const plan = await options.orchestratorClient.planIndexing({
      projectId: project.id,
      snapshotPath: snapshot.snapshotPath
    });

    return reply.status(202).send({
      projectId: project.id,
      status: 'quick-indexing',
      sourceType: project.sourceType,
      sourceRef: project.sourceRef,
      snapshotPath: snapshot.snapshotPath,
      jobs: plan.jobs,
      progress: makeProgressSnapshot({
        stage: 'quick-indexing',
        currentStep: 'indexing-planned',
        percent: 22
      })
    });
  });

  app.post('/internal/v1/import/zip', async (request, reply) => {
    const uploadedFile = await readUploadedZipFile(request);
    if (!uploadedFile) {
      return reply.status(400).send({
        error: 'invalid_request',
        message: 'multipart file field is required'
      });
    }

    const project = await options.repository.createProject({
      sourceType: 'zip',
      sourceRef: uploadedFile.filename
    });
    const snapshot = await options.zipSnapshotter.extractZipProject({
      projectId: project.id,
      filename: uploadedFile.filename,
      content: uploadedFile.content
    });
    const plan = await options.orchestratorClient.planIndexing({
      projectId: project.id,
      snapshotPath: snapshot.snapshotPath
    });

    return reply.status(202).send({
      projectId: project.id,
      status: 'quick-indexing',
      sourceType: project.sourceType,
      sourceRef: project.sourceRef,
      snapshotPath: snapshot.snapshotPath,
      archivePath: snapshot.archivePath,
      fileCount: snapshot.fileCount,
      jobs: plan.jobs,
      progress: makeProgressSnapshot({
        stage: 'quick-indexing',
        currentStep: 'indexing-planned',
        percent: 22
      })
    });
  });

  return app;
}

async function readUploadedZipFile(
  request: FastifyRequest
): Promise<{ filename: string; content: Buffer } | null> {
  if (!request.isMultipart()) {
    return null;
  }

  const file = await request.file();
  if (!file || file.fieldname !== 'file' || !file.filename) {
    return null;
  }

  return {
    filename: file.filename,
    content: await file.toBuffer()
  };
}
