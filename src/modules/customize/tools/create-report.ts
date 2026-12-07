import { buildReport, reportShape } from '@/modules/customize/builders/report.ts';
import { getMeta, requireField } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';
import { ToolError } from '@/shared/errors.ts';

export default defineTool({
  name: 'erp_create_report',
  title: 'Create report (preview)',
  description:
    'Preview a non-standard Report: Report Builder (pick fields + filters), Query Report (read-only SQL) or Script Report (Python; needs ALLOW_SERVER_SCRIPTS). Query/Script need the Script Manager role.',
  schema: reportShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const plan = buildReport(args);
    const f = requireFrappe(ctx);
    const docs = await getMeta(f, args.ref_doctype);
    for (const name of args.fields ?? []) {
      const [a, b] = name.split('.');
      const meta = b ? docs.find((d) => d.name === a) : docs[0];
      if (!meta) throw new ToolError(`"${a}" is not a child table of ${args.ref_doctype}.`);
      if (b ?? a) requireField(meta, (b ?? a)!);
    }
    for (const [field] of args.filters ?? []) requireField(docs[0]!, field);
    for (const r of args.roles ?? [])
      if (!(await f.exists('Role', r))) throw new ToolError(`Role "${r}" not found.`);
    return requireChanges(ctx).propose(plan);
  },
});
