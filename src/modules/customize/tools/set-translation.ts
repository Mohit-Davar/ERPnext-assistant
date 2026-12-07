import { buildTranslation, translationShape } from '@/modules/customize/builders/simple.ts';
import { findName, PREVIEW } from '@/modules/customize/lookup.ts';
import { requireChanges, requireFrappe } from '@/server/context.ts';
import { defineTool } from '@/server/define-tool.ts';

export default defineTool({
  name: 'erp_set_translation',
  title: 'Rename a UI term (preview)',
  description:
    'Preview a Translation that renames a UI term everywhere (e.g. "Purchase Receipt" → "GRN", "Material Request" → "Indent").',
  schema: translationShape,
  annotations: PREVIEW,
  write: true,
  handler: async (a, ctx) => {
    const f = requireFrappe(ctx);
    const existing = await findName(f, 'Translation', {
      source_text: a.source_text,
      language: a.language ?? 'en',
      context: a.context ?? '',
    });
    return requireChanges(ctx).propose(buildTranslation(a, existing));
  },
});
