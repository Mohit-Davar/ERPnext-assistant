/**
 * Markdown → page / sections / chunks, using a real Markdown AST (mdast + GFM).
 *
 * Strategy (parent/child, a.k.a. small-to-big):
 *  - Each H2 is a Section (returned to the LLM as full context).
 *  - Each Section is split at H3 into subsections, then packed into Chunks
 *    of ~MIN..MAX tokens on block boundaries (paragraph, list, table, code).
 *  - Oversized tables/lists/code are split by rows/items/lines (table header repeated).
 *  - Each chunk gets a contextual header (page title, description, breadcrumb, UI path)
 *    for embedding — "contextual retrieval".
 */
import GithubSlugger from 'github-slugger';
import { countTokens } from 'gpt-tokenizer';
import matter from 'gray-matter';
import type { Code, List, Nodes, Root, RootContent, Table } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown, gfmToMarkdown } from 'mdast-util-gfm';
import { toMarkdown } from 'mdast-util-to-markdown';
import { toString } from 'mdast-util-to-string';
import { gfm } from 'micromark-extension-gfm';
import { SKIP, visit } from 'unist-util-visit';

import type { Chunk, ProcessedPage, Section, SourceFile } from '@/modules/docs/ingest/types.ts';
import { SPACES, type Space } from '@/modules/docs/types.ts';

/** Bump when chunking/enrichment output changes: forces a full re-index. */
export const CHUNKER_VERSION = '3';

const DOCS_ORIGIN = 'https://docs.frappe.io';
const MIN_TOKENS = 120;
const MAX_TOKENS = 450;

const tokens = (s: string) => countTokens(s);
const md = (node: Nodes) =>
  toMarkdown(node as Root, { extensions: [gfmToMarkdown()], bullet: '-', rule: '-' }).trim();

/** Frappe `:::note … :::` admonitions → bold label paragraphs. */
function convertAdmonitions(body: string): string {
  return body
    .replace(/^:::\s*(note|warning|tip|danger|info|caution)\b.*$/gim, (_m, t: string) => {
      return `**${t[0]!.toUpperCase()}${t.slice(1).toLowerCase()}:**`;
    })
    .replace(/^:::\s*$/gm, '');
}

function cleanTitle(title: string): string {
  return title.replace(/\s*\|\s*(ERPNext|Frappe)[^|]*$/i, '').trim();
}

function str(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return v == null ? '' : String(v).trim();
}

function absoluteUrl(href: string, pageUrl: string): string {
  if (href.startsWith('#')) return `${pageUrl}${href}`;
  if (href.startsWith('/')) return `${DOCS_ORIGIN}${href}`;
  return href;
}

function packGroups<T>(items: T[], size: (t: T) => number, max: number): T[][] {
  const groups: T[][] = [];
  let cur: T[] = [];
  let curSize = 0;
  for (const item of items) {
    const s = size(item);
    if (cur.length && curSize + s > max) {
      groups.push(cur);
      cur = [];
      curSize = 0;
    }
    cur.push(item);
    curSize += s;
  }
  if (cur.length) groups.push(cur);
  return groups;
}

/** Serialise a block; split it on structural boundaries if it is too large. */
function blockToTexts(node: RootContent): string[] {
  const text = md(node);
  if (tokens(text) <= MAX_TOKENS) return [text];

  if (node.type === 'table') {
    const [header, ...rows] = (node as Table).children;
    const budget = MAX_TOKENS - tokens(md({ ...node, children: [header!] } as Table));
    return packGroups(rows, (r) => tokens(md({ ...node, children: [r] } as Table)), budget).map(
      (g) => md({ ...(node as Table), children: [header!, ...g] }),
    );
  }
  if (node.type === 'list') {
    const list = node as List;
    let offset = 0;
    return packGroups(list.children, (i) => tokens(md(i)), MAX_TOKENS).map((g) => {
      const start = list.ordered ? (list.start ?? 1) + offset : list.start;
      offset += g.length;
      return md({ ...list, start, children: g });
    });
  }
  if (node.type === 'code') {
    const code = node as Code;
    return packGroups(code.value.split('\n'), (l) => tokens(l) + 1, MAX_TOKENS).map((g) =>
      md({ ...code, value: g.join('\n') }),
    );
  }
  // Paragraph or other: split on sentence boundaries.
  const sentences = text.split(/(?<=[.!?])\s+/);
  return packGroups(sentences, tokens, MAX_TOKENS).map((g) => g.join(' '));
}

