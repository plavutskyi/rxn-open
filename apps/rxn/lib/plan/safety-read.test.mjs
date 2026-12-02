import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dropSent, fillsAtOnce, forgetSent, heldOf, limitTakes, noteSent, openingOf, orderRiskOf, safetyBookAt, safetyBookOf, safetyNow, SENT_KEPT_MS, sentFor, warmSafetyBook } from './safety-read.ts';
import { FILLS_KEPT as FILLS_READ } from '../trading/account.ts';
import { lossPerCoin, sanitizeRules } from '../../engine/plan.ts';
import { quotedPlanOrder } from '../../components/trading/ticket/plan-order.ts';

/**
 * The safety catch on the page: the fills as trades and from when they are whole, the position held, the
 * order's worst case, and the check at the press with nothing to wait for.
 */

const H = 3_600_000;
const WED = Date.UTC(2026, 10, 11, 12);
const fill = (time, side, size, startPosition, closedPnl, o = {}) => ({ coin: 'BTC', time, price: 100_000, size, side, direction: '', fee: 0.05, builderFee: 0.02, closedPnl, startPosition, hash: '0x0', orderId: time, tradeId: time, ...o });
/** A long opened and closed at a loss, `at` hours before noon. */
const lost = (at) => [fill(WED - at * H, 'buy', 0.001, 0, 0), fill(WED - at * H + 60_000, 'sell', 0.001, 0.001, -1)];

test('the fills as trades: counted once per list; fewer than a read brings — the whole history; else from the oldest held', () => {
  assert.deepEqual(safetyBookOf(null), { trades: null, wholeSince: null }, 'not read');
  const fills = [...lost(3), ...lost(2)];
  const book = safetyBookOf(fills);
  assert.equal(book.trades.length, 2);
  assert.equal(book.wholeSince, null);
  assert.equal(safetyBookOf(fills), book, 'the same list: the same count, not counted again');
  const many = Array.from({ length: FILLS_READ }, (_, i) => fill(WED - (FILLS_READ - i) * 1000, i % 2 ? 'sell' : 'buy', 0.001, i % 2 ? 0.001 : 0, 0));
  warmSafetyBook(many, null);
  assert.equal(safetyBookOf(many).wholeSince, WED - FILLS_READ * 1000, 'a full read: whole only from its oldest fill');
});

test('the position held: signed with its PnL; flat; or not read', () => {
  const account = { positions: [{ coin: 'BTC', size: -0.002, pnl: -3.5 }, { coin: 'ETH', size: 0, pnl: null }] };
  assert.deepEqual(heldOf(account, 'BTC'), { size: -0.002, pnlUsd: -3.5, valueUsd: undefined });
  assert.equal(heldOf({ positions: [{ coin: 'BTC', size: 0.01, pnl: 1, value: 1000 }] }, 'BTC').valueUsd, 1000, 'what it is worth: the round trip’s fees are counted on it');
  assert.deepEqual(heldOf(account, 'ETH'), { size: 0, pnlUsd: null });
  assert.equal(heldOf(null, 'BTC'), null);
});

test('the order’s worst case: its own stop, else the Guard’s trigger, else the margin or the account', () => {
  assert.deepEqual(orderRiskOf({ usd: 1.2, kind: 'stop' }, { entry: 100, trigger: 90, size: 1, takerRate: 0.0007 }), { usd: 1.2, kind: 'stop' }, 'its own stop first');
  const guard = orderRiskOf({ usd: 20, kind: 'margin' }, { entry: 100, trigger: 90, size: 2, takerRate: 0.0007 });
  assert.equal(guard.kind, 'guard');
  assert.ok(Math.abs(guard.usd - 2 * lossPerCoin(100, 90, 0.0007)) < 1e-9, 'the engine’s own loss per coin');
  assert.deepEqual(orderRiskOf({ usd: null, kind: 'account' }, null), { usd: null, kind: 'account' });
  assert.equal(orderRiskOf(null, null), null, 'not priced');
});

