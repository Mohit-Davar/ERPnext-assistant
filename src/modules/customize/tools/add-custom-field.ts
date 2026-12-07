import { buildCustomField, customFieldShape } from '@/modules/customize/builders/custom-field.ts';
import { findField, getMeta, requireField } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';
import { ToolError } from '@/shared/errors.ts';

export default defineTool({
  name: 'erp_add_custom_field',
  title: 'Add custom field (preview)',
  description:
    'Preview adding (or updating) a Custom Field on a doctype. Checks the live meta for clashes and placement. Use only when no existing field fits (check erp_get_doctype_meta first). To change an existing field use erp_set_property.',
  schema: customFieldShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const [meta] = await getMeta(requireFrappe(ctx), args.doctype);
    const clash = findField(meta!, args.fieldname);
    if (clash && !clash.is_custom_field)
      throw new ToolError(
        `${args.doctype} already has a standard field "${args.fieldname}".`,
        'Use erp_set_property to change it, or choose another fieldname.',
      );
    if (args.insert_after) requireField(meta!, args.insert_after);
    return requireChanges(ctx).propose(buildCustomField(args));
  },
});
