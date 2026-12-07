import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { FrappeClient } from '@/modules/frappe/client.ts';
import { execute } from '@/modules/safety/engine.ts';

/** In-memory site: doctype → name → doc. */
function fakeSite(seed: Record<string, Record<string, Record<string, unknown>>>) {
  const db = structuredClone(seed);
  const f = {
    exists: async (dt: string, n: string) => Boolean(db[dt]?.[n]),
    getDoc: async (dt: string, n: string) => structuredClone(db[dt]![n]!),
    update: async (dt: string, n: string, v: Record<string, unknown>) =>
      Object.assign(db[dt]![n]!, v),
    insert: async (dt: string, doc: Record<string, unknown>) => {
      const name = String(doc.name ?? 'NEW-1');
      (db[dt] ??= {})[name] = { ...doc, name };
      return db[dt][name];
    },
    remove: async (dt: string, n: string) => void delete db[dt]![n],
    call: async () => ({}),
  };
  return { db, f: f as unknown as FrappeClient };
}

test('insert of existing record becomes update; inverse restores old values', async () => {
  const { db, f } = fakeSite({ 'Custom Field': { 'MR-x': { name: 'MR-x', reqd: 0 } } });
  const d = await execute(f, {
    op: 'insert',
    doctype: 'Custom Field',
    doc: { name: 'MR-x', reqd: 1 },
  });
  assert.equal(db['Custom Field']!['MR-x']!.reqd, 1);
  assert.deepEqual(d.inverse, {
    op: 'update',
    doctype: 'Custom Field',
    name: 'MR-x',
    values: { reqd: 0 },
  });
  await execute(f, d.inverse!);
  assert.equal(db['Custom Field']!['MR-x']!.reqd, 0);
});

test('new insert inverse deletes it; update inverse holds old values', async () => {
  const { db, f } = fakeSite({ Item: { A: { name: 'A', qty: 1 } } });
  const ins = await execute(f, { op: 'insert', doctype: 'Role', doc: { role_name: 'HOD' } });
  assert.deepEqual(ins.inverse, { op: 'delete', doctype: 'Role', name: 'NEW-1' });
  await execute(f, ins.inverse!);
  assert.equal(db.Role!['NEW-1'], undefined);

  const up = await execute(f, { op: 'update', doctype: 'Item', name: 'A', values: { qty: 5 } });
  assert.deepEqual(up.inverse, { op: 'update', doctype: 'Item', name: 'A', values: { qty: 1 } });
});

test('rename inverts to a rename back; merge and workflow are irreversible', async () => {
  const { f } = fakeSite({});
  const r = await execute(f, { op: 'rename', doctype: 'Item', name: 'A', new_name: 'B' });
  assert.deepEqual(r.inverse, { op: 'rename', doctype: 'Item', name: 'B', new_name: 'A' });
  const m = await execute(f, {
    op: 'rename',
    doctype: 'Item',
    name: 'A',
    new_name: 'B',
    merge: true,
  });
  assert.equal(m.inverse, null);
  const w = await execute(f, { op: 'workflow', doctype: 'Item', name: 'A', action: 'Approve' });
  assert.equal(w.inverse, null);
});
