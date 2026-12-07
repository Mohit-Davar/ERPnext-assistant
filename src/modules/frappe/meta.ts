import type { FrappeClient } from '@/modules/frappe/client.ts';
import { ToolError } from '@/shared/errors.ts';

export interface DocField {
  fieldname: string;
  label?: string;
  fieldtype: string;
  options?: string;
  reqd?: 0 | 1;
  hidden?: 0 | 1;
  read_only?: 0 | 1;
  default?: string;
  depends_on?: string;
  mandatory_depends_on?: string;
  fetch_from?: string;
  is_custom_field?: 0 | 1;
  no_copy?: 0 | 1;
}

export interface DocTypeMeta {
  name: string;
  module?: string;
  istable?: 0 | 1;
  issingle?: 0 | 1;
  is_submittable?: 0 | 1;
  autoname?: string;
  fields: DocField[];
}

const META_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; docs: DocTypeMeta[] }>();

/** Drop cached meta. Called after any apply/undo, since custom fields and property setters change it. */
export function clearMetaCache(): void {
  cache.clear();
}

/** Live meta (custom fields + property setters applied). First entry is the doctype, then its child tables. */
export async function getMeta(client: FrappeClient, doctype: string): Promise<DocTypeMeta[]> {
  const key = `${client.site}|${doctype}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < META_TTL_MS) return hit.docs;

  const r = await client.call<{ docs?: DocTypeMeta[] }>(
    'frappe.desk.form.load.getdoctype',
    { doctype },
    'GET',
  );
  const docs = r.docs ?? [];
  const main = docs.find((d) => d.name === doctype);
  if (!main) throw new ToolError(`DocType "${doctype}" not found on the site.`);
  const out = [main, ...docs.filter((d) => d !== main)];
  cache.set(key, { at: Date.now(), docs: out });
  return out;
}

export function findField(meta: DocTypeMeta, fieldname: string): DocField | undefined {
  return meta.fields.find((f) => f.fieldname === fieldname);
}

export function requireField(meta: DocTypeMeta, fieldname: string): DocField {
  const f = findField(meta, fieldname);
  if (!f)
    throw new ToolError(
      `Field "${fieldname}" does not exist on ${meta.name}.`,
      'Call erp_get_doctype_meta to see real field names.',
    );
  return f;
}

const KEYS = [
  'fieldname',
  'label',
  'fieldtype',
  'options',
  'reqd',
  'hidden',
  'read_only',
  'default',
  'depends_on',
  'mandatory_depends_on',
  'fetch_from',
  'is_custom_field',
] as const;

const LAYOUT = new Set([
  'Section Break',
  'Column Break',
  'Tab Break',
  'HTML',
  'Button',
  'Fold',
  'Heading',
]);

/** Compact form for the LLM: falsy keys dropped, layout-only fields skipped unless asked. */
export function compactMeta(m: DocTypeMeta, opts: { layout?: boolean; fields?: string[] } = {}) {
  const want = opts.fields?.length ? new Set(opts.fields) : undefined;
  return {
    name: m.name,
    module: m.module,
    istable: m.istable || undefined,
    issingle: m.issingle || undefined,
    is_submittable: m.is_submittable || undefined,
    autoname: m.autoname || undefined,
    fields: m.fields
      .filter((f) => (want ? want.has(f.fieldname) : opts.layout || !LAYOUT.has(f.fieldtype)))
      .map((f) => Object.fromEntries(KEYS.filter((k) => f[k]).map((k) => [k, f[k]]))),
  };
}
