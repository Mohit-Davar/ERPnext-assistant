import { configure } from '@/modules/customize/prompts/configure.ts';
import addClientScript from '@/modules/customize/tools/add-client-script.ts';
import addCustomField from '@/modules/customize/tools/add-custom-field.ts';
import addServerScript from '@/modules/customize/tools/add-server-script.ts';
import addUserPermission from '@/modules/customize/tools/add-user-permission.ts';
import createAssignmentRule from '@/modules/customize/tools/create-assignment-rule.ts';
import createDashboardChart from '@/modules/customize/tools/create-dashboard-chart.ts';
import createDoctype from '@/modules/customize/tools/create-doctype.ts';
import createLetterHead from '@/modules/customize/tools/create-letter-head.ts';
import createNotification from '@/modules/customize/tools/create-notification.ts';
import createNumberCard from '@/modules/customize/tools/create-number-card.ts';
import createPrintFormat from '@/modules/customize/tools/create-print-format.ts';
import createReport from '@/modules/customize/tools/create-report.ts';
import createRoleProfile from '@/modules/customize/tools/create-role-profile.ts';
import createRole from '@/modules/customize/tools/create-role.ts';
import createWebForm from '@/modules/customize/tools/create-web-form.ts';
import createWebhook from '@/modules/customize/tools/create-webhook.ts';
import createWorkflow from '@/modules/customize/tools/create-workflow.ts';
import createWorkspace from '@/modules/customize/tools/create-workspace.ts';
import setProperty from '@/modules/customize/tools/set-property.ts';
import setRolePermission from '@/modules/customize/tools/set-role-permission.ts';
import setTranslation from '@/modules/customize/tools/set-translation.ts';
import updateSettings from '@/modules/customize/tools/update-settings.ts';
import type { Module } from '@/server/module.ts';

export const customizeModule: Module = {
  name: 'customize',
  enabled: (config) => Boolean(config.erpUrl),
  instructions: `Customise ERPNext without code: fields (erp_add_custom_field, erp_set_property), new doctypes (erp_create_doctype), logic (erp_add_server_script, erp_add_client_script, erp_create_assignment_rule), approvals (erp_create_workflow), access (erp_create_role, erp_create_role_profile, erp_set_role_permission, erp_add_user_permission), alerts (erp_create_notification), output (erp_create_print_format, erp_create_letter_head, erp_create_web_form), reports and dashboards (erp_create_report, erp_create_number_card, erp_create_dashboard_chart, erp_create_workspace), settings (erp_update_settings), labels (erp_set_translation), integrations (erp_create_webhook). Check names with erp_get_doctype_meta first. Every tool returns a preview plan; apply only after the user confirms.`,
  prompts: [configure],
  groups: {
    fields: [
      'erp_add_custom_field',
      'erp_set_property',
      'erp_create_doctype',
      'erp_update_settings',
      'erp_set_translation',
    ],
    logic: [
      'erp_create_workflow',
      'erp_add_server_script',
      'erp_add_client_script',
      'erp_create_notification',
      'erp_create_assignment_rule',
    ],
    access: [
      'erp_create_role',
      'erp_create_role_profile',
      'erp_set_role_permission',
      'erp_add_user_permission',
    ],
    output: [
      'erp_create_print_format',
      'erp_create_letter_head',
      'erp_create_web_form',
      'erp_create_webhook',
    ],
    dashboards: [
      'erp_create_report',
      'erp_create_number_card',
      'erp_create_dashboard_chart',
      'erp_create_workspace',
    ],
  },
  tools: [
    addCustomField,
    setProperty,
    createDoctype,
    createWorkflow,
    addServerScript,
    addClientScript,
    createNotification,
    createRole,
    createRoleProfile,
    setRolePermission,
    addUserPermission,
    createPrintFormat,
    createLetterHead,
    createReport,
    createNumberCard,
    createDashboardChart,
    createWorkspace,
    createAssignmentRule,
    createWebForm,
    createWebhook,
    setTranslation,
    updateSettings,
  ],
};
