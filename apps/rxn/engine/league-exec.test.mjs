import assert from 'node:assert/strict';
import test from 'node:test';
import { deadAt, favourableAt, fillAt, fillLineOf, liquidationPrice, marketPrice, rankOf, reachOf, throughNow, triggerSide, windowOf } from './league-exec.ts';
import { practiceReplayOf } from './league.ts';

const MIN = 60_000;
const M = 1_800_000_000_000 - (1_800_000_000_000 % 3_600_000);
const order = (more) => ({ cid: 'a', coin: 'BTC', kind: 'limit', side: 'buy', size: 1, px: 100, trigger: null, reduceOnly: false, on: null, placedAt: M + 20_000, ...more });
const minute = (t, l, h, o = (l + h) / 2, c = o) => ({ t, l, h, o, c });

test('a market order fills at the mid worse by the slippage; a limit through the market never worse than its price', () => {
  assert.equal(marketPrice('buy', 100, 10), 100.1);
  assert.equal(marketPrice('sell', 100, 10), 99.9);
  assert.equal(marketPrice('buy', 100, 10, 100.05), 100.05);
  assert.equal(throughNow(order({ px: 101 }), 100), true);
  assert.equal(throughNow(order({ px: 99 }), 100), false);
  assert.equal(throughNow(order({ kind: 'stop', px: null, trigger: 101 }), 100), false, 'only a limit fills on placing');
});

test('an order is the market’s from the first whole minute after it came, to the minute it was cancelled in — one riding on an entry, after that entry filled', () => {
  assert.deepEqual(windowOf(order(), M + 10 * MIN, null), { from: M + MIN, to: M + 10 * MIN });
  assert.deepEqual(windowOf(order({ placedAt: M }), M + 10 * MIN, null), { from: M + MIN, to: M + 10 * MIN }, 'one placed at a minute’s very start: from the next');
  assert.deepEqual(windowOf(order(), M + 10 * MIN, M + 3 * MIN + 5_000), { from: M + MIN, to: M + 3 * MIN }, 'the minute of the cancel is still the market’s');
  assert.equal(windowOf(order(), M + 10 * MIN, M + 30_000), null, 'cancelled in the minute it came: no minute of the market’s');
  assert.equal(windowOf(order({ kind: 'stop_loss', on: 'e' }), M + 10 * MIN, null, null), null, 'its entry not filled: none');
  assert.deepEqual(windowOf(order({ kind: 'stop_loss', on: 'e' }), M + 10 * MIN, null, M + 4 * MIN + 1), { from: M + 5 * MIN, to: M + 10 * MIN });
});

test('a limit fills only through its price, a trigger at a touch — past a gap at the open; a level against the player at the start of its minute, one in the player’s favour at its end', () => {
  const candles = [minute(M + MIN, 100, 105), minute(M + 2 * MIN, 99, 104), minute(M + 3 * MIN, 97, 103, 96)];
  assert.deepEqual(reachOf(order(), candles, M + MIN, M + 3 * MIN), { reach: { t: M + 2 * MIN, gap: null }, price: 100 }, 'touched at 100 is no fill; through it is');
  const sl = order({ kind: 'stop_loss', side: 'sell', size: null, px: null, trigger: 98, reduceOnly: true });
  assert.equal(reachOf(sl, candles, M + MIN, M + 3 * MIN).price, 96, 'opened under it from the close before: at the open');
  const gap = [minute(M + MIN, 99, 105, 100, 100), minute(M + 2 * MIN, 90, 95, 94, 92)];
  assert.equal(reachOf(sl, gap, M + MIN, M + 2 * MIN).price, 94, 'past a gap: the open');
  const tp = order({ kind: 'take_profit', side: 'sell', size: null, px: null, trigger: 110, reduceOnly: true });
  const reach = { t: M + 2 * MIN, gap: null };
  // A long held as the minute began: the stop loss against it at the start, the entry next, the take profit at the end.
  assert.deepEqual([fillAt(sl, reach, 1), fillAt(order(), reach, 1), fillAt(tp, reach, 1)], [M + 2 * MIN, M + 2 * MIN + 1, M + 3 * MIN - 1], 'against the player at the start, in the player’s favour at the end');
  // By the position, not the kind: a plain sell limit over a long is in the player’s favour; with no position, not.
  const sellLimit = order({ side: 'sell', px: 110 });
  assert.deepEqual([fillAt(sellLimit, reach, 1), fillAt(sellLimit, reach, 0)], [M + 3 * MIN - 1, M + 2 * MIN + 1]);
  assert.deepEqual([rankOf(sl), rankOf(order()), rankOf(tp)], [0, 1, 2]);
  assert.deepEqual(fillLineOf(sl, M + 2 * MIN, 98, 0, M + 3 * MIN).book, 'exit');
});

