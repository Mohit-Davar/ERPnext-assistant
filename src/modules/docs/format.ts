import { z } from 'zod';

import type { NavNode, PageMatch } from '@/modules/docs/search/docs.ts';
import type { SearchResult } from '@/modules/docs/search/index.ts';
import { SPACES } from '@/modules/docs/types.ts';

export const spaceEnum = z.enum(SPACES as [string, ...string[]]);

export function formatResults(results: SearchResult[]): string {
  if (results.length === 0) {
    return 'No matching documentation found. Try different wording, ERPNext DocType names, or remove the space filter.';
  }

  return results
    .map((r, i) =>
      [
        `## ${i + 1}. ${r.breadcrumb}`,
        ...(r.location ? [`location: ${r.location}`] : []),
        `space: ${r.space} | section_id: ${r.sectionId} | url: ${r.url}` +
          (r.uiPath ? ` | ui_path: ${r.uiPath}` : '') +
          (r.expanded ? '' : ' | partial: true (use get_erpnext_doc_section for full text)'),
        '',
        r.content,
      ].join('\n'),
    )
    .join('\n\n---\n\n');
}

/** Warn when multiple pages share the same title. */
export function altNote(alts: PageMatch['alternatives'] | undefined): string {
  if (!alts?.length) return '';
  const list = alts
    .map((a) => `- [${a.space}] ${a.path ? `${a.path} > ` : ''}${a.title} — id: ${a.id}`)
    .join('\n');
  return `Multiple pages share this title. Showing the first; use an ID to select another:\n${list}\n\n`;
}

/** Warn when multiple sidebar entries share the same label. */
export function navAltNote(alts: NavNode[] | undefined): string {
  if (!alts?.length) return '';
  const list = alts
    .map((a) => `- [${a.space}] ${a.path ? `${a.path} > ` : ''}${a.label} — node: ${a.nodeId}`)
    .join('\n');
  return `Multiple sidebar entries match. Showing the first; use a node ID to select another:\n${list}\n\n`;
}
