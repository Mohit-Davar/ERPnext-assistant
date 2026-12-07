import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ErpConfig } from '@/config/index.ts';
import { guard } from '@/modules/safety/store.ts';
import type { Change } from '@/shared/change.ts';

const cfg = {
  readOnly: false,
  allowDestructive: false,
  allowServerScripts: false,
  allowedMethods: [],
} as unknown as ErpConfig;
const plan = (c: Change) => ({ tool: 't', summary: 's', changes: [c] });

test('python-running changes are blocked for insert AND update', () => {
  for (const c of [
    { op: 'insert', doctype: 'Server Script', doc: { script: 'x' } },
    { op: 'update', doctype: 'Server Script', name: 'a', values: { script: 'x' } },
    { op: 'update', doctype: 'Report', name: 'r', values: { report_script: 'x' } },
    { op: 'insert', doctype: 'Report', doc: { report_type: 'Script Report' } },
  ] as Change[])
    assert.throws(() => guard(plan(c), cfg));
  assert.doesNotThrow(() =>
    guard(plan({ op: 'update', doctype: 'Report', name: 'r', values: { add_total_row: 1 } }), cfg),
  );
  assert.doesNotThrow(() =>
    guard(plan({ op: 'update', doctype: 'Server Script', name: 'a', values: { script: 'x' } }), {
      ...cfg,
      allowServerScripts: true,
    }),
  );
});
