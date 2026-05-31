import { describe, expect, it } from 'vitest';
import { migrations, runMigrations, type Migration, type MigrationClient } from './migrations.js';

class FakeMigrationClient implements MigrationClient {
  public readonly queries: Array<{ text: string; params?: unknown[] }> = [];

  public constructor(private readonly appliedIds: string[] = []) {}

  public async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    this.queries.push({ text, params });

    if (text.includes('SELECT id FROM schema_migrations')) {
      return {
        rows: this.appliedIds.map((id) => ({ id })) as T[]
      };
    }

    return { rows: [] };
  }
}

describe('runMigrations', () => {
  it('runs only unapplied migrations and records them', async () => {
    const client = new FakeMigrationClient(['001_initial']);
    const migrations: Migration[] = [
      { id: '001_initial', sql: 'CREATE TABLE skipped (id text);' },
      { id: '002_jobs', sql: 'CREATE TABLE jobs (id text);' }
    ];

    const result = await runMigrations(client, migrations);

    expect(result.applied).toEqual(['002_jobs']);
    expect(client.queries.map((query) => query.text)).toContain('BEGIN');
    expect(client.queries.map((query) => query.text)).toContain('CREATE TABLE jobs (id text);');
    expect(client.queries.map((query) => query.text)).not.toContain('CREATE TABLE skipped (id text);');
    expect(client.queries).toContainEqual({
      text: 'INSERT INTO schema_migrations (id) VALUES ($1)',
      params: ['002_jobs']
    });
    expect(client.queries.map((query) => query.text)).toContain('COMMIT');
  });
});

describe('migrations', () => {
  it('adds Postgres chunk text storage for lexical retrieval', () => {
    expect(
      migrations.some(
        (migration) => migration.id === '002_chunk_text_content' && migration.sql.includes('text_content')
      )
    ).toBe(true);
  });

  it('adds report artifact storage', () => {
    expect(
      migrations.some(
        (migration) =>
          migration.id === '003_report_artifacts' &&
          migration.sql.includes('CREATE TABLE IF NOT EXISTS reports') &&
          migration.sql.includes('artifacts jsonb')
      )
    ).toBe(true);
  });
});
