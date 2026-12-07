import { exportChanges } from '@/modules/safety/engine.ts';
import { requireDb, requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_export_changes',
  title: 'Export changes for handover',
  description:
    'Summary of every applied (not undone) change, plus fixtures JSON of the customisation records as they are now on the site. For client handover and test → live.',
  schema: {},
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async (_args, ctx) => exportChanges(requireDb(ctx), requireFrappe(ctx)),
});
