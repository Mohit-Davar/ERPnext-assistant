import { z } from 'zod';

import { altNote, spaceEnum } from '@/modules/docs/format.ts';
import { getPage } from '@/modules/docs/search/docs.ts';
import { requireDb } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'get_erpnext_doc_page',
  title: 'Get documentation page',
  description: 'Retrieve a documentation page by ID, URL, or title.',
  schema: {
    page: z.string().min(1).describe('Page ID, documentation URL, or title.'),
    space: spaceEnum.optional(),
    max_tokens: z
      .number()
      .int()
      .min(500)
      .max(30000)
      .optional()
      .describe('Maximum response size in tokens (default 8000).'),
  },
  annotations: READ_ONLY_HINTS,
  handler: async ({ page, space, max_tokens }, ctx) => {
    const p = await getPage(requireDb(ctx), page, space);
    if (!p) return `Page not found: ${page}. Use list_erpnext_docs or search_erpnext_docs.`;

    const budget = max_tokens ?? 8000;
    let used = 0;
    const shown: string[] = [];
    const rest: string[] = [];

    for (const s of p.sections) {
      if (shown.length === 0 || (rest.length === 0 && used + s.tokens <= budget)) {
        shown.push(`## ${s.heading}\nsection_id: ${s.id}\n\n${s.content}`);
        used += s.tokens;
      } else {
        rest.push(`- ${s.heading} — section_id: ${s.id} (~${s.tokens} tokens)`);
      }
    }

    const head = [
      `# ${p.title}`,
      ...(p.path ? [`location: ${p.path} > ${p.title}`] : []),
      `id: ${p.id} | space: ${p.space} | url: ${p.url} | updated: ${p.updated ?? 'n/a'}`,
      ...(p.description ? [p.description] : []),
    ].join('\n');

    const more = rest.length
      ? `\n\n---\n${rest.length} more section(s) not shown (budget ${budget} tokens). Fetch using get_erpnext_doc_section:\n${rest.join('\n')}`
      : '';

    return `${altNote(p.alternatives)}${head}\n\n${shown.join('\n\n')}${more}`;
  },
});