test('a side of the simple ticket carries its quote’s worst case to the rules', () => {
  const side = { quote: { leverage: 5, ticket: { reduces: false, opening: 0.001, sizeNumber: 0.001, entry: 100_000 }, atRisk: { usd: 20, kind: 'margin' } } };
  assert.deepEqual(quotedPlanOrder(side).risk, { usd: 20, kind: 'margin' });
});

test('at the press: strict holds a fourth trade of three; a close goes; the rules’ own risk is the limit', () => {
  const rules = sanitizeRules({ weeklyBudgetUsd: 20, safety: { tradesPerDay: 2, strict: true } });
  const fills = [...lost(3), ...lost(2)];
  const order = { coin: 'BTC', side: 'long', opens: true, size: 0.0001, valueUsd: 10, held: { size: 0, pnlUsd: null }, risk: { usd: 0.5, kind: 'stop' } };
  const held = safetyNow({ rules, order, fills, now: WED, offset: 0 });
  assert.equal(held.ok, false);
  assert.deepEqual(held.findings.map((f) => f.code), ['TRADES_DAY']);
  assert.equal(safetyNow({ rules, order: { ...order, opens: false }, fills, now: WED, offset: 0 }).ok, true, 'a way out always goes');
  const risky = safetyNow({ rules: sanitizeRules({ weeklyBudgetUsd: 20 }), order: { ...order, risk: { usd: 5, kind: 'stop' } }, fills: [], now: WED, offset: 0 });
  assert.deepEqual(risky.findings, [{ code: 'RISK_OVER', riskUsd: 5, limitUsd: 1, kind: 'stop' }], 'a twentieth of $20: $1 a trade');
  assert.equal(risky.ok, true, 'off strict: said, it goes');
});

test('the trades are counted ahead of a press: a press takes the counted list, or the newest one counted — never counts itself', () => {
  const owner = '0x1111111111111111111111111111111111111111';
  const first = [...lost(5)];
  warmSafetyBook(first, owner);
  const counted = safetyBookAt(first, owner);
  assert.equal(counted.fills, first);
  assert.equal(counted.book.trades.length, 1);
  /* A new list read: until the idle count lands, a press takes the newest list counted — the same object, not a new count. */
  const next = [...first, ...lost(4)];
  const behind = safetyBookAt(next, owner);
  assert.equal(behind.fills, first, 'a read behind, for the moment');
  assert.equal(behind.book, counted.book, 'nothing counted at the press');
  warmSafetyBook(next, owner);
  assert.equal(safetyBookAt(next, owner).book.trades.length, 2, 'the idle count landed');
  /* Another wallet never takes this one's trades: with none counted for it, its first press counts once. */
  const other = safetyBookAt([...lost(3)], '0x2222222222222222222222222222222222222222');
  assert.equal(other.book.trades.length, 1);
});

test('an order sent counts toward the day at once, until a fill of its market newer than at its press is counted', () => {
  forgetSent();
  const owner = '0x3333333333333333333333333333333333333333';
  const fills = [...lost(3)];
  warmSafetyBook(fills, owner);
  const order = { coin: 'BTC', side: 'long', opens: true, size: 0.001, held: { size: 0, pnlUsd: null } };
  const id = noteSent(owner, order, WED, fills);
  assert.ok(id > 0);
  assert.deepEqual(sentFor(owner, fills, WED + 100), [{ coin: 'BTC', side: 'long', at: WED }], 'not in the fills yet');
  assert.deepEqual(sentFor('0x4444444444444444444444444444444444444444', fills, WED + 100), [], 'another wallet’s');
  const read = [...fills, fill(WED + 50, 'buy', 0.001, 0, 0)];
  warmSafetyBook(read, owner);
  assert.deepEqual(sentFor(owner, read, WED + 100), [], 'its fill counted: counted once, as a trade of the fills');
  assert.deepEqual(sentFor(owner, fills, WED + 100), [{ coin: 'BTC', side: 'long', at: WED }], 'still counted against the older list');
  assert.deepEqual(sentFor(owner, fills, WED + SENT_KEPT_MS), [], 'no fill of its own for a while: no longer counted');
  const refused = noteSent(owner, order, WED, fills);
  dropSent(refused);
  assert.deepEqual(sentFor(owner, fills, WED + 100), [], 'refused: it opened nothing');
  assert.equal(noteSent(owner, { ...order, held: { size: 0.002, pnlUsd: 1 } }, WED, fills), null, 'more of a trade open: not a new trade');
  assert.equal(noteSent(owner, { ...order, opens: false }, WED, fills), null, 'a way out: not a trade');
  assert.equal(noteSent(null, order, WED, fills), null, 'no wallet');
  forgetSent();
});

