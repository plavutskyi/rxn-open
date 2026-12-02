// The receipts' promises on the device, read back defensively; the fills of the account and of practice in the
// receipts' form — who placed an order said by its cloid, practice's one fee split by its rates.
import assert from 'node:assert/strict';
import test from 'node:test';

import { receiptsOf } from '../../engine/receipt.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { practiceRunRates } from '../../engine/algo-journal.ts';
import { byOfCloid, liveReceiptFills, openIds, parsePromises, practicePromise, practiceReceiptFills } from './receipts.ts';

const NOW = Date.parse('2026-11-07T12:00:00Z');
const RXN = 0.0001;
const KEY = 'p|abc123|BTC|0|paper-1';

test('what the device kept is read back whole or not at all: a damaged promise is dropped, the rest kept', () => {
  const good = practicePromise({ key: KEY, coin: 'BTC', side: 'long', kind: 'market', coins: 0.01, ref: 100_000, limit: null, slippageBps: 2, hyperliquidRate: HYPERLIQUID_BASE_TAKER_RATE, rxnRate: RXN, liquidation: 90_000, at: NOW });
  assert.deepEqual(parsePromises(JSON.stringify({ v: 1, promises: [good, { ...good, coins: 'a lot' }] })), [good]);
  for (const bad of [null, '', 'not json', '{"v":2,"promises":[]}', '[]']) assert.deepEqual(parsePromises(bad), []);
});

test('the practice ticket\'s promise: a market order moved by the book\'s depth, a limit resting at its price', () => {
  const market = practicePromise({ key: KEY, coin: 'BTC', side: 'short', kind: 'market', coins: 0.01, ref: 100_000, limit: null, slippageBps: 3, hyperliquidRate: 0.00045, rxnRate: RXN, liquidation: null, at: NOW });
  assert.equal(market.average, 100_000 * (1 - 3 / 10_000), 'a sell fills under the middle');
  assert.equal(market.taken, 1);
  assert.equal(market.rests, false);
  assert.ok(Math.abs(market.exchangeBps - 4.5) < 1e-9);
  const limit = practicePromise({ key: KEY, coin: 'BTC', side: 'long', kind: 'limit', coins: 0.01, ref: 100_000, limit: 99_000, slippageBps: 0, hyperliquidRate: 0.00015, rxnRate: RXN, liquidation: null, at: NOW });
  assert.deepEqual([limit.average, limit.taken, limit.slippageBps, limit.rests], [99_000, 0, 0, true]);
  assert.equal(practicePromise({ key: KEY, coin: 'BTC', side: 'long', kind: 'market', coins: 0, ref: 100_000, limit: null, slippageBps: 0, hyperliquidRate: 0, rxnRate: 0, liquidation: null, at: NOW }), null);
});

test('practice\'s fills: one fee split by its rates, a resting limit maker, a TP or SL and a liquidation said, funding left out', () => {
  const lines = [
    { coin: 'BTC', t: NOW, what: 'market', side: 'buy', price: '100020', size: '0.01', fee: String(1000.2 * (0.00045 + RXN)), realised: '0', order: KEY },
    { coin: 'BTC', t: NOW + 1, what: 'funding', side: null, price: null, size: null, fee: '0', realised: '-0.01' },
    { coin: 'BTC', t: NOW + 2, what: 'take_profit', side: 'sell', price: '101000', size: '0.01', fee: '0.5', realised: '9.8' },
    { coin: 'BTC', t: NOW + 3, what: 'limit', side: 'buy', price: '99000', size: '0.01', fee: '0.25', realised: '0', order: 'p|abc123|BTC|0|paper-2' },
  ];
  const fills = practiceReceiptFills(lines, RXN);
  assert.equal(fills.length, 3);
  assert.ok(Math.abs(fills[0].builderFee - 1000.2 * RXN) < 1e-12);
  assert.ok(Math.abs(fills[0].fee + fills[0].builderFee - 1000.2 * (0.00045 + RXN)) < 1e-12, 'the two parts add up to what was charged');
  assert.equal(fills[0].key, KEY);
  assert.deepEqual([fills[1].by, fills[1].crossed], ['exit', true]);
  assert.deepEqual([fills[2].crossed, fills[2].key], [false, 'p|abc123|BTC|0|paper-2']);
  // Set against its promise: the market order's receipt, as promised.
  const promise = practicePromise({ key: KEY, coin: 'BTC', side: 'long', kind: 'market', coins: 0.01, ref: 100_000, limit: null, slippageBps: 2, hyperliquidRate: 0.00045, rxnRate: RXN, liquidation: 90_000, at: NOW - 1 });
  const [first] = receiptsOf({ promises: [promise], fills, place: 'practice', now: NOW + 10 }).filter((r) => r.key === KEY);
  assert.deepEqual(first.causes, [{ kind: 'same' }]);
});

