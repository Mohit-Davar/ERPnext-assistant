import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_doc',
  title: 'Create a record (preview)',
  description:
    'Preview creating a record (saved as draft). Child tables are arrays of row objects. Returns a plan; apply with erp_apply_changes after the user confirms. Not for customisation records: use erp_add_custom_field, erp_create_workflow, erp_create_doctype etc., which validate against the site.',
  schema: {
    doctype: z.string().min(1),
    doc: z
      .record(z.string(), z.unknown())
      .describe('Field values; names from erp_get_doctype_meta.'),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ doctype, doc }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_create_doc',
      summary: `Create ${doctype}`,
      changes: [{ op: 'insert', doctype, doc }],
    }),
});
