import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_delete_doc',
  title: 'Delete a record (preview)',
  description:
    'Preview deleting a draft/cancelled record (a copy is kept for undo). Needs ALLOW_DESTRUCTIVE.',
  schema: { doctype: z.string().min(1), name: z.string().min(1) },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ doctype, name }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_delete_doc',
      summary: `Delete ${doctype} ${name}`,
      changes: [{ op: 'delete', doctype, name }],
    }),
});
