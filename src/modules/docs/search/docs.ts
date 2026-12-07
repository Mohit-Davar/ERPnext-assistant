/** Direct document access: sections, pages, spaces. */
import { S, withTransaction, type Pool } from '@/db/pool.ts';

export interface SectionView {
  id: string;
  pageId: string;
  pageTitle: string;
  breadcrumb: string;
  url: string;
  content: string;
  related: { title: string; url: string }[];
}

/** Get a section by section id or chunk id (`page#anchor` or `page#anchor~n`). */
export async function getSection(pool: Pool, id: string): Promise<SectionView | null> {
  const sectionId = id.replace(/~\d+$/, '');
  const { rows } = await pool.query<{
    id: string;
    page_id: string;
    title: string;
    breadcrumb: string;
    url: string;
    content: string;
  }>(
    `SELECT s.id, s.page_id, p.title, s.breadcrumb, s.url, s.content
     FROM ${S}.sections s JOIN ${S}.pages p ON p.id = s.page_id WHERE s.id = $1`,
    [sectionId],
  );
  const s = rows[0];
  if (!s) return null;
  const { rows: related } = await pool.query<{ title: string; url: string }>(
    `SELECT DISTINCT p.title, p.url
     FROM ${S}.links l
     JOIN ${S}.chunks c ON c.id = l.from_chunk_id
     JOIN ${S}.pages p ON p.id = l.to_page_id
     WHERE c.section_id = $1 AND l.to_page_id <> $2
     LIMIT 15`,
    [sectionId, s.page_id],
  );
  return {
    id: s.id,
    pageId: s.page_id,
    pageTitle: s.title,
    breadcrumb: s.breadcrumb,
    url: s.url,
    content: s.content,
    related,
  };
}

interface PageRow {
  id: string;
  title: string;
  description: string | null;
  url: string;
  space: string;
  updated: string | null;
  path: string | null;
}

export interface PageMatch extends PageRow {
  /** Other pages with the same title (titles like "Introduction" repeat across the docs). */
  alternatives: { id: string; title: string; space: string; url: string; path: string | null }[];
}

/** Resolve a page by id, URL, or (fuzzy) title, optionally within one space. */
export async function findPage(pool: Pool, ref: string, space?: string): Promise<PageMatch | null> {
  const key = ref.trim();
  const { rows } = await pool.query<PageRow & { exact: boolean }>(
    `SELECT id, title, description, url, space, updated, nav_path AS path,
            (id = $1 OR url = $1 OR rtrim(url, '/') = rtrim($1, '/')) AS exact
     FROM ${S}.pages
     WHERE ($2::text IS NULL OR space = $2)
       AND (id = $1 OR url = $1 OR rtrim(url, '/') = rtrim($1, '/') OR lower(title) = lower($1)
            OR $1 <% title)
     ORDER BY exact DESC, (lower(title) = lower($1)) DESC, word_similarity($1, title) DESC,
              coalesce(length(nav_path), 0), space, id
     LIMIT 10`,
    [key, space ?? null],
  );
  const first = rows[0];
  if (!first) return null;
  const { exact, ...page } = first;
  const alternatives = exact
    ? []
    : rows
        .slice(1)
        .filter((r) => r.title.toLowerCase() === first.title.toLowerCase())
        .map(({ id, title, space: s, url, path }) => ({ id, title, space: s, url, path }));
  return { ...page, alternatives };
}

export interface PageView extends PageMatch {
  sections: { id: string; heading: string; content: string; tokens: number }[];
}

export async function getPage(pool: Pool, ref: string, space?: string): Promise<PageView | null> {
  const p = await findPage(pool, ref, space);
  if (!p) return null;
  const { rows: sections } = await pool.query<{
    id: string;
    heading: string;
    content: string;
    tokens: number;
  }>(
    `SELECT id, heading, content, token_count AS tokens FROM ${S}.sections WHERE page_id = $1 ORDER BY position`,
    [p.id],
  );
  return { ...p, sections };
}

/** One entry of the sidebar tree: a page link, or a group label (pageId null). */
export interface NavNode {
  /** Sidebar entry id ("erpnext:442"); null for filter results that match a page directly. */
  nodeId: string | null;
  space: string;
  label: string;
  pageId: string | null;
  url: string | null;
  description: string | null;
  /** Depth relative to the listing root (1 = direct child / top level). */
  level: number;
  /** Labels of the entry's sidebar ancestors, e.g. "Stock > Features". */
  path: string | null;
  children: number;
}

