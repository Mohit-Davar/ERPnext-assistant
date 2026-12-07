import { buildUserPermission, userPermissionShape } from '@/modules/customize/builders/simple.ts';
import { findName, mustExist, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_add_user_permission',
  title: 'Add user permission (preview)',
  description:
    'Preview a User Permission: limit a user to one record (own Project, Warehouse, Company…) everywhere or on one doctype.',
  schema: userPermissionShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    const f = requireFrappe(ctx);
    await mustExist(f, 'User', [a.user]);
    await mustExist(f, 'DocType', [a.allow, a.applicable_for]);
    await mustExist(f, a.allow, [a.for_value]);
    const plan = buildUserPermission(a);
    const name = await findName(f, 'User Permission', {
      user: a.user,
      allow: a.allow,
      for_value: a.for_value,
      applicable_for: a.applicable_for ?? '',
    });
    const c = plan.changes[0]!;
    if (name && c.op === 'insert') c.doc.name = name;
    return requireChanges(ctx).propose(plan);
  },
});
