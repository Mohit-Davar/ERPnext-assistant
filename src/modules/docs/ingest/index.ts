/**
 * Ingestion pipeline: docs/*.md → Postgres (pages, sections, chunks, links, embeddings).
 *
 *  - Incremental: only pages whose content hash changed are rewritten.
 *  - Removes pages that no longer exist on disk.
 *  - Resumable: embeddings are filled for any chunk with `embedding IS NULL`,
 *    committed per batch, so an interrupted run just continues next time.
 *  - Single-writer: guarded by a Postgres advisory lock.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import pLimit from 'p-limit';

import { requireOpenAI, type Config } from '@/config/index.ts';
import { assertSchema } from '@/db/migrate.ts';
import { insertMany, S, toVectorLiteral, type Client, type Pool } from '@/db/pool.ts';
import { embed } from '@/modules/docs/embeddings.ts';
import { anchorIndex, CHUNKER_VERSION, processFile } from '@/modules/docs/ingest/chunker.ts';
import { NAV_FILE, navPaths, type NavEntry } from '@/modules/docs/ingest/fetch-docs.ts';
import type { Link, ProcessedPage, SourceFile } from '@/modules/docs/ingest/types.ts';
import type { Space } from '@/modules/docs/types.ts';
import { log } from '@/shared/logger.ts';

const SPACE_DIRS: Record<string, Space> = { erpnext: 'ERPNext', framework: 'Framework' };
const LOCK_KEY = 74_210_002;
const EMBED_BATCH = 32;
const EMBED_CONCURRENCY = 1;

export interface IngestOptions {
  /** Re-index every page even if unchanged. */
  force?: boolean;
}

export interface IngestStats {
  pagesOnDisk: number;
  pagesChanged: number;
  pagesRemoved: number;
  sections: number;
  chunks: number;
  links: number;
  embedded: number;
}

async function loadSources(docsDir: string, paths: Map<string, string>): Promise<SourceFile[]> {
  const files: SourceFile[] = [];
  for (const [dir, space] of Object.entries(SPACE_DIRS)) {
    const full = path.join(docsDir, dir);
    let names: string[];
    try {
      names = (await readdir(full)).filter((n) => n.endsWith('.md'));
    } catch {
      log.warn(`docs folder not found, skipping: ${full}`);
      continue;
    }
    for (const filename of names) {
      const raw = await readFile(path.join(full, filename), 'utf8');
      const id = filename.replace(/\.md$/, '');
      const navPath = paths.get(id) ?? '';
      files.push({
        id,
        filename,
        space,
        raw,
        navPath,
        // The sidebar location is part of each chunk's embedding header, so a page that
        // moves in the sidebar must be re-indexed even if its Markdown is unchanged.
        contentHash: createHash('sha256').update(raw).update(`\0${navPath}`).digest('hex'),
      });
    }
  }
  return files;
}

/** Sidebar trees saved by fetch-docs, per space (missing file → no tree for that space). */
async function loadNav(
  docsDir: string,
): Promise<{ space: Space; dir: string; entries: NavEntry[] }[]> {
  const out: { space: Space; dir: string; entries: NavEntry[] }[] = [];
  for (const [dir, space] of Object.entries(SPACE_DIRS)) {
    try {
      const entries = JSON.parse(
        await readFile(path.join(docsDir, dir, NAV_FILE), 'utf8'),
      ) as NavEntry[];
      out.push({ space, dir, entries });
    } catch {
      log.warn(`no ${NAV_FILE} for ${dir}; its sidebar tree will be empty (run fetch-docs)`);
    }
  }
  return out;
}

/** Rebuild the sidebar table and each page's nav_path (cheap: ~1k rows). */
async function writeNav(
  db: Client,
  trees: Awaited<ReturnType<typeof loadNav>>,
  paths: Map<string, string>,
): Promise<void> {
  await db.query(`DELETE FROM ${S}.nav`);
  const key = (dir: string, pos: number) => `${dir}:${pos}`;
  // Parents always precede children in sidebar order, so the self-FK is satisfied row by row.
  await insertMany(
    db,
    `${S}.nav`,
    ['id', 'space', 'position', 'parent_id', 'depth', 'label', 'page_id'],
    trees.flatMap(({ space, dir, entries }) =>
      entries.map((n) => [
        key(dir, n.position),
        space,
        n.position,
        n.parent === null ? null : key(dir, n.parent),
        n.depth,
        n.label,
        n.pageId,
      ]),
    ),
  );
  await db.query(`UPDATE ${S}.pages SET nav_path = NULL`);
  if (paths.size === 0) return;
  await db.query(
    `UPDATE ${S}.pages AS p SET nav_path = NULLIF(v.path, '')
     FROM unnest($1::text[], $2::text[]) AS v(id, path) WHERE p.id = v.id`,
    [[...paths.keys()], [...paths.values()]],
  );
}

