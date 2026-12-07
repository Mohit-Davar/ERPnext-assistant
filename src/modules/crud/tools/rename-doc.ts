import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_rename_doc',
  title: 'Rename / merge a record (preview)',
  description:
    'Preview renaming a record (links follow). merge=true merges into an existing record (cannot be undone, needs ALLOW_DESTRUCTIVE).',
  schema: {
    doctype: z.string().min(1),
    name: z.string().min(1),
    new_name: z.string().min(1),
    merge: z.boolean().optional(),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async (a, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_rename_doc',
      summary: `${a.merge ? 'Merge' : 'Rename'} ${a.doctype} ${a.name} → ${a.new_name}`,
      changes: [{ op: 'rename', ...a }],
    }),
});
