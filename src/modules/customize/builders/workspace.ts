import { z } from 'zod';

import { blockId, check, clean } from '@/modules/customize/builders/util.ts';
import type { Change, Plan } from '@/shared/change.ts';

const LINK_TYPES = ['DocType', 'Page', 'Report'] as const;

export const workspaceShape = {
  label: z.string().min(1).describe('Workspace name and title, e.g. "Stores".'),
  module: z.string().optional(),
  icon: z.string().optional(),
  roles: z.array(z.string()).optional().describe('Only these roles see it.'),
  number_cards: z.array(z.string()).optional().describe('Existing Number Card names.'),
  charts: z.array(z.string()).optional().describe('Existing Dashboard Chart names.'),
  shortcuts: z
    .array(
      z.object({
        label: z.string(),
        type: z.enum(['DocType', 'Report', 'Page', 'Dashboard', 'URL']),
        link_to: z.string().optional(),
        url: z.string().optional(),
        doc_view: z
          .enum([
            'List',
            'Report Builder',
            'Dashboard',
            'Tree',
            'New',
            'Calendar',
            'Kanban',
            'Image',
          ])
          .optional(),
        color: z.string().optional(),
        stats_filter: z.string().optional().describe('JSON filters for the count badge.'),
      }),
    )
    .optional(),
  cards: z
    .array(
      z.object({
        label: z.string(),
        links: z.array(
          z.object({
            label: z.string(),
            link_type: z.enum(LINK_TYPES),
            link_to: z.string(),
            is_query_report: z.boolean().optional(),
          }),
        ),
      }),
    )
    .optional()
    .describe('Link cards (Masters, Reports…).'),
  sidebar: z
    .array(
      z.object({
        label: z.string(),
        link_type: z.enum(['DocType', 'Page', 'Report', 'Workspace', 'Dashboard', 'URL']),
        link_to: z.string().optional(),
        url: z.string().optional(),
        icon: z.string().optional(),
      }),
    )
    .optional()
    .describe(
      'v16: also create a Workspace Sidebar + Desktop Icon with these items (Home link to the workspace is added first).',
    ),
};
export type WorkspaceInput = z.infer<z.ZodObject<typeof workspaceShape>>;

/** Block shapes verified against frappe v16.11.0 workspace blocks and ERPNext workspace JSON. */
export function buildWorkspace(i: WorkspaceInput): Plan {
  let n = 0;
  const id = () => blockId(i.label, n++);
  const header = (text: string) => ({
    id: id(),
    type: 'header',
    data: { text: `<span class="h4"><b>${text}</b></span>`, col: 12 },
  });
  const content: unknown[] = [];

  if (i.number_cards?.length)
    content.push(
      ...i.number_cards.map((c) => ({
        id: id(),
        type: 'number_card',
        data: { number_card_name: c, col: 3 },
      })),
    );
  if (i.charts?.length)
    content.push(
      ...i.charts.map((c) => ({ id: id(), type: 'chart', data: { chart_name: c, col: 6 } })),
    );
  if (i.shortcuts?.length) {
    content.push(header('Quick Access'));
    content.push(
      ...i.shortcuts.map((s) => ({
        id: id(),
        type: 'shortcut',
        data: { shortcut_name: s.label, col: 3 },
      })),
    );
  }
  if (i.cards?.length) {
    content.push({ id: id(), type: 'spacer', data: { col: 12 } }, header('Reports & Masters'));
    content.push(
      ...i.cards.map((c) => ({ id: id(), type: 'card', data: { card_name: c.label, col: 4 } })),
    );
  }

  const changes: Change[] = [
    {
      op: 'insert',
      doctype: 'Workspace',
      doc: clean({
        name: i.label,
        label: i.label,
        title: i.label,
        type: 'Workspace',
        public: 1,
        module: i.module,
        icon: i.icon,
        content: JSON.stringify(content),
        roles: i.roles?.map((role) => ({ role })),
        number_cards: i.number_cards?.map((c) => ({ number_card_name: c, label: c })),
        charts: i.charts?.map((c) => ({ chart_name: c, label: c })),
        shortcuts: i.shortcuts?.map((s) => clean({ ...s })),
        links: i.cards?.flatMap((c) => [
          { type: 'Card Break', label: c.label },
          ...c.links.map((l) =>
            clean({
              type: 'Link',
              label: l.label,
              link_type: l.link_type,
              link_to: l.link_to,
              is_query_report: check(l.is_query_report),
            }),
          ),
        ]),
      }),
    },
  ];

  if (i.sidebar) {
    changes.push(
      {
        op: 'insert',
        doctype: 'Workspace Sidebar',
        doc: {
          name: i.label,
          title: i.label,
          header_icon: i.icon,
          items: [
            { type: 'Link', label: 'Home', link_type: 'Workspace', link_to: i.label, icon: 'home' },
            ...i.sidebar.map((s) => clean({ type: 'Link', ...s })),
          ],
        },
      },
      {
        op: 'insert',
        doctype: 'Desktop Icon',
        doc: clean({
          name: i.label,
          label: i.label,
          icon: i.icon,
          icon_type: 'Link',
          link_type: 'Workspace Sidebar',
          link_to: i.label,
          roles: i.roles?.map((role) => ({ role })),
        }),
      },
    );
  }
  return {
    tool: 'erp_create_workspace',
    summary: `Workspace "${i.label}"${i.sidebar ? ' + sidebar + desktop icon' : ''}`,
    changes,
  };
}
