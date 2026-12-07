import assert from 'node:assert/strict';
import { test } from 'node:test';

import { processFile } from '@/modules/docs/ingest/chunker.ts';
import { navPaths, parseNav } from '@/modules/docs/ingest/fetch-docs.ts';
import { fuse } from '@/modules/docs/search/index.ts';

const LLMS = `- **Stock**
  - **Features**
    - [Stock Entry](https://docs.frappe.io/erpnext/stock-entry.md)
- [Intro](https://docs.frappe.io/erpnext/intro.md)
`;

test('parseNav + navPaths build the sidebar path', () => {
  const nav = parseNav(LLMS);
  assert.equal(nav.length, 4);
  assert.equal(nav[2]!.parent, 1);
  assert.equal(navPaths(nav).get('erpnext__stock-entry'), 'Stock > Features');
  assert.equal(navPaths(nav).get('erpnext__intro'), '');
});

test('fuse: id ranked high in two lists beats id ranked first in one', () => {
  const s = fuse([
    {
      ranked: [
        { id: 'a', score: 1 },
        { id: 'b', score: 1 },
      ],
      weight: 1,
    },
    { ranked: [{ id: 'b', score: 1 }], weight: 1 },
  ]);
  assert.ok(s.get('b')! > s.get('a')!);
});

test('processFile splits H2 sections and keeps the breadcrumb', () => {
  const raw =
    '---\ntitle: Demo\n---\n\nIntro text.\n\n## Setup\n\nDo the thing.\n\n## Use\n\nUse it.\n';
  const p = processFile({
    id: 'erpnext__demo',
    filename: 'erpnext__demo.md',
    space: 'ERPNext',
    contentHash: 'x',
    raw,
    navPath: '',
  });
  assert.ok(p.sections.length >= 2);
  assert.ok(p.chunks.every((c) => c.breadcrumb.startsWith('Demo')));
});
