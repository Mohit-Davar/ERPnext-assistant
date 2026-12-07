import { buildRole, roleShape } from '@/modules/customize/builders/simple.ts';
import { PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_role',
  title: 'Create role (preview)',
  description: 'Preview a Role (e.g. Store Keeper, Gate Keeper, Quality Inspector).',
  schema: roleShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => requireChanges(ctx).propose(buildRole(a)),
});
