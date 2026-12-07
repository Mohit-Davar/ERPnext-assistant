import { buildDashboardChart, dashboardChartShape } from '@/modules/customize/builders/simple.ts';
import { fields, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_dashboard_chart',
  title: 'Create dashboard chart (preview)',
  description:
    'Preview a Dashboard Chart (count/sum/average over time, or group-by) for workspaces.',
  schema: dashboardChartShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    await fields(requireFrappe(ctx), a.document_type, [
      a.based_on,
      a.value_based_on,
      a.group_by_based_on,
      a.aggregate_function_based_on,
      ...(a.filters ?? []).map((x) => x[0]),
    ]);
    return requireChanges(ctx).propose(buildDashboardChart(a));
  },
});
