/** Download Frappe/ERPNext docs (Markdown) listed in each space's llms.txt. */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import pLimit from 'p-limit';

import { log } from '@/shared/logger.ts';

const SOURCES = [
  { dir: 'erpnext', llms: 'https://docs.frappe.io/erpnext/llms.txt' },
  { dir: 'framework', llms: 'https://docs.frappe.io/framework/llms.txt' },
];

/** Per-space navigation tree written next to the Markdown files; read by ingest. */
export const NAV_FILE = '_nav.json';

async function get(url: string, attempts = 4): Promise<string> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.text();
    } catch (e) {
      if (i >= attempts) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
}

/** Local file name (without .md) for a docs URL; also the page id used by ingest. */
export function fileId(url: string): string {
  return decodeURIComponent(new URL(url).pathname)
    .replace(/^\/+|\/+$/g, '')
    .replaceAll('/', '__')
    .replace(/\.md$/, '')
    .replace(/[<>:"|?*\\]/g, '_');
}

/**
 * One sidebar entry. Entries are either links to a page or bold group labels with no page
 * (e.g. "**Setup**", "**Features**"); a page may appear under more than one entry.
 */
export interface NavEntry {
  /** Index of the entry in sidebar order (depth-first); unique within a space. */
  position: number;
  /** Position of the parent entry, or null at the top level. */
  parent: number | null;
  depth: number;
  label: string;
  /** Page id (file name without .md), or null for a group label. */
  pageId: string | null;
}

/** Sidebar tree from llms.txt: nesting is expressed by 2-space list indentation. */
export function parseNav(llms: string): NavEntry[] {
  const out: NavEntry[] = [];
  const stack: NavEntry[] = [];
  for (const line of llms.split('\n')) {
    const link = line.match(/^( *)- \[([^\]]*)\]\((https?:\/\/[^)]+\.md)\)/);
    const group = link ? null : line.match(/^( *)- \*\*(.+?)\*\*\s*$/);
    const m = link ?? group;
    if (!m) continue;
    const depth = Math.floor(m[1]!.length / 2);
    stack.length = Math.min(stack.length, depth);
    const parent = depth > 0 ? (stack[depth - 1] ?? null) : null;
    const label = m[2]!.trim();
    const pageId = link ? fileId(link[3]!) : null;
    // "[Introduction](introduction.md)" nested under itself adds nothing.
    if (parent && pageId && parent.pageId === pageId && parent.label === label) continue;
    const entry: NavEntry = {
      position: out.length,
      parent: parent?.position ?? null,
      depth,
      label,
      pageId,
    };
    out.push(entry);
    stack[depth] = entry;
  }
  return out;
}

/**
 * Sidebar location of each page: the labels of the ancestors of its first sidebar entry,
 * e.g. "Stock > Features" for Stock Entry.
 */
export function navPaths(nav: NavEntry[]): Map<string, string> {
  const byPos = new Map(nav.map((n) => [n.position, n]));
  const out = new Map<string, string>();
  for (const n of nav) {
    if (!n.pageId || out.has(n.pageId)) continue;
    const parts: string[] = [];
    for (let p = n.parent; p !== null; p = byPos.get(p)?.parent ?? null) {
      parts.unshift(byPos.get(p)?.label ?? '');
    }
    out.set(n.pageId, parts.filter(Boolean).join(' > '));
  }
  return out;
}

export async function fetchDocs(
  docsDir: string,
  concurrency = 8,
): Promise<{ ok: number; failed: number; removed: number }> {
  const limit = pLimit(concurrency);
  let ok = 0;
  let failed = 0;
  let removed = 0;
  for (const src of SOURCES) {
    const failedBefore = failed;
    const outDir = path.join(docsDir, src.dir);
    await mkdir(outDir, { recursive: true });
    const index = await get(src.llms);
    const urls = [
      ...new Set([...index.matchAll(/\]\((https?:\/\/[^)]+\.md)\)/g)].map((m) => m[1]!)),
    ];
    const nav = parseNav(index);
    await writeFile(path.join(outDir, NAV_FILE), JSON.stringify(nav), 'utf8');
    log.info(`${src.dir}: ${urls.length} pages, ${nav.length} sidebar entries`);
    await Promise.all(
      urls.map((url) =>
        limit(async () => {
          const file = `${fileId(url)}.md`;
          try {
            await writeFile(path.join(outDir, file), await get(url), 'utf8');
            ok++;
          } catch (e) {
            failed++;
            log.warn(`failed ${url}`, { error: e instanceof Error ? e.message : String(e) });
          }
        }),
      ),
    );

    // Pages removed from the site must leave the index too: ingest treats disk as the truth.
    // Only prune after a clean download, so a network blip can't wipe valid pages.
    if (failed === failedBefore) {
      const expected = new Set(urls.map((u) => `${fileId(u)}.md`));
      for (const name of await readdir(outDir)) {
        if (name.endsWith('.md') && !expected.has(name)) {
          await rm(path.join(outDir, name));
          removed++;
          log.info(`removed stale page ${src.dir}/${name}`);
        }
      }
    } else {
      log.warn(`${src.dir}: download had failures; skipping removal of stale pages`);
    }
  }
  return { ok, failed, removed };
}
