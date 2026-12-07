import type { Migration } from '@/db/migrations/types.ts';
import { S } from '@/db/pool.ts';

export const m004: Migration = {
  id: 4,
  name: 'client decisions',
  sql: () => `
      -- What the client agreed, per ERPNext site, so the agent does not re-ask or contradict.
      CREATE TABLE ${S}.decisions (
        id         BIGSERIAL PRIMARY KEY,
        site       TEXT NOT NULL,
        topic      TEXT NOT NULL,
        decision   TEXT NOT NULL,
        reason     TEXT,
        superseded BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX decisions_site_idx ON ${S}.decisions (site, topic) WHERE NOT superseded;
    `,
};
