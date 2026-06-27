import type { EmbeddingProviderName } from './embedding/types.js';
import { defaultPorts, serviceNameToEnvPrefix, type ServiceName } from './service-names.js';

export type DeploymentMode = 'local' | 'hosted';

export type ServiceConfig = {
  serviceName: ServiceName;
  nodeEnv: string;
  deploymentMode: DeploymentMode;
  host: string;
  port: number;
  postgresUrl: string;
  redisUrl: string;
  qdrantUrl: string;
  storageRoot: string;
  embeddingProvider: EmbeddingProviderName;
  embeddingProviderConfigured: boolean;
  glmBaseUrl: string;
  glmEmbeddingModel: string;
  glmEmbeddingDimensions: number;
  glmApiKeyConfigured: boolean;
  glmAnswerBaseUrl: string;
  glmAnswerModel: string;
  glmAnswerApiKeyConfigured: boolean;
  ollamaBaseUrl: string;
  ollamaEmbeddingModel: string;
  ollamaEmbeddingDimensions: number;
  importServiceUrl: string;
  orchestratorServiceUrl: string;
  retrievalServiceUrl: string;
  embeddingServiceUrl: string;
  reportServiceUrl: string;
  qdrantCollectionName: string;
  indexingEmbeddingBatchSize: number;
  indexingMaxFileSizeBytes: number;
  indexingMaxLinesPerChunk: number;
  indexingMaxCharsPerChunk: number;
  pdfFontRegularPath: string | null;
  pdfFontBoldPath: string | null;
  plantumlCommand: string | null;
};

type Env = Record<string, string | undefined>;

const defaultConfig: {
  host: string;
  nodeEnv: string;
  deploymentMode: DeploymentMode;
  postgresUrl: string;
  redisUrl: string;
  qdrantUrl: string;
  storageRoot: string;
  embeddingProvider: EmbeddingProviderName;
  glmBaseUrl: string;
  glmEmbeddingModel: string;
  glmEmbeddingDimensions: number;
  glmAnswerBaseUrl: string;
  glmAnswerModel: string;
  ollamaBaseUrl: string;
  ollamaEmbeddingModel: string;
  ollamaEmbeddingDimensions: number;
  importServiceUrl: string;
  orchestratorServiceUrl: string;
  retrievalServiceUrl: string;
  embeddingServiceUrl: string;
  reportServiceUrl: string;
  qdrantCollectionName: string;
  indexingEmbeddingBatchSize: number;
  indexingMaxFileSizeBytes: number;
  indexingMaxLinesPerChunk: number;
  indexingMaxCharsPerChunk: number;
} = {
  host: '0.0.0.0',
  nodeEnv: 'development',
  deploymentMode: 'local',
  postgresUrl: 'postgres://vibe_rag:vibe_rag@localhost:5432/vibe_rag',
  redisUrl: 'redis://localhost:6379',
  qdrantUrl: 'http://localhost:6333',
  storageRoot: './storage',
  embeddingProvider: 'glm',
  glmBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  glmEmbeddingModel: 'embedding-3',
  glmEmbeddingDimensions: 512,
  glmAnswerBaseUrl: 'https://api.z.ai/api/coding/paas/v4',
  glmAnswerModel: 'glm-5.2',
  ollamaBaseUrl: 'http://localhost:11434',
  ollamaEmbeddingModel: 'nomic-embed-text',
  ollamaEmbeddingDimensions: 768,
  importServiceUrl: 'http://localhost:4010',
  orchestratorServiceUrl: 'http://localhost:4020',
  retrievalServiceUrl: 'http://localhost:4050',
  embeddingServiceUrl: 'http://localhost:4040',
  reportServiceUrl: 'http://localhost:4060',
  qdrantCollectionName: 'vibe_chunks',
  indexingEmbeddingBatchSize: 64,
  indexingMaxFileSizeBytes: 1_048_576,
  indexingMaxLinesPerChunk: 80,
  indexingMaxCharsPerChunk: 16_000
};

