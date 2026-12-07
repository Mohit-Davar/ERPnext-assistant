import {
  buildServerScript,
  serverScriptShape,
} from '@/modules/customize/builders/server-script.ts';
import { getMeta } from '@/modules/frappe/meta.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_add_server_script',
  title: 'Add server script (preview)',
  description:
    'Preview a Server Script (doctype event, API, scheduler, permission query). Flags risky code. Needs ALLOW_SERVER_SCRIPTS and server_script_enabled on the site.',
  schema: serverScriptShape,
  annotations: { readOnlyHint: true, openWorldHint: true },
  write: true,
  handler: async (args, ctx) => {
    const plan = buildServerScript(args);
    if (args.reference_doctype) await getMeta(requireFrappe(ctx), args.reference_doctype);
    return requireChanges(ctx).propose(plan);
  },
});
