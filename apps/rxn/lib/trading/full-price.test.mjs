// The full price before the button — the book walked level by level, the slippage from the middle, both fees on
// what fills, all in. The edges: a book thinner than the size, a market order's 2 % bound as it is sent, a resting limit,
// a limit priced through the book, post-only that would cross, a chase at its worst price, a scale rung by rung, a crossed
// or stale level, a stop counted where it fires, the sizes compared at the market's rates.
import assert from 'node:assert/strict';
import test from 'node:test';

import { marketLimitPrice } from '../../engine/market.ts';
import { bookMid, bpsWord, compareSizes, fullPrice, meetingOf, orderFullPrice, usdUp, walkBook } from './full-price.ts';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const rates = { takerRate: 0.00045, makerRate: 0.00015, rxnRate: 0.0002, rxnMarketRate: 0.0002 };
const fees = { takerRate: 0.00045, makerRate: 0.00015, rxnRate: 0.0002 };
// Middle 100: bid 99.9, ask 100.1.
const book = {
  bids: [
    { price: 99.9, size: 1 },
    { price: 99.8, size: 2 },
    { price: 99.0, size: 10 },
  ],
  asks: [
    { price: 100.1, size: 1 },
    { price: 100.2, size: 2 },
    { price: 101.0, size: 10 },
  ],
};
const market = (side, coins, orderMid = 100, szDecimals = 2) => ({ side, type: 'market', coins, orderMid, szDecimals });
const take = { kind: 'take', bound: null };

test('the middle is half-way between the best bid and the best ask; without both, none', () => {
  close(bookMid(book), 100);
  assert.equal(bookMid({ bids: [], asks: book.asks }), null);
  assert.equal(bookMid({ bids: [{ price: 101, size: 1 }], asks: [{ price: 100, size: 1 }] }), null, 'a crossed top is no middle');
  assert.equal(bookMid(null), null);
});

test('a buy of one level fills at the best ask: half the spread is the slippage, both fees on the fill', () => {
  const p = fullPrice({ side: 'long', book, coins: 1, how: take, ...fees });
  assert.equal(p.ok, true);
  close(p.average, 100.1);
  close(p.slippageUsd, 0.1);
  close(p.slippageBps, 10);
  close(p.exchangeUsd, 100.1 * 0.00045, 1e-12);
  close(p.rxnUsd, 100.1 * 0.0002, 1e-12);
  close(p.allInUsd, 0.1 + 100.1 * 0.00065, 1e-12);
  close(p.allInBps, (p.allInUsd / 100) * 10_000);
  assert.equal(p.maker, false);
  assert.equal(p.taken, 1);
});

test('a buy across three levels: the average is the walk of the book, by hand', () => {
  const p = fullPrice({ side: 'long', book, coins: 5, how: take, ...fees });
  const cost = 1 * 100.1 + 2 * 100.2 + 2 * 101.0;
  close(p.average, cost / 5);
  close(p.slippageUsd, cost - 5 * 100);
  close(p.exchangeUsd, cost * 0.00045, 1e-12);
});

test('a sell walks the bids: the slippage is below the middle, never a gain', () => {
  const p = fullPrice({ side: 'short', book, coins: 3, how: take, ...fees });
  const cost = 1 * 99.9 + 2 * 99.8;
  close(p.average, cost / 3);
  close(p.slippageUsd, 300 - cost);
  assert.ok(p.slippageUsd > 0);
});

test('a size the visible book does not hold is «too thin» — nothing extrapolated', () => {
  assert.deepEqual(fullPrice({ side: 'long', book, coins: 13.0001, how: take, ...fees }), { ok: false, why: 'THIN' });
  assert.equal(fullPrice({ side: 'long', book, coins: 13, how: take, ...fees }).ok, true, 'exactly the whole side fills');
  assert.deepEqual(fullPrice({ side: 'long', book: { bids: book.bids, asks: [] }, coins: 1, how: take, ...fees }), { ok: false, why: 'NO_BOOK' });
  assert.deepEqual(fullPrice({ side: 'long', book, coins: 0, how: take, ...fees }), { ok: false, why: 'NO_SIZE' });
  assert.deepEqual(fullPrice({ side: 'long', book, coins: Number.NaN, how: take, ...fees }), { ok: false, why: 'NO_SIZE' });
});

