import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_cancel_doc',
  title: 'Cancel a record (preview)',
  description:
    'Preview cancelling a submitted record (docstatus 1 → 2). Cannot be undone. Needs ALLOW_DESTRUCTIVE.',
  schema: { doctype: z.string().min(1), name: z.string().min(1) },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ doctype, name }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_cancel_doc',
      summary: `Cancel ${doctype} ${name}`,
      changes: [{ op: 'cancel', doctype, name }],
    }),
});
