import type { Migration } from '@/db/migrations/types.ts';
import { S } from '@/db/pool.ts';

export const m003: Migration = {
  id: 3,
  name: 'plans and change log',
  sql: () => `
      -- Every ERP write is first a plan (preview); erp_apply_changes executes it.
      CREATE TABLE ${S}.plans (
        id         TEXT PRIMARY KEY,
        tool       TEXT NOT NULL,
        summary    TEXT NOT NULL,
        changes    JSONB NOT NULL,
        status     TEXT NOT NULL DEFAULT 'pending',  -- pending | applying | applied | failed | undone
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        applied_at TIMESTAMPTZ
      );

      -- One row per executed change, with how to reverse it (NULL = irreversible).
      CREATE TABLE ${S}.change_log (
        id         BIGSERIAL PRIMARY KEY,
        plan_id    TEXT NOT NULL REFERENCES ${S}.plans(id),
        change     JSONB NOT NULL,
        inverse    JSONB,
        doctype    TEXT,
        name       TEXT,                              -- affected record (after insert)
        undone     BOOLEAN NOT NULL DEFAULT false,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX change_log_open_idx ON ${S}.change_log (id) WHERE NOT undone;
    `,
};
