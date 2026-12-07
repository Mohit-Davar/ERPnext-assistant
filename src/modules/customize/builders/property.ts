import { z } from 'zod';

import type { Plan } from '@/shared/change.ts';

export const propertyShape = {
  doctype: z.string().min(1),
  fieldname: z
    .string()
    .optional()
    .describe('Omit for a doctype-level property (e.g. title_field, sort_field, autoname).'),
  property: z
    .string()
    .min(1)
    .describe('e.g. reqd, hidden, read_only, label, default, options, depends_on, in_list_view.'),
  value: z.union([z.string(), z.number(), z.boolean()]),
};
export type PropertyInput = z.infer<z.ZodObject<typeof propertyShape>>;

const CHECK = new Set([
  'reqd',
  'hidden',
  'read_only',
  'bold',
  'in_list_view',
  'in_standard_filter',
  'allow_on_submit',
  'search_index',
  'unique',
  'no_copy',
  'print_hide',
  'report_hide',
  'collapsible',
  'ignore_user_permissions',
  'allow_in_quick_entry',
  'translatable',
  'track_changes',
  'allow_rename',
  'quick_entry',
]);
const TEXT = new Set([
  'options',
  'default',
  'depends_on',
  'mandatory_depends_on',
  'read_only_depends_on',
  'description',
  'fetch_from',
  'search_fields',
  'autoname',
]);

export function propertyType(property: string): string {
  if (CHECK.has(property)) return 'Check';
  if (TEXT.has(property)) return 'Text';
  if (property === 'precision') return 'Select';
  if (property === 'columns' || property === 'permlevel') return 'Int';
  return 'Data';
}

export function buildProperty(i: PropertyInput): Plan {
  const value = typeof i.value === 'boolean' ? (i.value ? '1' : '0') : String(i.value);
  const target = i.fieldname ? `${i.doctype}.${i.fieldname}` : i.doctype;
  return {
    tool: 'erp_set_property',
    summary: `Set ${i.property} = ${value} on ${target}`,
    changes: [
      {
        op: 'insert',
        doctype: 'Property Setter',
        doc: {
          name: `${i.doctype}-${i.fieldname ?? 'main'}-${i.property}`,
          doctype_or_field: i.fieldname ? 'DocField' : 'DocType',
          doc_type: i.doctype,
          ...(i.fieldname && { field_name: i.fieldname }),
          property: i.property,
          property_type: propertyType(i.property),
          value,
        },
      },
    ],
  };
}