test('who placed an order when the ticket did not, by its cloid: the Guard, a TP or SL closing, an agent, an algorithm', () => {
  const guard = '0x72786e6775617264' + '00'.repeat(8);
  const exits = '0x72786e6578697473' + '11'.repeat(7) + '01';
  const chase = '0x72786e6368617365' + '22'.repeat(7) + '00';
  assert.equal(byOfCloid(guard, true), 'guard');
  assert.equal(byOfCloid(exits, true), 'exit');
  assert.equal(byOfCloid(exits.slice(0, -2) + '00', false), null, 'the opening leg of an order with TP and SL is the person\'s');
  assert.equal(byOfCloid(chase, false), 'algo');
  assert.equal(byOfCloid('0x' + 'ab'.repeat(16), false), null);
  assert.equal(byOfCloid(null, true), null);
  const fill = { coin: 'BTC', time: NOW, price: 1, size: 1, side: 'sell', direction: 'Close Long', fee: 0.1, builderFee: 0.02, closedPnl: -3, startPosition: 1, hash: '', orderId: 5, tradeId: 6 };
  const [live] = liveReceiptFills([{ ...fill, cloid: exits, crossed: true, liquidated: false, guard: false }]);
  assert.deepEqual([live.key, live.by, live.crossed], [exits, 'exit', true]);
  assert.equal(liveReceiptFills([{ ...fill, liquidated: true, guard: false }])[0].by, 'liquidation');
  assert.equal(liveReceiptFills([{ ...fill, liquidated: false, guard: false }])[0].key, 'oid:BTC:5');
});

test('a TWAP\'s slices are one order of an algorithm; open orders by their cloid', () => {
  const fill = { coin: 'ETH', time: NOW, price: 3000, size: 0.1, side: 'buy', direction: 'Open Long', fee: 0.1, builderFee: 0, closedPnl: 0, startPosition: 0, hash: '', orderId: 5, tradeId: 6 };
  const slices = liveReceiptFills([{ ...fill, twapId: 77 }, { ...fill, orderId: 8, tradeId: 9, twapId: 77 }, { ...fill, orderId: 10, tradeId: 11, twapId: null }]);
  assert.deepEqual(slices.map((f) => [f.key, f.by]), [['twap:ETH:77', 'algo'], ['twap:ETH:77', 'algo'], ['oid:ETH:10', null]]);
  assert.equal(receiptsOf({ promises: [], fills: slices, place: 'live', account: '0x' + '1'.repeat(40), now: NOW }).length, 2);
  assert.deepEqual([...openIds([{ cloid: '0xAB' + 'cd'.repeat(15) }, { cloid: null }, {}])], ['0xab' + 'cd'.repeat(15)]);
  assert.equal(openIds(null), null, 'not read: not known');
});

test('practice\'s algorithms\' orders said as an algorithm\'s, each split by what it pays RXN', () => {
  const run = (o) => ({ v: 1, place: 'practice', account: null, side: 'long', plan: {}, tag: null, page: true, state: 'done', endedAt: null, alive: NOW, interruptions: 0, end: null, words: null, own: null, ...o });
  const runs = [
    run({ id: 'chase-p-1', kind: 'chase', coin: 'BTC', at: NOW - 60_000, children: [{ id: 'p|t|BTC|0|paper-1', at: NOW, price: 1, coins: 1, how: 'rest' }, { id: 'p|t|BTC|0|paper-2', at: NOW, price: 1, coins: 1, how: 'take' }] }),
    run({ id: 'twap-p-1', kind: 'twap', coin: 'ETH', at: NOW - 60_000, children: [{ id: 'p|t|ETH|0|paper-3', at: NOW, price: null, coins: 1, how: 'take' }] }),
    run({ id: 'grid-p-1', kind: 'grid', coin: 'SOL', at: NOW - 60_000, endedAt: NOW - 1_000, children: [] }),
  ];
  const { rateOf, algo } = practiceRunRates(runs, { rxn: 0.0002, algo: 0.0001 });
  const line = (o) => ({ coin: 'BTC', t: NOW - 30_000, what: 'limit', side: 'buy', price: '100', size: '1', fee: '0.035', realised: '0', order: null, ...o });
  assert.equal(rateOf(line({ order: 'p|t|BTC|0|paper-1' })), 0.0001, 'a chase\'s resting order: RXN\'s algorithm rate');
  assert.equal(rateOf(line({ order: 'p|t|BTC|0|paper-2', what: 'market' })), 0.0002, 'its take: the taker\'s');
  assert.equal(rateOf(line({ order: 'p|t|ETH|0|paper-3', coin: 'ETH', what: 'market' })), 0, 'a TWAP\'s slice: none');
  assert.equal(rateOf(line({ coin: 'SOL' })), 0.0001, 'a grid\'s resting order on its market while it ran');
  assert.equal(rateOf(line({ coin: 'SOL', t: NOW })), 0.0002, 'after it stopped: the person\'s own');
  const fills = practiceReceiptFills([line({ order: 'p|t|BTC|0|paper-1' }), line({ order: 'p|t|BTC|0|paper-9' })], rateOf, algo);
  assert.deepEqual(fills.map((f) => f.by), ['algo', null]);
  assert.ok(Math.abs(fills[0].builderFee - 0.01) < 1e-12, 'RXN\'s part at 1 bp of $100');
  assert.ok(Math.abs(fills[0].fee + fills[0].builderFee - 0.035) < 1e-12, 'the two add up to what was charged');
});