test('a market order goes 2 % from the middle at most, rounded as it is sent: what lies past it does not fill — «too thin»', () => {
  const steep = { bids: book.bids, asks: [{ price: 100.1, size: 1 }, { price: 103, size: 50 }] };
  assert.deepEqual(orderFullPrice(market('long', 2), steep, rates), { ok: false, why: 'THIN' });
  assert.equal(orderFullPrice(market('long', 1), steep, rates).ok, true);
  // The bound is taken from the middle the order is sent with, not the book's.
  assert.equal(orderFullPrice(market('long', 2, 101), steep, rates).ok, true, '101 × 1.02 = 103.02 reaches the second level');
  // Rounded as the wire rounds it (five significant figures): 12 345.67 × 1.02 = 12 592.58 → 12 593 on the wire.
  const meeting = meetingOf(market('long', 1, 12_345.67, 2), 12_345.67, rates);
  assert.equal(meeting.how.bound, Number(marketLimitPrice(12_345.67, true, 2)));
  // No middle at all: none.
  assert.equal(meetingOf(market('long', 1, null), null, rates), null);
});

test('levels with no size or no price are skipped, not counted', () => {
  const holes = { bids: book.bids, asks: [{ price: 100.1, size: 0 }, { price: Number.NaN, size: 5 }, { price: 100.3, size: 5 }] };
  const p = fullPrice({ side: 'long', book: holes, coins: 2, how: take, ...fees });
  close(p.average, 100.3);
});

test('a level better than the middle counts no gain: the slippage is never below zero', () => {
  // A stale ask under the middle behind a newer top (the book a moment behind): its price is not counted as a gain.
  const stale = { bids: [{ price: 99.9, size: 1 }], asks: [{ price: 100.1, size: 0.001 }, { price: 99.0, size: 5 }] };
  const p = fullPrice({ side: 'long', book: stale, coins: 1, how: take, ...fees });
  assert.ok(p.average < 100, 'the walk itself comes out under the middle');
  assert.equal(p.slippageUsd, 0);
  const r = fullPrice({ side: 'long', book, coins: 1, how: { kind: 'limit', price: 99.5 }, ...fees });
  assert.equal(r.slippageUsd, 0, 'a bid resting under the middle gains nothing in the count');
});

test('post-only and a resting limit: no slippage, the maker fee, RXN’s rate as the order carries it', () => {
  const alo = { side: 'long', type: 'limit', tif: 'Alo', coins: 2, price: 99.9, orderMid: 100, szDecimals: 2 };
  const p = orderFullPrice(alo, book, { ...rates, rxnRate: 0 });
  assert.equal(p.slippageUsd, 0);
  assert.equal(p.maker, true);
  assert.equal(p.taken, 0);
  close(p.exchangeUsd, 2 * 99.9 * 0.00015, 1e-12);
  assert.equal(p.rxnUsd, 0);
  close(p.average, 99.9);
  // A Gtc limit under the ask rests the same: maker.
  assert.equal(orderFullPrice({ ...alo, tif: 'Gtc' }, book, rates).maker, true);
  // A maker rebate is the fee as Hyperliquid pays it.
  assert.ok(orderFullPrice(alo, book, { ...rates, makerRate: -0.00002, rxnRate: 0 }).exchangeUsd < 0);
});

