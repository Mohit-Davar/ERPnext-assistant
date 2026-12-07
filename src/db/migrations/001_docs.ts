import type { Migration } from '@/db/migrations/types.ts';
import { S } from '@/db/pool.ts';
import { vectorType } from '@/db/vector.ts';

export const m001: Migration = {
  id: 1,
  name: 'initial schema',
  sql: (config) => {
    const vec = vectorType(config.embeddingDimensions);
    return `
        CREATE EXTENSION IF NOT EXISTS vector;
        CREATE EXTENSION IF NOT EXISTS pg_trgm;

        CREATE TABLE ${S}.meta (
          key   TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE ${S}.pages (
          id           TEXT PRIMARY KEY,
          space        TEXT NOT NULL,
          title        TEXT NOT NULL,
          description  TEXT,
          url          TEXT NOT NULL,
          filename     TEXT NOT NULL,
          updated      TEXT,
          content_hash TEXT NOT NULL,
          indexed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX pages_space_idx ON ${S}.pages (space);
        CREATE INDEX pages_title_trgm_idx ON ${S}.pages USING gin (title gin_trgm_ops);

        -- H2-level sections: the "big" context returned to the LLM.
        CREATE TABLE ${S}.sections (
          id          TEXT PRIMARY KEY,
          page_id     TEXT NOT NULL REFERENCES ${S}.pages(id) ON DELETE CASCADE,
          position    INTEGER NOT NULL,
          heading     TEXT NOT NULL,
          anchor      TEXT NOT NULL,
          url         TEXT NOT NULL,
          breadcrumb  TEXT NOT NULL,
          content     TEXT NOT NULL,
          token_count INTEGER NOT NULL
        );
        CREATE INDEX sections_page_idx ON ${S}.sections (page_id, position);

        -- Child chunks: the "small" units that get embedded and searched.
        CREATE TABLE ${S}.chunks (
          id               TEXT PRIMARY KEY,
          page_id          TEXT NOT NULL REFERENCES ${S}.pages(id) ON DELETE CASCADE,
          section_id       TEXT NOT NULL REFERENCES ${S}.sections(id) ON DELETE CASCADE,
          position         INTEGER NOT NULL,
          space            TEXT NOT NULL,
          heading          TEXT NOT NULL,
          breadcrumb       TEXT NOT NULL,
          ui_path          TEXT,
          content          TEXT NOT NULL,
          enriched_content TEXT NOT NULL,
          terms            TEXT[] NOT NULL DEFAULT '{}',
          terms_text       TEXT NOT NULL DEFAULT '',
          token_count      INTEGER NOT NULL,
          embedding        ${vec.type},
          tsv tsvector GENERATED ALWAYS AS (
            setweight(to_tsvector('english', coalesce(heading, '')), 'A') ||
            setweight(to_tsvector('english', coalesce(breadcrumb, '')), 'A') ||
            setweight(to_tsvector('simple', coalesce(terms_text, '')), 'B') ||
            setweight(to_tsvector('english', coalesce(ui_path, '')), 'B') ||
            setweight(to_tsvector('english', coalesce(content, '')), 'C')
          ) STORED
        );
        CREATE INDEX chunks_page_idx ON ${S}.chunks (page_id);
        CREATE INDEX chunks_section_idx ON ${S}.chunks (section_id, position);
        CREATE INDEX chunks_space_idx ON ${S}.chunks (space);
        CREATE INDEX chunks_tsv_idx ON ${S}.chunks USING gin (tsv);
        CREATE INDEX chunks_breadcrumb_trgm_idx ON ${S}.chunks USING gin (breadcrumb gin_trgm_ops);
        CREATE INDEX chunks_embedding_hnsw_idx ON ${S}.chunks
          USING hnsw (embedding ${vec.ops}) WITH (m = 16, ef_construction = 64);
        CREATE INDEX chunks_unembedded_idx ON ${S}.chunks (id) WHERE embedding IS NULL;

        CREATE TABLE ${S}.links (
          from_chunk_id TEXT NOT NULL REFERENCES ${S}.chunks(id) ON DELETE CASCADE,
          to_page_id    TEXT,
          to_anchor     TEXT,
          to_chunk_id   TEXT REFERENCES ${S}.chunks(id) ON DELETE SET NULL,
          href          TEXT NOT NULL
        );
        CREATE INDEX links_from_idx ON ${S}.links (from_chunk_id);
        CREATE INDEX links_to_page_idx ON ${S}.links (to_page_id);

        CREATE TABLE ${S}.ingest_runs (
          id          BIGSERIAL PRIMARY KEY,
          started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
          finished_at TIMESTAMPTZ,
          status      TEXT NOT NULL DEFAULT 'running',
          stats       JSONB,
          error       TEXT
        );

        INSERT INTO ${S}.meta (key, value) VALUES ('embedding_dimensions', '${config.embeddingDimensions}');
      `;
  },
};
