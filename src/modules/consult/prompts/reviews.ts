import { z } from 'zod';

import type { Register } from '@/server/module.ts';

const msg = (text: string) => ({
  messages: [{ role: 'user' as const, content: { type: 'text' as const, text } }],
});

/** Client letter → classified points, risks, questions, draft reply. */
export const requirementReview: Register = (server) => {
  server.registerPrompt(
    'erpnext_requirement_review',
    {
      title: 'Review a client requirement',
      description:
        'Turn a client letter or requirement list into classified points, risks, questions and a draft reply.',
      argsSchema: {
        requirement: z.string().min(10).describe('The client letter or requirement text.'),
      },
    },
    ({ requirement }) =>
      msg(`Follow erpnext://guide/consulting. Start with erp_get_decisions and erp_site_overview.

Client requirement:
"""
${requirement}
"""

Produce:
1. **Points.** Split into numbered points. For each: the business need in one line, what the site has today, and the approach classified (a) standard / (b) configuration / (c) script. Use search_erpnext_docs and erp_get_doctype_meta on the relevant Settings doctype before proposing (b) or (c).
2. **Risks.** Only real ones, one line each, tied to a point.
3. **Open questions.** The few that change the design, each with why it matters and your suggested default.
4. **Draft reply** to the client: plain business language, section by section, no tool names.

Do not preview or apply anything. Then discuss the open questions with the user one topic at a time.`),
  );
};
