import { buildWebForm, webFormShape } from '@/modules/customize/builders/simple.ts';
import { fields, findName, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_web_form',
  title: 'Create web form (preview)',
  description: 'Preview a portal Web Form that creates records of a doctype.',
  schema: webFormShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    const f = requireFrappe(ctx);
    await fields(
      f,
      a.doc_type,
      a.fields.map((x) => x.fieldname),
    );
    const plan = buildWebForm(a);
    const name = await findName(f, 'Web Form', { doc_type: a.doc_type, title: a.title });
    const c = plan.changes[0]!;
    if (name && c.op === 'insert') c.doc.name = name;
    return requireChanges(ctx).propose(plan);
  },
});
