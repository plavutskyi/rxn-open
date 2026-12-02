/**
 * The algorithms, pure: the rate they pay, the request budget they keep off, a chase's steps, a
 * scale's ladder, a TP/SL ladder, breakeven, and the terminal's keys.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { RYNTRA_FEE_TENTHS, RYNTRA_GROWTH_TENTHS, ryntraTenthsFor } from '../../../engine/ticket.ts';
import { ALGO_PASSIVE_TENTHS, algoPassiveTenths } from './fee.ts';
import { budgetWords, cancelsLeft, isRateLimited, maySpend, parseRateLimit, requestsLeft, RESERVE } from './budget.ts';
import { chasePrice, crossed, defaultCap, filledOf, MAX_MOVES, MOVE_EVERY_MS, nextStep, remaining, startPrice, takePrice, underMinimum } from './chase.ts';
import { scaleAverage, scaleOrders, scaleQuote, scaleRungs } from './scale.ts';
import { breakevenPrice, ladderOrders } from './position.ts';
import { quoteOrder } from '../tools/quote.ts';
import { parseMarkets } from '../../../engine/info.ts';
import { bindHotkey, hotkeyOf, HOTKEYS_DEFAULT, keyLabel, sanitizeHotkeys } from '../hotkeys.ts';

const META = [
  { universe: [{ name: 'ETH', szDecimals: 4, maxLeverage: 25 }] },
  [{ markPx: '4000', midPx: '4000', oraclePx: '4000', funding: '0.0000125', openInterest: '1000', prevDayPx: '3900', dayNtlVlm: '500000000' }],
];
const ETH = parseMarkets(META)[0];
const BOOK = { bids: Array.from({ length: 20 }, (_, i) => ({ price: 3999.9 - i * 0.1, size: 5 })), asks: Array.from({ length: 20 }, (_, i) => ({ price: 4000.1 + i * 0.1, size: 5 })) };
const RATES = { taker: 0.00045, maker: 0.00015, builderRides: true };

/* ------------------------------------------------------------- the rate -- */

test('1 bp on what an algorithm rests, the market’s rate where lower; by hand post-only stays 0, the rest unchanged', () => {
  assert.equal(ALGO_PASSIVE_TENTHS, 10);
  assert.equal(algoPassiveTenths(false), 10);
  assert.equal(algoPassiveTenths(true), RYNTRA_GROWTH_TENTHS, 'growth mode: 0.5 bps, never 1 bp above the market');
  /* The engine's rates are the same as before the rate of algorithms. */
  assert.deepEqual(RYNTRA_FEE_TENTHS, { order: 20, maker: 0 });
  assert.equal(ryntraTenthsFor('limit', 'Alo'), 0);
  assert.equal(ryntraTenthsFor('market', 'Ioc'), 20);
  assert.equal(ryntraTenthsFor('market', 'Ioc', true), 5);
});

test('the quote: an algorithm’s post-only order counts 1 bp before the button; the same order by hand counts 0', () => {
  const order = { coin: 'ETH', side: 'long', type: 'limit', tif: 'Alo', price: 3999.9, size: { coins: 0.01 }, leverage: 5, margin: 'isolated' };
  const hand = quoteOrder({ request: order, market: ETH, account: null, rates: RATES, book: BOOK });
  const algo = quoteOrder({ request: { ...order, algo: true }, market: ETH, account: null, rates: RATES, book: BOOK });
  assert.equal(hand.ryntraTenths, 0);
  assert.equal(hand.ticket.ryntraFee, 0);
  assert.equal(algo.ryntraTenths, 10);
  assert.ok(Math.abs(algo.ticket.ryntraFee - 0.01 * 3999.9 * 0.0001) < 1e-9, 'Fee: 0.01 % of the value');
  assert.equal(quoteOrder({ request: { ...order, algo: true }, market: { ...ETH, growth: true }, account: null, rates: RATES, book: BOOK }).ryntraTenths, 5);
  /* `algo` on an order that takes changes nothing: the order's own rate. */
  assert.equal(quoteOrder({ request: { ...order, type: 'market', tif: undefined, algo: true }, market: ETH, account: null, rates: RATES, book: BOOK }).ryntraTenths, 20);
  assert.equal(quoteOrder({ request: { ...order, algo: true }, market: ETH, account: null, rates: { ...RATES, builderRides: false }, book: BOOK }).ryntraTenths, 0);
});

/* ----------------------------------------------------------- the budget -- */

