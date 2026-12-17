import type { ErpConfig } from '@/config/index.ts';
import { S, type Pool } from '@/db/pool.ts';
import type { FrappeClient } from '@/modules/frappe/client.ts';
import { clearMetaCache } from '@/modules/frappe/meta.ts';
import { getCounter, setCounter } from '@/modules/frappe/series.ts';
import { guard } from '@/modules/safety/store.ts';
import { describeChange, type Change } from '@/shared/change.ts';
import { errorMessage, ToolError } from '@/shared/errors.ts';

type Doc = Record<string, unknown>;
const PLAN_TTL_MS = 60 * 60 * 1000;

const SYSTEM_FIELDS = new Set([
  'creation',
  'modified',
  'modified_by',
  'owner',
  'docstatus',
  'idx',
  '_user_tags',
  '_comments',
  '_assign',
  '_liked_by',
  '_seen',
]);

/** Doc as a re-insertable payload: system fields dropped, child rows lose their identity. */
export function stripDoc(doc: Doc, child = false): Doc {
  const out: Doc = {};
  for (const [k, v] of Object.entries(doc)) {
    if (SYSTEM_FIELDS.has(k) || (child && (k === 'name' || k === 'parent'))) continue;
    out[k] = Array.isArray(v)
      ? v.map((r) => (r && typeof r === 'object' ? stripDoc(r as Doc, true) : r))
      : v;
  }
  return out;
}

const pick = (doc: Doc, keys: string[]): Doc =>
  Object.fromEntries(keys.map((k) => [k, doc[k] ?? null]));

interface Done {
  /** null = irreversible. */
  inverse: Change | null;
  doctype?: string;
  name?: string;
}

/** Execute one change and return how to reverse it. */
export async function execute(f: FrappeClient, c: Change): Promise<Done> {
  switch (c.op) {
    case 'insert': {
      const name = c.doc.name as string | undefined;
      if (name && (await f.exists(c.doctype, name))) {
        // Idempotent: the record exists, so update the given fields instead.
        const { name: _name, ...values } = c.doc;
        const cur = await f.getDoc<Doc>(c.doctype, name);
        await f.update(c.doctype, name, values);
        const inverse: Change = {
          op: 'update',
          doctype: c.doctype,
          name,
          values: pick(cur, Object.keys(values)),
        };
        return { inverse, doctype: c.doctype, name };
      }
      const created = await f.insert<Doc>(c.doctype, c.doc);
      const n = String(created.name);
      return {
        inverse: { op: 'delete', doctype: c.doctype, name: n },
        doctype: c.doctype,
        name: n,
      };
    }
    case 'update': {
      const cur = await f.getDoc<Doc>(c.doctype, c.name);
      await f.update(c.doctype, c.name, c.values);
      const inverse: Change = {
        op: 'update',
        doctype: c.doctype,
        name: c.name,
        values: pick(cur, Object.keys(c.values)),
      };
      return { inverse, doctype: c.doctype, name: c.name };
    }
    case 'delete': {
      const cur = await f.getDoc<Doc>(c.doctype, c.name);
      await f.remove(c.doctype, c.name);
      const inverse: Change = { op: 'insert', doctype: c.doctype, doc: stripDoc(cur) };
      return { inverse, doctype: c.doctype, name: c.name };
    }
    case 'submit': {
      const doc = await f.getDoc<Doc>(c.doctype, c.name);
      await f.call('frappe.client.submit', { doc });
      const inverse: Change = { op: 'cancel', doctype: c.doctype, name: c.name };
      return { inverse, doctype: c.doctype, name: c.name };
    }
    case 'cancel':
      await f.call('frappe.client.cancel', { doctype: c.doctype, name: c.name });
      return { inverse: null, doctype: c.doctype, name: c.name };
    case 'rename': {
      await f.call('frappe.client.rename_doc', {
        doctype: c.doctype,
        old_name: c.name,
        new_name: c.new_name,
        merge: c.merge ? 1 : 0,
      });
      const inverse: Change | null = c.merge
        ? null
        : { op: 'rename', doctype: c.doctype, name: c.new_name, new_name: c.name };
      return { inverse, doctype: c.doctype, name: c.new_name };
    }
    case 'workflow':
      await f.call('frappe.model.workflow.apply_workflow', {
        doc: { doctype: c.doctype, name: c.name },
        action: c.action,
      });
      return { inverse: null, doctype: c.doctype, name: c.name };
    case 'call':
      await f.call(c.method, c.args);
      return { inverse: null };
    case 'series': {
      const old = await getCounter(f, c.prefix);
      await setCounter(f, c.prefix, c.current);
      return { inverse: { op: 'series', prefix: c.prefix, current: old } };
    }
  }
}

