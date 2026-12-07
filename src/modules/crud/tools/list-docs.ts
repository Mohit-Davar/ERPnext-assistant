import { z } from 'zod';

import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_list_docs',
  title: 'List records',
  description:
    'List records of a doctype with filters. Field names must come from erp_get_doctype_meta. Prefer erp_count_docs for totals. If the result has more=true, narrow filters or page with offset.',
  schema: {
    doctype: z.string().min(1),
    fields: z.array(z.string()).optional().describe('Default ["name"]. "*" for all.'),
    filters: z
      .union([z.array(z.unknown()), z.record(z.string(), z.unknown())])
      .optional()
      .describe('Frappe filters: {"status":"Draft"} or [["qty",">",5]].'),
    order_by: z.string().optional().describe('e.g. "modified desc".'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .optional()
      .describe('Default 10. Ask for fields you need, not "*".'),
    offset: z.number().int().min(0).optional().describe('Rows to skip, for paging.'),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async ({ doctype, fields, filters, order_by, limit, offset }, ctx) => {
    const n = limit ?? 10;
    // Fetch one extra row to know whether more exist, without a count query.
    const rows = await requireFrappe(ctx).getList(doctype, {
      fields,
      filters,
      orderBy: order_by,
      limit: n + 1,
      offset,
    });
    const more = rows.length > n;
    return JSON.stringify({
      rows: rows.slice(0, n),
      more,
      next_offset: more ? (offset ?? 0) + n : undefined,
    });
  },
});
