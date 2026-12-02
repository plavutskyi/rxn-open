import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { refStepsWatch } from './ref-steps.ts';

/* Every address here is made up. */
const ME = `0x${'a1'.repeat(20)}`;
const OTHER = `0x${'b2'.repeat(20)}`;
const isGuard = (cloid) => typeof cloid === 'string' && cloid.startsWith('0xguard');

function watched(address = ME) {
  const said = [];
  const say = { ref: (s) => said.push(`ref:${s}`), visit: (s) => said.push(`visit:${s}`), first: (s) => said.push(`first:${s}`) };
  return { watch: refStepsWatch(address, say, isGuard), said };
}

const state = (over = {}) => ({ owner: ME.toUpperCase().replace('0X', '0x'), access: 'none', orders: [], fills: [], account: { accountValue: 0, positions: [] }, ...over });

test('each step once, after the wallet’s first read — what was there before is the baseline', () => {
  const { watch, said } = watched();
  /* The first read: an order resting and a fill from before, money on the account. */
  assert.equal(watch.look(state({ orders: [{ oid: 1 }], fills: [{ time: 10 }], account: { accountValue: 50, positions: [{ coin: 'BTC', size: 1 }] } })), false);
  assert.deepEqual(said, ['ref:funded', 'first:funded'], 'what was there before is no order, no trade, no position of this page — but money is money');
  watch.look(state({ access: 'ready', orders: [{ oid: 1 }], fills: [{ time: 10 }], account: { accountValue: 50, positions: [{ coin: 'BTC', size: 1 }] } }));
  assert.deepEqual(said.slice(2), ['ref:ready', 'visit:ready', 'first:ready']);
  said.length = 0;
  watch.look(state({ access: 'ready', orders: [{ oid: 1 }, { oid: 2 }], fills: [{ time: 10 }], account: { accountValue: 50, positions: [{ coin: 'BTC', size: 1 }] } }));
  assert.deepEqual(said, ['first:order']);
  said.length = 0;
  watch.look(state({ access: 'ready', orders: [{ oid: 1 }, { oid: 3, cloid: '0xguard1' }], fills: [{ time: 11 }], account: { accountValue: 50, positions: [{ coin: 'BTC', size: 1 }] } }));
  assert.deepEqual(said, ['visit:guard', 'ref:trade', 'first:trade'], 'the place the browser came by hears the first trade');
  said.length = 0;
  const last = state({ access: 'ready', orders: [{ oid: 3, cloid: '0xguard1' }], fills: [{ time: 12 }], account: { accountValue: 50, positions: [{ coin: 'BTC', size: 1 }, { coin: 'ETH', size: -2 }] } });
  assert.equal(watch.look(last), true, 'every step said: nothing left to watch');
  assert.deepEqual(said, ['ref:position']);
});

test('once every step is said the store’s lists are not walked again', () => {
  const { watch, said } = watched();
  watch.look(state());
  assert.equal(watch.look(state({ access: 'ready', orders: [{ oid: 9, cloid: '0xguard9' }], fills: [{ time: 5 }], account: { accountValue: 1, positions: [{ coin: 'SOL', size: 3 }] } })), true);
  said.length = 0;
  /* A store whose lists throw when read: a watch that is done does not touch them. */
  const touchy = { owner: ME, access: 'ready' };
  for (const key of ['orders', 'fills', 'account']) Object.defineProperty(touchy, key, { get: () => assert.fail(`${key} read after every step`) });
  assert.equal(watch.look(touchy), true);
  assert.deepEqual(said, []);
});

test('a step said is never walked again — the fills are not reduced after the first trade', () => {
  const { watch } = watched();
  watch.look(state({ fills: [{ time: 1 }] }));
  watch.look(state({ fills: [{ time: 2 }] }));
  let reads = 0;
  const fills = new Proxy([{ time: 3 }], { get: (target, key) => (key === 'reduce' && (reads += 1), target[key]) });
  watch.look(state({ fills }));
  assert.equal(reads, 0, 'the trade is said: its fills are not read again');
});

test('a wallet that never stands a Guard: once its other steps are said, the orders are not walked again', () => {
  const { watch, said } = watched();
  watch.look(state({ account: { accountValue: 0, positions: [] } }));
  const all = state({ access: 'ready', orders: [{ oid: 4 }], fills: [{ time: 7 }], account: { accountValue: 20, positions: [{ coin: 'BTC', size: 1 }] } });
  assert.equal(watch.look(all), true, 'no Guard, and nothing left to watch');
  assert.deepEqual(said, ['ref:ready', 'visit:ready', 'first:ready', 'ref:funded', 'first:funded', 'first:order', 'ref:trade', 'first:trade', 'ref:position']);
  let walks = 0;
  const orders = new Proxy([{ oid: 4 }, { oid: 5, cloid: '0xguard5' }], { get: (target, key) => ((key === 'some' || key === 'filter') && (walks += 1), target[key]) });
  for (let i = 0; i < 50; i++) assert.equal(watch.look(state({ access: 'ready', orders, fills: [{ time: 8 + i }], account: { accountValue: 20, positions: [{ coin: 'BTC', size: 1 }] } })), true);
  assert.equal(walks, 0, 'fifty updates of the store, not one walk of its orders');
  assert.ok(!said.includes('visit:guard'), 'a Guard placed after every other step is not counted');
});

test('another wallet’s account is no baseline and no step; no wallet, only readiness', () => {
  const { watch, said } = watched();
  watch.look(state({ owner: OTHER, orders: [{ oid: 1 }], fills: [{ time: 1 }], account: { accountValue: 9, positions: [{ coin: 'BTC', size: 1 }] } }));
  watch.look(state({ owner: OTHER, orders: [{ oid: 2 }], fills: [{ time: 2 }], account: { accountValue: 9, positions: [{ coin: 'ETH', size: 1 }] } }));
  assert.deepEqual(said, []);
  const none = watched(null);
  none.watch.look(state({ owner: null, access: 'ready' }));
  assert.deepEqual(none.said, ['ref:ready', 'visit:ready', 'first:ready']);
});

test('a new page load watches afresh — its trade is said again, for the place to count a later day', () => {
  for (let day = 0; day < 2; day++) {
    const { watch, said } = watched();
    watch.look(state({ access: 'ready', fills: [{ time: 100 * day }], account: { accountValue: 20, positions: [] } }));
    watch.look(state({ access: 'ready', fills: [{ time: 100 * day + 1 }], account: { accountValue: 20, positions: [] } }));
    assert.equal(said.filter((w) => w === 'ref:trade').length, 1, `page load ${day + 1}: one trade said`);
  }
});

test('the terminal stops listening once the watch is done', () => {
  const root = readFileSync(new URL('../../components/trading/Root.tsx', import.meta.url), 'utf8');
  assert.match(root, /if \(look\(useTrading\.getState\(\)\)\) return;/);
  assert.match(root, /if \(look\(st\)\) off\(\);/);
});
