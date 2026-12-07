import { z } from 'zod';

import { navAltNote, spaceEnum } from '@/modules/docs/format.ts';
import { listPages } from '@/modules/docs/search/docs.ts';
import { requireDb } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'list_erpnext_docs',
  title: 'Browse documentation',
  description: 'Browse and filter the documentation navigation tree.',
  schema: {
    parent: z
      .string()
      .max(300)
      .optional()
      .describe('Parent node ID, page ID, URL, title, or sidebar label.'),
    filter: z.string().max(200).optional().describe('Filter pages by title or ID.'),
    depth: z.number().int().min(1).max(5).optional().describe('Navigation depth (default 1).'),
    space: spaceEnum.optional(),
    limit: z.number().int().min(1).max(200).optional().describe('Maximum entries (default 50).'),
    offset: z.number().int().min(0).optional(),
  },
  annotations: READ_ONLY_HINTS,
  handler: async (args, ctx) => {
    const { total, root, pages, alternatives } = await listPages(requireDb(ctx), args);

    if (args.parent && !root) {
      return `No sidebar entry matches: ${args.parent}. Try filtering the documentation tree.`;
    }

    const note = navAltNote(alternatives);
    if (pages.length === 0)
      return root ? `${note}"${root.label}" has no entries.` : 'No pages match.';

    const offset = args.offset ?? 0;
    const more =
      offset + pages.length < total ? ` — more available, use offset ${offset + pages.length}` : '';

    const head = root
      ? `# ${root.path ? `${root.path} > ` : ''}${root.label}\n` +
        `node: ${root.nodeId}${root.pageId ? ` | id: ${root.pageId} | url: ${root.url}` : ' (group)'}\n\n`
      : '';

    const lines = pages.map((p) => {
      const indent = '  '.repeat(Math.max(0, p.level - 1));
      const where = args.filter && p.path ? ` (in ${p.path})` : '';
      const kids = p.children ? ` [${p.children} entries below]` : '';
      const name = p.pageId ? p.label : `**${p.label}** (group)`;
      const ids = [
        p.nodeId ? `node: ${p.nodeId}` : '',
        p.pageId ? `id: ${p.pageId} | ${p.url}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      return `${indent}- [${p.space}] ${name}${where}${kids}\n${indent}  ${ids}`;
    });

    return `${note}${head}${pages.length} of ${total} entries${more}\n\n${lines.join('\n')}`;
  },
});