test('post-only the book would cross is refused by Hyperliquid: no price, never a taker fill', () => {
  const alo = { side: 'long', type: 'limit', tif: 'Alo', coins: 2, price: 100.1, orderMid: 100, szDecimals: 2 };
  assert.deepEqual(orderFullPrice(alo, book, rates), { ok: false, why: 'CROSSES' });
  assert.deepEqual(orderFullPrice({ ...alo, side: 'short', price: 99.9 }, book, rates), { ok: false, why: 'CROSSES' });
});

test('a limit priced through the book takes what is there at its price or better, and rests the rest at its price', () => {
  const p = fullPrice({ side: 'long', book, coins: 5, how: { kind: 'limit', price: 100.5 }, ...fees });
  const taken = 1 * 100.1 + 2 * 100.2;
  close(p.taken, 3 / 5);
  assert.equal(p.maker, false);
  // The taken part slips from the middle; the resting part is counted at its price, worse than the middle by 0.5.
  close(p.slippageUsd, taken - 300 + 2 * 0.5);
  close(p.exchangeUsd, taken * 0.00045 + 2 * 100.5 * 0.00015, 1e-12);
  close(p.rxnUsd, (taken + 2 * 100.5) * 0.0002, 1e-12);
  // A limit that takes every visible level and is still short: what lies beyond is not known.
  assert.deepEqual(fullPrice({ side: 'long', book, coins: 20, how: { kind: 'limit', price: 150 }, ...fees }), { ok: false, why: 'THIN' });
});

test('an IOC limit fills only to its price: past it, «too thin»', () => {
  const order = { side: 'long', type: 'limit', tif: 'Ioc', coins: 2, price: 100.15, orderMid: 100, szDecimals: 2 };
  assert.deepEqual(orderFullPrice(order, book, rates), { ok: false, why: 'THIN' });
  assert.equal(orderFullPrice({ ...order, coins: 1 }, book, rates).ok, true);
});

test('a chase is counted at its worst price — and with «take», all of it at the rates of an order that takes', () => {
  const chase = { side: 'long', type: 'chase', coins: 2, cap: 101, take: false, orderMid: 100, szDecimals: 2 };
  const algo = { ...rates, rxnRate: 0.0001 };
  const p = orderFullPrice(chase, book, algo);
  // Its first order rests at the best bid, but it may follow the book up to 101: one point a coin over the middle.
  close(p.slippageUsd, 2 * 1);
  close(p.exchangeUsd, 2 * 101 * 0.00015, 1e-12);
  close(p.rxnUsd, 2 * 101 * 0.0001, 1e-12);
  const t = orderFullPrice({ ...chase, take: true }, book, algo);
  close(t.exchangeUsd, 2 * 101 * 0.00045, 1e-12);
  close(t.rxnUsd, 2 * 101 * 0.0002, 1e-12);
  assert.ok(t.allInUsd > p.allInUsd);
  assert.equal(orderFullPrice({ ...chase, cap: null }, book, algo).ok, false);
});

test('a scale counts each rung’s distance over the middle — rungs under it do not net it away', () => {
  const tight = { bids: [{ price: 99, size: 5 }], asks: [{ price: 101, size: 5 }] };
  const scale = { side: 'long', type: 'scale', coins: 2, rungs: [{ price: 100.5, coins: 1 }, { price: 99.5, coins: 1 }], orderMid: 100, szDecimals: 2 };
  const p = orderFullPrice(scale, tight, { ...rates, rxnRate: 0.0001 });
  close(p.average, 100);
  close(p.slippageUsd, 0.5, 1e-12);
  assert.equal(p.maker, true);
  assert.deepEqual(orderFullPrice({ ...scale, rungs: [{ price: 101, coins: 1 }, { price: 99.5, coins: 1 }] }, tight, rates), { ok: false, why: 'CROSSES' });
});

