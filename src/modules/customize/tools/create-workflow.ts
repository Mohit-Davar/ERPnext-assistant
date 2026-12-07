import {
  buildWorkflow,
  workflowRoles,
  workflowShape,
} from '@/modules/customize/builders/workflow.ts';
import { getMeta } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';
import { ToolError } from '@/shared/errors.ts';

export default defineTool({
  name: 'erp_create_workflow',
  title: 'Create workflow (preview)',
  description:
    'Preview a full approval workflow in one go: Workflow States, Actions and the Workflow with states + transitions. Roles must exist.',
  schema: workflowShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const f = requireFrappe(ctx);
    await getMeta(f, args.document_type);
    const roles = workflowRoles(args);
    const found = await f.getList<{ name: string }>('Role', {
      filters: [['name', 'in', roles]],
      limit: 0,
    });
    const missing = roles.filter((r) => !found.some((x) => x.name === r));
    if (missing.length)
      throw new ToolError(
        `Roles not on the site: ${missing.join(', ')}.`,
        'Create them with erp_create_doc (doctype Role) first, or use existing roles (erp_list_docs Role).',
      );
    return requireChanges(ctx).propose(buildWorkflow(args));
  },
});
