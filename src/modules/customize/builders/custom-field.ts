import { z } from 'zod';

import { check, clean } from '@/modules/customize/builders/util.ts';
import type { Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

/** Custom Field.fieldtype options in frappe v16.11.0 custom_field.json. */
export const FIELD_TYPES = [
  'Autocomplete',
  'Attach',
  'Attach Image',
  'Barcode',
  'Button',
  'Check',
  'Code',
  'Color',
  'Column Break',
  'Currency',
  'Data',
  'Date',
  'Datetime',
  'Duration',
  'Dynamic Link',
  'Float',
  'Fold',
  'Geolocation',
  'Heading',
  'HTML',
  'HTML Editor',
  'Icon',
  'Image',
  'Int',
  'JSON',
  'Link',
  'Long Text',
  'Markdown Editor',
  'Password',
  'Percent',
  'Phone',
  'Read Only',
  'Rating',
  'Section Break',
  'Select',
  'Signature',
  'Small Text',
  'Tab Break',
  'Table',
  'Table MultiSelect',
  'Text',
  'Text Editor',
  'Time',
] as const;

export const customFieldShape = {
  doctype: z.string().min(1).describe('Target doctype, e.g. "Purchase Receipt Item".'),
  fieldname: z
    .string()
    .regex(/^[a-z][a-z0-9_]*$/, 'snake_case')
    .max(60),
  label: z.string().min(1),
  fieldtype: z.enum(FIELD_TYPES),
  options: z
    .string()
    .optional()
    .describe('Link/Table: target doctype. Select: one option per line.'),
  insert_after: z.string().optional().describe('Existing fieldname to place it after.'),
  reqd: z.boolean().optional(),
  hidden: z.boolean().optional(),
  read_only: z.boolean().optional(),
  in_list_view: z.boolean().optional(),
  allow_on_submit: z.boolean().optional(),
  default: z.string().optional(),
  description: z.string().optional(),
  depends_on: z.string().optional().describe('e.g. eval:doc.item_group=="Raw Material"'),
  mandatory_depends_on: z.string().optional(),
  fetch_from: z.string().optional().describe('e.g. item_code.country_of_origin'),
};
export type CustomFieldInput = z.infer<z.ZodObject<typeof customFieldShape>>;

export function buildCustomField(i: CustomFieldInput): Plan {
  if (['Link', 'Table', 'Table MultiSelect'].includes(i.fieldtype) && !i.options)
    throw new ToolError(`${i.fieldtype} needs options = target doctype.`);
  if (i.fieldtype === 'Select' && !i.options) throw new ToolError('Select needs options.');

  const doc = clean({
    name: `${i.doctype}-${i.fieldname}`,
    dt: i.doctype,
    fieldname: i.fieldname,
    label: i.label,
    fieldtype: i.fieldtype,
    options: i.options,
    insert_after: i.insert_after,
    reqd: check(i.reqd),
    hidden: check(i.hidden),
    read_only: check(i.read_only),
    in_list_view: check(i.in_list_view),
    allow_on_submit: check(i.allow_on_submit),
    default: i.default,
    description: i.description,
    depends_on: i.depends_on,
    mandatory_depends_on: i.mandatory_depends_on,
    fetch_from: i.fetch_from,
  });
  return {
    tool: 'erp_add_custom_field',
    summary: `Custom field ${i.fieldname} (${i.fieldtype}${i.reqd ? ', mandatory' : ''}) on ${i.doctype}`,
    changes: [{ op: 'insert', doctype: 'Custom Field', doc }],
  };
}
