import { buildProperty, propertyShape } from '@/modules/customize/builders/property.ts';
import { getMeta, requireField } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_set_property',
  title: 'Set field/doctype property (preview)',
  description:
    'Preview a Property Setter: make a field mandatory/hidden/read-only, change label/default/options/depends_on, or set a doctype property. Use for changing existing fields (mandatory, hidden, label, options). To add a new field use erp_add_custom_field.',
  schema: propertyShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const f = requireFrappe(ctx);
    const [meta] = await getMeta(f, args.doctype);
    const field = args.fieldname ? requireField(meta!, args.fieldname) : undefined;
    const plan = buildProperty(args);
    // Find an existing setter by filters (as ERPNext does), so apply updates it and undo restores it.
    const [existing] = await f.getList<{ name: string }>('Property Setter', {
      filters: {
        doc_type: args.doctype,
        field_name: args.fieldname ?? '',
        property: args.property,
      },
      limit: 1,
    });
    const change = plan.changes[0]!;
    if (existing && change.op === 'insert') change.doc.name = existing.name;
    if (field?.is_custom_field)
      plan.warnings = [
        `${args.fieldname} is a custom field; editing the Custom Field directly is cleaner.`,
      ];
    return requireChanges(ctx).propose(plan);
  },
});
