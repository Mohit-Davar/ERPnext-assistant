import { requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

/** Key transactions: a non-zero count means the area is in use. */
const KEY_DOCTYPES = [
  'Sales Order',
  'Sales Invoice',
  'Delivery Note',
  'Purchase Order',
  'Purchase Receipt',
  'Purchase Invoice',
  'Material Request',
  'Stock Entry',
  'Work Order',
  'Quality Inspection',
  'Subcontracting Order',
  'Journal Entry',
  'Payment Entry',
  'Project',
  'Item',
  'Batch',
];

export default defineTool({
  name: 'erp_site_overview',
  title: 'Site overview',
  description:
    'One-call snapshot of the ERPNext site: versions, companies, areas in use (record counts), active workflows, custom fields per doctype, custom roles, server/client scripts. Call once at session start.',
  schema: {},
  annotations: { ...READ_ONLY_HINTS, openWorldHint: true },
  handler: async (_args, ctx) => {
    const f = requireFrappe(ctx);
    // Each part may fail on permissions; report what could be read.
    const safe = <T>(p: Promise<T>) => p.catch((e: Error) => `unavailable (${e.message})`);
    const count = (doctype: string) =>
      f.call<number>('frappe.client.get_count', { doctype }, 'GET');

    const [
      versions,
      companies,
      workflows,
      customFields,
      roles,
      serverScripts,
      clientScripts,
      counts,
    ] = await Promise.all([
      safe(f.versions()),
      safe(f.getList('Company', { fields: ['name', 'country', 'default_currency'], limit: 0 })),
      safe(
        f.getList('Workflow', {
          fields: ['name', 'document_type'],
          filters: { is_active: 1 },
          limit: 0,
        }),
      ),
      safe(f.getList<{ dt: string }>('Custom Field', { fields: ['dt'], limit: 0 })),
      safe(f.getList('Role', { fields: ['name'], filters: { is_custom: 1 }, limit: 0 })),
      safe(
        f.getList('Server Script', {
          fields: ['name', 'reference_doctype', 'disabled'],
          limit: 0,
        }),
      ),
      safe(f.getList('Client Script', { fields: ['name', 'dt', 'enabled'], limit: 0 })),
      Promise.all(
        KEY_DOCTYPES.map((d) =>
          count(d).then(
            (n) => [d, n] as const,
            () => [d, null] as const,
          ),
        ),
      ),
    ]);

    const fmt = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
    const perDoctype =
      typeof customFields === 'string'
        ? customFields
        : Object.entries(
            customFields.reduce<Record<string, number>>((a, r) => {
              a[r.dt] = (a[r.dt] ?? 0) + 1;
              return a;
            }, {}),
          )
            .sort((a, b) => b[1] - a[1])
            .map(([dt, n]) => `${dt}: ${n}`)
            .join(', ') || 'none';
    const versionText =
      typeof versions === 'string'
        ? versions
        : Object.entries(versions)
            .map(([app, v]) => `${app} ${v.version}`)
            .join(', ');
    const inUse = counts.filter(([, n]) => n).map(([d, n]) => `${d}: ${n}`);
    const unused = counts.filter(([, n]) => n === 0).map(([d]) => d);

    return [
      `site: ${f.site}`,
      `versions: ${versionText}`,
      `companies: ${fmt(companies)}`,
      `in use (record counts): ${inUse.join(', ') || 'none'}`,
      `not used yet: ${unused.join(', ') || 'none'}`,
      `active workflows: ${fmt(workflows)}`,
      `custom fields per doctype: ${perDoctype}`,
      `custom roles: ${fmt(roles)}`,
      `server scripts: ${fmt(serverScripts)}`,
      `client scripts: ${fmt(clientScripts)}`,
    ].join('\n');
  },
});