/** Pack block texts into chunks of MIN..MAX tokens. */
function packBlocks(texts: string[]): string[] {
  const groups = packGroups(texts, (t) => tokens(t) + 2, MAX_TOKENS).map((g) => g.join('\n\n'));
  // Merge a tiny tail into the previous chunk when it still fits reasonably.
  if (groups.length > 1) {
    const last = groups.at(-1)!;
    const prev = groups.at(-2)!;
    if (tokens(last) < MIN_TOKENS && tokens(prev) + tokens(last) <= MAX_TOKENS * 1.25) {
      groups.splice(-2, 2, `${prev}\n\n${last}`);
    }
  }
  return groups;
}

function extractUiPath(text: string): string | null {
  const patterns = [
    /\b(Home\s*>\s*[A-Z][^\n]{5,80})/,
    /(?:Navigate|Go)\s+to[:\s]+\**([A-Z][^.\n*]{5,80})/i,
  ];
  for (const p of patterns) {
    const m = p.exec(text);
    if (m) return (m[1] ?? m[0]).trim();
  }
  return null;
}

function extractTerms(nodes: RootContent[]): string[] {
  const terms = new Set<string>();
  for (const n of nodes) {
    visit(n, (child) => {
      if (child.type === 'strong') {
        const t = toString(child).replace(/:$/, '').trim();
        if (t.length >= 2 && t.length <= 60) terms.add(t);
      } else if (child.type === 'inlineCode') {
        const t = child.value.trim();
        if (t.length >= 2 && t.length <= 60) terms.add(t);
      }
    });
    // Title-Case phrases are usually DocTypes / fields ("Material Request").
    for (const m of toString(n).matchAll(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b/g)) {
      if (m[1]!.length <= 60) terms.add(m[1]!);
    }
  }
  return [...terms].slice(0, 50);
}

interface SubSection {
  heading: string | null;
  anchor: string | null;
  nodes: RootContent[];
}
interface RawSection {
  heading: string;
  anchor: string;
  nodes: RootContent[];
  subs: SubSection[];
}

