import { buildPrintFormat, printFormatShape } from '@/modules/customize/builders/simple.ts';
import { PREVIEW } from '@/modules/customize/lookup.ts';
import { getMeta } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_print_format',
  title: 'Create print format (preview)',
  description:
    'Preview a custom Jinja Print Format (e.g. MDR QC report, Gate Pass), optionally set as default.',
  schema: printFormatShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    await getMeta(requireFrappe(ctx), a.doc_type);
    return requireChanges(ctx).propose(buildPrintFormat(a));
  },
});
