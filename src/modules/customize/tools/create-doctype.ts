import { buildDoctype, doctypeShape } from '@/modules/customize/builders/doctype.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';
import { ToolError } from '@/shared/errors.ts';

export default defineTool({
  name: 'erp_create_doctype',
  title: 'Create custom DocType (preview)',
  description:
    'Preview a new custom DocType (custom=1, no developer mode needed): fields, naming, submittable, child table or single, permissions. Create child tables first, then the parent with a Table field.',
  schema: doctypeShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const f = requireFrappe(ctx);
    const plan = buildDoctype(args);
    if (!(await f.exists('Module Def', args.module)))
      throw new ToolError(
        `Module "${args.module}" not found.`,
        'erp_list_docs Module Def for valid modules.',
      );
    const existing = await f.getList<{ custom: number }>('DocType', {
      filters: { name: args.name },
      fields: ['custom'],
      limit: 1,
    });
    if (existing[0] && !existing[0].custom)
      throw new ToolError(
        `"${args.name}" is a standard DocType.`,
        'Use erp_add_custom_field instead.',
      );
    const targets = args.fields
      .filter((x) => ['Link', 'Table', 'Table MultiSelect'].includes(x.fieldtype))
      .map((x) => x.options!);
    for (const t of new Set(targets))
      if (!(await f.exists('DocType', t)))
        throw new ToolError(`Linked DocType "${t}" does not exist.`, 'Create child tables first.');
    for (const p of args.permissions ?? [])
      if (!(await f.exists('Role', p.role))) throw new ToolError(`Role "${p.role}" not found.`);
    return requireChanges(ctx).propose(plan);
  },
});
