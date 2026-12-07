import type { Config } from '@/config/index.ts';
import { MIGRATIONS } from '@/db/migrations/index.ts';
import { S, withTransaction, type Pool } from '@/db/pool.ts';
import { log } from '@/shared/logger.ts';

const LOCK_KEY = 74_210_001;

/** Apply pending migrations. Safe to run concurrently (advisory lock) and repeatedly. */
export async function migrate(pool: Pool, config: Config): Promise<number> {
  return withTransaction(pool, async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    await c.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
    await c.query(`CREATE TABLE IF NOT EXISTS ${S}.schema_migrations (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const { rows } = await c.query<{ id: number }>(`SELECT id FROM ${S}.schema_migrations`);
    const applied = new Set(rows.map((r) => r.id));

    let count = 0;
    for (const m of MIGRATIONS) {
      if (applied.has(m.id)) continue;
      log.info(`applying migration ${m.id}: ${m.name}`);
      await c.query(m.sql(config));
      await c.query(`INSERT INTO ${S}.schema_migrations (id, name) VALUES ($1, $2)`, [
        m.id,
        m.name,
      ]);
      count++;
    }
    return count;
  });
}

/** Fail fast with a clear message if the DB isn't migrated or dims don't match config. */
export async function assertSchema(pool: Pool, config: Config): Promise<void> {
  const { rows } = await pool.query<{ ok: string | null }>(
    `SELECT to_regclass('${S}.schema_migrations')::text AS ok`,
  );
  if (!rows[0]?.ok) {
    throw new Error('Database is not initialised. Run: erpnext-docs migrate');
  }
  const latest = MIGRATIONS.at(-1)!.id;
  const { rows: m } = await pool.query<{ max: number | null }>(
    `SELECT max(id) AS max FROM ${S}.schema_migrations`,
  );
  if ((m[0]?.max ?? 0) < latest) {
    throw new Error('Database schema is out of date. Run: erpnext-docs migrate');
  }
  const { rows: d } = await pool.query<{ value: string }>(
    `SELECT value FROM ${S}.meta WHERE key = 'embedding_dimensions'`,
  );
  const dims = Number(d[0]?.value);
  if (dims && dims !== config.embeddingDimensions) {
    throw new Error(
      `EMBEDDING_DIMENSIONS=${config.embeddingDimensions} but the database was created with ${dims}. ` +
        `Use the same value, or drop schema "${S}" and re-run migrate + ingest.`,
    );
  }
}
