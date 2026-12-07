import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_submit_doc',
  title: 'Submit a record (preview)',
  description: 'Preview submitting a draft (docstatus 0 → 1). Undo cancels it.',
  schema: { doctype: z.string().min(1), name: z.string().min(1) },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ doctype, name }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_submit_doc',
      summary: `Submit ${doctype} ${name}`,
      changes: [{ op: 'submit', doctype, name }],
    }),
});
