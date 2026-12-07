#!/usr/bin/env node
import { Command, Option } from 'commander';

import { loadConfig, requireDatabase } from '@/config/index.ts';
import { assertSchema, migrate } from '@/db/migrate.ts';
import { createPool, type Pool } from '@/db/pool.ts';
import { fetchDocs } from '@/modules/docs/ingest/fetch-docs.ts';
import { ingest } from '@/modules/docs/ingest/index.ts';
import { getStatus } from '@/modules/docs/search/docs.ts';
import { runEval } from '@/modules/docs/search/eval.ts';
import { search, tuning } from '@/modules/docs/search/index.ts';
import { SPACES, type Space } from '@/modules/docs/types.ts';
import { FrappeClient } from '@/modules/frappe/client.ts';
import { startHttpServer } from '@/server/http.ts';
import { log } from '@/shared/logger.ts';

async function withPool<T>(fn: (pool: Pool) => Promise<T>): Promise<T> {
  const config = loadConfig();
  requireDatabase(config);
  const pool = createPool(config);

  try {
    return await fn(pool);
  } finally {
    await pool.end();
  }
}

const program = new Command()
  .name('erpnext-docs')
  .description(
    'Search and serve ERPNext documentation through a PostgreSQL-backed RAG engine and MCP server.',
  )
  .version('2.0.0');

program
  .command('migrate')
  .description('Apply pending database migrations.')
  .action(() =>
    withPool(async (pool) => {
      const n = await migrate(pool, loadConfig());
      console.log(n ? `Applied ${n} migration(s).` : 'Database schema is up to date.');
    }),
  );

program
  .command('fetch-docs')
  .description('Download ERPNext and Frappe documentation into the local documentation directory.')
  .action(async () => {
    const r = await fetchDocs(loadConfig().docsDir);
    console.log(`Downloaded ${r.ok} pages (${r.failed} failed, ${r.removed} stale removed).`);
  });

program
  .command('ingest')
  .description('Process documentation, generate embeddings, and update the search index.')
  .option('--force', 'Reprocess all pages, including unchanged documents.')
  .option('--fetch', 'Download the latest documentation before indexing.')
  .action((opts: { force?: boolean; fetch?: boolean }) =>
    withPool(async (pool) => {
      const config = loadConfig();
      await migrate(pool, config);

      if (opts.fetch) await fetchDocs(config.docsDir);

      const stats = await ingest(pool, config, { force: opts.force });
      console.log(JSON.stringify(stats, null, 2));
    }),
  );

program
  .command('search')
  .description('Search indexed documentation using the configured retrieval pipeline.')
  .argument('<queries...>', 'Search queries to execute.')
  .addOption(
    new Option('--space <space>', 'Restrict results to a documentation space.').choices(SPACES),
  )
  .option('--limit <number>', 'Maximum number of results to return.', '6')
  .option('--json', 'Output results as formatted JSON.')
  .action((queries: string[], opts: { space?: Space; limit: string; json?: boolean }) =>
    withPool(async (pool) => {
      const config = loadConfig();
      await assertSchema(pool, config);

      const results = await search(pool, config, {
        queries,
        space: opts.space,
        limit: Number(opts.limit),
      });

      if (opts.json) return console.log(JSON.stringify(results, null, 2));

      for (const r of results) {
        console.log(`\n\x1b[1m${r.breadcrumb}\x1b[0m  (${r.score})\n\x1b[36m${r.url}\x1b[0m`);
        console.log(r.content.slice(0, 600) + (r.content.length > 600 ? ' …' : ''));
      }
    }),
  );