interface PlanRow {
  tool: string;
  summary: string;
  changes: Change[];
  status: string;
  created_at: Date;
}

export async function applyPlan(
  db: Pool,
  f: FrappeClient,
  cfg: ErpConfig,
  id: string,
): Promise<string> {
  const { rows } = await db.query<PlanRow>(
    `SELECT tool, summary, changes, status, created_at FROM ${S}.plans WHERE id = $1`,
    [id],
  );
  const plan = rows[0];
  if (!plan) throw new ToolError(`Plan ${id} not found.`);
  if (plan.status === 'pending' && Date.now() - plan.created_at.getTime() > PLAN_TTL_MS)
    throw new ToolError(`Plan ${id} expired.`, 'Run the tool again for a fresh preview.');
  guard(plan, cfg);

  // Claim atomically so a double call cannot apply twice. Undone plans may be re-applied.
  const claim = await db.query(
    `UPDATE ${S}.plans SET status = 'applying' WHERE id = $1 AND status IN ('pending', 'undone')`,
    [id],
  );
  if (!claim.rowCount) throw new ToolError(`Plan ${id} is ${plan.status}; cannot apply.`);

  const lines: string[] = [];
  clearMetaCache();
  for (const [i, c] of plan.changes.entries()) {
    try {
      const d = await execute(f, c);
      await db.query(
        `INSERT INTO ${S}.change_log (plan_id, change, inverse, doctype, name)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          id,
          JSON.stringify(c),
          d.inverse && JSON.stringify(d.inverse),
          d.doctype ?? null,
          d.name ?? null,
        ],
      );
      lines.push(
        `✓ ${c.op} ${c.op === 'call' ? c.method : c.op === 'series' ? `"${c.prefix}" = ${c.current}` : `${d.doctype} "${d.name}"`}`,
      );
    } catch (e) {
      // Nothing applied → back to pending so the same plan can be retried.
      await db.query(`UPDATE ${S}.plans SET status = $2 WHERE id = $1`, [
        id,
        lines.length ? 'failed' : 'pending',
      ]);
      throw new ToolError(
        `Change ${i + 1}/${plan.changes.length} failed: ${errorMessage(e)}\nApplied before it:\n${lines.join('\n') || '(none)'}`,
        lines.length
          ? 'Call erp_undo_last to revert the applied part.'
          : 'Nothing was changed. Fix the cause and call erp_apply_changes again with the same plan_id.',
      );
    }
  }
  clearMetaCache();
  await db.query(`UPDATE ${S}.plans SET status = 'applied', applied_at = now() WHERE id = $1`, [
    id,
  ]);
  return `Applied plan ${id}: ${plan.summary}\n${lines.join('\n')}`;
}

/** Revert every not-yet-undone change of the most recently applied plan, newest first. */
export async function undoLast(db: Pool, f: FrappeClient): Promise<string> {
  const { rows: last } = await db.query<{ plan_id: string }>(
    `SELECT plan_id FROM ${S}.change_log WHERE NOT undone ORDER BY id DESC LIMIT 1`,
  );
  const planId = last[0]?.plan_id;
  if (!planId) throw new ToolError('Nothing to undo.');

  const { rows } = await db.query<{ id: string; change: Change; inverse: Change | null }>(
    `SELECT id, change, inverse FROM ${S}.change_log
      WHERE plan_id = $1 AND NOT undone ORDER BY id DESC`,
    [planId],
  );
  const stuck = rows.filter((r) => !r.inverse);
  if (stuck.length)
    throw new ToolError(
      `Plan ${planId} has irreversible changes:\n${stuck.map((r) => describeChange(r.change)).join('\n')}`,
      'Reverse them manually (e.g. amend a cancelled doc).',
    );

  const lines: string[] = [];
  clearMetaCache();
  for (const r of rows) {
    try {
      await execute(f, r.inverse!);
    } catch (e) {
      throw new ToolError(
        `Undo stopped: ${errorMessage(e)}\nReverted so far:\n${lines.join('\n') || '(none)'}`,
        'Fix the blocker (e.g. linked records) and call erp_undo_last again.',
      );
    }
    await db.query(`UPDATE ${S}.change_log SET undone = true WHERE id = $1`, [r.id]);
    lines.push(`↶ ${describeChange(r.inverse!).split('\n')[0]}`);
  }
  clearMetaCache();
  await db.query(`UPDATE ${S}.plans SET status = 'undone' WHERE id = $1`, [planId]);
  return `Undid plan ${planId}:\n${lines.join('\n')}\n(Re-apply with erp_apply_changes plan_id "${planId}".)`;
}

/** Customisation doctypes that belong in fixtures. Transactions (MR, PO…) never do. */
export const FIXTURE_DOCTYPES = new Set([
  'Custom Field',
  'Property Setter',
  'Workflow',
  'Workflow State',
  'Workflow Action Master',
  'Server Script',
  'Client Script',
  'Notification',
  'Role',
  'Custom DocPerm',
  'Print Format',
  'Report',
  'Translation',
]);

export async function exportChanges(db: Pool, f: FrappeClient): Promise<string> {
  const { rows: plans } = await db.query<{ summary: string; applied_at: Date | null }>(
    `SELECT p.summary, p.applied_at FROM ${S}.plans p
      WHERE EXISTS (SELECT 1 FROM ${S}.change_log l WHERE l.plan_id = p.id AND NOT l.undone)
      ORDER BY p.applied_at`,
  );
  const { rows: targets } = await db.query<{ doctype: string; name: string }>(
    `SELECT doctype, name FROM ${S}.change_log
      WHERE NOT undone AND doctype IS NOT NULL AND name IS NOT NULL
      GROUP BY doctype, name ORDER BY min(id)`,
  );

  const fixtures: Doc[] = [];
  const gone: string[] = [];
  for (const t of targets) {
    if (!FIXTURE_DOCTYPES.has(t.doctype)) continue;
    if (!(await f.exists(t.doctype, t.name))) {
      gone.push(`${t.doctype} ${t.name}`);
      continue;
    }
    fixtures.push({ ...stripDoc(await f.getDoc<Doc>(t.doctype, t.name)), doctype: t.doctype });
  }

  const summary = plans
    .map((p) => `- ${p.applied_at?.toISOString().slice(0, 10) ?? ''} ${p.summary}`)
    .join('\n');
  const records = [...new Set(fixtures.map((d) => String(d.doctype)))]
    .map(
      (dt) =>
        `- ${dt}: ${fixtures
          .filter((d) => d.doctype === dt)
          .map((d) => d.name)
          .join(', ')}`,
    )
    .join('\n');
  const goneNote = gone.length ? `\n\nNo longer on the site: ${gone.join('; ')}` : '';
  const fence = '```';
  return `# Handover: configured changes

## What was configured
${summary || '(nothing)'}

## Customisation records
${records || '(none)'}${goneNote}

## Fixtures JSON
${fence}json
${JSON.stringify(fixtures, null, 2)}
${fence}`;
}
