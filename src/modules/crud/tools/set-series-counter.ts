import { z } from 'zod';

import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_set_series_counter',
  title: 'Set naming series counters (preview)',
  description:
    'Preview setting naming series counters (Document Naming Settings > Update Series Counter). 0 restarts numbering at 1. Prefixes from erp_get_series. Undo restores old values.',
  schema: {
    counters: z
      .array(z.object({ prefix: z.string().min(1), current: z.number().int().min(0) }))
      .min(1)
      .max(200),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  write: true,
  handler: async ({ counters }, ctx) =>
    requireChanges(ctx).propose({
      tool: 'erp_set_series_counter',
      summary: `Set ${counters.length} naming series counter(s)`,
      changes: counters.map((c) => ({ op: 'series' as const, prefix: c.prefix, current: c.current })),
    }),
});
