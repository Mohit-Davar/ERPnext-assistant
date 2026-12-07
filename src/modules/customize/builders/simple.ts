/**
 * Small one-record builders. Field names checked against frappe v16.11.0 doctype JSON:
 * Client Script, Role, Role Profile, User Permission, Print Format, Letter Head, Number Card,
 * Dashboard Chart, Assignment Rule, Web Form, Webhook, Translation.
 */
import { z } from 'zod';

import { check, clean } from '@/modules/customize/builders/util.ts';
import type { Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

const one = (
  tool: string,
  summary: string,
  doctype: string,
  doc: Record<string, unknown>,
): Plan => ({
  tool,
  summary,
  changes: [{ op: 'insert', doctype, doc: clean(doc) }],
});

// Client Script
export const clientScriptShape = {
  name: z.string().min(1),
  dt: z.string().min(1).describe('DocType the script runs on.'),
  view: z.enum(['Form', 'List']).optional().describe('Default Form.'),
  script: z
    .string()
    .min(1)
    .describe('JS, e.g. frappe.ui.form.on("Material Request", { refresh(frm) {...} })'),
  enabled: z.boolean().optional().describe('Default true.'),
};
export const buildClientScript = (i: z.infer<z.ZodObject<typeof clientScriptShape>>) =>
  one(
    'erp_add_client_script',
    `Client Script "${i.name}" on ${i.dt} (${i.view ?? 'Form'})`,
    'Client Script',
    {
      name: i.name,
      dt: i.dt,
      view: i.view ?? 'Form',
      script: i.script,
      enabled: i.enabled === false ? 0 : 1,
    },
  );

// Role
export const roleShape = {
  role_name: z.string().min(1),
  desk_access: z.boolean().optional().describe('Default true. False = portal-only user.'),
  two_factor_auth: z.boolean().optional(),
};
export const buildRole = (i: z.infer<z.ZodObject<typeof roleShape>>) =>
  one('erp_create_role', `Role "${i.role_name}"`, 'Role', {
    name: i.role_name,
    role_name: i.role_name,
    desk_access: i.desk_access === false ? 0 : 1,
    two_factor_auth: check(i.two_factor_auth),
  });

// Role Profile
export const roleProfileShape = {
  role_profile: z.string().min(1).describe('e.g. "Store Keeper".'),
  roles: z.array(z.string()).min(1),
};
export const buildRoleProfile = (i: z.infer<z.ZodObject<typeof roleProfileShape>>) =>
  one(
    'erp_create_role_profile',
    `Role Profile "${i.role_profile}": ${i.roles.join(', ')}`,
    'Role Profile',
    {
      name: i.role_profile,
      role_profile: i.role_profile,
      roles: i.roles.map((role) => ({ role })),
    },
  );

// User Permission
export const userPermissionShape = {
  user: z.string().min(1).describe('User id (email).'),
  allow: z.string().min(1).describe('DocType restricted to, e.g. Project, Warehouse, Company.'),
  for_value: z.string().min(1).describe('The record the user is limited to.'),
  applicable_for: z.string().optional().describe('Only for this doctype (default: all doctypes).'),
  is_default: z.boolean().optional(),
  hide_descendants: z.boolean().optional(),
};
export const buildUserPermission = (i: z.infer<z.ZodObject<typeof userPermissionShape>>) =>
  one(
    'erp_add_user_permission',
    `${i.user} limited to ${i.allow} "${i.for_value}"${i.applicable_for ? ` on ${i.applicable_for}` : ''}`,
    'User Permission',
    {
      user: i.user,
      allow: i.allow,
      for_value: i.for_value,
      apply_to_all_doctypes: i.applicable_for ? 0 : 1,
      applicable_for: i.applicable_for,
      is_default: check(i.is_default),
      hide_descendants: check(i.hide_descendants),
    },
  );

// Print Format
export const printFormatShape = {
  name: z.string().min(1),
  doc_type: z.string().min(1),
  html: z
    .string()
    .min(1)
    .describe('Jinja HTML; `doc` is the record, e.g. {{ doc.name }}, {% for row in doc.items %}.'),
  css: z.string().optional(),
  margin_top: z.number().optional(),
  margin_bottom: z.number().optional(),
  margin_left: z.number().optional(),
  margin_right: z.number().optional(),
  font_size: z.number().int().optional(),
  page_number: z
    .enum([
      'Hide',
      'Top Left',
      'Top Center',
      'Top Right',
      'Bottom Left',
      'Bottom Center',
      'Bottom Right',
    ])
    .optional(),
  set_default: z.boolean().optional().describe('Make it the default print format of doc_type.'),
};
export function buildPrintFormat(i: z.infer<z.ZodObject<typeof printFormatShape>>): Plan {
  const plan = one(
    'erp_create_print_format',
    `Print Format "${i.name}" for ${i.doc_type}${i.set_default ? ' (default)' : ''}`,
    'Print Format',
    {
      name: i.name,
      doc_type: i.doc_type,
      standard: 'No',
      custom_format: 1,
      print_format_type: 'Jinja',
      print_format_for: 'DocType',
      html: i.html,
      css: i.css,
      margin_top: i.margin_top,
      margin_bottom: i.margin_bottom,
      margin_left: i.margin_left,
      margin_right: i.margin_right,
      font_size: i.font_size,
      page_number: i.page_number,
    },
  );
  if (i.set_default)
    plan.changes.push({
      op: 'insert',
      doctype: 'Property Setter',
      doc: {
        name: `${i.doc_type}-main-default_print_format`,
        doctype_or_field: 'DocType',
        doc_type: i.doc_type,
        property: 'default_print_format',
        property_type: 'Data',
        value: i.name,
      },
    });
  return plan;
}

// Letter Head
export const letterHeadShape = {
  letter_head_name: z.string().min(1),
  content: z.string().min(1).describe('Header HTML.'),
  footer: z.string().optional().describe('Footer HTML.'),
  is_default: z.boolean().optional(),
};
export const buildLetterHead = (i: z.infer<z.ZodObject<typeof letterHeadShape>>) =>
  one('erp_create_letter_head', `Letter Head "${i.letter_head_name}"`, 'Letter Head', {
    name: i.letter_head_name,
    letter_head_name: i.letter_head_name,
    source: 'HTML',
    content: i.content,
    footer_source: 'HTML',
    footer: i.footer,
    is_default: check(i.is_default),
  });

// Number Card (autoname: name = label)
export const numberCardShape = {
  label: z.string().min(1),
  document_type: z.string().min(1),
  function: z
    .enum(['Count', 'Sum', 'Average', 'Minimum', 'Maximum'])
    .optional()
    .describe('Default Count.'),
  aggregate_function_based_on: z
    .string()
    .optional()
    .describe('Numeric field for Sum/Average/Min/Max.'),
  filters: z
    .array(z.tuple([z.string(), z.string(), z.unknown()]))
    .optional()
    .describe('[field, op, value]'),
  color: z.string().optional(),
  stats_time_interval: z.enum(['Daily', 'Weekly', 'Monthly', 'Yearly']).optional(),
};
export function buildNumberCard(i: z.infer<z.ZodObject<typeof numberCardShape>>): Plan {
  const fn = i.function ?? 'Count';
  if (fn !== 'Count' && !i.aggregate_function_based_on)
    throw new ToolError(`${fn} needs aggregate_function_based_on.`);
  return one(
    'erp_create_number_card',
    `Number Card "${i.label}" (${fn} of ${i.document_type})`,
    'Number Card',
    {
      name: i.label,
      label: i.label,
      type: 'Document Type',
      document_type: i.document_type,
      function: fn,
      aggregate_function_based_on: i.aggregate_function_based_on,
      filters_json: JSON.stringify(
        (i.filters ?? []).map(([f, op, v]) => [i.document_type, f, op, v]),
      ),
      is_public: 1,
      color: i.color,
      stats_time_interval: i.stats_time_interval,
    },
  );
}

// Dashboard Chart (autoname: field:chart_name)
export const dashboardChartShape = {
  chart_name: z.string().min(1),
  document_type: z.string().min(1),
  chart_type: z.enum(['Count', 'Sum', 'Average', 'Group By']),
  based_on: z.string().optional().describe('Count/Sum/Average: date field for the time axis.'),
  value_based_on: z.string().optional().describe('Sum/Average: numeric field.'),
  group_by_based_on: z.string().optional().describe('Group By: field to group on.'),
  group_by_type: z.enum(['Count', 'Sum', 'Average']).optional(),
  aggregate_function_based_on: z
    .string()
    .optional()
    .describe('Group By Sum/Average: numeric field.'),
  timespan: z.enum(['Last Year', 'Last Quarter', 'Last Month', 'Last Week']).optional(),
  time_interval: z.enum(['Yearly', 'Quarterly', 'Monthly', 'Weekly', 'Daily']).optional(),
  type: z.enum(['Line', 'Bar', 'Percentage', 'Pie', 'Donut', 'Heatmap']).optional(),
  filters: z.array(z.tuple([z.string(), z.string(), z.unknown()])).optional(),
  color: z.string().optional(),
};
export function buildDashboardChart(i: z.infer<z.ZodObject<typeof dashboardChartShape>>): Plan {
  if (i.chart_type === 'Group By' && !i.group_by_based_on)
    throw new ToolError('Group By needs group_by_based_on.');
  if (i.chart_type !== 'Group By' && !i.based_on)
    throw new ToolError(`${i.chart_type} needs based_on (date field).`);
  if ((i.chart_type === 'Sum' || i.chart_type === 'Average') && !i.value_based_on)
    throw new ToolError(`${i.chart_type} needs value_based_on.`);
  const timeseries = i.chart_type !== 'Group By';
  return one(
    'erp_create_dashboard_chart',
    `Dashboard Chart "${i.chart_name}" (${i.chart_type} of ${i.document_type})`,
    'Dashboard Chart',
    {
      name: i.chart_name,
      chart_name: i.chart_name,
      chart_type: i.chart_type,
      document_type: i.document_type,
      based_on: i.based_on,
      value_based_on: i.value_based_on,
      group_by_based_on: i.group_by_based_on,
      group_by_type: i.group_by_type,
      aggregate_function_based_on: i.aggregate_function_based_on,
      timeseries: timeseries ? 1 : 0,
      timespan: timeseries ? (i.timespan ?? 'Last Year') : undefined,
      time_interval: timeseries ? (i.time_interval ?? 'Monthly') : undefined,
      type: i.type ?? (timeseries ? 'Line' : 'Donut'),
      filters_json: JSON.stringify(
        (i.filters ?? []).map(([f, op, v]) => [i.document_type, f, op, v]),
      ),
      is_public: 1,
      color: i.color,
    },
  );
}

// Assignment Rule
const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
export const assignmentRuleShape = {
  name: z.string().min(1),
  document_type: z.string().min(1),
  rule: z.enum(['Round Robin', 'Load Balancing', 'Based on Field']),
  users: z.array(z.string()).min(1).describe('User ids.'),
  assign_condition: z.string().min(1).describe('Python expr, e.g. status == "Pending"'),
  unassign_condition: z.string().optional(),
  close_condition: z.string().optional(),
  field: z.string().optional().describe('Based on Field: user field on the document.'),
  days: z.array(z.enum(DAYS)).optional().describe('Default all days.'),
  priority: z.number().int().optional(),
  description: z.string().optional(),
};
export function buildAssignmentRule(i: z.infer<z.ZodObject<typeof assignmentRuleShape>>): Plan {
  if (i.rule === 'Based on Field' && !i.field) throw new ToolError('Based on Field needs field.');
  return one(
    'erp_create_assignment_rule',
    `Assignment Rule "${i.name}" on ${i.document_type} (${i.rule})`,
    'Assignment Rule',
    {
      name: i.name,
      document_type: i.document_type,
      rule: i.rule,
      field: i.field,
      users: i.users.map((user) => ({ user })),
      assign_condition: i.assign_condition,
      unassign_condition: i.unassign_condition,
      close_condition: i.close_condition,
      assignment_days: (i.days ?? DAYS).map((day) => ({ day })),
      priority: i.priority,
      description: i.description ?? 'Automatic Assignment',
    },
  );
}

// Web Form
export const webFormShape = {
  title: z.string().min(1),
  doc_type: z.string().min(1),
  route: z
    .string()
    .regex(/^[a-z0-9-/]+$/)
    .optional()
    .describe('URL path, e.g. "gate-entry".'),
  fields: z
    .array(
      z.object({
        fieldname: z.string(),
        label: z.string().optional(),
        fieldtype: z.string(),
        reqd: z.boolean().optional(),
        options: z.string().optional(),
      }),
    )
    .min(1)
    .describe('Fields must exist on doc_type.'),
  login_required: z.boolean().optional().describe('Default true.'),
  allow_edit: z.boolean().optional(),
  allow_multiple: z.boolean().optional(),
  published: z.boolean().optional().describe('Default true.'),
  success_message: z.string().optional(),
};
export const buildWebForm = (i: z.infer<z.ZodObject<typeof webFormShape>>) =>
  one('erp_create_web_form', `Web Form "${i.title}" for ${i.doc_type}`, 'Web Form', {
    title: i.title,
    doc_type: i.doc_type,
    route: i.route,
    login_required: i.login_required === false ? 0 : 1,
    allow_edit: check(i.allow_edit),
    allow_multiple: check(i.allow_multiple),
    published: i.published === false ? 0 : 1,
    success_message: i.success_message,
    web_form_fields: i.fields.map((f) => clean({ ...f, reqd: check(f.reqd) })),
  });

// Webhook
export const webhookShape = {
  name: z.string().min(1),
  webhook_doctype: z.string().min(1),
  webhook_docevent: z.enum([
    'after_insert',
    'on_update',
    'on_submit',
    'on_cancel',
    'on_trash',
    'on_update_after_submit',
    'on_change',
    'workflow_transition',
  ]),
  request_url: z.string().url(),
  request_method: z.enum(['POST', 'PUT', 'DELETE']).optional(),
  condition: z.string().optional(),
  webhook_json: z.string().optional().describe('Jinja JSON body; default sends selected fields.'),
  fields: z
    .array(z.string())
    .optional()
    .describe('Form body: fieldnames to send (key = fieldname).'),
  headers: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean().optional(),
};
export const buildWebhook = (i: z.infer<z.ZodObject<typeof webhookShape>>) =>
  one(
    'erp_create_webhook',
    `Webhook "${i.name}": ${i.webhook_doctype} ${i.webhook_docevent} → ${new URL(i.request_url).host}`,
    'Webhook',
    {
      name: i.name,
      webhook_doctype: i.webhook_doctype,
      webhook_docevent: i.webhook_docevent,
      request_url: i.request_url,
      request_method: i.request_method ?? 'POST',
      condition: i.condition,
      request_structure: i.webhook_json ? 'JSON' : 'Form URL-Encoded',
      webhook_json: i.webhook_json,
      webhook_data: i.webhook_json
        ? undefined
        : (i.fields ?? ['name']).map((f) => ({ fieldname: f, key: f })),
      webhook_headers:
        i.headers && Object.entries(i.headers).map(([key, value]) => ({ key, value })),
      enabled: i.enabled === false ? 0 : 1,
    },
  );

// Translation (autoname hash; tool finds an existing row by filters)
export const translationShape = {
  source_text: z.string().min(1).describe('Exact UI text, e.g. "Purchase Receipt".'),
  translated_text: z.string().min(1).describe('e.g. "GRN".'),
  language: z.string().optional().describe('Default "en" (rename terms in English UI).'),
  context: z.string().optional(),
};
export const buildTranslation = (
  i: z.infer<z.ZodObject<typeof translationShape>>,
  existing?: string,
) =>
  one(
    'erp_set_translation',
    `Show "${i.source_text}" as "${i.translated_text}" (${i.language ?? 'en'})`,
    'Translation',
    {
      name: existing,
      language: i.language ?? 'en',
      source_text: i.source_text,
      translated_text: i.translated_text,
      context: i.context,
    },
  );