export function loadServiceConfig(serviceName: ServiceName, env: Env = process.env): ServiceConfig {
  const envPrefix = serviceNameToEnvPrefix(serviceName);
  const portKey = `${envPrefix}_PORT`;
  const embeddingProvider = parseEmbeddingProvider(env.EMBEDDING_PROVIDER);
  const glmApiKeyConfigured = Boolean(env.GLM_API_KEY?.trim());
  const glmAnswerApiKeyConfigured = Boolean(env.GLM_ANSWER_API_KEY?.trim());

  return {
    serviceName,
    nodeEnv: env.NODE_ENV ?? defaultConfig.nodeEnv,
    deploymentMode: parseDeploymentMode(env.DEPLOYMENT_MODE),
    host: env.HOST ?? defaultConfig.host,
    port: parsePort(env[portKey], portKey, defaultPorts[serviceName]),
    postgresUrl: env.POSTGRES_URL ?? defaultConfig.postgresUrl,
    redisUrl: env.REDIS_URL ?? defaultConfig.redisUrl,
    qdrantUrl: env.QDRANT_URL ?? defaultConfig.qdrantUrl,
    storageRoot: env.STORAGE_ROOT ?? defaultConfig.storageRoot,
    embeddingProvider,
    embeddingProviderConfigured: embeddingProvider === 'ollama' || glmApiKeyConfigured,
    glmBaseUrl: env.GLM_BASE_URL ?? defaultConfig.glmBaseUrl,
    glmEmbeddingModel: env.GLM_EMBEDDING_MODEL ?? defaultConfig.glmEmbeddingModel,
    glmEmbeddingDimensions: parsePositiveInteger(
      env.GLM_EMBEDDING_DIMENSIONS,
      'GLM_EMBEDDING_DIMENSIONS',
      defaultConfig.glmEmbeddingDimensions
    ),
    glmApiKeyConfigured,
    glmAnswerBaseUrl: env.GLM_ANSWER_BASE_URL ?? defaultConfig.glmAnswerBaseUrl,
    glmAnswerModel: env.GLM_ANSWER_MODEL ?? defaultConfig.glmAnswerModel,
    glmAnswerApiKeyConfigured,
    ollamaBaseUrl: env.OLLAMA_BASE_URL ?? defaultConfig.ollamaBaseUrl,
    ollamaEmbeddingModel: env.OLLAMA_EMBEDDING_MODEL ?? defaultConfig.ollamaEmbeddingModel,
    ollamaEmbeddingDimensions: parsePositiveInteger(
      env.OLLAMA_EMBEDDING_DIMENSIONS,
      'OLLAMA_EMBEDDING_DIMENSIONS',
      defaultConfig.ollamaEmbeddingDimensions
    ),
    importServiceUrl: env.IMPORT_SERVICE_URL ?? defaultConfig.importServiceUrl,
    orchestratorServiceUrl: env.ORCHESTRATOR_SERVICE_URL ?? defaultConfig.orchestratorServiceUrl,
    retrievalServiceUrl: env.RETRIEVAL_SERVICE_URL ?? defaultConfig.retrievalServiceUrl,
    embeddingServiceUrl: env.EMBEDDING_SERVICE_URL ?? defaultConfig.embeddingServiceUrl,
    reportServiceUrl: env.REPORT_SERVICE_URL ?? defaultConfig.reportServiceUrl,
    qdrantCollectionName: env.QDRANT_COLLECTION_NAME ?? defaultConfig.qdrantCollectionName,
    indexingEmbeddingBatchSize: parsePositiveInteger(
      env.INDEXING_EMBEDDING_BATCH_SIZE,
      'INDEXING_EMBEDDING_BATCH_SIZE',
      defaultConfig.indexingEmbeddingBatchSize
    ),
    indexingMaxFileSizeBytes: parsePositiveInteger(
      env.INDEXING_MAX_FILE_SIZE_BYTES,
      'INDEXING_MAX_FILE_SIZE_BYTES',
      defaultConfig.indexingMaxFileSizeBytes
    ),
    indexingMaxLinesPerChunk: parsePositiveInteger(
      env.INDEXING_MAX_LINES_PER_CHUNK,
      'INDEXING_MAX_LINES_PER_CHUNK',
      defaultConfig.indexingMaxLinesPerChunk
    ),
    indexingMaxCharsPerChunk: parsePositiveInteger(
      env.INDEXING_MAX_CHARS_PER_CHUNK,
      'INDEXING_MAX_CHARS_PER_CHUNK',
      defaultConfig.indexingMaxCharsPerChunk
    ),
    pdfFontRegularPath: env.PDF_FONT_REGULAR_PATH?.trim() || null,
    pdfFontBoldPath: env.PDF_FONT_BOLD_PATH?.trim() || null,
    plantumlCommand: env.PLANTUML_COMMAND?.trim() || null
  };
}

function parseEmbeddingProvider(value: string | undefined): EmbeddingProviderName {
  if (value === undefined || value === '') {
    return defaultConfig.embeddingProvider;
  }

  if (value === 'glm' || value === 'ollama') {
    return value;
  }

  throw new Error('EMBEDDING_PROVIDER must be glm or ollama');
}

function parseDeploymentMode(value: string | undefined): DeploymentMode {
  if (value === undefined || value === '') {
    return defaultConfig.deploymentMode;
  }

  if (value === 'local' || value === 'hosted') {
    return value;
  }

  throw new Error('DEPLOYMENT_MODE must be local or hosted');
}

function parsePort(value: string | undefined, key: string, fallback: number): number {
  if (value === undefined || value === '') {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`${key} must be a valid port`);
  }

  return parsed;
}

function parsePositiveInteger(value: string | undefined, key: string, fallback: number): number {
  if (value === undefined || value === '') {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${key} must be a positive integer`);
  }

  return parsed;
}
