import { assignmentRuleShape, buildAssignmentRule } from '@/modules/customize/builders/simple.ts';
import { fields, mustExist, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_assignment_rule',
  title: 'Create assignment rule (preview)',
  description:
    'Preview an Assignment Rule: auto-assign documents to users (round robin, load balancing, or a user field).',
  schema: assignmentRuleShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    const f = requireFrappe(ctx);
    await fields(f, a.document_type, [a.field]);
    await mustExist(f, 'User', a.users);
    return requireChanges(ctx).propose(buildAssignmentRule(a));
  },
});
