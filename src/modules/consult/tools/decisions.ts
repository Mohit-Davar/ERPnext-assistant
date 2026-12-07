import { z } from 'zod';

import { S } from '@/db/pool.ts';
import { requireDb, requireFrappe } from '@/server/context.ts';
import { defineTool, READ_ONLY_HINTS } from '@/server/define-tool.ts';

export const noteDecision = defineTool({
  name: 'erp_note_decision',
  title: 'Record a client decision',
  description:
    "Record a design decision the user agreed for this ERPNext site. No preview: writes only to this server's log, not to ERPNext. Replaces an earlier decision on the same topic.",
  schema: {
    topic: z.string().min(2).describe('Short stable key, e.g. "GRN heat number", "PO approval".'),
    decision: z.string().min(3).describe('What was agreed.'),
    reason: z.string().optional().describe("Why, in the client's words if possible."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ topic, decision, reason }, ctx) => {
    const db = requireDb(ctx);
    const site = requireFrappe(ctx).site;
    // One statement: the old row is only marked replaced if the new one is saved.
    const { rows } = await db.query<{ replaced: number }>(
      `WITH old AS (
         UPDATE ${S}.decisions SET superseded = true
         WHERE site = $1 AND lower(topic) = lower($2) AND NOT superseded
         RETURNING 1
       ), ins AS (
         INSERT INTO ${S}.decisions (site, topic, decision, reason) VALUES ($1, $2, $3, $4)
       )
       SELECT count(*)::int AS replaced FROM old`,
      [site, topic, decision, reason ?? null],
    );
    return `Recorded "${topic}".${rows[0]?.replaced ? ' Replaced the earlier decision on this topic.' : ''}`;
  },
});

export const getDecisions = defineTool({
  name: 'erp_get_decisions',
  title: 'Client decisions',
  description:
    'Decisions already agreed for this ERPNext site. Read at session start; do not re-ask these.',
  schema: {
    query: z.string().optional().describe('Filter by words in topic or decision.'),
    history: z.boolean().optional().describe('Include replaced decisions.'),
  },
  annotations: READ_ONLY_HINTS,
  handler: async ({ query, history }, ctx) => {
    const { rows } = await requireDb(ctx).query<{
      topic: string;
      decision: string;
      reason: string | null;
      superseded: boolean;
      created_at: Date;
    }>(
      `SELECT topic, decision, reason, superseded, created_at FROM ${S}.decisions
       WHERE site = $1 AND ($2::boolean OR NOT superseded)
         AND ($3::text IS NULL OR topic ILIKE '%' || $3 || '%' OR decision ILIKE '%' || $3 || '%')
       ORDER BY topic, created_at DESC`,
      [requireFrappe(ctx).site, Boolean(history), query ?? null],
    );
    if (!rows.length) return 'No decisions recorded for this site yet.';
    return rows
      .map(
        (r) =>
          `- ${r.superseded ? '(replaced) ' : ''}**${r.topic}** (${r.created_at.toISOString().slice(0, 10)}): ${r.decision}${r.reason ? ` (reason: ${r.reason})` : ''}`,
      )
      .join('\n');
  },
});