test('two quick presses are two trades: strict holds the second at three of three, before the first one’s fills are read', () => {
  forgetSent();
  const owner = '0x5555555555555555555555555555555555555555';
  const rules = sanitizeRules({ safety: { tradesPerDay: 3, strict: true } });
  const fills = [...lost(3), ...lost(2)];
  warmSafetyBook(fills, owner);
  const order = { coin: 'BTC', side: 'long', opens: true, size: 0.001, valueUsd: 100, held: { size: 0, pnlUsd: null }, risk: { usd: 0.5, kind: 'stop' } };
  const first = safetyNow({ rules, order, fills, now: WED, offset: 0, owner });
  assert.equal(first.ok, true, 'two of three: the first goes');
  noteSent(owner, order, WED, fills);
  const second = safetyNow({ rules, order, fills, now: WED + 300, offset: 0, owner });
  assert.equal(second.ok, false);
  assert.deepEqual(second.findings.map((f) => [f.code, f.count]), [['TRADES_DAY', 3]]);
  forgetSent();
});

test('whether an order fills the moment it lands: a taker’s or a crossing limit — not post-only, not a trigger', () => {
  assert.equal(fillsAtOnce([{ kind: { limit: { tif: 'Ioc' } } }]), true, 'at the market');
  assert.equal(fillsAtOnce([{ kind: { limit: { tif: 'Gtc' } } }]), true, 'a limit whose side and price are not said: it may cross');
  assert.equal(fillsAtOnce([{ kind: { limit: { tif: 'Alo' } } }]), false, 'post-only: counted by its fill');
  assert.equal(fillsAtOnce([{ kind: { trigger: { isMarket: true, triggerPx: '1', tpsl: 'sl' } } }]), false, 'a stop');
  assert.equal(fillsAtOnce(null, 'market'), true);
  assert.equal(fillsAtOnce(null, 'limit'), false);
  assert.equal(fillsAtOnce(null), true, 'not said: it may');
});

test('what an order opens: all of it, or a flip’s part past the position — the Guard’s loss is counted on that part', () => {
  assert.equal(openingOf(0.004, 'short', { size: 0.002, pnlUsd: 0 }), 0.002, 'a flip: the part past the long');
  assert.equal(openingOf(0.001, 'short', { size: 0.002, pnlUsd: 0 }), 0, 'within the long: nothing opens');
  assert.equal(openingOf(0.003, 'long', { size: 0.002, pnlUsd: 0 }), 0.003, 'more of the long: all of it');
  assert.equal(openingOf(0.003, 'long', null), 0.003, 'not read: all of it');
});