test('the request budget: 10 000 plus a request a dollar, the reserve never spent, cancels on their own limit', () => {
  const limit = parseRateLimit({ cumVlm: '1585.43', nRequestsUsed: 645, nRequestsCap: 11585, nRequestsSurplus: 0 });
  assert.deepEqual(limit, { cap: 11585, used: 645, surplus: 0, volume: 1585.43 });
  assert.equal(requestsLeft(limit), 10940);
  assert.equal(cancelsLeft(limit), Math.min(11585 + 100_000, 11585 * 2) - 645);
  assert.deepEqual(maySpend({ limit, spent: 0 }, 5), { ok: true });
  const low = { cap: 10_000, used: 10_000 - RESERVE - 3, surplus: 0, volume: 0 };
  assert.deepEqual(maySpend({ limit: low, spent: 0 }, 3), { ok: true });
  const stop = maySpend({ limit: low, spent: 1 }, 3);
  assert.equal(stop.ok, false);
  assert.equal(stop.code, 'BUDGET_RESERVE');
  assert.match(budgetWords(stop), /kept for the Guard and Panic/);
  assert.equal(maySpend({ limit: null, spent: 0 }, 1).code, 'BUDGET_UNREAD', 'not read: an algorithm does not start blind');
  assert.equal(parseRateLimit({}), null);
  assert.equal(isRateLimited('Too many cumulative requests sent (11585 > 11585) for cumulative volume traded $1585.43.'), true);
  assert.equal(isRateLimited('Order has invalid price.'), false);
});

/* ------------------------------------------------------------ the chase -- */

const plan = (over = {}) => ({ coin: 'ETH', side: 'long', total: 0.01, szDecimals: 4, reduceOnly: false, cap: 4040, takeAt: null, ...over });
const now = (over = {}) => ({ plan: plan(), filled: 0, resting: 3999.9, moves: 0, lastMoveAt: 0, now: 10_000, bestBid: 3999.9, bestAsk: 4000.1, ...over });

test('a chase rests at the best price of its side, never past its worst price and never through the book', () => {
  assert.equal(chasePrice('long', 3999.9, 4000.1, 4040, 4), 3999.9);
  assert.equal(chasePrice('short', 3999.9, 4000.1, 3960, 4), 4000.1);
  assert.equal(chasePrice('long', 4050, 4050.2, 4040, 4), 4040, 'held at the worst price');
  assert.equal(chasePrice('short', 3950, 3950.2, 3960, 4), 3960);
  assert.equal(chasePrice('long', 4000, 4000, 4040, 4), null, 'a crossed book is no book');
  assert.equal(chasePrice('long', null, 4000, 4040, 4), null);
  assert.equal(defaultCap('long', 4000, 4), 4040);
  assert.equal(defaultCap('short', 4000, 4), 3960);
});

test('a chase moves only when the book went past it, once a second, up to its moves; done when filled', () => {
  assert.deepEqual(nextStep(now()), { kind: 'wait' }, 'at the best already');
  assert.deepEqual(nextStep(now({ bestBid: 3999.7, bestAsk: 3999.9 })), { kind: 'wait' }, 'the bid fell under it: it is the best, it waits');
  assert.deepEqual(nextStep(now({ bestBid: 4000.3, bestAsk: 4000.5 })), { kind: 'move', price: '4000.3', size: '0.01' });
  assert.deepEqual(nextStep(now({ bestBid: 4000.3, bestAsk: 4000.5, lastMoveAt: 10_000 - MOVE_EVERY_MS + 1 })), { kind: 'wait' });
  assert.deepEqual(nextStep(now({ bestBid: 4000.3, bestAsk: 4000.5, moves: MAX_MOVES })), { kind: 'stop', code: 'MOVES' });
  assert.deepEqual(nextStep(now({ plan: plan({ takeAt: 20_000 }), bestBid: 4000.3, bestAsk: 4000.5, moves: MAX_MOVES })), { kind: 'wait' }, 'out of moves, it rests until its take');
  assert.deepEqual(nextStep(now({ resting: 4040, bestBid: 4050, bestAsk: 4050.2 })), { kind: 'wait' }, 'held at the worst price, it rests');
  assert.deepEqual(nextStep(now({ resting: null })), { kind: 'place', price: '3999.9', size: '0.01' });
  assert.deepEqual(nextStep(now({ filled: 0.01 })), { kind: 'done' });
  assert.deepEqual(nextStep(now({ filled: 0.00995 })), { kind: 'done' }, 'less than a lot left');
  assert.deepEqual(nextStep(now({ plan: plan({ takeAt: 9_000 }), filled: 0.004 })), { kind: 'take', size: '0.006' });
  assert.deepEqual(nextStep(now({ plan: plan({ side: 'short', cap: 3960 }), resting: 4000.1, bestBid: 3999.5, bestAsk: 3999.7 })), { kind: 'move', price: '3999.7', size: '0.01' });
  /* A part fill left $8: no order can carry it — the order resting stays, nothing is moved or taken (testnet, 02.11). */
  assert.deepEqual(nextStep(now({ filled: 0.008, bestBid: 4000.3, bestAsk: 4000.5 })), { kind: 'short' });
  assert.deepEqual(nextStep(now({ plan: plan({ takeAt: 9_000 }), filled: 0.008 })), { kind: 'short' });
  assert.deepEqual(nextStep(now({ plan: plan({ reduceOnly: true }), filled: 0.008, bestBid: 4000.3, bestAsk: 4000.5 })), { kind: 'move', price: '4000.3', size: '0.002' }, 'what only reduces has no minimum');
});

