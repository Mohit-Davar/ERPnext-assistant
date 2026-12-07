import { buildWebhook, webhookShape } from '@/modules/customize/builders/simple.ts';
import { fields, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_webhook',
  title: 'Create webhook (preview)',
  description:
    'Preview a Webhook that POSTs document data to an external URL on an event. Data leaves the site: confirm the URL with the user.',
  schema: webhookShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    await fields(requireFrappe(ctx), a.webhook_doctype, a.fields ?? []);
    return requireChanges(ctx).propose(buildWebhook(a));
  },
});
