import { z } from 'zod';

import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

const MAX_ROWS = 50;

export default defineTool({
  name: 'erp_run_report',
  title: 'Run a report',
  description:
    'Run a Query/Script report (e.g. "Stock Balance", "Stock Ledger") with filters (frappe.desk.query_report.run). Returns columns and the first 50 rows. For Report Builder reports use erp_list_docs. If total_rows exceeds the rows returned, add filters to narrow it.',
  schema: {
    report_name: z.string().min(1),
    filters: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Report filter values, e.g. {"company":"X","from_date":"2026-01-01"}.'),
  },
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async ({ report_name, filters }, ctx) => {
    const r = await requireFrappe(ctx).call<{ columns?: unknown[]; result?: unknown[] }>(
      'frappe.desk.query_report.run',
      { report_name, filters: filters ?? {} },
      'GET',
    );
    const rows = r.result ?? [];
    return JSON.stringify({
      columns: r.columns,
      rows: rows.slice(0, MAX_ROWS),
      total_rows: rows.length,
    });
  },
});
