import assert from 'node:assert/strict';
import { test } from 'node:test';

import pg from 'pg';

import { S } from '@/db/pool.ts';
import { getDecisions, noteDecision } from '@/modules/consult/tools/decisions.ts';
import type { Context } from '@/server/context.ts';

// Needs a migrated Postgres: TEST_DATABASE_URL=postgres://... npm test
const url = process.env.TEST_DATABASE_URL;

test(
  'a decision replaces the earlier one on the same topic (any case), per site',
  { skip: !url },
  async () => {
    const db = new pg.Pool({ connectionString: url });
    const site = `test-${process.pid}`;
    const ctx = (s: string) => ({ db, frappe: { site: s } }) as unknown as Context;
    try {
      await noteDecision.handler({ topic: 'PO approval', decision: 'HOD only' }, ctx(site));
      const out = await noteDecision.handler(
        { topic: 'po approval', decision: 'HOD then Purchase Head' },
        ctx(site),
      );
      assert.match(String(out), /Replaced/);

      const active = String(await getDecisions.handler({}, ctx(site)));
      assert.match(active, /HOD then Purchase Head/);
      assert.doesNotMatch(active, /HOD only/);
      assert.match(String(await getDecisions.handler({ history: true }, ctx(site))), /HOD only/);
      assert.match(String(await getDecisions.handler({}, ctx(`${site}-other`))), /No decisions/);
    } finally {
      await db.query(`DELETE FROM ${S}.decisions WHERE site LIKE $1`, [`test-${process.pid}%`]);
      await db.end();
    }
  },
);
