import { z } from 'zod';

import { getSection } from '@/modules/docs/search/docs.ts';
import { requireDb } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'get_erpnext_doc_section',
  title: 'Get documentation section',
  description: 'Retrieve a complete documentation section and its related pages.',
  schema: {
    section_id: z.string().min(1).describe('Documentation section ID.'),
  },
  annotations: READ_ONLY_HINTS,
  handler: async ({ section_id }, ctx) => {
    const s = await getSection(requireDb(ctx), section_id);
    if (!s) return `Section not found: ${section_id}`;

    const related = s.related.length
      ? `\n\n### Related pages\n${s.related.map((r) => `- ${r.title}: ${r.url}`).join('\n')}`
      : '';
    return `# ${s.breadcrumb}\nurl: ${s.url}\n\n${s.content}${related}`;
  },
});
