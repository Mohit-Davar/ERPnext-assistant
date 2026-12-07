import { buildRoleProfile, roleProfileShape } from '@/modules/customize/builders/simple.ts';
import { mustExist, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_role_profile',
  title: 'Create role profile (preview)',
  description: 'Preview a Role Profile: a named bundle of roles to give users in one step.',
  schema: roleProfileShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    await mustExist(requireFrappe(ctx), 'Role', a.roles);
    return requireChanges(ctx).propose(buildRoleProfile(a));
  },
});
