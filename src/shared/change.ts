/** One ERP write. A tool's preview is a list of these; apply executes them; undo runs inverses. */
export type Change =
  | { op: 'insert'; doctype: string; doc: Record<string, unknown> }
  | { op: 'update'; doctype: string; name: string; values: Record<string, unknown> }
  | { op: 'delete'; doctype: string; name: string }
  | { op: 'submit'; doctype: string; name: string }
  | { op: 'cancel'; doctype: string; name: string }
  | { op: 'rename'; doctype: string; name: string; new_name: string; merge?: boolean }
  | { op: 'workflow'; doctype: string; name: string; action: string }
  | { op: 'call'; method: string; args: Record<string, unknown> }
  | { op: 'series'; prefix: string; current: number };

export interface Plan {
  tool: string;
  summary: string;
  changes: Change[];
  /** Shown above the change list (e.g. risky code patterns). */
  warnings?: string[];
}

/** Stores a plan and returns the preview text. Lives in the safety module, reached via context. */
export interface ChangeStore {
  propose(plan: Plan): Promise<string>;
}

/** Compact JSON; long values (file content, scripts over 4k) are cut in the preview only. */
const json = (v: unknown) =>
  JSON.stringify(v, (_k, x) =>
    typeof x === 'string' && x.length > 4000 ? `${x.slice(0, 200)}… (${x.length} chars)` : x,
  );

export function describeChange(c: Change): string {
  switch (c.op) {
    case 'insert': {
      const name = c.doc.name ? ` "${c.doc.name}" (or update if it exists)` : '';
      return `CREATE ${c.doctype}${name}:\n${json(c.doc)}`;
    }
    case 'update':
      return `UPDATE ${c.doctype} "${c.name}" set:\n${json(c.values)}`;
    case 'delete':
      return `DELETE ${c.doctype} "${c.name}"`;
    case 'submit':
      return `SUBMIT ${c.doctype} "${c.name}"`;
    case 'cancel':
      return `CANCEL ${c.doctype} "${c.name}" (cannot be undone; amend instead)`;
    case 'rename':
      return `RENAME ${c.doctype} "${c.name}" → "${c.new_name}"${c.merge ? ' (MERGE, cannot be undone)' : ''}`;
    case 'workflow':
      return `WORKFLOW ACTION "${c.action}" on ${c.doctype} "${c.name}" (cannot be undone)`;
    case 'call':
      return `CALL ${c.method} (cannot be undone) with:\n${json(c.args)}`;
    case 'series':
      return `SET naming series counter "${c.prefix}" to ${c.current} (next number ${c.current + 1})`;
  }
}

export function renderPlan(id: string, plan: Plan): string {
  const warn = plan.warnings?.length
    ? `\nWARNINGS:\n${plan.warnings.map((w) => `- ${w}`).join('\n')}\n`
    : '';
  const steps = plan.changes.map((c, i) => `${i + 1}. ${describeChange(c)}`).join('\n\n');
  return `PREVIEW — nothing has changed yet.
Plan ${id}: ${plan.summary}
${warn}
${steps}

Show this to the user. Only after they confirm, call erp_apply_changes with plan_id "${id}".`;
}