test('a limit counts at its press only when it is priced through the book: one that rests counts by its fills, if any', () => {
  const book = { bids: [{ price: 99_990, size: 1 }], asks: [{ price: 100_010, size: 1 }] };
  const gtc = (isBuy, price) => [{ isBuy, price: String(price), kind: { limit: { tif: 'Gtc' } } }];
  assert.equal(fillsAtOnce(gtc(true, 99_990), 'limit', { book, mid: 100_000 }), false, 'a buy picked at the bid: rests');
  assert.equal(fillsAtOnce(gtc(false, 100_010), 'limit', { book, mid: 100_000 }), false, 'a sale picked at the ask: rests');
  assert.equal(fillsAtOnce(gtc(true, 100_010), 'limit', { book, mid: 100_000 }), true, 'a buy at the best ask: takes');
  assert.equal(fillsAtOnce(gtc(true, 100_500), 'limit', { book, mid: 100_000 }), true, 'a buy through the asks: takes');
  assert.equal(fillsAtOnce(gtc(false, 99_990), 'limit', { book, mid: 100_000 }), true, 'a sale at the best bid: takes');
  assert.equal(fillsAtOnce(gtc(true, 100_005), 'limit', { book, mid: 100_000 }), false, 'a buy inside the spread: rests');
  assert.equal(fillsAtOnce(gtc(true, 99_990), 'limit', { book: null, mid: 100_000 }), false, 'no book read: below the middle, a buy rests');
  assert.equal(fillsAtOnce(gtc(true, 100_000), 'limit', { book: null, mid: 100_000 }), true, 'no book read: at the middle, a buy may take');
  assert.equal(fillsAtOnce(gtc(false, 100_010), 'limit', { book: { bids: [], asks: [] }, mid: 100_000 }), false, 'an empty book: the middle');
  assert.equal(fillsAtOnce(gtc(true, 99_990), 'limit', null), true, 'neither book nor middle: it may');
  assert.equal(fillsAtOnce([{ isBuy: true, price: '200000', kind: { limit: { tif: 'Alo' } } }], 'limit', { book, mid: 100_000 }), false, 'post-only never takes');
  assert.equal(limitTakes(true, 0, { book, mid: 100_000 }), true, 'no price: it may');
});

test('closed, entered again at once, a third quick press: the second entry stays counted until its own fill is', () => {
  forgetSent();
  const owner = '0x8888888888888888888888888888888888888888';
  const rules = sanitizeRules({ safety: { tradesPerDay: 3, strict: true } });
  const order = { coin: 'BTC', side: 'long', opens: true, size: 0.001, valueUsd: 100, held: { size: 0, pnlUsd: null }, risk: { usd: 0.5, kind: 'stop' } };
  /* A trade closed this morning, and a long held now: two of the day's three. */
  const held = [...lost(3), fill(WED - H, 'buy', 0.001, 0, 0)];
  warmSafetyBook(held, owner);
  /* The long closed: its fill is read, not counted yet — and the market is entered again at once, on that list. */
  const closed = [...held, fill(WED - 1000, 'sell', 0.001, 0.001, 1)];
  const again = safetyNow({ rules, order, fills: closed, now: WED, offset: 0, owner });
  assert.equal(again.ok, true, 'two of three: entered again');
  noteSent(owner, order, WED, closed);
  /* The idle count of that list lands: the close is a fill of the market newer than the counted list held — not the entry's. */
  warmSafetyBook(closed, owner);
  const third = safetyNow({ rules, order, fills: closed, now: WED + 200, offset: 0, owner });
  assert.equal(third.ok, false, 'the third quick press waits: three of three');
  assert.deepEqual(third.findings.map((f) => [f.code, f.count]), [['TRADES_DAY', 3]]);
  /* The entry's own fill read and counted: one trade, counted once. */
  const entered = [...closed, fill(WED + 100, 'buy', 0.001, 0, 0)];
  warmSafetyBook(entered, owner);
  assert.deepEqual(sentFor(owner, entered, WED + 300), [], 'its own fill: no longer among those sent');
  assert.deepEqual(safetyNow({ rules, order, fills: entered, now: WED + 300, offset: 0, owner }).findings.map((f) => [f.code, f.count]), [['TRADES_DAY', 3]], 'still three, not four');
  forgetSent();
});
