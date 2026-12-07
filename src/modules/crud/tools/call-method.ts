import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_call_method',
  title: 'Call a whitelisted method (preview)',
  description:
    'Preview calling a whitelisted Frappe method (POST /api/method/...). Only methods in ALLOWED_METHODS. Cannot be undone. Last resort: prefer a dedicated tool.',
  schema: {
    method: z.string().min(1).describe('Dotted path, e.g. frappe.client.get_count.'),
    args: z.record(z.string(), z.unknown()).optional(),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ method, args }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_call_method',
      summary: `Call ${method}`,
      changes: [{ op: 'call', method, args: args ?? {} }],
    }),
});
