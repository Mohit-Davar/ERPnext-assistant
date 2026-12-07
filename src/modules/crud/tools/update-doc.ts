import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_update_doc',
  title: 'Update a record (preview)',
  description:
    'Preview changing fields of a record. A child table given here replaces the whole table. For Single settings use erp_update_settings (shows current to new); for many records use erp_bulk_update; for field properties use erp_set_property.',
  schema: {
    doctype: z.string().min(1),
    name: z.string().min(1),
    values: z.record(z.string(), z.unknown()),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ doctype, name, values }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_update_doc',
      summary: `Update ${doctype} ${name}`,
      changes: [{ op: 'update', doctype, name, values }],
    }),
});