async function getMeta(db: Client, key: string): Promise<string | null> {
  const { rows } = await db.query<{ value: string }>(`SELECT value FROM ${S}.meta WHERE key = $1`, [
    key,
  ]);
  return rows[0]?.value ?? null;
}

async function setMeta(db: Client, key: string, value: string): Promise<void> {
  await db.query(
    `INSERT INTO ${S}.meta (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, value],
  );
}

function resolveLinks(all: ProcessedPage[]): Link[] {
  const pageByPath = new Map<string, string>();
  for (const p of all) {
    try {
      pageByPath.set(new URL(p.page.url).pathname.replace(/\/$/, ''), p.page.id);
    } catch {
      /* ignore */
    }
  }
  const anchors = anchorIndex(all);
  const seen = new Set<string>();
  const links: Link[] = [];
  for (const p of all) {
    for (const l of p.rawLinks) {
      const toPageId = pageByPath.get(l.path) ?? null;
      const toChunkId = toPageId
        ? ((l.anchor && anchors.get(`${toPageId}#${l.anchor}`)) ?? anchors.get(toPageId) ?? null)
        : null;
      const key = `${l.fromChunkId}|${l.href}`;
      if (seen.has(key) || toChunkId === l.fromChunkId) continue;
      seen.add(key);
      links.push({
        fromChunkId: l.fromChunkId,
        toPageId,
        toAnchor: l.anchor,
        toChunkId,
        href: l.href,
      });
    }
  }
  return links;
}

async function writePages(db: Client, pages: ProcessedPage[]): Promise<void> {
  await insertMany(
    db,
    `${S}.pages`,
    ['id', 'space', 'title', 'description', 'url', 'filename', 'updated', 'content_hash'],
    pages.map(({ page: p }) => [
      p.id,
      p.space,
      p.title,
      p.description,
      p.url,
      p.filename,
      p.updated,
      p.contentHash,
    ]),
  );
  await insertMany(
    db,
    `${S}.sections`,
    [
      'id',
      'page_id',
      'position',
      'heading',
      'anchor',
      'url',
      'breadcrumb',
      'content',
      'token_count',
    ],
    pages.flatMap((p) =>
      p.sections.map((s) => [
        s.id,
        s.pageId,
        s.position,
        s.heading,
        s.anchor,
        s.url,
        s.breadcrumb,
        s.content,
        s.tokenCount,
      ]),
    ),
  );
  await insertMany(
    db,
    `${S}.chunks`,
    [
      'id',
      'page_id',
      'section_id',
      'position',
      'space',
      'heading',
      'breadcrumb',
      'ui_path',
      'content',
      'enriched_content',
      'terms',
      'terms_text',
      'token_count',
    ],
    pages.flatMap((p) =>
      p.chunks.map((c) => [
        c.id,
        c.pageId,
        c.sectionId,
        c.position,
        c.space,
        c.heading,
        c.breadcrumb,
        c.uiPath,
        c.content,
        c.enrichedContent,
        c.terms,
        c.terms.join(' '),
        c.tokenCount,
      ]),
    ),
  );
}

