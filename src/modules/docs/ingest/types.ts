import type { Space } from '@/modules/docs/types.ts';

export interface SourceFile {
  /** Filename without extension, e.g. "erpnext__material-request" */
  id: string;
  filename: string;
  space: Space;
  contentHash: string;
  raw: string;
  /** Sidebar location (ancestor labels), e.g. "Stock > Stock Transactions"; '' if top-level/unknown. */
  navPath: string;
}

export interface Page {
  id: string;
  filename: string;
  space: Space;
  title: string;
  description: string;
  url: string;
  updated: string;
  contentHash: string;
}

/** H2-level section ("big" context for the LLM). */
export interface Section {
  id: string;
  pageId: string;
  position: number;
  heading: string;
  anchor: string;
  url: string;
  breadcrumb: string;
  content: string;
  tokenCount: number;
}

/** Retrieval unit ("small" chunk that is embedded and searched). */
export interface Chunk {
  id: string;
  pageId: string;
  sectionId: string;
  position: number;
  space: Space;
  heading: string;
  breadcrumb: string;
  uiPath: string | null;
  content: string;
  /** Contextualised text used for embeddings. */
  enrichedContent: string;
  terms: string[];
  tokenCount: number;
}

export interface Link {
  fromChunkId: string;
  toPageId: string | null;
  toAnchor: string | null;
  toChunkId: string | null;
  href: string;
}

export interface ProcessedPage {
  page: Page;
  sections: Section[];
  chunks: Chunk[];
  /** Raw internal links (resolved to chunks once all pages are known). */
  rawLinks: { fromChunkId: string; path: string; anchor: string | null; href: string }[];
}
