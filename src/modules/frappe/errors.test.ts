import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseFrappeError } from '@/modules/frappe/errors.ts';

test('server messages: nested JSON + HTML stripped', () => {
  const body = JSON.stringify({
    exc_type: 'MandatoryError',
    _server_messages: JSON.stringify([JSON.stringify({ message: '<b>Item</b> is required' })]),
  });
  const e = parseFrappeError(417, body);
  assert.equal(e.message, 'ERPNext 417 — MandatoryError: Item is required');
  assert.ok(e.hint);
});

test('non-JSON body falls back to text', () => {
  assert.equal(parseFrappeError(502, '<h1>Bad Gateway</h1>').message, 'ERPNext 502 — Bad Gateway');
});
