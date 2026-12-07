import { z } from 'zod';

import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_count_docs',
  title: 'Count records',
  description: 'Count records of a doctype matching filters (frappe.client.get_count).',
  schema: {
    doctype: z.string().min(1),
    filters: z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]).optional(),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async ({ doctype, filters }, ctx) =>
    String(
      await requireFrappe(ctx).call<number>('frappe.client.get_count', { doctype, filters }, 'GET'),
    ),
});
