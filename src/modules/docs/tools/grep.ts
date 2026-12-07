import { z } from 'zod';

import { spaceEnum } from '@/modules/docs/format.ts';
import { grepDocs } from '@/modules/docs/search/docs.ts';
import { requireDb } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'grep_erpnext_docs',
  title: 'Find documentation text',
  description: 'Find exact text or regex matches across documentation.',
  schema: {
    pattern: z.string().min(2).max(200).describe('Text or regex pattern.'),
    regex: z.boolean().optional().describe('Interpret pattern as a POSIX regular expression.'),
    space: spaceEnum.optional(),
    limit: z
      .number()
      .int()
      .min(1)
      .max(30)
      .optional()
      .describe('Maximum matching sections (default 10).'),
  },
  annotations: READ_ONLY_HINTS,
  handler: async ({ pattern, regex, space, limit }, ctx) => {
    const hits = await grepDocs(requireDb(ctx), { pattern, regex, space, limit });
    if (hits.length === 0) return `No exact matches for "${pattern}". Try search_erpnext_docs.`;

    return hits
      .map(
        (h) =>
          `## ${h.breadcrumb}\nsection_id: ${h.sectionId} | url: ${h.url}\n${h.lines.map((l) => `- ${l}`).join('\n')}`,
      )
      .join('\n\n');
  },
});
