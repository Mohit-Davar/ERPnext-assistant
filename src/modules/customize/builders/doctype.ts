import { z } from 'zod';

import { FIELD_TYPES } from '@/modules/customize/builders/custom-field.ts';
import { check, clean } from '@/modules/customize/builders/util.ts';
import type { Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

/** Perm flags on DocPerm / Custom DocPerm (frappe v16.11.0). */
export const PERM_KEYS = [
  'read',
  'write',
  'create',
  'delete',
  'submit',
  'cancel',
  'amend',
  'report',
  'export',
  'import',
  'share',
  'print',
  'email',
  'select',
  'mask',
] as const;

export const permShape = z.object({
  role: z.string().min(1),
  permlevel: z.number().int().min(0).max(9).optional(),
  if_owner: z.boolean().optional().describe('Only records the user created.'),
  ...Object.fromEntries(PERM_KEYS.map((k) => [k, z.boolean().optional()])),
}) as z.ZodObject<
  {
    role: z.ZodString;
    permlevel: z.ZodOptional<z.ZodNumber>;
    if_owner: z.ZodOptional<z.ZodBoolean>;
  } & {
    [K in (typeof PERM_KEYS)[number]]: z.ZodOptional<z.ZodBoolean>;
  }
>;
export type PermInput = z.infer<typeof permShape>;

export const permRow = (p: PermInput) =>
  clean({
    role: p.role,
    permlevel: p.permlevel ?? 0,
    if_owner: check(p.if_owner),
    // Unset flags are explicitly off, so a rule never inherits rights by accident.
    ...Object.fromEntries(PERM_KEYS.map((k) => [k, p[k] ? 1 : 0])),
  });

export const doctypeShape = {
  name: z
    .string()
    .regex(/^[A-Za-z][A-Za-z0-9 _-]*$/, 'start with a letter; letters, numbers, spaces, _ and -')
    .max(61)
    .describe('e.g. "Gate Pass".'),
  module: z.string().min(1).describe('Existing Module Def, e.g. "Stock".'),
  fields: z
    .array(
      z.object({
        fieldname: z.string().regex(/^[a-z][a-z0-9_]*$/, 'snake_case'),
        label: z.string().optional(),
        fieldtype: z.enum(FIELD_TYPES),
        options: z.string().optional().describe('Link/Table: doctype. Select: one per line.'),
        reqd: z.boolean().optional(),
        in_list_view: z.boolean().optional(),
        in_standard_filter: z.boolean().optional(),
        read_only: z.boolean().optional(),
        hidden: z.boolean().optional(),
        unique: z.boolean().optional(),
        default: z.string().optional(),
        depends_on: z.string().optional(),
        mandatory_depends_on: z.string().optional(),
        fetch_from: z.string().optional(),
        description: z.string().optional(),
      }),
    )
    .min(1),
  istable: z.boolean().optional().describe('Child table (used inside another doctype).'),
  issingle: z.boolean().optional().describe('Settings-style single record.'),
  is_submittable: z.boolean().optional(),
  is_tree: z.boolean().optional(),
  autoname: z
    .string()
    .optional()
    .describe('e.g. "GP-.YYYY.-.#####", "field:title", "hash", "autoincrement".'),
  title_field: z.string().optional(),
  search_fields: z.string().optional(),
  track_changes: z.boolean().optional(),
  allow_rename: z.boolean().optional(),
  quick_entry: z.boolean().optional(),
  permissions: z.array(permShape).optional().describe('Default: System Manager full access.'),
};
export type DoctypeInput = z.infer<z.ZodObject<typeof doctypeShape>>;

const LINKY = new Set(['Link', 'Table', 'Table MultiSelect']);

export function buildDoctype(i: DoctypeInput): Plan {
  const names = new Set<string>();
  for (const f of i.fields) {
    if (names.has(f.fieldname)) throw new ToolError(`Duplicate fieldname ${f.fieldname}.`);
    names.add(f.fieldname);
    if ((LINKY.has(f.fieldtype) || f.fieldtype === 'Select') && !f.options)
      throw new ToolError(`${f.fieldname} (${f.fieldtype}) needs options.`);
  }
  for (const k of ['title_field'] as const)
    if (i[k] && !names.has(i[k]!)) throw new ToolError(`${k} "${i[k]}" is not one of the fields.`);
  if (i.istable && i.permissions?.length)
    throw new ToolError('Child tables have no permissions of their own.');

  const perms = i.istable
    ? []
    : (i.permissions?.length
        ? i.permissions
        : [
            {
              role: 'System Manager',
              read: true,
              write: true,
              create: true,
              delete: true,
              report: true,
              export: true,
              print: true,
              email: true,
              share: true,
              ...(i.is_submittable && { submit: true, cancel: true, amend: true }),
            },
          ]
      ).map((p) => permRow(p as PermInput));

  const doc = clean({
    name: i.name,
    module: i.module,
    custom: 1,
    istable: check(i.istable),
    issingle: check(i.issingle),
    is_submittable: check(i.is_submittable),
    is_tree: check(i.is_tree),
    autoname: i.autoname,
    title_field: i.title_field,
    search_fields: i.search_fields,
    track_changes: check(i.track_changes),
    allow_rename: check(i.allow_rename),
    quick_entry: check(i.quick_entry),
    fields: i.fields.map((f) =>
      clean({
        ...f,
        label: f.label ?? f.fieldname.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        reqd: check(f.reqd),
        in_list_view: check(f.in_list_view),
        in_standard_filter: check(f.in_standard_filter),
        read_only: check(f.read_only),
        hidden: check(f.hidden),
        unique: check(f.unique),
      }),
    ),
    permissions: perms,
  });
  const kind = i.istable ? 'child table' : i.issingle ? 'single' : 'doctype';
  return {
    tool: 'erp_create_doctype',
    summary: `Custom ${kind} "${i.name}" in ${i.module} with ${i.fields.length} fields`,
    changes: [{ op: 'insert', doctype: 'DocType', doc }],
  };
}
