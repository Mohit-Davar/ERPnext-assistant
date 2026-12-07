import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildCustomField } from '@/modules/customize/builders/custom-field.ts';
import { buildNotification } from '@/modules/customize/builders/notification.ts';
import { buildProperty } from '@/modules/customize/builders/property.ts';
import { buildServerScript } from '@/modules/customize/builders/server-script.ts';
import { buildWorkflow } from '@/modules/customize/builders/workflow.ts';
import { stripDoc } from '@/modules/safety/engine.ts';

test('custom field: named, booleans as 0/1, Link needs options', () => {
  const p = buildCustomField({
    doctype: 'Material Request',
    fieldname: 'justification',
    label: 'Justification',
    fieldtype: 'Small Text',
    reqd: true,
  });
  assert.deepEqual(p.changes[0], {
    op: 'insert',
    doctype: 'Custom Field',
    doc: {
      name: 'Material Request-justification',
      dt: 'Material Request',
      fieldname: 'justification',
      label: 'Justification',
      fieldtype: 'Small Text',
      reqd: 1,
    },
  });
  assert.throws(() =>
    buildCustomField({ doctype: 'X', fieldname: 'p', label: 'P', fieldtype: 'Link' }),
  );
});

test('property setter: field vs doctype level', () => {
  const f = buildProperty({
    doctype: 'Material Request Item',
    fieldname: 'project',
    property: 'reqd',
    value: true,
  }).changes[0]!;
  assert.equal(f.op === 'insert' && f.doc.name, 'Material Request Item-project-reqd');
  assert.equal(f.op === 'insert' && f.doc.value, '1');
  assert.equal(f.op === 'insert' && f.doc.property_type, 'Check');
  const d = buildProperty({ doctype: 'Item', property: 'title_field', value: 'item_name' })
    .changes[0]!;
  assert.equal(d.op === 'insert' && d.doc.doctype_or_field, 'DocType');
});

test('workflow: states + actions before workflow, undeclared state rejected', () => {
  const input = {
    name: 'PR Approval',
    document_type: 'Material Request',
    states: [
      { state: 'Draft', doc_status: '0' as const, allow_edit: 'Employee' },
      { state: 'Approved', doc_status: '1' as const, allow_edit: 'Purchase Manager' },
    ],
    transitions: [
      { state: 'Draft', action: 'Approve', next_state: 'Approved', allowed: 'Purchase Manager' },
    ],
  };
  const p = buildWorkflow(input);
  assert.deepEqual(
    p.changes.map((c) => c.op === 'insert' && c.doctype),
    ['Workflow State', 'Workflow State', 'Workflow Action Master', 'Workflow'],
  );
  assert.throws(() =>
    buildWorkflow({
      ...input,
      transitions: [{ ...input.transitions[0]!, next_state: 'Nope' }],
    }),
  );
});

test('server script: required fields per type, risky code warned', () => {
  assert.throws(() =>
    buildServerScript({ name: 'x', script_type: 'DocType Event', script: 'pass' }),
  );
  const p = buildServerScript({
    name: 'x',
    script_type: 'API',
    api_method: 'x',
    script: 'frappe.db.sql("delete from tabItem")',
  });
  assert.equal(p.warnings?.length, 1);
});

test('notification: event-specific fields', () => {
  assert.throws(() =>
    buildNotification({
      name: 'n',
      document_type: 'Material Request',
      event: 'Value Change',
      subject: 's',
      message: 'm',
      recipients: [{ receiver_by_role: 'HOD' }],
    }),
  );
});

test('stripDoc drops system fields and child identity', () => {
  assert.deepEqual(
    stripDoc({ name: 'A', modified: 'x', items: [{ name: 'r1', parent: 'A', qty: 1 }] }),
    { name: 'A', items: [{ qty: 1 }] },
  );
});
