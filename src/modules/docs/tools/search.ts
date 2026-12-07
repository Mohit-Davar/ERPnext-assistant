import { z } from 'zod';

import { formatResults, spaceEnum } from '@/modules/docs/format.ts';
import { search } from '@/modules/docs/search/index.ts';
import { requireDb } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'search_erpnext_docs',
  title: 'Search documentation',
  description:
    'Search official ERPNext and Frappe documentation using semantic and keyword matching.',
  schema: {
    queries: z.array(z.string().min(2).max(500)).min(1).max(6).describe('Focused search queries.'),
    space: spaceEnum.optional().describe('Documentation space to search.'),
    limit: z.number().int().min(1).max(20).optional().describe('Maximum results (default 6).'),
  },
  annotations: READ_ONLY_HINTS,
  handler: async ({ queries, space, limit }, ctx) =>
    formatResults(
      await search(requireDb(ctx), ctx.config, { queries, space: space as never, limit }),
    ),
});
