import { z } from 'zod';

import { clean } from '@/modules/customize/builders/util.ts';
import type { Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

export const serverScriptShape = {
  name: z.string().min(1),
  script_type: z.enum([
    'DocType Event',
    'Scheduler Event',
    'Permission Query',
    'API',
    'Workflow Task',
  ]),
  reference_doctype: z.string().optional().describe('DocType Event / Permission Query.'),
  doctype_event: z
    .enum([
      'Before Insert',
      'Before Validate',
      'Before Save',
      'After Insert',
      'After Save',
      'Before Rename',
      'After Rename',
      'Before Submit',
      'After Submit',
      'Before Cancel',
      'After Cancel',
      'Before Discard',
      'After Discard',
      'Before Delete',
      'After Delete',
      'Before Save (Submitted Document)',
      'After Save (Submitted Document)',
      'Before Print',
      'On Payment Authorization',
      'On Payment Paid',
      'On Payment Failed',
      'On Payment Charge Processed',
      'On Payment Mandate Charge Processed',
      'On Payment Mandate Acquisition Processed',
    ])
    .optional(),
  api_method: z.string().optional().describe('API: endpoint name.'),
  event_frequency: z
    .enum([
      'All',
      'Hourly',
      'Daily',
      'Weekly',
      'Monthly',
      'Yearly',
      'Hourly Long',
      'Daily Long',
      'Weekly Long',
      'Monthly Long',
      'Cron',
    ])
    .optional(),
  cron_format: z.string().optional(),
  script: z.string().min(1).describe('Restricted Python (safe_exec).'),
  disabled: z.boolean().optional(),
};
export type ServerScriptInput = z.infer<z.ZodObject<typeof serverScriptShape>>;

const RISKY: [RegExp, string][] = [
  [/frappe\.db\.sql\([^)]*\b(delete|drop|truncate|update|insert|alter)\b/i, 'raw SQL write'],
  [/frappe\.erp_delete_doc|\.delete\(\)/, 'deletes records'],
  [/frappe\.db\.(set_value|delete)/, 'writes the DB directly (skips validation)'],
  [/frappe\.db\.commit/, 'manual commit'],
  [/ignore_permissions\s*=\s*True/, 'bypasses permissions'],
];

export function scriptWarnings(script: string): string[] {
  return RISKY.filter(([re]) => re.test(script)).map(([, why]) => `Script ${why}.`);
}

export function buildServerScript(i: ServerScriptInput): Plan {
  const need = (ok: unknown, what: string) => {
    if (!ok) throw new ToolError(`${i.script_type} needs ${what}.`);
  };
  if (i.script_type === 'DocType Event') {
    need(i.reference_doctype, 'reference_doctype');
    need(i.doctype_event, 'doctype_event');
  }
  if (i.script_type === 'Permission Query') need(i.reference_doctype, 'reference_doctype');
  if (i.script_type === 'API') need(i.api_method, 'api_method');
  if (i.script_type === 'Scheduler Event') {
    need(i.event_frequency, 'event_frequency');
    if (i.event_frequency === 'Cron') need(i.cron_format, 'cron_format');
  }

  const doc = clean({
    name: i.name,
    script_type: i.script_type,
    reference_doctype: i.reference_doctype,
    doctype_event: i.doctype_event,
    api_method: i.api_method,
    event_frequency: i.event_frequency,
    cron_format: i.cron_format,
    script: i.script,
    disabled: i.disabled ? 1 : 0,
  });
  const on = i.reference_doctype ? ` on ${i.reference_doctype} (${i.doctype_event ?? ''})` : '';
  return {
    tool: 'erp_add_server_script',
    summary: `Server Script "${i.name}" [${i.script_type}]${on}`,
    warnings: scriptWarnings(i.script),
    changes: [{ op: 'insert', doctype: 'Server Script', doc }],
  };
}
