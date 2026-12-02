/**
 * The chart's eye: the position, its liquidation, the orders and the Guard shown or hidden one by one; the
 * ticket's draft always stands.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hiddenCount, readShow, SHOW_ALL, shownLayer, shownLevels } from './layers.ts';

const line = (id, state = 'resting') => ({ id, role: 'limit', state, side: 'buy', price: '100', trigger: null, trigger_kind: null, size: '1', remaining: '1', reduce_only: false, tif: 'gtc', intent_id: null, leg: 0, refusal: null });
const state = {
  instrument: { id: 'ETH' },
  view: null,
  lines: [line('oid:1'), line('oid:2', 'partial'), line('draft:entry', 'draft')],
  position: { size: '0.2318', entry: '2386.1', liquidation: '2341.5', break_even: '2387.1', leverage: 25, pnl: null, liquidation_kind: 'mark' },
  tradable: true,
  not_tradable_reason: null,
  armed: false,
  prices: {},
  fee_rate: '0.00045',
  new_orders: null,
};

test('everything shown: the very same layer, so the chart is not handed it again', () => {
  assert.equal(shownLayer(state, SHOW_ALL), state);
  assert.equal(hiddenCount(SHOW_ALL), 0);
});

test('orders hidden: the resting ones go, the ticket’s draft stays', () => {
  const shown = shownLayer(state, { ...SHOW_ALL, orders: false });
  assert.deepEqual(shown.lines.map((l) => l.id), ['draft:entry']);
  assert.equal(shown.position, state.position);
});

test('the liquidation hidden keeps the entry; the position hidden takes its liquidation with it', () => {
  const noLiq = shownLayer(state, { ...SHOW_ALL, liquidation: false });
  assert.equal(noLiq.position.liquidation, null);
  assert.equal(noLiq.position.entry, '2386.1');
  assert.equal(state.position.liquidation, '2341.5', 'the account itself is never touched');
  assert.equal(shownLayer(state, { ...SHOW_ALL, position: false }).position, null);
});

test('the Guard’s level leaves with the Guard; the spot and the alerts stay', () => {
  const levels = [{ id: 'guard:7', kind: 'level', price: '2384.8', basis: null, label: 'Guard' }, { id: 'spot', kind: 'level', price: '1', basis: null, label: 'Spot' }, { id: 'alert:a', kind: 'alert', price: '2', basis: null, label: 'Above' }];
  assert.equal(shownLevels(levels, SHOW_ALL), levels);
  assert.deepEqual(shownLevels(levels, { ...SHOW_ALL, guard: false }).map((l) => l.id), ['spot', 'alert:a']);
  assert.equal(shownLevels(undefined, { ...SHOW_ALL, guard: false }), undefined);
});

test('what the device kept is read field by field; anything else stands shown', () => {
  assert.deepEqual(readShow(null), SHOW_ALL);
  assert.deepEqual(readShow([false]), SHOW_ALL);
  assert.deepEqual(readShow({ orders: false, guard: 0, liquidation: false }), { position: true, orders: false, liquidation: false, guard: true });
  assert.equal(hiddenCount({ ...SHOW_ALL, orders: false, guard: false }), 2);
});
