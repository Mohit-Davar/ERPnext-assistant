import { z } from 'zod';

import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_get_doc',
  title: 'Get a record',
  description:
    'Fetch one record with its child tables. Pass fields to return only what you need; full documents with child tables can be large.',
  schema: {
    doctype: z.string().min(1),
    name: z.string().min(1),
    fields: z
      .array(z.string())
      .optional()
      .describe('Only these fields (child tables by their table fieldname).'),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async ({ doctype, name, fields }, ctx) => {
    const doc = await requireFrappe(ctx).getDoc(doctype, name);
    return JSON.stringify(
      fields?.length
        ? Object.fromEntries(['name', ...fields].map((k) => [k, doc[k] ?? null]))
        : doc,
    );
  },
});