export function processFile(file: SourceFile): ProcessedPage {
  const { data, content } = matter(file.raw);
  const title = cleanTitle(str(data.title)) || file.id;
  const fmSpace = str(data.space) as Space;
  const space = SPACES.includes(fmSpace) ? fmSpace : file.space;
  const url = str(data.url) || `${DOCS_ORIGIN}/${file.id.replaceAll('__', '/')}`;
  const page = {
    id: file.id,
    filename: file.filename,
    space,
    title,
    description: str(data.description),
    url,
    updated: str(data.updated),
    contentHash: file.contentHash,
  };

  const tree = fromMarkdown(convertAdmonitions(content), {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });

  // Normalise: images → alt text, drop raw HTML, absolutise links.
  visit(tree, (node, index, parent) => {
    if (!parent || index === undefined) return;
    if (node.type === 'image') {
      const alt = (node.alt ?? '').trim();
      parent.children.splice(
        index,
        1,
        ...(alt.length > 3 ? [{ type: 'text' as const, value: `[Image: ${alt}]` }] : []),
      );
      return [SKIP, index];
    }
    if (node.type === 'html') {
      parent.children.splice(index, 1);
      return [SKIP, index];
    }
    if (node.type === 'link') node.url = absoluteUrl(node.url, url);
  });

  // Split into H2 sections / H3 subsections.
  const slugger = new GithubSlugger();
  const sections: RawSection[] = [];
  let current: RawSection = { heading: title, anchor: '', nodes: [], subs: [] };
  let sub: SubSection = { heading: null, anchor: null, nodes: [] };
  current.subs.push(sub);

  for (const node of tree.children) {
    if (node.type === 'heading' && node.depth <= 2) {
      if (node.depth === 1) continue; // page title duplicate
      sections.push(current);
      const heading = toString(node).trim();
      current = { heading, anchor: slugger.slug(heading), nodes: [], subs: [] };
      sub = { heading: null, anchor: null, nodes: [] };
      current.subs.push(sub);
      continue;
    }
    if (node.type === 'heading' && node.depth === 3) {
      const heading = toString(node).trim();
      sub = { heading, anchor: slugger.slug(heading), nodes: [] };
      current.subs.push(sub);
      current.nodes.push(node);
      continue;
    }
    if (node.type === 'heading') slugger.slug(toString(node)); // keep anchor numbering in sync
    current.nodes.push(node);
    sub.nodes.push(node);
  }
  sections.push(current);

  const outSections: Section[] = [];
  const outChunks: Chunk[] = [];
  const rawLinks: ProcessedPage['rawLinks'] = [];

  for (const raw of sections) {
    if (raw.nodes.length === 0) continue;
    const sectionId = `${page.id}#${raw.anchor || '_intro'}`;
    const sectionContent = raw.nodes.map(md).join('\n\n');
    const sectionBreadcrumb = raw.anchor ? `${title} > ${raw.heading}` : title;
    outSections.push({
      id: sectionId,
      pageId: page.id,
      position: outSections.length,
      heading: raw.heading,
      anchor: raw.anchor,
      url: raw.anchor ? `${url}#${raw.anchor}` : url,
      breadcrumb: sectionBreadcrumb,
      content: sectionContent,
      tokenCount: tokens(sectionContent),
    });

    // Pack each H3 subsection, then greedily merge neighbouring small pieces so short
    // subsections don't become tiny, low-signal chunks.
    const pieces: { text: string; sub: SubSection }[] = [];
    for (const s of raw.subs) {
      if (s.nodes.length === 0) continue;
      packBlocks(s.nodes.flatMap(blockToTexts)).forEach((text, i) =>
        pieces.push({ text: i === 0 && s.heading ? `### ${s.heading}\n\n${text}` : text, sub: s }),
      );
    }
    const merged: { text: string; subs: Set<SubSection> }[] = [];
    for (const p of pieces) {
      const last = merged.at(-1);
      if (last && tokens(last.text) + tokens(p.text) <= MAX_TOKENS) {
        last.text += `\n\n${p.text}`;
        last.subs.add(p.sub);
      } else {
        merged.push({ text: p.text, subs: new Set([p.sub]) });
      }
    }
    const sectionTerms = extractTerms(raw.nodes);

    let n = 0;
    for (const { text, subs } of merged) {
      const only = subs.size === 1 ? [...subs][0]! : null;
      const breadcrumb = only?.heading
        ? `${sectionBreadcrumb} > ${only.heading}`
        : sectionBreadcrumb;
      const heading = only?.heading ?? raw.heading;
      {
        const id = `${sectionId}~${n}`;
        const uiPath = extractUiPath(text);
        const header = [
          `${title} (${space} documentation)`,
          file.navPath ? `Location: ${file.navPath} > ${title}` : '',
          page.description,
          `Section: ${breadcrumb}`,
          uiPath ? `UI path: ${uiPath}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        const chunkTerms = sectionTerms.filter((t) => text.includes(t));
        outChunks.push({
          id,
          pageId: page.id,
          sectionId,
          position: n,
          space,
          heading,
          breadcrumb,
          uiPath,
          content: text,
          enrichedContent: `${header}\n\n${text}`,
          terms: chunkTerms,
          tokenCount: tokens(text),
        });

        // Internal doc links contained in this chunk.
        for (const m of text.matchAll(/\]\((https:\/\/docs\.frappe\.io[^)\s]*)\)/g)) {
          const href = m[1]!;
          try {
            const u = new URL(href);
            rawLinks.push({
              fromChunkId: id,
              path: u.pathname.replace(/\/$/, ''),
              anchor: u.hash ? decodeURIComponent(u.hash.slice(1)) : null,
              href,
            });
          } catch {
            /* ignore malformed */
          }
        }
        n++;
      }
    }
  }

  return { page, sections: outSections, chunks: outChunks, rawLinks };
}

/** First chunk id for each `pageId#anchor` (sections and H3s), used to resolve links. */
export function anchorIndex(pages: ProcessedPage[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of pages) {
    for (const c of p.chunks) {
      if (!map.has(p.page.id)) map.set(p.page.id, c.id);
      const sectionKey = c.sectionId;
      if (!map.has(sectionKey)) map.set(sectionKey, c.id);
    }
  }
  return map;
}
