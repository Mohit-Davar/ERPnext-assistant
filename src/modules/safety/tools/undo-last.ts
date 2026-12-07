import { undoLast } from '@/modules/safety/engine.ts';
import { requireDb, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_undo_last',
  title: 'Undo last applied plan',
  description:
    'Reverse the most recently applied plan (all its changes, newest first). Confirm with the user first. Call again to go further back.',
  schema: {},
  annotations: { destructiveHint: true, idempotentHint: false, openWorldHint: true },
  write: true,
  handler: async (_args, ctx) => undoLast(requireDb(ctx), requireFrappe(ctx)),
});