program
  .command('eval')
  .description('Score retrieval on the built-in query set (hit@1, hit@5, MRR).')
  .option('--rerank-all', 'With --rerank: score against every phrasing incl. synonym terms.')
  .option('--rerank', 'Use Cohere reranking (slow: trial keys allow 10 calls/min).')
  .option('--grid', 'Sweep retrieval settings (reranking off).')
  .option('--misses', 'List queries whose answer is not in the top 5.')
  .action((opts: { rerank?: boolean; rerankAll?: boolean; grid?: boolean; misses?: boolean }) =>
    withPool(async (pool) => {
      const config = loadConfig();
      await assertSchema(pool, config);
      const base = { ...tuning };
      const row = async (name: string, patch: Partial<typeof tuning>) => {
        Object.assign(tuning, base, { rerank: !!opts.rerank, rerankAllQueries: !!opts.rerankAll }, patch);
        const r = await runEval(pool, config);
        console.log(
          `${name.padEnd(34)} hit@1 ${(r.hit1 * 100).toFixed(0).padStart(3)}%  hit@5 ${(r.hit5 * 100).toFixed(0).padStart(3)}%  MRR ${r.mrr.toFixed(3)}`,
        );
        if (opts.misses) for (const m of r.misses) console.log(`    miss: ${m.q}\n      got: ${m.got.join(', ')}`);
      };
      if (!opts.grid) return row(opts.rerank ? 'current + rerank' : 'current', {});
      await row('baseline (k60, synonyms on)', {});
      await row('synonyms off', { synonyms: false });
      for (const rrfK of [1, 2, 5, 10]) await row(`rrfK ${rrfK}`, { rrfK });
      const k5 = { rrfK: 5 };
      await row('k5 + wKeyword 0.5', { ...k5, wKeyword: 0.5 });
      await row('k5 + wKeyword 0.5 + wTitle 1.2', { ...k5, wKeyword: 0.5, wTitle: 1.2 });
      await row('k5 + wKeyword 0.5 + perList 30', { ...k5, wKeyword: 0.5, perList: 30 });
      await row('k5 + wTitle 1.2 + perList 30', { ...k5, wTitle: 1.2, perList: 30 });
      await row('k5 + all three', { ...k5, wKeyword: 0.5, wTitle: 1.2, perList: 30 });
      await row('k5 + kw0.5 + title 1.6', { ...k5, wKeyword: 0.5, wTitle: 1.6 });
      await row('k10 + kw0.5 + title 1.2 + pl30', { rrfK: 10, wKeyword: 0.5, wTitle: 1.2, perList: 30 });
    }),
  );

program
  .command('status')
  .description('Inspect database connectivity, configuration, and search index health.')
  .action(() =>
    withPool(async (pool) => {
      const config = loadConfig();

      const { rows } = await pool.query<{ v: string; vec: string | null }>(
        `SELECT version() AS v, (SELECT extversion FROM pg_extension WHERE extname = 'vector') AS vec`,
      );

      console.log(`postgres:  ${rows[0]?.v.split(',')[0]}`);
      console.log(`pgvector:  ${rows[0]?.vec ?? 'not installed'}`);
      console.log(
        `embedding: ${config.embeddingModel} (${config.embeddingDimensions}d), key ${config.openaiApiKey ? 'set' : 'MISSING'}`,
      );
      console.log(
        `rerank:    ${config.cohereApiKey ? config.rerankModel : 'disabled (no COHERE_API_KEY)'}`,
      );

      await assertSchema(pool, config);
      console.log(JSON.stringify(await getStatus(pool), null, 2));
    }),
  );

program
  .command('erp-check')
  .description('Connect to the ERPNext site with an OAuth access token, show versions.')
  .requiredOption('--token <token>', 'OAuth access token of an ERPNext user.')
  .action(async (opts: { token: string }) => {
    const erp = new FrappeClient(loadConfig(), opts.token);
    const v = await erp.versions();
    console.log(`frappe:  ${v.frappe?.version ?? '?'}
erpnext: ${v.erpnext?.version ?? 'not installed'}`);
    if (!v.frappe?.version.startsWith('16.')) console.warn('warning: target is Frappe/ERPNext v16');
    const s = await erp.getSingle('Stock Settings');
    console.log(
      JSON.stringify(
        {
          valuation_method: s.valuation_method,
          default_warehouse: s.default_warehouse,
          stock_uom: s.stock_uom,
          allow_negative_stock: s.allow_negative_stock,
        },
        null,
        2,
      ),
    );
  });

program
  .command('serve')
  .description('Start the MCP server (Streamable HTTP, /mcp).')
  .option('--port <port>', 'HTTP server port. Defaults to PORT or 8080.')
  .option('--host <host>', 'HTTP server bind address. Defaults to HOST or 127.0.0.1.')
  .action(async (opts: { port?: string; host?: string }) => {
    const config = loadConfig();

    if (opts.port) config.port = Number(opts.port);
    if (opts.host) config.host = opts.host;

    const pool = config.databaseUrl ? createPool(config) : null;
    if (pool) await assertSchema(pool, config);
    // ERP access is per user (OAuth over HTTP); the HTTP server builds the client per request.
    const ctx = { config, db: pool, frappe: null, changes: null };

    const stop = await startHttpServer(ctx);

    const shutdown = async () => {
      log.info('Shutting down server.');
      await stop().catch(() => { });
      await pool?.end().catch(() => { });
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  });

program.parseAsync().catch((e) => {
  log.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