async function embedMissing(db: Client, config: Config): Promise<number> {
  const { rows: countRows } = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM ${S}.chunks WHERE embedding IS NULL`,
  );
  const total = Number(countRows[0]?.n ?? 0);
  if (total === 0) return 0;
  requireOpenAI(config);
  log.info(`embedding ${total} chunks with ${config.embeddingModel}`);

  const limit = pLimit(EMBED_CONCURRENCY);
  let done = 0;
  // Page through missing chunks; each batch commits on its own (resumable).
  while (true) {
    const { rows } = await db.query<{ id: string; enriched_content: string }>(
      `SELECT id, enriched_content FROM ${S}.chunks WHERE embedding IS NULL ORDER BY id LIMIT $1`,
      [EMBED_BATCH * EMBED_CONCURRENCY * 4],
    );
    if (rows.length === 0) break;

    const batches: (typeof rows)[] = [];
    for (let i = 0; i < rows.length; i += EMBED_BATCH) batches.push(rows.slice(i, i + EMBED_BATCH));

    // Embedding calls run concurrently; DB writes are serialised on this one client.
    let write = Promise.resolve();
    await Promise.all(
      batches.map((batch) =>
        limit(async () => {
          const vectors = await embed(
            batch.map((r) => r.enriched_content),
            config,
          );
          write = write.then(async () => {
            await db.query(
              `UPDATE ${S}.chunks AS c SET embedding = v.e::vector
               FROM unnest($1::text[], $2::text[]) AS v(id, e) WHERE c.id = v.id`,
              [batch.map((r) => r.id), vectors.map(toVectorLiteral)],
            );
            done += batch.length;
            log.info(`embedded ${done}/${total}`);
          });
          await write;
        }),
      ),
    );
  }
  return done;
}

export async function ingest(
  pool: Pool,
  config: Config,
  opts: IngestOptions = {},
): Promise<IngestStats> {
  await assertSchema(pool, config);
  const db = await pool.connect();
  // Ingest can be long; disable the per-statement timeout for this session.
  await db.query('SET statement_timeout = 0');

  const { rows: lock } = await db.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1) AS ok', [
    LOCK_KEY,
  ]);
  if (!lock[0]?.ok) {
    db.release();
    throw new Error('Another ingest is already running against this database.');
  }

  const { rows: run } = await db.query<{ id: string }>(
    `INSERT INTO ${S}.ingest_runs DEFAULT VALUES RETURNING id`,
  );
  const runId = run[0]!.id;

  try {
    const nav = await loadNav(config.docsDir);
    const paths = new Map(nav.flatMap((t) => [...navPaths(t.entries)]));
    const sources = await loadSources(config.docsDir, paths);
    if (sources.length === 0) {
      throw new Error(
        `No Markdown files found under ${config.docsDir}/{erpnext,framework}. Run: erpnext-docs fetch-docs`,
      );
    }
    log.info(`loaded ${sources.length} files from ${config.docsDir}`);

    // Chunk everything (cheap, local) so links can resolve across all pages.
    const processed = sources.map(processFile);

    const versionChanged = (await getMeta(db, 'chunker_version')) !== CHUNKER_VERSION;
    const modelChanged = (await getMeta(db, 'embedding_model')) !== config.embeddingModel;
    const { rows: existing } = await db.query<{ id: string; content_hash: string }>(
      `SELECT id, content_hash FROM ${S}.pages`,
    );
    const known = new Map(existing.map((r) => [r.id, r.content_hash]));
    const onDisk = new Set(processed.map((p) => p.page.id));

    const full = opts.force || versionChanged;
    const changed = processed.filter((p) => full || known.get(p.page.id) !== p.page.contentHash);
    const removed = [...known.keys()].filter((id) => !onDisk.has(id));
    const links = resolveLinks(processed);
    log.info(
      `${changed.length} changed, ${removed.length} removed, ${processed.length - changed.length} unchanged`,
    );

    await db.query('BEGIN');
    try {
      const toDelete = [...removed, ...changed.map((p) => p.page.id)];
      if (toDelete.length) {
        await db.query(`DELETE FROM ${S}.pages WHERE id = ANY($1::text[])`, [toDelete]);
      }
      await writePages(db, changed);
      // Links are cheap: rebuild the whole graph so cross-page references stay correct.
      await db.query(`DELETE FROM ${S}.links`);
      await insertMany(
        db,
        `${S}.links`,
        ['from_chunk_id', 'to_page_id', 'to_anchor', 'to_chunk_id', 'href'],
        links.map((l) => [l.fromChunkId, l.toPageId, l.toAnchor, l.toChunkId, l.href]),
      );
      await writeNav(db, nav, paths);
      if (modelChanged) {
        log.warn('embedding model changed; all chunks will be re-embedded');
        await db.query(`UPDATE ${S}.chunks SET embedding = NULL`);
      }
      await setMeta(db, 'chunker_version', CHUNKER_VERSION);
      await setMeta(db, 'embedding_model', config.embeddingModel);
      await db.query('COMMIT');
    } catch (e) {
      await db.query('ROLLBACK').catch(() => {});
      throw e;
    }

    const embedded = await embedMissing(db, config);
    await db.query(`ANALYZE ${S}.pages, ${S}.sections, ${S}.chunks, ${S}.links`);

    const stats: IngestStats = {
      pagesOnDisk: processed.length,
      pagesChanged: changed.length,
      pagesRemoved: removed.length,
      sections: changed.reduce((n, p) => n + p.sections.length, 0),
      chunks: changed.reduce((n, p) => n + p.chunks.length, 0),
      links: links.length,
      embedded,
    };
    await db.query(
      `UPDATE ${S}.ingest_runs SET finished_at = now(), status = 'ok', stats = $2 WHERE id = $1`,
      [runId, JSON.stringify(stats)],
    );
    return stats;
  } catch (e) {
    await db
      .query(
        `UPDATE ${S}.ingest_runs SET finished_at = now(), status = 'failed', error = $2 WHERE id = $1`,
        [runId, e instanceof Error ? e.message : String(e)],
      )
      .catch(() => {});
    throw e;
  } finally {
    await db.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    await db.query('SET statement_timeout = DEFAULT').catch(() => {});
    db.release();
  }
}
