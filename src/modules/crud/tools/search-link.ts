import { z } from 'zod';

import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_search_link',
  title: 'Find a record by text',
  description:
    'Fuzzy-find records of a doctype the way a Link field does (name, title, search fields). Use it to turn "2 inch pipe" or "HOD" into real record names.',
  schema: {
    doctype: z.string().min(1),
    txt: z.string(),
    filters: z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]).optional(),
    page_length: z.number().int().min(1).max(50).optional(),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async (a, ctx) =>
    JSON.stringify(await requireFrappe(ctx).call('frappe.desk.search.search_link', a, 'GET')),
});
