/**
 * Hybrid retrieval:
 *   for each query (the client LLM may decompose a complex question into several):
 *     ├─ dense:   pgvector HNSW cosine search over contextualised chunk embeddings
 *     ├─ sparse:  weighted full-text search (heading/breadcrumb > terms/UI path > body)
 *     └─ title:   trigram word-similarity on breadcrumbs (exact DocType / page names, typos)
 *   → weighted Reciprocal Rank Fusion across all lists and queries
 *   → per-section diversity cap → Cohere rerank (optional, falls back to RRF)
 *   → small-to-big: return the whole H2 section when it is small enough.
 */
import type { Config } from '@/config/index.ts';
import { S, toVectorLiteral, type Pool } from '@/db/pool.ts';
import { vectorType } from '@/db/vector.ts';
import { embedQuery } from '@/modules/docs/embeddings.ts';
import type { Space } from '@/modules/docs/types.ts';
import { expandQueries } from '@/modules/docs/search/synonyms.ts';
import { log } from '@/shared/logger.ts';

/** Retrieval knobs. Mutable so `eval --grid` can sweep them in-process. */
export const tuning = {
  rrfK: 5,
  wVector: 1.0,
  wKeyword: 1.0,
  wTitle: 1.2,
  perList: 30,
  efSearch: 100,
  rerankCandidates: 40,
  maxPerSection: 2,
  rerank: false, // measured worse than fusion alone on the eval set (hit@1 93% -> 63%)
  /** Rerank against all phrasings (joined) instead of only the first query. */
  rerankAllQueries: false,
  synonyms: true,
};
/** Sections at or below this size are returned whole instead of as fragments. */
const SECTION_EXPAND_TOKENS = 1200;

export interface SearchOptions {
  queries: string[];
  space?: Space;
  limit?: number;
}

export interface SearchResult {
  sectionId: string;
  pageTitle: string;
  breadcrumb: string;
  url: string;
  space: string;
  uiPath: string | null;
  /** Sidebar location of the page, e.g. "Stock > Stock Transactions > Stock Entry". */
  location: string | null;
  score: number;
  /** Full section text when small, otherwise the matching chunk(s). */
  content: string;
  expanded: boolean;
  chunkIds: string[];
}

type Ranked = { id: string; score: number }[];

