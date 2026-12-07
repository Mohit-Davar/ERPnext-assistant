import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_apply_workflow',
  title: 'Workflow action (preview)',
  description:
    'Preview taking a workflow action (Approve, Reject…) on a record as the API user. Cannot be undone.',
  schema: {
    doctype: z.string().min(1),
    name: z.string().min(1),
    action: z.string().min(1),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async (a, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_apply_workflow',
      summary: `${a.action} ${a.doctype} ${a.name}`,
      changes: [{ op: 'workflow', ...a }],
    }),
});
