export type Migration = {
  id: string;
  sql: string;
};

export type MigrationClient = {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

export type MigrationResult = {
  applied: string[];
};

export const migrations: Migration[] = [
  {
    id: '001_initial_schema',
    sql: `
CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  source_type text NOT NULL,
  source_ref text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS imports (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_ref text NOT NULL,
  status text NOT NULL,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS jobs (
  id text PRIMARY KEY,
  project_id text REFERENCES projects(id) ON DELETE CASCADE,
  type text NOT NULL,
  status text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS files (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  path text NOT NULL,
  language text,
  file_hash text,
  size_bytes integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, path)
);

CREATE TABLE IF NOT EXISTS chunks (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  file_id text NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  chunk_hash text NOT NULL,
  start_line integer NOT NULL,
  end_line integer NOT NULL,
  text_ref text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
`
  },
  {
    id: '002_chunk_text_content',
    sql: `
ALTER TABLE chunks
ADD COLUMN IF NOT EXISTS text_content text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS chunks_project_id_idx
ON chunks (project_id);

CREATE INDEX IF NOT EXISTS files_project_id_path_idx
ON files (project_id, path);
`
  },
  {
    id: '003_report_artifacts',
    sql: `
CREATE TABLE IF NOT EXISTS reports (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  status text NOT NULL,
  artifacts jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reports_project_id_created_at_idx
ON reports (project_id, created_at DESC);
`
  },
  {
    id: '004_report_progress',
    sql: `
ALTER TABLE reports
ADD COLUMN IF NOT EXISTS progress jsonb NOT NULL DEFAULT '{"source":"backend","stage":"queued","currentStep":"queued","percent":8}'::jsonb;
`
  },
  {
    id: '005_project_names_query_history',
    sql: `
ALTER TABLE projects
ADD COLUMN IF NOT EXISTS display_name text;

CREATE TABLE IF NOT EXISTS query_history (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  query text NOT NULL,
  mode text,
  answer_status text,
  response jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS query_history_project_id_created_at_idx
ON query_history (project_id, created_at DESC);
`
  },
  {
    id: '006_report_documents',
    sql: `
ALTER TABLE reports
ADD COLUMN IF NOT EXISTS documents jsonb NOT NULL DEFAULT '[]'::jsonb;
`
  }
];

export async function runMigrations(
  client: MigrationClient,
  migrationList: Migration[] = migrations
): Promise<MigrationResult> {
  await client.query(`
CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
`);

  const existing = await client.query<{ id: string }>('SELECT id FROM schema_migrations');
  const appliedIds = new Set(existing.rows.map((row) => row.id));
  const applied: string[] = [];

  for (const migration of migrationList) {
    if (appliedIds.has(migration.id)) {
      continue;
    }

    await client.query('BEGIN');
    try {
      await client.query(migration.sql);
      await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
      await client.query('COMMIT');
      applied.push(migration.id);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }

  return { applied };
}
