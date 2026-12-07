import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_bulk_create',
  title: 'Create many records (preview)',
  description:
    'Preview creating many records of one doctype (e.g. warehouses, items, UOMs). One plan; undo removes them all.',
  schema: {
    doctype: z.string().min(1),
    docs: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ doctype, docs }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_bulk_create',
      summary: `Create ${docs.length} × ${doctype}`,
      changes: docs.map((doc) => ({ op: 'insert' as const, doctype, doc })),
    }),
});
