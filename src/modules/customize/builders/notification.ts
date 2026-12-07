import { z } from 'zod';

import { clean } from '@/modules/customize/builders/util.ts';
import type { Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

export const notificationShape = {
  name: z.string().min(1),
  document_type: z.string().min(1),
  event: z.enum([
    'New',
    'Save',
    'Submit',
    'Cancel',
    'Days After',
    'Days Before',
    'Minutes After',
    'Minutes Before',
    'Value Change',
    'Method',
    'Custom',
  ]),
  channel: z
    .enum(['Email', 'System Notification', 'SMS', 'Slack'])
    .optional()
    .describe('Default Email.'),
  subject: z.string().min(1).describe('Jinja allowed, e.g. {{ doc.name }} needs approval'),
  message: z.string().min(1).describe('Jinja/HTML body.'),
  condition: z
    .string()
    .optional()
    .describe('Python expr, e.g. doc.workflow_state == "Pending HOD"'),
  value_changed: z.string().optional().describe('Value Change: fieldname to watch.'),
  date_changed: z.string().optional().describe('Days Before/After: date fieldname.'),
  days_in_advance: z.number().int().optional(),
  datetime_changed: z.string().optional().describe('Minutes Before/After: datetime fieldname.'),
  minutes_offset: z.number().int().min(10).optional().describe('Minutes Before/After: >= 10.'),
  method: z.string().optional().describe('Method event: doc method name.'),
  recipients: z
    .array(
      z.object({
        receiver_by_document_field: z.string().optional().describe('e.g. owner'),
        receiver_by_role: z.string().optional(),
        cc: z.string().optional(),
      }),
    )
    .optional(),
  send_system_notification: z.boolean().optional(),
  enabled: z.boolean().optional().describe('Default true.'),
};
export type NotificationInput = z.infer<z.ZodObject<typeof notificationShape>>;

export function buildNotification(i: NotificationInput): Plan {
  const channel = i.channel ?? 'Email';
  if (i.event === 'Value Change' && !i.value_changed)
    throw new ToolError('Value Change needs value_changed.');
  if (i.event.startsWith('Days') && !i.date_changed)
    throw new ToolError(`${i.event} needs date_changed.`);
  if (i.event.startsWith('Minutes') && (!i.datetime_changed || !i.minutes_offset))
    throw new ToolError(`${i.event} needs datetime_changed and minutes_offset (>= 10).`);
  if (i.event === 'Method' && !i.method) throw new ToolError('Method event needs method.');
  if (channel !== 'Slack' && !i.recipients?.length) throw new ToolError('At least one recipient.');

  const doc = clean({
    name: i.name,
    document_type: i.document_type,
    event: i.event,
    channel,
    subject: i.subject,
    message: i.message,
    condition: i.condition,
    value_changed: i.value_changed,
    date_changed: i.date_changed,
    days_in_advance: i.days_in_advance,
    datetime_changed: i.datetime_changed,
    minutes_offset: i.minutes_offset,
    method: i.method,
    send_system_notification: i.send_system_notification ? 1 : undefined,
    enabled: i.enabled === false ? 0 : 1,
    recipients: i.recipients,
  });
  return {
    tool: 'erp_create_notification',
    summary: `Notification "${i.name}" (${channel}) on ${i.document_type} ${i.event}`,
    changes: [{ op: 'insert', doctype: 'Notification', doc }],
  };
}
