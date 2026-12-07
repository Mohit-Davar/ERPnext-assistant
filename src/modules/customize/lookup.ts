import type { FrappeClient } from '@/modules/frappe/client.ts';
import { getMeta, requireField } from '@/modules/frappe/meta.ts';
import { ToolError } from '@/shared/errors.ts';

export const PREVIEW = { readOnlyHint: true, openWorldHint: true } as const;

export async function mustExist(f: FrappeClient, doctype: string, names: (string | undefined)[]) {
  for (const n of names)
    if (n && !(await f.exists(doctype, n))) throw new ToolError(`${doctype} "${n}" not found.`);
}

export async function fields(f: FrappeClient, doctype: string, names: (string | undefined)[]) {
  const [meta] = await getMeta(f, doctype);
  for (const n of names) if (n) requireField(meta!, n);
}

/** Name of an existing record matching filters, so apply updates instead of duplicating. */
export async function findName(f: FrappeClient, doctype: string, filters: Record<string, unknown>) {
  return (await f.getList<{ name: string }>(doctype, { filters, limit: 1 }))[0]?.name;
}
