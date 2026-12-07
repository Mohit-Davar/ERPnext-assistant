import { z } from 'zod';

import type { Register } from '@/server/module.ts';

/** Guided multi-step setup: the protocol that keeps complex requests grounded. */
export const configure: Register = (server) => {
  server.registerPrompt(
    'erpnext_configure',
    {
      title: 'Configure ERPNext',
      description:
        'Plan and apply a configuration request step by step, grounded in the live site.',
      argsSchema: {
        request: z
          .string()
          .min(3)
          .describe('Business requirement, e.g. "PR approval: HOD then Purchase Head".'),
      },
    },
    ({ request }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: `Follow erpnext://guide/consulting. Check erp_get_decisions first.

Requirement: ${request}

Work in this order and do not skip steps:
1. Understand: restate the requirement. If a business choice is open (approval levels, roles, amounts, which warehouse), ASK; never assume.
2. Ground: check standard ERPNext first (docs search, erp_update_settings candidates). Prefer a setting over a script. Call erp_get_doctype_meta for every doctype you will touch; use erp_search_link to resolve names of roles, users, items.
3. Plan: list the changes as a short numbered list (tool + target), classified (a) standard setting, (b) configuration, (c) script. Wait for the user to agree.
4. Preview: call the tools one by one. Show each preview in plain words, not raw JSON.
5. Apply: only after an explicit yes, call erp_apply_changes per plan. If one fails, stop, report, offer erp_undo_last.
6. Verify: re-read what changed (erp_get_doctype_meta / erp_get_doc) and summarise. Offer erp_export_changes at the end.`,
          },
        },
      ],
    }),
  );
};
