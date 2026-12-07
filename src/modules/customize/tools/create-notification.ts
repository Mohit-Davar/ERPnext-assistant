import { buildNotification, notificationShape } from '@/modules/customize/builders/notification.ts';
import { getMeta, requireField } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_notification',
  title: 'Create notification (preview)',
  description:
    'Preview a Notification (email/system/SMS) on a document event, date or value change.',
  schema: notificationShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const plan = buildNotification(args);
    const [meta] = await getMeta(requireFrappe(ctx), args.document_type);
    for (const f of [args.value_changed, args.date_changed, args.datetime_changed])
      if (f) requireField(meta!, f);
    return requireChanges(ctx).propose(plan);
  },
});
