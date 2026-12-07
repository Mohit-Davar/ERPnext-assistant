import pg from 'pg';

import type { Config } from '@/config/index.ts';
import { log } from '@/shared/logger.ts';

export type Pool = pg.Pool;
export type Client = pg.PoolClient;
/** Anything that can run a query: a pool or a checked-out client. */
export type Queryable = Pick<pg.Pool, 'query'>;

/** All tables live in this schema so they never collide with other apps' tables. */
export const S = 'erpdocs';

export function createPool(config: Config): Pool {
  const ssl =
    config.databaseSsl === undefined
      ? undefined
      : config.databaseSsl
        ? { rejectUnauthorized: config.databaseSslRejectUnauthorized }
        : false;

  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    ssl,
    max: config.databasePoolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    statement_timeout: config.statementTimeoutMs,
    application_name: 'erpnext-docs',
    keepAlive: true,
  });
  // Idle clients can error when a hosted DB drops connections; never crash on it.
  pool.on('error', (err) => log.warn('postgres idle client error', { error: err.message }));
  return pool;
}

export async function withTransaction<T>(pool: Pool, fn: (c: Client) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Multi-row INSERT in batches (keeps each statement under Postgres' 65k parameter limit
 * and avoids one network round-trip per row on hosted databases).
 */
export async function insertMany(
  db: Queryable,
  table: string,
  columns: string[],
  rows: unknown[][],
  suffix = '',
): Promise<void> {
  if (rows.length === 0) return;
  const perBatch = Math.max(1, Math.floor(60_000 / columns.length));
  for (let i = 0; i < rows.length; i += perBatch) {
    const batch = rows.slice(i, i + perBatch);
    const params: unknown[] = [];
    const tuples = batch.map((row) => {
      const ph = row.map((v) => {
        params.push(v);
        return `$${params.length}`;
      });
      return `(${ph.join(', ')})`;
    });
    await db.query(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${tuples.join(', ')} ${suffix}`,
      params,
    );
  }
}

/** pgvector text literal. */
export function toVectorLiteral(v: number[]): string {
  return `[${v.join(',')}]`;
}
