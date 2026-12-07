import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_bulk_update',
  title: 'Update many records (preview)',
  description: 'Preview updating many records of one doctype (e.g. reorder levels on 50 items).',
  schema: {
    doctype: z.string().min(1),
    updates: z
      .array(z.object({ name: z.string().min(1), values: z.record(z.string(), z.unknown()) }))
      .min(1)
      .max(500),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ doctype, updates }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_bulk_update',
      summary: `Update ${updates.length} × ${doctype}`,
      changes: updates.map((u) => ({ op: 'update' as const, doctype, ...u })),
    }),
});
