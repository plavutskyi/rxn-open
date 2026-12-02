/**
 * The Demo path's plan handed to rxn.gg/autopilot: in the tab's own storage, once, fresh, never the address.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { leaveSaid, SAID_KEY, SAID_MS, takeSaid } from './said.ts';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), m };
};

test('left and taken once: the field gets the sentence, and nothing is there a second time', () => {
  const store = memory();
  assert.equal(leaveSaid(store, '  Long BTC when the trend agrees, stop at 96000  ', 1_000), true);
  assert.ok(SAID_KEY.startsWith('rxn.practice.'), 'Demo\'s own prefix, the Cookie Policy\'s «Demo» row');
  assert.equal(takeSaid(store, 2_000, 280), 'Long BTC when the trend agrees, stop at 96000');
  assert.equal(takeSaid(store, 2_000, 280), null, 'one use');
  assert.equal(store.m.size, 0);
});

test('too old, from the future, broken or empty — nothing, and the key is gone whatever stood there', () => {
  for (const [raw, now] of [[JSON.stringify({ text: 'x', at: 0 }), SAID_MS + 1], [JSON.stringify({ text: 'x', at: 100_000 }), 1_000], ['{', 0], [JSON.stringify({ text: 7, at: 0 }), 0], [JSON.stringify({ text: '   ', at: 0 }), 0], ['null', 0]]) {
    const store = memory();
    store.setItem(SAID_KEY, raw);
    assert.equal(takeSaid(store, now, 280), null, raw);
    assert.equal(store.m.size, 0, `${raw}: removed`);
  }
});

test('at most the field\'s letters; a browser that keeps nothing says so and breaks nothing', () => {
  const store = memory();
  leaveSaid(store, 'a'.repeat(1_000), 0);
  assert.equal(takeSaid(store, 0, 280).length, 280);
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => undefined };
  assert.equal(leaveSaid(full, 'Long BTC', 0), false);
  const locked = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => undefined, removeItem: () => undefined };
  assert.equal(takeSaid(locked, 0, 280), null);
});
