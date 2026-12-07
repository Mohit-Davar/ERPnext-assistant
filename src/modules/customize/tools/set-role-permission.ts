import {
  buildRolePermission,
  rolePermissionShape,
} from '@/modules/customize/builders/role-permission.ts';
import { getMeta } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';
import { ToolError } from '@/shared/errors.ts';

type Row = Record<string, unknown>;

export default defineTool({
  name: 'erp_set_role_permission',
  title: 'Set role permission (preview)',
  description:
    'Preview a Role Permission Manager rule: what a role may do on a doctype at a perm level (read, write, create, delete, submit, cancel, amend, report, export, import, share, print, email). Unset flags are off. Copies standard rules first if the doctype has no custom ones.',
  schema: rolePermissionShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const f = requireFrappe(ctx);
    const [meta] = await getMeta(f, args.doctype);
    if (meta!.istable) throw new ToolError('Child tables take the permissions of their parent.');
    if (!(await f.exists('Role', args.role))) throw new ToolError(`Role "${args.role}" not found.`);
    const custom = await f.getList<Row>('Custom DocPerm', {
      filters: { parent: args.doctype },
      fields: ['*'],
      limit: 0,
    });
    const standard = custom.length
      ? []
      : await f.call<Row[]>(
          'frappe.core.page.permission_manager.permission_manager.get_standard_permissions',
          { doctype: args.doctype },
          'GET',
        );
    return requireChanges(ctx).propose(buildRolePermission(args, { custom, standard }));
  },
});
