// The plan of an algorithm's run is the ticket's own full price, counted by the same functions from the same
// inputs; a scale's run, a rung a leg of its one operation.
import assert from 'node:assert/strict';
import test from 'node:test';

import { runFact } from '../../engine/algo-journal.ts';
import { orderFullPrice } from './full-price.ts';
import { chaseEstimate, scaleEstimate, scaleRun, twapEstimate } from './algo-plan.ts';

const NOW = Date.parse('2026-11-07T12:00:00Z');
const OWNER = '0x1111111111111111111111111111111111111111';
const book = { bids: [{ price: 99_995, size: 2 }, { price: 99_990, size: 5 }], asks: [{ price: 100_005, size: 2 }, { price: 100_010, size: 5 }] };
const market = { asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: 100_000, mid: 100_000, oracle: 100_000, change24h: null };

test('the plan is the ticket\'s own full price: a chase at its worst price, a TWAP as a market order with no RXN fee', () => {
  const rates = { taker: 0.00045, maker: 0.00015, counted: true };
  const chased = chaseEstimate({ side: 'long', market, book, rates, coins: 1, cap: 101_000, take: false });
  const ticket = orderFullPrice({ side: 'long', coins: 1, orderMid: 100_000, szDecimals: 5, type: 'chase', cap: 101_000, take: false }, book, { takerRate: 0.00045, makerRate: 0.00015, rxnRate: 0.0001, rxnMarketRate: 0.0002 });
  assert.equal(chased.average, ticket.average);
  assert.equal(chased.rxnBps, ticket.rxnBps);
  assert.ok(Math.abs(chased.rxnBps - 1 * (101_000 / 100_000)) < 1e-9, 'RXN\'s algorithm rate, 1 bp, at the worst price');
  const twap = twapEstimate({ side: 'short', market, book, rates, coins: 3 });
  assert.equal(twap.rxnBps, 0, 'a TWAP carries no RXN fee');
  assert.equal(twap.taken, 1);
  assert.equal(chaseEstimate({ side: 'long', market, book: null, rates, coins: 1, cap: 101_000, take: false }), null, 'no book, no full price');
});


test('a scale\'s plan: its rungs resting, each at its own price, RXN\'s algorithm rate', () => {
  const rungs = [{ price: 99_000, coins: 0.01 }, { price: 98_000, coins: 0.01 }];
  const e = scaleEstimate({ side: 'long', market, book, rates: { taker: 0.00045, maker: 0.00015, counted: true }, rungs });
  assert.equal(e.taken, 0, 'every rung rests');
  assert.equal(e.slippageBps, 0, 'a rung under the middle is no cost, never a gain');
  assert.equal(scaleEstimate({ side: 'long', market, book, rates: { taker: 0.00045, maker: 0.00015, counted: false }, rungs }).rxnBps, 0, 'no builder paid now: no RXN rate counted');
});

test('a scale: one operation, a rung a leg; done placing, its rungs rest; checked by its own operation', () => {
  const op = '0x72786e7363616c65aabbccddeeff0000';
  const run = scaleRun({ owner: OWNER, coin: 'BTC', side: 'long', operation: op, rungs: [{ price: 99_000, coins: 0.01 }, { price: 98_000, coins: 0.01 }, { price: 97_000, coins: 0.01 }], at: NOW, mid: 100_000, estimate: null, now: NOW });
  assert.deepEqual(run.children.map((c) => c.id), [op, '0x72786e7363616c65aabbccddeeff0001', '0x72786e7363616c65aabbccddeeff0002']);
  assert.equal(run.tag, 'cloid:0x72786e7363616c65aabbccddeeff00');
  assert.equal(run.plan.worst, 99_000, 'a buy\'s dearest rung');
  assert.equal(run.plan.coins, 0.03);
  assert.equal(run.state, 'done');
  const fills = [{ key: '0x72786e7363616c65aabbccddeeff0001', coin: 'BTC', time: NOW + 1_000, price: 98_000, size: 0.01, side: 'buy', fee: 0.147, builderFee: 0.098, closedPnl: 0, crossed: false, by: 'algo' }];
  assert.equal(runFact(run, fills, NOW + 2_000).check.match, true);
  assert.equal(scaleRun({ owner: OWNER, coin: 'BTC', side: 'long', operation: '0x01', rungs: [], at: NOW, mid: null, estimate: null, now: NOW }), null);
});
