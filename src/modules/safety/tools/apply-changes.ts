import { z } from 'zod';

import { applyPlan } from '@/modules/safety/engine.ts';
import { requireDb, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_apply_changes',
  title: 'Apply a previewed plan',
  description:
    'Execute a plan returned by a preview tool. Call ONLY after the user has seen the preview and confirmed. Every change is logged with its inverse for erp_undo_last. An undone plan can be re-applied.',
  schema: { plan_id: z.string().min(1).describe('Plan id from the preview.') },
  annotations: { destructiveHint: true, idempotentHint: false, openWorldHint: true },
  write: true,
  handler: async ({ plan_id }, ctx) =>
    applyPlan(requireDb(ctx), requireFrappe(ctx), ctx.config, plan_id),
});
