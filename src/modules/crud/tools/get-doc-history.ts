import { z } from 'zod';

import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_get_doc_history',
  title: 'Record change history',
  description: 'Who changed what on a record (Version log; needs track_changes on the doctype).',
  schema: {
    doctype: z.string().min(1),
    name: z.string().min(1),
    limit: z.number().int().min(1).max(100).optional(),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async ({ doctype, name, limit }, ctx) => {
    const rows = await requireFrappe(ctx).getList<{ data: string }>('Version', {
      filters: { ref_doctype: doctype, docname: name },
      fields: ['owner', 'creation', 'data'],
      orderBy: 'creation desc',
      limit: limit ?? 20,
    });
    return JSON.stringify(rows.map((r) => ({ ...r, data: JSON.parse(r.data || '{}') })));
  },
});
