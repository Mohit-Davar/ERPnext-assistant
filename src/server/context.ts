import type { Config } from '@/config/index.ts';
import type { Pool } from '@/db/pool.ts';
import type { FrappeClient } from '@/modules/frappe/client.ts';
import type { ChangeStore } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

/** What every tool/resource/prompt handler receives. Never import these as globals. */
export interface Context {
  config: Config;
  /** Present when DATABASE_URL is set. */
  db: Pool | null;
  /** Present when ERP_URL is set. */
  frappe: FrappeClient | null;
  /** Plan store (preview → apply). Present when both db and frappe are. */
  changes: ChangeStore | null;
}

export function requireDb(ctx: Context): Pool {
  if (!ctx.db) throw new ToolError('Database is not configured on this server (DATABASE_URL).');
  return ctx.db;
}

export function requireFrappe(ctx: Context): FrappeClient {
  if (!ctx.frappe) throw new ToolError('ERP tools need ERP_URL and an OAuth sign-in (HTTP transport only).');
  return ctx.frappe;
}

export function requireChanges(ctx: Context): ChangeStore {
  if (!ctx.changes)
    throw new ToolError(
      'ERP writes need both ERP_URL and DATABASE_URL (the change log lives in Postgres).',
    );
  return ctx.changes;
}