test('what is left is never more than asked: filled read off the final order, cut to the lot', () => {
  assert.equal(remaining(0.01, 0.0037, 4), '0.0063');
  assert.equal(remaining(0.01, 0.01, 4), '0');
  assert.equal(remaining(0.01, 0.011, 4), '0');
  assert.equal(filledOf({ originalSize: 0.006, size: 0.002, status: 'canceled' }), 0.004);
  assert.equal(filledOf({ originalSize: 0.006, size: 0.006, status: 'filled' }), 0.006, 'a filled order reports its rest as it stood');
  assert.equal(takePrice('long', 4080, 4040, 4), '4040', 'the rest goes no further than the worst price');
  assert.equal(takePrice('short', 3920, 3960, 4), '3960');
  assert.equal(crossed('Post only order would have immediately matched, bbo was 4000.1@4000.2.'), true);
  /* RXN's own check before it goes: a price at a middle read a moment after the top is placed again, not the end. */
  assert.equal(crossed(null, ['POST_ONLY_CROSSES']), true);
  /* The first order: the best price within the worst, never at a middle that lags the top. */
  assert.equal(startPrice('long', 4000, 4000.2, 4040, 4000.1, 4), 4000);
  assert.equal(startPrice('long', 4000, 4000.2, 4040, 4000, 4), 3999.9);
  assert.equal(startPrice('short', 4000, 4000.2, 3960, 4000.2, 4), 4000.3);
  assert.equal(startPrice('long', 4000, 4000.2, 3990, 3999, 4), 3990, 'the worst price below both holds');
  assert.equal(startPrice('long', 4000, 4000.2, 4040, null, 4), 4000);
  assert.equal(startPrice('long', null, 4000.2, 4040, 4000.1, 4), null);
  assert.equal(crossed(null, ['NOT_ENOUGH']), false);
  assert.equal(crossed('Insufficient margin to place order.'), false);
  assert.equal(underMinimum({ reduceOnly: false }, '0.0008', 2297.2), true, 'testnet, 02.11: 0.0008 ETH left after a part fill is $1.84');
  assert.equal(underMinimum({ reduceOnly: true }, '0.0008', 2297.2), false);
  assert.equal(underMinimum({ reduceOnly: false }, '0.005', 2297.2), false);
});

/* ------------------------------------------------------------ the scale -- */

test('a scale: rungs from one price to the other, sizes that add up, each over $10, all resting', () => {
  const even = scaleRungs({ side: 'long', total: 0.05, from: 3990, to: 3950, count: 5, shape: 'even', reduceOnly: false }, 4, 3999.9, 4000.1);
  assert.equal(even.problem, null);
  assert.deepEqual(even.rungs.map((r) => r.price), ['3990', '3980', '3970', '3960', '3950']);
  assert.deepEqual(even.rungs.map((r) => r.size), ['0.01', '0.01', '0.01', '0.01', '0.01']);
  const rising = scaleRungs({ side: 'long', total: 0.0181, from: 3990, to: 3950, count: 3, shape: 'rising', reduceOnly: false }, 4, 3999.9, 4000.1);
  assert.deepEqual(rising.rungs.map((r) => r.size), ['0.003', '0.006', '0.0091'], 'one, two, three parts; the last takes the cut');
  assert.equal(rising.rungs.reduce((a, r) => a + Number(r.size), 0).toFixed(4), '0.0181');
  assert.equal(scaleRungs({ side: 'long', total: 0.01, from: 3990, to: 3950, count: 5, shape: 'even', reduceOnly: false }, 4, 3999.9, 4000.1).problem, 'BELOW_MINIMUM');
  assert.equal(scaleRungs({ side: 'long', total: 0.05, from: 4010, to: 3950, count: 5, shape: 'even', reduceOnly: false }, 4, 3999.9, 4000.1).problem, 'CROSSES');
  assert.equal(scaleRungs({ side: 'short', total: 0.05, from: 4010, to: 4050, count: 5, shape: 'even', reduceOnly: false }, 4, 3999.9, 4000.1).problem, null);
  assert.equal(scaleAverage({ from: 3990, to: 3950, count: 5, shape: 'even' }), 3970);
  const orders = scaleOrders(even, { side: 'long', reduceOnly: false }, { asset: 1, coin: 'ETH', szDecimals: 4 });
  assert.ok(orders.every((o) => o.kind.limit.tif === 'Alo' && o.isBuy && !o.reduceOnly));
});

