import { z } from 'zod';

import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';
import { getCounter, listPrefixes } from '@/modules/frappe/series.ts';

export default defineTool({
  name: 'erp_get_series',
  title: 'Read naming series counters',
  description:
    'Current counter of naming series prefixes (e.g. "ITM-", "MAT-STE-.YYYY.-"). Omit prefixes to list every prefix on the site. Next document number = counter + 1.',
  schema: {
    prefixes: z.array(z.string().min(1)).optional().describe('Only these prefixes.'),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async ({ prefixes }, ctx) => {
    const f = requireFrappe(ctx);
    const list = prefixes?.length ? prefixes : await listPrefixes(f);
    const rows = await Promise.all(list.map(async (p) => ({ prefix: p, current: await getCounter(f, p) })));
    return JSON.stringify(rows);
  },
});
