import type { Migration } from '@/db/migrations/types.ts';
import { S } from '@/db/pool.ts';

export const m002: Migration = {
  id: 2,
  name: 'sidebar navigation tree',
  sql: () => `
      -- The docs sidebar: links to pages plus group labels that have no page.
      -- Rebuilt on every ingest; page_id has no FK because pages are rewritten during ingest.
      CREATE TABLE ${S}.nav (
        id        TEXT PRIMARY KEY,          -- "<space>:<position>"
        space     TEXT NOT NULL,
        position  INTEGER NOT NULL,          -- sidebar order (depth-first) within the space
        parent_id TEXT REFERENCES ${S}.nav(id) ON DELETE CASCADE,
        depth     INTEGER NOT NULL,
        label     TEXT NOT NULL,
        page_id   TEXT                       -- NULL for a group label
      );
      CREATE INDEX nav_parent_idx ON ${S}.nav (parent_id, position);
      CREATE INDEX nav_page_idx ON ${S}.nav (page_id);

      -- Labels of the page's sidebar ancestors, e.g. "Stock > Features".
      ALTER TABLE ${S}.pages ADD COLUMN nav_path TEXT;
    `,
};