test('an account down to what its positions need to stay open is liquidated at the hour’s worst — when the count is asked to', () => {
  const t = M;
  const lines = [{ id: 'book:in:1', coin: 'BTC', t, what: 'order', side: 'buy', price: '100', size: '900', fee: '0', realised: '0', after: '0', book: 'entry' }];
  // 900 BTC at 100 on 10 000 of money: 9× at a market of 10× most. The next hour’s low at 90 loses all of it and more.
  const markets = { marks: () => [{ t, o: 100, h: 100, l: 100, c: 100 }, { t: t + 3_600_000, o: 100, h: 100, l: 90, c: 95 }], maxLeverage: () => 10 };
  const off = practiceReplayOf(lines, 0, markets, { until: t + 2 * 3_600_000 });
  const on = practiceReplayOf(lines, 0, markets, { until: t + 2 * 3_600_000, liquidate: true });
  assert.deepEqual([off.trades.length, off.open], [0, ['BTC']]);
  assert.deepEqual([on.trades.length, on.open], [1, []]);
  assert.ok(on.trades[0].net < -8_000, String(on.trades[0].net));
});

test('in the minute an order was cancelled in, a level against the player still fills, one in the player’s favour does not — by the position, not the kind', () => {
  const tp = order({ kind: 'take_profit', side: 'sell', size: null, px: null, trigger: 110, reduceOnly: true });
  const sl = order({ kind: 'stop_loss', side: 'sell', size: null, px: null, trigger: 90, reduceOnly: true });
  // Both are the market's to the minute of the cancel; in it, the take profit — in the player’s favour — does not fill.
  assert.deepEqual(windowOf(tp, M + 10 * MIN, M + 3 * MIN + 2_000), { from: M + MIN, to: M + 3 * MIN });
  assert.deepEqual(windowOf(sl, M + 10 * MIN, M + 3 * MIN + 2_000), { from: M + MIN, to: M + 3 * MIN });
  assert.deepEqual([favourableAt(tp, 1), favourableAt(sl, 1)], [true, false]);
  assert.deepEqual([deadAt(tp, 0), deadAt(tp, -1), deadAt(tp, 1)], [true, true, false], 'an order that only closes, with nothing of the other side to close, does not fill');
});

test('a gap past a stop fills at the open — never at the stop inside a range the market opened beyond', () => {
  const sl = order({ kind: 'stop_loss', side: 'sell', size: null, px: null, trigger: 95, reduceOnly: true });
  // Closed at 100, opened at 90, back up to 96: the range holds 95, but the market was past it from the open.
  const candles = [minute(M + MIN, 99, 101, 100, 100), minute(M + 2 * MIN, 89, 96, 90, 95)];
  assert.equal(reachOf(sl, candles, M + MIN, M + 2 * MIN).price, 90);
});

test('a trigger on the wrong side of the market is not taken; a limit at the mid rests', () => {
  const mid = 100;
  const t = (kind, side, trigger) => order({ kind, side, size: null, px: null, trigger, reduceOnly: true });
  assert.deepEqual([triggerSide(t('stop_loss', 'sell', 99), mid), triggerSide(t('stop_loss', 'sell', 101), mid), triggerSide(t('take_profit', 'sell', 101), mid), triggerSide(t('take_profit', 'sell', 99), mid)], [true, false, true, false]);
  assert.deepEqual([triggerSide(order({ kind: 'stop', trigger: 101, px: null }), mid), triggerSide(order({ kind: 'stop', trigger: 99, px: null }), mid)], [true, false], 'a buy stop over the market only');
  assert.equal(throughNow(order({ px: 100 }), mid), false);
});

test('a position’s liquidation price: where its account is down to half the margin at the market’s leverage', () => {
  const px = liquidationPrice({ size: 900, price: 100 }, 10_000, 0, 10);
  const value = 10_000 + 900 * (px - 100);
  assert.ok(Math.abs(value - (900 * px) / 20) < 1e-6, String(px));
  assert.equal(liquidationPrice({ size: 1, price: 100 }, 10_000, 0, 10), null, 'a long its account outlives to zero');
  assert.ok(liquidationPrice({ size: -900, price: 100 }, 10_000, 0, 10) > 100, 'a short’s is over the price');
});

test('a fill past what the account can hold is not counted — the position and every fill after it are', () => {
  const t = M;
  const fill = (id, at, side, price, size, book) => ({ id, coin: 'BTC', t: at, what: 'order', side, price: String(price), size: String(size), fee: '0', realised: '0', after: '0', book });
  const markets = { marks: () => [], maxLeverage: () => 10 };
  const r = practiceReplayOf([fill('a', t, 'buy', 100, 1, 'entry'), fill('big', t + MIN, 'buy', 100, 10_000, 'entry'), fill('out', t + 2 * MIN, 'sell', 110, 1, 'exit')], 0, markets, { until: t + 3 * MIN });
  assert.deepEqual([r.capped, r.trades.length, Math.round(r.trades[0].net)], [1, 1, 10]);
});
