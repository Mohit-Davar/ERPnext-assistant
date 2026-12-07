import { buildWorkspace, workspaceShape } from '@/modules/customize/builders/workspace.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';
import { ToolError } from '@/shared/errors.ts';

export default defineTool({
  name: 'erp_create_workspace',
  title: 'Create workspace (preview)',
  description:
    'Preview a public Workspace page (v16): number cards, charts, shortcuts and link cards, optionally limited to roles; with `sidebar` also a Workspace Sidebar + Desktop Icon. Create Number Cards / Dashboard Charts first.',
  schema: workspaceShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const f = requireFrappe(ctx);
    const need: [string, string[]][] = [
      ['Number Card', args.number_cards ?? []],
      ['Dashboard Chart', args.charts ?? []],
      ['Role', args.roles ?? []],
      ['Module Def', args.module ? [args.module] : []],
      [
        'DocType',
        [
          ...(args.shortcuts ?? []).filter((s) => s.type === 'DocType').map((s) => s.link_to!),
          ...(args.cards ?? []).flatMap((c) =>
            c.links.filter((l) => l.link_type === 'DocType').map((l) => l.link_to),
          ),
        ],
      ],
      [
        'Report',
        [
          ...(args.shortcuts ?? []).filter((s) => s.type === 'Report').map((s) => s.link_to!),
          ...(args.cards ?? []).flatMap((c) =>
            c.links.filter((l) => l.link_type === 'Report').map((l) => l.link_to),
          ),
        ],
      ],
    ];
    for (const [dt, names] of need)
      for (const n of new Set(names))
        if (!n || !(await f.exists(dt, n))) throw new ToolError(`${dt} "${n}" not found.`);
    return requireChanges(ctx).propose(buildWorkspace(args));
  },
});