test('a scale’s quote is the ticket’s at its average at 1 bp; a scale by margin lays out what that margin buys', () => {
  const q = scaleQuote({ coin: 'ETH', side: 'long', size: { margin: 20 }, from: 3990, to: 3950, count: 3, shape: 'even', leverage: 10, margin: 'isolated' }, ETH, null, RATES, BOOK);
  assert.equal(q.problem, null);
  assert.equal(q.quote.ryntraTenths, 10);
  assert.ok(q.quote.ticket.total <= 20 + 1e-9, 'never more than the margin named');
  assert.equal(q.ladder.rungs.length, 3);
});

/* ---------------------------------------------------- the position's tools -- */

test('a TP or SL ladder: parts of the position at their triggers, the whole of it in all, on the right side', () => {
  const market = { asset: 1, coin: 'ETH', szDecimals: 4 };
  const tp = ladderOrders(market, 0.0101, 'tp', [{ price: 4100, share: 0.5 }, { price: 4200, share: 0.5 }], [4000]);
  assert.equal(tp.problem, null);
  assert.deepEqual(tp.orders.map((o) => o.size), ['0.005', '0.0051']);
  assert.ok(tp.orders.every((o) => o.reduceOnly && !o.isBuy && o.kind.trigger.tpsl === 'tp' && o.kind.trigger.isMarket));
  assert.equal(ladderOrders(market, 0.01, 'tp', [{ price: 3990, share: 1 }], [4000]).problem, 'TP_SIDE');
  assert.equal(ladderOrders(market, -0.01, 'sl', [{ price: 3990, share: 1 }], [4000]).problem, 'SL_SIDE', 'a short’s stop stands above');
  assert.equal(ladderOrders(market, 0.01, 'sl', [{ price: 3900, share: 0.5 }, { price: 3800, share: 0.4 }], [4000]).problem, 'LADDER_SHARE');
  assert.equal(ladderOrders(market, 0.0001, 'sl', [{ price: 3900, share: 0.5 }, { price: 3800, share: 0.5 }], [4000]).problem, 'SIZE');
});

test('breakeven: the entry past both fees, rounded away from a loss', () => {
  const long = breakevenPrice(true, 4000, 0.00065, 4);
  assert.ok(long >= 4000 * (1 + 2 * 0.00065) - 1e-6);
  assert.equal(long, 4005.2);
  const short = breakevenPrice(false, 4000, 0.00065, 4);
  assert.ok(short <= 4000 * (1 - 2 * 0.00065));
  assert.equal(breakevenPrice(true, null, 0.00065, 4), null);
  assert.ok(breakevenPrice(true, 0.123456, 0.00065, 0) >= 0.123456 * 1.0013);
});

/* -------------------------------------------------------------- the keys -- */

test('keys: plain letters by their place, never with a modifier or held; one action per key; a person’s own kept clean', () => {
  const press = (code, over = {}) => ({ code, ctrl: false, alt: false, meta: false, shift: false, repeat: false, ...over });
  assert.equal(hotkeyOf(HOTKEYS_DEFAULT, press('KeyB')), 'chaseBuy');
  assert.equal(hotkeyOf(HOTKEYS_DEFAULT, press('KeyB', { shift: true })), null, 'Shift belongs to the desk’s keys');
  assert.equal(hotkeyOf(HOTKEYS_DEFAULT, press('KeyB', { ctrl: true })), null);
  assert.equal(hotkeyOf(HOTKEYS_DEFAULT, press('KeyB', { repeat: true })), null);
  const moved = bindHotkey(HOTKEYS_DEFAULT, 'flatten', 'KeyB');
  assert.equal(moved.flatten, 'KeyB');
  assert.equal(moved.chaseBuy, undefined, 'the key left the action that had it');
  assert.equal(bindHotkey(HOTKEYS_DEFAULT, 'flatten', 'Escape').flatten, undefined);
  assert.equal(bindHotkey(HOTKEYS_DEFAULT, 'flatten', 'Space').flatten, undefined, 'Space presses the focused button');
  assert.equal(bindHotkey(HOTKEYS_DEFAULT, 'flatten', 'Tab').flatten, undefined, 'Tab moves the focus');
  assert.deepEqual(sanitizeHotkeys({ chaseBuy: 'KeyQ', chaseSell: 'KeyQ', flip: 'ControlLeft', bogus: 'KeyZ' }), { chaseBuy: 'KeyQ' });
  assert.deepEqual(sanitizeHotkeys(null), HOTKEYS_DEFAULT);
  assert.equal(keyLabel('KeyB'), 'B');
  assert.equal(keyLabel('ArrowUp'), '↑');
});
