import { buildNumberCard, numberCardShape } from '@/modules/customize/builders/simple.ts';
import { fields, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_number_card',
  title: 'Create number card (preview)',
  description: 'Preview a Number Card (count/sum of a doctype with filters) for workspaces.',
  schema: numberCardShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    await fields(requireFrappe(ctx), a.document_type, [
      a.aggregate_function_based_on,
      ...(a.filters ?? []).map((x) => x[0]),
    ]);
    return requireChanges(ctx).propose(buildNumberCard(a));
  },
});