async function denseSearch(
  pool: Pool,
  config: Config,
  query: string,
  space: string | null,
): Promise<Ranked> {
  const vec = toVectorLiteral(await embedQuery(query, config));
  const cast = vectorType(config.embeddingDimensions).type.split('(')[0];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Higher recall for HNSW; iterative scan keeps results when a space filter is applied (pgvector ≥ 0.8).
    await client.query(`SET LOCAL hnsw.ef_search = ${Math.max(tuning.efSearch, tuning.perList)}`);
    // SAVEPOINT: on pgvector < 0.8 the SET errors, which would abort the whole transaction.
    await client.query('SAVEPOINT iter');
    await client
      .query(`SET LOCAL hnsw.iterative_scan = 'relaxed_order'`)
      .catch(() => client.query('ROLLBACK TO iter'));
    const { rows } = await client.query<{ id: string; score: number }>(
      `SELECT id, 1 - (embedding <=> $1::${cast}) AS score
       FROM ${S}.chunks
       WHERE embedding IS NOT NULL AND ($3::text IS NULL OR space = $3)
       ORDER BY embedding <=> $1::${cast}
       LIMIT $2`,
      [vec, tuning.perList, space],
    );
    await client.query('COMMIT');
    return rows;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function keywordSearch(pool: Pool, query: string, space: string | null): Promise<Ranked> {
  // OR the stemmed terms (plainto_tsquery ANDs them, which is too strict for natural questions);
  // ts_rank_cd rewards chunks matching more terms, closer together, in heavier-weighted fields.
  const { rows } = await pool.query<{ id: string; score: number }>(
    `WITH q AS (
       SELECT NULLIF(replace(plainto_tsquery('english', $1)::text, ' & ', ' | '), '')::tsquery AS q
     )
     SELECT c.id, ts_rank_cd(c.tsv, q.q, 32) AS score
     FROM ${S}.chunks c, q
     WHERE q.q IS NOT NULL AND c.tsv @@ q.q AND ($3::text IS NULL OR c.space = $3)
     ORDER BY score DESC
     LIMIT $2`,
    [query, tuning.perList, space],
  );
  return rows;
}

async function titleSearch(pool: Pool, query: string, space: string | null): Promise<Ranked> {
  const { rows } = await pool.query<{ id: string; score: number }>(
    `SELECT id, word_similarity($1, breadcrumb) AS score
     FROM ${S}.chunks
     WHERE $1 <% breadcrumb AND ($3::text IS NULL OR space = $3)
     ORDER BY score DESC, position
     LIMIT $2`,
    [query, 20, space],
  );
  return rows;
}

export function fuse(lists: { ranked: Ranked; weight: number }[]): Map<string, number> {
  const scores = new Map<string, number>();
  for (const { ranked, weight } of lists) {
    ranked.forEach((r, i) =>
      scores.set(r.id, (scores.get(r.id) ?? 0) + weight / (tuning.rrfK + i + 1)),
    );
  }
  return scores;
}

async function cohereRerank(
  config: Config,
  query: string,
  docs: string[],
): Promise<number[] | null> {
  if (!tuning.rerank || !config.cohereApiKey || docs.length === 0) return null;
  try {
    const res = await fetch('https://api.cohere.com/v2/rerank', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.cohereApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.rerankModel,
        query,
        documents: docs,
        max_tokens_per_doc: 1024,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    const data = (await res.json()) as { results: { index: number; relevance_score: number }[] };
    const scores = new Array<number>(docs.length).fill(0);
    for (const r of data.results) scores[r.index] = r.relevance_score;
    return scores;
  } catch (e) {
    log.warn('rerank failed; using fusion order', {
      error: e instanceof Error ? e.message : String(e),
    });
    return null;
  }
}

interface CandidateRow {
  id: string;
  section_id: string;
  position: number;
  breadcrumb: string;
  ui_path: string | null;
  space: string;
  content: string;
  enriched_content: string;
  page_title: string;
  nav_path: string | null;
  section_url: string;
  section_tokens: number;
  section_content: string;
}

export async function search(
  pool: Pool,
  config: Config,
  opts: SearchOptions,
): Promise<SearchResult[]> {
  const asked = [...new Set(opts.queries.map((q) => q.trim()).filter(Boolean))].slice(0, 6);
  if (asked.length === 0) return [];
  const queries = tuning.synonyms ? expandQueries(asked) : asked;
  const limit = Math.min(Math.max(opts.limit ?? 6, 1), 20);
  const space = opts.space ?? null;

  // 1. Retrieve (all queries × all retrievers in parallel).
  // Queries run one after another so a search holds at most one pool connection at a time.
  const lists: { ranked: Ranked; weight: number }[] = [];
  for (const q of queries) {
    const [dense, sparse, title] = await Promise.all([
      denseSearch(pool, config, q, space),
      keywordSearch(pool, q, space),
      titleSearch(pool, q, space),
    ]);
    lists.push(
      { ranked: dense, weight: tuning.wVector },
      { ranked: sparse, weight: tuning.wKeyword },
      { ranked: title, weight: tuning.wTitle },
    );
  }

  const fused = [...fuse(lists).entries()].sort((a, b) => b[1] - a[1]);
  if (fused.length === 0) return [];

  const { rows } = await pool.query<CandidateRow>(
    `SELECT c.id, c.section_id, c.position, c.breadcrumb, c.ui_path, c.space, c.content, c.enriched_content,
            p.title AS page_title, p.nav_path, s.url AS section_url, s.token_count AS section_tokens, s.content AS section_content
     FROM ${S}.chunks c
     JOIN ${S}.sections s ON s.id = c.section_id
     JOIN ${S}.pages p ON p.id = c.page_id
     WHERE c.id = ANY($1::text[])`,
    [fused.slice(0, tuning.rerankCandidates * 2).map(([id]) => id)],
  );
  const byId = new Map(rows.map((r) => [r.id, r]));

  // 3. Diversity cap before rerank so one long page can't crowd out everything.
  const perSection = new Map<string, number>();
  const candidates: { row: CandidateRow; score: number }[] = [];
  for (const [id, score] of fused) {
    const row = byId.get(id);
    if (!row) continue;
    const n = perSection.get(row.section_id) ?? 0;
    if (n >= tuning.maxPerSection) continue;
    perSection.set(row.section_id, n + 1);
    candidates.push({ row, score });
    if (candidates.length >= tuning.rerankCandidates) break;
  }

  // 4. Rerank once (one paid call per search), against the user's phrasing(s).
  const reranked = await cohereRerank(
    config,
    tuning.rerankAllQueries ? queries.join('\n') : asked[0]!,
    candidates.map((c) => c.row.enriched_content),
  );
  if (reranked) {
    candidates.forEach((c, i) => (c.score = reranked[i]!));
    candidates.sort((a, b) => b.score - a.score);
  }

  // 5. Select top results, max MAX_PER_SECTION chunks per section, then group by section.
  const groups = new Map<string, { rows: CandidateRow[]; score: number }>();
  let taken = 0;
  for (const c of candidates) {
    if (taken >= limit) break;
    const g = groups.get(c.row.section_id);
    if (g) {
      if (g.rows.length >= tuning.maxPerSection) continue;
      g.rows.push(c.row);
    } else {
      groups.set(c.row.section_id, { rows: [c.row], score: c.score });
    }
    taken++;
  }

  // 6. Small-to-big expansion.
  return [...groups.entries()].map(([sectionId, g]) => {
    const first = g.rows[0]!;
    const expanded = first.section_tokens <= SECTION_EXPAND_TOKENS;
    const ordered = [...g.rows].sort((a, b) => a.position - b.position);
    return {
      sectionId,
      pageTitle: first.page_title,
      breadcrumb: expanded
        ? first.breadcrumb.split(' > ').slice(0, 2).join(' > ')
        : first.breadcrumb,
      url: first.section_url,
      space: first.space,
      uiPath: ordered.find((r) => r.ui_path)?.ui_path ?? null,
      location: first.nav_path ? `${first.nav_path} > ${first.page_title}` : null,
      score: Number(g.score.toFixed(4)),
      content: expanded ? first.section_content : ordered.map((r) => r.content).join('\n\n[…]\n\n'),
      expanded,
      chunkIds: ordered.map((r) => r.id),
    };
  });
}