test('a stop is counted on today’s book as if it fired now, at the dearer of its trigger and the middle', () => {
  const stop = { side: 'long', type: 'stop', coins: 1, trigger: 120, stopMarket: true, price: null, orderMid: 100, szDecimals: 2 };
  assert.equal(meetingOf(stop, 100, rates).at, 120);
  const p = orderFullPrice(stop, book, rates);
  const now = orderFullPrice(market('long', 1), book, rates);
  close(p.allInBps, now.allInBps, 1e-9);
  close(p.allInUsd, now.allInUsd * 1.2, 1e-9);
  const down = orderFullPrice({ ...stop, side: 'short', trigger: 80 }, book, rates);
  close(down.allInUsd, orderFullPrice(market('short', 1), book, rates).allInUsd, 1e-9);
  // A stop-limit is counted at its limit; with none, none.
  assert.equal(meetingOf({ ...stop, stopMarket: false, price: 125 }, 100, rates).at, 125);
  assert.equal(meetingOf({ ...stop, stopMarket: false, price: null }, 100, rates), null);
});

test('the sizes compared: $1K, $100K, $1M at the market, at the rate of an order that takes, each «too thin» on its own', () => {
  const deep = {
    bids: [{ price: 99.99, size: 2000 }],
    asks: [
      { price: 100.01, size: 500 },
      { price: 100.05, size: 1000 },
    ],
  };
  // The order itself is post-only (RXN 0): the sizes compared still carry RXN's rate on an order that takes.
  const rows = compareSizes('long', deep, 100, 2, { ...rates, rxnRate: 0 });
  assert.deepEqual(
    rows.map((r) => r.usd),
    [1_000, 100_000, 1_000_000],
  );
  assert.equal(rows[0].price.ok, true);
  close(rows[0].price.slippageBps, 1, 1e-6);
  close(rows[0].price.rxnBps, (2 * 100.01) / 100, 1e-9);
  assert.equal(rows[1].price.ok, true);
  close(rows[1].price.average, (500 * 100.01 + 500 * 100.05) / 1000);
  assert.deepEqual(rows[2].price, { ok: false, why: 'THIN' });
  assert.ok(rows[1].price.allInBps > rows[0].price.allInBps, 'a bigger size never costs fewer bps on the same book');
  assert.ok(compareSizes('long', null, 100, 2, rates).every((r) => !r.price.ok));
});

test('a rate not known gives no figure — never a kinder one', () => {
  assert.deepEqual(fullPrice({ side: 'long', book, coins: 1, how: take, takerRate: Number.NaN, makerRate: 0, rxnRate: 0 }), { ok: false, why: 'NO_RATE' });
  assert.deepEqual(fullPrice({ side: 'long', book, coins: 1, how: take, takerRate: 0.00045, makerRate: 0, rxnRate: Number.POSITIVE_INFINITY }), { ok: false, why: 'NO_RATE' });
});

test('the words round up: the figure said is never the smaller one', () => {
  assert.equal(bpsWord(4.61), '4.7 bps');
  assert.equal(bpsWord(4.6), '4.6 bps');
  assert.equal(bpsWord(0.50002), '0.5 bps', 'a 0.5 bps fee taken on the fill, said against the reference price, reads as its rate');
  assert.equal(bpsWord(0.90032), '0.9 bps');
  assert.equal(bpsWord(0.51), '0.6 bps', 'a real excess still rounds up');
  assert.equal(bpsWord(0), '0.0 bps');
  assert.equal(bpsWord(-0.25), '−0.2 bps', 'a rebate rounds toward zero: the smaller gain');
  assert.equal(usdUp(0.4612), '$0.462');
  assert.equal(usdUp(0.9996), '$1.00');
  assert.equal(usdUp(1204.501), '$1,204.51');
  assert.equal(usdUp(12), '$12.00');
});

test('walking the book stops at the bound and says when the side ran out', () => {
  assert.deepEqual(walkBook(book.asks, 5, true, 100.15), { coins: 1, cost: 100.1, exhausted: false });
  const all = walkBook(book.asks, 20, true, null);
  assert.equal(all.exhausted, true);
  close(all.coins, 13);
});
