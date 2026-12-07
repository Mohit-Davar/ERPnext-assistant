import { z } from 'zod';

import {
  PERM_KEYS,
  permRow,
  permShape,
  type PermInput,
} from '@/modules/customize/builders/doctype.ts';
import type { Change, Plan } from '@/shared/change.ts';

export const rolePermissionShape = {
  doctype: z.string().min(1),
  ...permShape.shape,
};
export type RolePermissionInput = z.infer<z.ZodObject<typeof rolePermissionShape>>;

type Row = Record<string, unknown>;

/**
 * Mirrors frappe.permissions.add_permission / update_permission_property:
 * the first Custom DocPerm on a doctype REPLACES its standard DocPerms, so when none exist
 * the standard rows are copied first (setup_custom_perms → copy_perms).
 */
export function buildRolePermission(
  i: RolePermissionInput,
  state: { custom: Row[]; standard: Row[] },
): Plan {
  const { doctype, ...perm } = i;
  const level = perm.permlevel ?? 0;
  const owner = perm.if_owner ? 1 : 0;
  const changes: Change[] = [];

  let rows = state.custom;
  if (!rows.length) {
    rows = state.standard;
    for (const s of state.standard) {
      const copy = Object.fromEntries(
        ['role', 'permlevel', 'if_owner', ...PERM_KEYS].map((k) => [k, s[k] ?? 0]),
      );
      changes.push({ op: 'insert', doctype: 'Custom DocPerm', doc: { ...copy, parent: doctype } });
    }
  }

  const values = permRow(perm as PermInput);
  const match = (r: Row) =>
    r.role === perm.role && Number(r.permlevel ?? 0) === level && Number(r.if_owner ?? 0) === owner;
  const existing = state.custom.find(match);
  const copied = !state.custom.length && state.standard.some(match);

  if (existing) {
    changes.push({ op: 'update', doctype: 'Custom DocPerm', name: String(existing.name), values });
  } else if (copied) {
    // Merge into the row being copied instead of adding a duplicate.
    const c = changes.find((x) => x.op === 'insert' && match(x.doc));
    if (c?.op === 'insert') Object.assign(c.doc, values);
  } else {
    changes.push({ op: 'insert', doctype: 'Custom DocPerm', doc: { ...values, parent: doctype } });
  }

  const on = PERM_KEYS.filter((k) => perm[k]).join(', ') || 'no rights';
  return {
    tool: 'erp_set_role_permission',
    summary: `${perm.role} on ${doctype} (level ${level}${owner ? ', own records' : ''}): ${on}`,
    warnings: state.custom.length
      ? undefined
      : [
          `${doctype} has no custom permissions yet: its ${state.standard.length} standard rules are copied first (as Role Permission Manager does).`,
        ],
    changes,
  };
}
