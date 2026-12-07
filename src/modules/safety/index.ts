import applyChanges from '@/modules/safety/tools/apply-changes.ts';
import exportChanges from '@/modules/safety/tools/export-changes.ts';
import undoLast from '@/modules/safety/tools/undo-last.ts';
import type { Module } from '@/server/module.ts';

export const safetyModule: Module = {
  name: 'safety',
  enabled: (config) => Boolean(config.erpUrl && config.databaseUrl),
  instructions: `Rules for ERPNext changes:
- Never guess doctype, field, role or record names: erp_get_doctype_meta and erp_search_link first. If a tool says a name is not found, look it up; do not retry variants.
- Open business choices (approvers, roles, limits) are the user's: discuss them (see erpnext://guide/consulting).
- Prefer standard settings over custom fields, and custom fields over scripts.
- Write tools only return a PREVIEW with a plan_id. Summarise it in plain words; call erp_apply_changes only after an explicit yes.
- For multi-step setups use the erpnext_configure prompt flow: plan → preview → apply → verify.
- erp_undo_last reverses the last applied plan; erp_export_changes gives the handover summary + fixtures.`,
  tools: [applyChanges, undoLast, exportChanges],
};
