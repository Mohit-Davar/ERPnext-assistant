import { randomUUID } from 'node:crypto';

import type { ErpConfig } from '@/config/index.ts';
import { S, type Pool } from '@/db/pool.ts';
import { renderPlan, type ChangeStore, type Plan } from '@/shared/change.ts';
import { ToolError } from '@/shared/errors.ts';

/** Guardrails, checked here (propose) and again at apply, for every tool. */
export function guard(plan: Plan, cfg: ErpConfig): void {
  if (cfg.readOnly) throw new ToolError('Server is in READ_ONLY mode.');
  for (const c of plan.changes) {
    const destructive = c.op === 'delete' || c.op === 'cancel' || (c.op === 'rename' && c.merge);
    if (destructive && !cfg.allowDestructive)
      throw new ToolError(`${c.op} is disabled on this server.`, 'Set ALLOW_DESTRUCTIVE=true.');
    // Inserts and updates alike: editing a script is as dangerous as adding one.
    const runsPython =
      (c.op === 'insert' || c.op === 'update') &&
      (c.doctype === 'Server Script' ||
        (c.doctype === 'Report' &&
          (() => {
            const p = c.op === 'insert' ? c.doc : c.values;
            return p.report_type === 'Script Report' || 'report_script' in p;
          })()));
    if (runsPython && !cfg.allowServerScripts)
      throw new ToolError(
        'Server Scripts / Script Reports are disabled on this server.',
        'Set ALLOW_SERVER_SCRIPTS=true.',
      );
    if (c.op === 'call' && !cfg.allowedMethods.includes(c.method))
      throw new ToolError(`Method ${c.method} is not allowed.`, 'Add it to ALLOWED_METHODS.');
  }
}

export class PlanStore implements ChangeStore {
  constructor(
    private readonly db: Pool,
    private readonly cfg: ErpConfig,
  ) {}

  async propose(plan: Plan): Promise<string> {
    if (!plan.changes.length) throw new ToolError('Nothing to change.');
    guard(plan, this.cfg);
    const id = randomUUID().slice(0, 8);
    await this.db.query(
      `INSERT INTO ${S}.plans (id, tool, summary, changes) VALUES ($1, $2, $3, $4)`,
      [id, plan.tool, plan.summary, JSON.stringify(plan.changes)],
    );
    return renderPlan(id, plan);
  }
}
