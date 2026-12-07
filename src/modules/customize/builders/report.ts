import { z } from 'zod';

import { check, clean } from '@/modules/customize/builders/util.ts';
import type { Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

const COL_TYPES = [
  'Check',
  'Currency',
  'Data',
  'Date',
  'Datetime',
  'Duration',
  'Dynamic Link',
  'Float',
  'Int',
  'Link',
  'Select',
  'Time',
] as const;

export const reportShape = {
  report_name: z.string().min(1),
  ref_doctype: z.string().min(1),
  report_type: z.enum(['Report Builder', 'Query Report', 'Script Report']),
  // Report Builder
  fields: z
    .array(z.string())
    .optional()
    .describe('Report Builder: fieldnames of ref_doctype; "child_doctype.field" for child tables.'),
  filters: z
    .array(z.tuple([z.string(), z.string(), z.unknown()]))
    .optional()
    .describe('Report Builder: [field, operator, value], e.g. ["status","=","Pending"].'),
  order_by: z.string().optional().describe('Report Builder: e.g. "modified desc".'),
  group_by: z.string().optional(),
  // Query / Script
  query: z.string().optional().describe('Query Report: SELECT only. %(filter)s placeholders.'),
  report_script: z
    .string()
    .optional()
    .describe('Script Report: Python setting `data` (and `columns`).'),
  columns: z
    .array(
      z.object({
        fieldname: z.string(),
        label: z.string(),
        fieldtype: z.enum(COL_TYPES),
        options: z.string().optional(),
        width: z.number().int().optional(),
      }),
    )
    .optional(),
  report_filters: z
    .array(
      z.object({
        fieldname: z.string(),
        label: z.string(),
        fieldtype: z.enum(COL_TYPES),
        options: z.string().optional(),
        mandatory: z.boolean().optional(),
        default: z.string().optional(),
      }),
    )
    .optional()
    .describe('Query/Script Report filter inputs.'),
  roles: z.array(z.string()).optional().describe('Default: roles of ref_doctype.'),
  add_total_row: z.boolean().optional(),
};
export type ReportInput = z.infer<z.ZodObject<typeof reportShape>>;

export function buildReport(i: ReportInput): Plan {
  const base = {
    name: i.report_name,
    report_name: i.report_name,
    ref_doctype: i.ref_doctype,
    report_type: i.report_type,
    is_standard: 'No',
    add_total_row: check(i.add_total_row),
    roles: i.roles?.map((role) => ({ role })),
  };
  let extra: Record<string, unknown>;
  if (i.report_type === 'Report Builder') {
    if (!i.fields?.length) throw new ToolError('Report Builder needs fields.');
    // Report View JSON: fields [[fieldname, doctype]], filters [[doctype, field, op, value]].
    const col = (f: string) => {
      const [a, b] = f.split('.');
      return b ? [b, a] : [a, i.ref_doctype];
    };
    extra = {
      json: JSON.stringify(
        clean({
          fields: [['name', i.ref_doctype], ...i.fields.filter((f) => f !== 'name').map(col)],
          filters: (i.filters ?? []).map(([f, op, v]) => [i.ref_doctype, f, op, v]),
          order_by:
            i.order_by &&
            `\`tab${i.ref_doctype}\`.\`${i.order_by.split(' ')[0]}\` ${i.order_by.split(' ')[1] ?? 'desc'}`,
          group_by: i.group_by,
        }),
      ),
    };
  } else if (i.report_type === 'Query Report') {
    const q = i.query?.trim().toLowerCase() ?? '';
    // frappe.utils.safe_exec.check_safe_sql_query: only select / explain / with.
    if (!/^(select|explain|with)\b/.test(q))
      throw new ToolError('Query Report needs a read-only SELECT query.');
    extra = { query: i.query, columns: i.columns, filters: i.report_filters };
  } else {
    if (!i.report_script) throw new ToolError('Script Report needs report_script.');
    extra = { report_script: i.report_script, columns: i.columns, filters: i.report_filters };
  }
  return {
    tool: 'erp_create_report',
    summary: `${i.report_type} "${i.report_name}" on ${i.ref_doctype}`,
    changes: [{ op: 'insert', doctype: 'Report', doc: clean({ ...base, ...extra }) }],
  };
}
