import { z } from 'zod';

import { compactMeta, getMeta } from '@/modules/frappe/meta.ts';
import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_get_doctype_meta',
  title: 'DocType fields (live)',
  description:
    'Live fields of one or more doctypes on the site (custom fields and property setters applied). Call before naming any field; never guess. Layout fields are hidden unless include_layout (needed for insert_after placement).',
  schema: {
    doctypes: z.array(z.string().min(1)).min(1).max(5).describe('e.g. ["Material Request"].'),
    include_children: z.boolean().optional().describe('Also child table doctypes (default false).'),
    include_layout: z.boolean().optional().describe('Include Section/Column/Tab breaks.'),
    fields: z.array(z.string()).optional().describe('Only these fieldnames.'),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async ({ doctypes, include_children, include_layout, fields }, ctx) => {
    const f = requireFrappe(ctx);
    const out = [];
    for (const dt of doctypes) {
      const docs = await getMeta(f, dt);
      for (const m of include_children ? docs : docs.slice(0, 1)) {
        const c = compactMeta(m, { layout: include_layout, fields });
        // Child table names are listed so Claude can ask for them when needed.
        out.push(
          include_children || docs.length < 2
            ? c
            : { ...c, child_tables: docs.slice(1).map((d) => d.name) },
        );
      }
    }
    return JSON.stringify(out);
  },
});
