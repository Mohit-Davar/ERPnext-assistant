import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildDoctype } from '@/modules/customize/builders/doctype.ts';
import { buildReport } from '@/modules/customize/builders/report.ts';
import { buildRolePermission } from '@/modules/customize/builders/role-permission.ts';
import { buildNumberCard } from '@/modules/customize/builders/simple.ts';
import { buildWorkspace } from '@/modules/customize/builders/workspace.ts';

test('role permission: copies standard rows first, merges matching role', () => {
  const standard = [
    { role: 'Stock User', permlevel: 0, if_owner: 0, read: 1, write: 1 },
    { role: 'Stock Manager', permlevel: 0, if_owner: 0, read: 1, write: 1, delete: 1 },
  ];
  const p = buildRolePermission(
    { doctype: 'Material Request', role: 'Stock User', read: true },
    { custom: [], standard },
  );
  assert.equal(p.changes.length, 2, 'two copies, no extra row');
  const su = p.changes.find((c) => c.op === 'insert' && c.doc.role === 'Stock User')!;
  assert.equal(su.op === 'insert' && su.doc.write, 0, 'write turned off');
  assert.equal(su.op === 'insert' && su.doc.parent, 'Material Request');

  const q = buildRolePermission(
    { doctype: 'Material Request', role: 'HOD', read: true },
    { custom: [{ name: 'x1', role: 'Stock User', permlevel: 0, if_owner: 0 }], standard: [] },
  );
  assert.deepEqual(
    q.changes.map((c) => c.op),
    ['insert'],
  );
});

test('report builder json matches Report View format', () => {
  const p = buildReport({
    report_name: 'Pending MR',
    ref_doctype: 'Material Request',
    report_type: 'Report Builder',
    fields: ['status', 'Material Request Item.item_code'],
    filters: [['status', '=', 'Pending']],
    order_by: 'modified asc',
  });
  const c = p.changes[0]!;
  const j = JSON.parse(String(c.op === 'insert' && c.doc.json));
  assert.deepEqual(j.fields, [
    ['name', 'Material Request'],
    ['status', 'Material Request'],
    ['item_code', 'Material Request Item'],
  ]);
  assert.deepEqual(j.filters, [['Material Request', 'status', '=', 'Pending']]);
  assert.equal(j.order_by, '`tabMaterial Request`.`modified` asc');
  assert.throws(() =>
    buildReport({
      report_name: 'x',
      ref_doctype: 'Item',
      report_type: 'Query Report',
      query: 'delete from tabItem',
    }),
  );
});

test('workspace: blocks reference child rows by name; sidebar adds 2 records', () => {
  const p = buildWorkspace({
    label: 'Stores',
    number_cards: ['Open MRs'],
    shortcuts: [{ label: 'Material Request', type: 'DocType', link_to: 'Material Request' }],
    cards: [
      { label: 'Masters', links: [{ label: 'Item', link_type: 'DocType', link_to: 'Item' }] },
    ],
    sidebar: [{ label: 'Item', link_type: 'DocType', link_to: 'Item' }],
  });
  assert.deepEqual(
    p.changes.map((c) => c.op === 'insert' && c.doctype),
    ['Workspace', 'Workspace Sidebar', 'Desktop Icon'],
  );
  const ws = p.changes[0]!;
  const content = JSON.parse(String(ws.op === 'insert' && ws.doc.content)) as {
    type: string;
    data: Record<string, unknown>;
  }[];
  assert.ok(
    content.some((b) => b.type === 'number_card' && b.data.number_card_name === 'Open MRs'),
  );
  assert.ok(
    content.some((b) => b.type === 'shortcut' && b.data.shortcut_name === 'Material Request'),
  );
  assert.ok(content.some((b) => b.type === 'card' && b.data.card_name === 'Masters'));
  assert.equal(
    new Set(content.map((b) => (b as unknown as { id: string }).id)).size,
    content.length,
    'unique ids',
  );
});

test('doctype: custom=1, default perms, child table has none', () => {
  const p = buildDoctype({
    name: 'Gate Pass',
    module: 'Stock',
    fields: [{ fieldname: 'vehicle_no', fieldtype: 'Data' }],
  });
  const c = p.changes[0]!;
  assert.equal(c.op === 'insert' && c.doc.custom, 1);
  assert.equal(c.op === 'insert' && (c.doc.permissions as unknown[]).length, 1);
  const t = buildDoctype({
    name: 'Gate Pass Item',
    module: 'Stock',
    istable: true,
    fields: [{ fieldname: 'item', fieldtype: 'Link', options: 'Item' }],
  }).changes[0]!;
  assert.deepEqual(t.op === 'insert' && t.doc.permissions, []);
});

test('number card filters are 4-element like ERPNext fixtures', () => {
  const c = buildNumberCard({
    label: 'Open MRs',
    document_type: 'Material Request',
    filters: [['docstatus', '=', 1]],
  }).changes[0]!;
  assert.equal(c.op === 'insert' && c.doc.filters_json, '[["Material Request","docstatus","=",1]]');
});
