import { buildLetterHead, letterHeadShape } from '@/modules/customize/builders/simple.ts';
import { PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_create_letter_head',
  title: 'Create letter head (preview)',
  description: 'Preview an HTML Letter Head (header/footer used by print formats).',
  schema: letterHeadShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => requireChanges(ctx).propose(buildLetterHead(a)),
});
