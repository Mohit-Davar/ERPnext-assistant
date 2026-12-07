import { buildClientScript, clientScriptShape } from '@/modules/customize/builders/simple.ts';
import { PREVIEW } from '@/modules/customize/lookup.ts';
import { getMeta } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_add_client_script',
  title: 'Add client script (preview)',
  description:
    'Preview a Client Script (form/list JS: auto-fill, show/hide, buttons, validation popups).',
  schema: clientScriptShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    await getMeta(requireFrappe(ctx), a.dt);
    return requireChanges(ctx).propose(buildClientScript(a));
  },
});