/** Labels of the ancestors of sidebar entry `alias`.id, root first. */
const navPathSql = (alias: string) => `(
  SELECT string_agg(a.label, ' > ' ORDER BY a.depth) FROM (
    WITH RECURSIVE up AS (
      SELECT x.parent_id AS id FROM ${S}.nav x WHERE x.id = ${alias}.id
      UNION ALL
      SELECT y.parent_id FROM ${S}.nav y JOIN up ON y.id = up.id)
    SELECT z.label, z.depth FROM up JOIN ${S}.nav z ON z.id = up.id) a)`;

const childCountSql = (alias: string) =>
  `(SELECT count(*)::int FROM ${S}.nav c WHERE c.parent_id = ${alias}.id)`;

/**
 * Resolve a sidebar entry by node id, page id/URL, page title or sidebar label.
 * Entries that have children are preferred, since the caller wants to browse below them.
 */
async function findNode(
  pool: Pool,
  ref: string,
  space?: string,
): Promise<{ node: NavNode; alternatives: NavNode[] } | null> {
  const { rows } = await pool.query<NavNode & { exact: boolean }>(
    `SELECT * FROM (
       SELECT n.id AS "nodeId", n.space, n.label, n.page_id AS "pageId", p.url, p.description,
              0 AS level, ${navPathSql('n')} AS path, ${childCountSql('n')} AS children,
              (n.id = $1 OR p.id = $1 OR p.url = $1 OR rtrim(p.url, '/') = rtrim($1, '/')) IS TRUE AS exact,
              n.depth, n.position
       FROM ${S}.nav n LEFT JOIN ${S}.pages p ON p.id = n.page_id
       WHERE ($2::text IS NULL OR n.space = $2)
         AND (n.id = $1 OR p.id = $1 OR p.url = $1 OR rtrim(p.url, '/') = rtrim($1, '/')
              OR lower(n.label) = lower($1) OR lower(p.title) = lower($1))) m
     ORDER BY exact DESC, (children > 0) DESC, depth, space, position
     LIMIT 10`,
    [ref.trim(), space ?? null],
  );
  const first = rows[0];
  if (!first) return null;
  const strip = ({
    exact: _e,
    depth: _d,
    position: _p,
    ...n
  }: NavNode & { exact: boolean; depth?: number; position?: number }) => n as NavNode;
  // Same label in several places ("Setup" exists under most modules): offer the others.
  const alternatives = first.exact
    ? []
    : rows
        .slice(1)
        .filter((r) => r.pageId !== first.pageId || r.pageId === null)
        .filter((r) => r.children > 0 || first.children === 0)
        .map(strip);
  return { node: strip(first), alternatives };
}

/**
 * Browse the sidebar tree.
 *  - parent given: that entry's subtree (down to `depth` levels), in sidebar order.
 *  - filter given: matching pages anywhere, each with its sidebar path.
 *  - neither: the top-level table of contents (down to `depth` levels).
 */
