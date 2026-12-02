/**
 * A position's row: the size, the value, the margin, the P/L and its ROE — at the mark now, else as Hyperliquid
 * last said them. A made-up ETH long is the case: 0.2318 ETH at 25× isolated.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { holdingOf } from './holding.ts';
import { reduceOffer } from '../../engine/playbook.ts';

const eth = {
  coin: 'ETH',
  size: 0.2318,
  entry: 2386.1,
  value: 553.1,
  pnl: 0.05,
  liquidation: 2341.5,
  // Hyperliquid's `marginUsed` of an isolated position: its deposit with its P/L in it.
  margin: 22.18,
  leverage: { type: 'isolated', value: 25 },
  roe: 0.0021,
  fundingPaid: 0,
};

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test('an ETH long: size in coins, value at the mark, isolated margin, P/L and ROE on that margin', () => {
  const h = holdingOf(eth, 2386.4);
  assert.equal(h.side, 'long');
  assert.equal(h.size, 0.2318);
  near(h.value, 0.2318 * 2386.4);
  assert.equal(h.mode, 'isolated');
  assert.equal(h.leverage, 25);
  near(h.pnl, (2386.4 - 2386.1) * 0.2318);
  // The deposit is what Hyperliquid holds less the P/L it counted; the margin now is the deposit and the P/L now.
  near(h.margin, 22.18 - 0.05 + h.pnl);
  // ROE: the P/L over the margin at the entry, value at the entry over the leverage.
  near(h.roe, (h.pnl / ((0.2318 * 2386.1) / 25)) * 100);
  near(h.away, (2386.4 - 2341.5) / 2386.4);
});

test('a short is a short; a cross position’s margin is its value over its leverage', () => {
  const h = holdingOf({ ...eth, size: -2, entry: 100, value: 200, pnl: 0, margin: 20, leverage: { type: 'cross', value: 10 }, liquidation: 140 }, 90);
  assert.equal(h.side, 'short');
  assert.equal(h.size, 2);
  near(h.value, 180);
  assert.equal(h.mode, 'cross');
  near(h.margin, 18);
  near(h.pnl, 20);
  near(h.roe, (20 / 20) * 100);
});

test('before a mark: Hyperliquid’s own figures, never a made-up one', () => {
  const h = holdingOf(eth, null);
  near(h.value, 553.1);
  near(h.mark, 553.1 / 0.2318);
  assert.equal(h.pnl, 0.05);
  near(h.roe, 0.21);
  near(h.margin, 22.18);
  const bare = holdingOf({ ...eth, value: null, pnl: null, roe: null, margin: null, leverage: null, liquidation: null }, null);
  assert.equal(bare.value, null);
  assert.equal(bare.mark, null);
  assert.equal(bare.margin, null);
  assert.equal(bare.mode, null);
  assert.equal(bare.roe, null);
  assert.equal(bare.away, null);
});

test("a playbook reads this holding: an isolated position down 10 % is 3.9× its margin, not 2.7× on the deposit, and is asked to come down", () => {
  /* $100 in at 3×: $300 of it at 100, as Hyperliquid last said it; the mark now 90. */
  const h = holdingOf({ ...eth, size: 3, entry: 100, value: 300, pnl: 0, margin: 100, leverage: { type: 'isolated', value: 3 }, liquidation: 70 }, 90);
  assert.equal(h.margin, 70);
  const offer = reduceOffer({ size: h.size, mark: h.mark, backing: h.margin, cap: 3, szDecimals: 3, entry: h.entry, reduced: null });
  assert.equal(offer.leverage, 3.9);
  assert.ok(offer.reduce, 'Reduce shows');
});
