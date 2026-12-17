import type { FrappeClient } from '@/modules/frappe/client.ts';

/** Naming-series counters via Document Naming Settings' whitelisted doc methods. */
const DNS = 'Document Naming Settings';

async function runDnsMethod<T>(f: FrappeClient, method: string, doc: Record<string, unknown> = {}) {
  // Frappe rejects the call unless the doc carries its current `modified` stamp.
  const cur = await f.getSingle(DNS);
  return f.call<T>('run_doc_method', {
    method,
    docs: JSON.stringify({ ...cur, doctype: DNS, ...doc }),
  });
}

/** All prefixes known to the site (from naming series options and the Series table). */
export async function listPrefixes(f: FrappeClient): Promise<string[]> {
  const r = await runDnsMethod<{ prefixes?: string[] }>(f, 'get_transactions_and_prefixes');
  return [...new Set((r.prefixes ?? []).filter(Boolean))].sort();
}

export async function getCounter(f: FrappeClient, prefix: string): Promise<number> {
  // get_current returns the counter itself (null when the series has no row yet).
  return Number((await runDnsMethod<number | null>(f, 'get_current', { prefix })) ?? 0);
}

export async function setCounter(f: FrappeClient, prefix: string, current: number): Promise<void> {
  await runDnsMethod(f, 'update_series_start', { prefix, current_value: current });
}