export async function listPages(
  pool: Pool,
  opts: {
    space?: string;
    filter?: string;
    parent?: string;
    depth?: number;
    limit?: number;
    offset?: number;
  },
): Promise<{ total: number; root: NavNode | null; pages: NavNode[]; alternatives?: NavNode[] }> {
  const limit = opts.limit ?? 50;
  const offset = opts.offset ?? 0;
  const depth = Math.max(1, Math.min(opts.depth ?? 1, 5));
  const filter = opts.filter?.trim() || null;

  if (filter) {
    const params = [opts.space ?? null, filter, `%${escapeLike(filter)}%`];
    const where = `($1::text IS NULL OR p.space = $1)
      AND (p.title ILIKE $3 OR p.id ILIKE $3 OR $2 <% p.title)`;
    const { rows: count } = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM ${S}.pages p WHERE ${where}`,
      params,
    );
    const { rows } = await pool.query<NavNode>(
      `SELECT NULL AS "nodeId", p.space, p.title AS label, p.id AS "pageId", p.url, p.description,
              0 AS level, p.nav_path AS path, 0 AS children
       FROM ${S}.pages p WHERE ${where}
       ORDER BY (lower(p.title) = lower($2)) DESC, word_similarity($2, p.title) DESC, p.title
       LIMIT $4 OFFSET $5`,
      [...params, limit, offset],
    );
    return { total: Number(count[0]?.n ?? 0), root: null, pages: rows };
  }

  let root: NavNode | null = null;
  let alternatives: NavNode[] | undefined;
  if (opts.parent) {
    const found = await findNode(pool, opts.parent, opts.space);
    if (!found) return { total: 0, root: null, pages: [] };
    ({ node: root, alternatives } = found);
  }

  // Walk down from the root entry (or from the top-level entries) in sidebar order.
  const { rows } = await pool.query<NavNode & { total: number }>(
    `WITH RECURSIVE tree AS (
       SELECT n.id, 1 AS level, ARRAY[n.position] AS sort
       FROM ${S}.nav n
       WHERE (CASE WHEN $1::text IS NULL THEN n.parent_id IS NULL ELSE n.parent_id = $1 END)
         AND ($2::text IS NULL OR n.space = $2)
       UNION ALL
       SELECT c.id, t.level + 1, t.sort || c.position
       FROM ${S}.nav c JOIN tree t ON c.parent_id = t.id
       WHERE t.level < $3)
     SELECT n.id AS "nodeId", n.space, n.label, n.page_id AS "pageId", p.url, p.description,
            t.level, NULL AS path, ${childCountSql('n')} AS children,
            count(*) OVER ()::int AS total
     FROM tree t JOIN ${S}.nav n ON n.id = t.id LEFT JOIN ${S}.pages p ON p.id = n.page_id
     ORDER BY n.space, t.sort
     LIMIT $4 OFFSET $5`,
    [root?.nodeId ?? null, opts.space ?? null, depth, limit, offset],
  );
  return {
    total: rows[0]?.total ?? 0,
    root,
    pages: rows.map(({ total: _, ...p }) => p),
    alternatives,
  };
}

export interface GrepHit {
  sectionId: string;
  breadcrumb: string;
  url: string;
  lines: string[];
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, '\\$&');
}

/** Exact (case-insensitive) substring or POSIX-regex match over full section text. */
export async function grepDocs(
  pool: Pool,
  opts: { pattern: string; regex?: boolean; space?: string; limit?: number },
): Promise<GrepHit[]> {
  const limit = opts.limit ?? 10;
  // Short timeout: a user-supplied regex must not hold a pool connection for long.
  const rows = await withTransaction(pool, async (c) => {
    await c.query('SET LOCAL statement_timeout = 3000');
    const r = await c.query<{ id: string; breadcrumb: string; url: string; content: string }>(
      `SELECT s.id, s.breadcrumb, s.url, s.content
       FROM ${S}.sections s JOIN ${S}.pages p ON p.id = s.page_id
       WHERE ($2::text IS NULL OR p.space = $2)
         AND ${opts.regex ? 's.content ~* $1' : `s.content ILIKE '%' || $1 || '%'`}
       ORDER BY s.page_id, s.position LIMIT $3`,
      [opts.regex ? opts.pattern : escapeLike(opts.pattern), opts.space ?? null, limit],
    );
    return r.rows;
  });
  let test: (line: string) => boolean;
  try {
    const re = new RegExp(
      opts.regex ? opts.pattern : opts.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i',
    );
    test = (l) => re.test(l);
  } catch {
    test = () => false; // POSIX-only regex syntax: fall back to section head below
  }
  return rows.map((r) => {
    const all = r.content.split('\n');
    const lines = all.filter(test).slice(0, 5);
    return {
      sectionId: r.id,
      breadcrumb: r.breadcrumb,
      url: r.url,
      lines: lines.length
        ? lines.map((l) => l.trim().slice(0, 300))
        : [all[0]?.slice(0, 300) ?? ''],
    };
  });
}

export interface IndexStatus {
  spaces: { space: string; pages: number; chunks: number; embedded: number }[];
  lastIngest: { finishedAt: string | null; status: string } | null;
}

export async function getStatus(pool: Pool): Promise<IndexStatus> {
  const { rows: spaces } = await pool.query<{
    space: string;
    pages: string;
    chunks: string;
    embedded: string;
  }>(
    `SELECT c.space, count(DISTINCT c.page_id) AS pages, count(*) AS chunks,
            count(*) FILTER (WHERE c.embedding IS NOT NULL) AS embedded
     FROM ${S}.chunks c GROUP BY c.space ORDER BY c.space`,
  );
  const { rows: runs } = await pool.query<{ finished_at: Date | null; status: string }>(
    `SELECT finished_at, status FROM ${S}.ingest_runs ORDER BY id DESC LIMIT 1`,
  );
  return {
    spaces: spaces.map((s) => ({
      space: s.space,
      pages: Number(s.pages),
      chunks: Number(s.chunks),
      embedded: Number(s.embedded),
    })),
    lastIngest: runs[0]
      ? { finishedAt: runs[0].finished_at?.toISOString() ?? null, status: runs[0].status }
      : null,
  };
}
