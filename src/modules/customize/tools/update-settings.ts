import { z } from 'zod';

import { getMeta, requireField } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';
import { ToolError } from '@/shared/errors.ts';

export default defineTool({
  name: 'erp_update_settings',
  title: 'Update settings (preview)',
  description:
    'Preview changing a Single settings doctype (Stock Settings, Buying Settings, Selling Settings, Accounts Settings, Manufacturing Settings, System Settings…). Shows current → new for each field.',
  schema: {
    doctype: z.string().min(1).describe('A single doctype, e.g. "Stock Settings".'),
    values: z
      .record(z.string(), z.unknown())
      .describe('fieldname → new value (fields from erp_get_doctype_meta).'),
  },
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async ({ doctype, values }, ctx) => {
    const f = requireFrappe(ctx);
    const [meta] = await getMeta(f, doctype);
    if (!meta!.issingle)
      throw new ToolError(`${doctype} is not a settings (Single) doctype.`, 'Use erp_update_doc.');
    for (const k of Object.keys(values)) requireField(meta!, k);
    const cur = await f.getSingle(doctype);
    const diff = Object.entries(values).map(
      ([k, v]) => `${k}: ${JSON.stringify(cur[k] ?? null)} → ${JSON.stringify(v)}`,
    );
    return requireChanges(ctx).propose({
      tool: 'erp_update_settings',
      summary: `${doctype}: ${diff.join('; ')}`,
      changes: [{ op: 'update', doctype, name: doctype, values }],
    });
  },
});
