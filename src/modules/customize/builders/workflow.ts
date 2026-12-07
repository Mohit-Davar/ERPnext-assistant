import { z } from 'zod';

import type { Change, Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

export const workflowShape = {
  name: z.string().min(1).describe('Workflow name, e.g. "Purchase Request Approval".'),
  document_type: z.string().min(1),
  states: z
    .array(
      z.object({
        state: z.string().min(1),
        doc_status: z.enum(['0', '1', '2']).describe('0 draft, 1 submitted, 2 cancelled.'),
        allow_edit: z.string().min(1).describe('Role that can edit in this state.'),
        update_field: z.string().optional(),
        update_value: z.string().optional(),
      }),
    )
    .min(2),
  transitions: z
    .array(
      z.object({
        state: z.string(),
        action: z.string().min(1).describe('e.g. Approve, Reject, Send for Approval.'),
        next_state: z.string(),
        allowed: z.string().min(1).describe('Role that can take this action.'),
        condition: z.string().optional().describe('Python expr, e.g. doc.grand_total > 50000'),
        allow_self_approval: z.boolean().optional(),
      }),
    )
    .min(1),
  workflow_state_field: z.string().optional().describe('Default workflow_state.'),
  is_active: z
    .boolean()
    .optional()
    .describe('Default true (deactivates other workflows on the doctype).'),
  send_email_alert: z.boolean().optional(),
};
export type WorkflowInput = z.infer<z.ZodObject<typeof workflowShape>>;

export function workflowRoles(i: WorkflowInput): string[] {
  return [
    ...new Set([...i.states.map((s) => s.allow_edit), ...i.transitions.map((t) => t.allowed)]),
  ];
}

export function buildWorkflow(i: WorkflowInput): Plan {
  const names = new Set(i.states.map((s) => s.state));
  if (names.size !== i.states.length) throw new ToolError('Duplicate state names.');
  for (const t of i.transitions)
    for (const s of [t.state, t.next_state])
      if (!names.has(s)) throw new ToolError(`Transition uses undeclared state "${s}".`);

  const actions = [...new Set(i.transitions.map((t) => t.action))];
  const changes: Change[] = [
    ...[...names].map((s): Change => ({
      op: 'insert',
      doctype: 'Workflow State',
      doc: { name: s, workflow_state_name: s },
    })),
    ...actions.map((a): Change => ({
      op: 'insert',
      doctype: 'Workflow Action Master',
      doc: { name: a, workflow_action_name: a },
    })),
    {
      op: 'insert',
      doctype: 'Workflow',
      doc: {
        name: i.name,
        workflow_name: i.name,
        document_type: i.document_type,
        workflow_state_field: i.workflow_state_field ?? 'workflow_state',
        is_active: i.is_active === false ? 0 : 1,
        send_email_alert: i.send_email_alert ? 1 : 0,
        states: i.states.map((s) => ({
          state: s.state,
          doc_status: s.doc_status,
          allow_edit: s.allow_edit,
          ...(s.update_field && { update_field: s.update_field, update_value: s.update_value }),
        })),
        transitions: i.transitions.map((t) => ({
          state: t.state,
          action: t.action,
          next_state: t.next_state,
          allowed: t.allowed,
          allow_self_approval: t.allow_self_approval === false ? 0 : 1,
          ...(t.condition && { condition: t.condition }),
        })),
      },
    },
  ];
  return {
    tool: 'erp_create_workflow',
    summary: `Workflow "${i.name}" on ${i.document_type}: ${[...names].join(' → ')}`,
    changes,
  };
}
