import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compactMeta } from '@/modules/frappe/meta.ts';
import { selected } from '@/server/create-server.ts';
import type { Module } from '@/server/module.ts';

const mod = (name: string, groups?: Record<string, string[]>) =>
  ({ name, enabled: () => true, tools: [], groups }) as Module;

test('TOOLS selects modules, groups and single tools; safety always on', () => {
  const cust = mod('customize', { fields: ['erp_add_custom_field'] });
  assert.equal(selected(cust, 'erp_add_custom_field', []), true, 'empty = all');
  assert.equal(selected(cust, 'erp_add_custom_field', ['customize:fields']), true);
  assert.equal(selected(cust, 'erp_create_workflow', ['customize:fields']), false);
  assert.equal(selected(cust, 'erp_create_workflow', ['erp_create_workflow']), true);
  assert.equal(selected(cust, 'erp_create_workflow', ['customize']), true);
  assert.equal(selected(mod('safety'), 'erp_apply_changes', ['docs']), true);
  assert.equal(selected(mod('crud'), 'erp_list_docs', ['docs']), false);
});

test('compactMeta hides layout fields unless asked, and filters by name', () => {
  const m = {
    name: 'X',
    fields: [
      { fieldname: 'sb', fieldtype: 'Section Break' },
      { fieldname: 'qty', fieldtype: 'Float', reqd: 1 as const },
      { fieldname: 'uom', fieldtype: 'Link', options: 'UOM' },
    ],
  };
  assert.deepEqual(
    compactMeta(m).fields.map((f) => f.fieldname),
    ['qty', 'uom'],
  );
  assert.equal(compactMeta(m, { layout: true }).fields.length, 3);
  assert.deepEqual(compactMeta(m, { fields: ['uom'] }).fields, [
    { fieldname: 'uom', fieldtype: 'Link', options: 'UOM' },
  ]);
});
