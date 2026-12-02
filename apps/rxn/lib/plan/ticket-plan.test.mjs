import { test } from 'node:test';
import assert from 'node:assert/strict';

import { blankDraft, currentDraft, draftStarted, gateOf, guardExitsOfFills, guardTrigger, planNow, PLAN_KEEP_MS, proPatch, PROBE_MARGIN_USD, simpleAmount, simpleExits, ticketChecks } from './ticket-plan.ts';
import { parseMarkets } from '../../engine/info.ts';
import { HYPERLIQUID_BASE_TAKER_RATE, MIN_ORDER_USD } from '../../engine/market.ts';
import { makePlan, PLAN, RULES_DEFAULT, sanitizeRules, weekStanding } from '../../engine/plan.ts';
import { guardPlace } from '../trading/tools/guard.ts';
import { quoteOrder } from '../trading/tools/quote.ts';

/** Friday 13 November 2026, noon UTC. */
const NOW = Date.UTC(2026, 10, 13, 12, 0);
const [BTC] = parseMarkets([{ universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] }, [{ markPx: '100000', midPx: '100000', oraclePx: '100000', funding: '0.0000125', openInterest: '1', prevDayPx: '1', dayNtlVlm: '1' }]]);
const TAKER = HYPERLIQUID_BASE_TAKER_RATE + 0.0002;
const rules = (raw = {}) => sanitizeRules(raw);
const weekOf = (r, result = null) => weekStanding(r, result === null ? null : { since: Date.UTC(2026, 10, 9), until: Date.UTC(2026, 10, 16), result, closed: result, fees: 0, funding: 0, volume: 0, orders: 0 }, NOW, 0);
const ctx = (over = {}) => {
  const r = over.rules ?? rules({ weeklyBudgetUsd: 20 });
  return { coin: 'BTC', side: 'long', szDecimals: 5, price: 100_000, guard: null, takerRate: TAKER, rules: r, week: weekOf(r, 0), maxNotionalUsd: null, now: NOW, ...over };
};
const draft = (over = {}) => ({ ...blankDraft('BTC', 'long', NOW - 60_000), why: 'trend', stop: '98000', target: '106000', ...over });

test('the card’s draft stands for its market and side only, and only a while after it was last touched', () => {
  const d = draft();
  assert.equal(currentDraft(d, 'BTC', 'long', NOW), d);
  assert.equal(currentDraft(d, 'ETH', 'long', NOW), null, 'another market');
  assert.equal(currentDraft(d, 'BTC', 'short', NOW), null, 'the other side');
  assert.equal(currentDraft(d, 'BTC', 'long', d.at + PLAN_KEEP_MS + 1), null, 'past its time: an old «why» is not this trade’s');
  assert.equal(currentDraft(null, 'BTC', 'long', NOW), null);
  assert.equal(draftStarted(blankDraft('BTC', 'long', NOW)), false);
  assert.equal(draftStarted(draft({ why: null, stop: '', target: '' , risk: '5' })), true);
});

test('only the plan of now goes on: the engine’s plan, made at this moment from this price — never an older one', () => {
  const c = ctx();
  const made = planNow(draft(), c);
  assert.deepEqual(made, makePlan({ coin: 'BTC', szDecimals: 5, side: 'long', why: 'trend', note: '', price: 100_000, stop: 98_000, guard: null, target: 106_000, takerRate: TAKER, rules: c.rules, week: c.week, riskUsd: null, maxNotionalUsd: null, now: NOW }));
  assert.equal(made.plan.madeAt, NOW);
  assert.equal(made.plan.price, 100_000);
  assert.ok(made.plan.riskUsd <= 1 + 1e-9, 'the default share of $20: $1 at most, fees and slippage in');
  // The price moved: the same draft is the plan of the new price, sized again.
  const later = planNow(draft(), ctx({ price: 99_000, now: NOW + 60_000 }));
  assert.equal(later.plan.price, 99_000);
  assert.equal(later.plan.madeAt, NOW + 60_000);
  assert.ok(later.plan.size > made.plan.size, 'nearer the stop, the same risk is more coins: sized again, not kept');
  // Past the stop the plan is wrong already: no plan.
  assert.equal(planNow(draft(), ctx({ price: 97_000 })).plan, null);
  assert.equal(planNow(draft(), ctx({ price: 97_000 })).problem, 'STOP_SIDE');
  // No why — no plan; another side, an old draft — none.
  assert.equal(planNow(draft({ why: null }), c), null);
  assert.equal(planNow(draft(), ctx({ side: 'short' })), null);
  assert.equal(planNow(draft(), ctx({ now: NOW + PLAN_KEEP_MS })), null);
  assert.equal(planNow(draft(), ctx({ price: null })).problem, 'NO_PRICE', 'a book not read prices no plan');
});

test('the risk: the rules’ own, or what the card says when the rules give none', () => {
  const none = rules();
  assert.equal(planNow(draft(), ctx({ rules: none, week: weekOf(none) })).problem, 'NO_BUDGET');
  const typed = planNow(draft({ risk: '5' }), ctx({ rules: none, week: weekOf(none) }));
  assert.ok(typed.plan.riskUsd <= 5 + 1e-9 && typed.plan.riskUsd > 4.9);
  const own = rules({ weeklyBudgetUsd: 20, riskPerTradeUsd: 2 });
  assert.ok(planNow(draft({ risk: '5' }), ctx({ rules: own, week: weekOf(own, 0) })).plan.riskUsd <= 2 + 1e-9, 'never above the rule’s own risk');
  // The Guard’s stop when none is typed; the nearer of the two when both stand.
  const guarded = planNow(draft({ stop: '' }), ctx({ guard: 97_500 }));
  assert.equal(guarded.plan.stopFrom, 'guard');
  assert.equal(guarded.plan.stop, 97_500);
  assert.equal(planNow(draft({ stop: '' }), ctx()).problem, 'NO_STOP');
  // Too small a risk at this stop for Hyperliquid's $10: said, never sized up.
  const tiny = planNow(draft({ risk: '0.05' }), ctx({ rules: none, week: weekOf(none) }));
  assert.equal(tiny.problem, 'BELOW_MINIMUM');
  assert.ok(tiny.minRiskUsd > 0);
  assert.equal(MIN_ORDER_USD, 10);
});

test('nothing set — every order goes, as before', () => {
  const order = { opens: true, size: 3, valueUsd: 300_000, leverage: 20 };
  assert.deepEqual(gateOf({ rules: RULES_DEFAULT, coin: 'BTC', side: 'long', order, plan: null, week: weekOf(RULES_DEFAULT), exits: [], now: NOW }), { ok: true, problem: null, resetsAt: null });
});

test('«Plan only»: an opening needs the plan of its market and side, no larger than the plan; a way out always goes', () => {
  const r = rules({ weeklyBudgetUsd: 20, planOnly: true });
  const week = weekOf(r, 0);
  const plan = planNow(draft(), ctx({ rules: r, week })).plan;
  const base = { rules: r, coin: 'BTC', side: 'long', week, exits: [], now: NOW };
  const order = (size) => ({ opens: true, size, valueUsd: size * 100_000, leverage: 2 });
  assert.equal(gateOf({ ...base, order: order(plan.size), plan: null }).problem, 'PLAN_REQUIRED');
  assert.equal(gateOf({ ...base, order: order(plan.size), plan }).ok, true);
  assert.equal(gateOf({ ...base, order: order(plan.size + 2 * plan.lot), plan }).problem, 'PLAN_SIZE');
  assert.equal(gateOf({ ...base, side: 'short', order: order(plan.size), plan }).problem, 'PLAN_REQUIRED', 'a long’s plan is no short’s');
  assert.equal(gateOf({ ...base, coin: 'ETH', order: order(plan.size), plan }).problem, 'PLAN_REQUIRED');
  assert.equal(gateOf({ ...base, order: { opens: false, size: 5, valueUsd: 1, leverage: 2 }, plan: null }).ok, true, 'a close, a reduce-only order');
});

test('the week’s budget and the pause after the Guard hold the button; the day limit is the ticket’s own check, not asked twice', () => {
  const r = rules({ weeklyBudgetUsd: 20, pauseAfterGuardHours: 4, dayLimit: { lossUsd: 1 } });
  const order = { opens: true, size: 0.001, valueUsd: 100, leverage: 2 };
  const base = { rules: r, coin: 'BTC', side: 'long', order, plan: null, exits: [], now: NOW };
  assert.equal(gateOf({ ...base, week: weekOf(r, -20) }).problem, 'WEEK_BUDGET');
  assert.equal(gateOf({ ...base, week: weekOf(r) }).problem, 'WEEK_UNREAD', 'not read is not zero');
  assert.equal(gateOf({ ...base, week: weekOf(r, -5) }).ok, true, 'the day lost $5 of its $1 limit: the ticket’s own day check says that');
  const exits = [{ coin: 'BTC', side: 'long', at: NOW - 3_600_000, netUsd: -3 }];
  const paused = gateOf({ ...base, week: weekOf(r, -5), exits });
  assert.equal(paused.problem, 'GUARD_PAUSE');
  assert.equal(paused.resetsAt, NOW - 3_600_000 + 4 * 3_600_000);
});

test('the Guard’s closes from the page’s fills — and two in a few hours say «again after the Guard»', () => {
  const f = (time, guard, orderId) => ({ coin: 'BTC', time, price: 99_000, size: 0.001, side: 'sell', fee: 0.04, builderFee: 0.01, closedPnl: -1, orderId, guard });
  const exits = guardExitsOfFills([f(NOW - 2 * 3_600_000, true, 1), f(NOW - 3_600_000, true, 2), f(NOW - 1_800_000, false, 3)]);
  assert.equal(exits.length, 2, 'the person’s own close is not the Guard’s');
  assert.deepEqual(exits.map((e) => e.side), ['long', 'long'], 'a sell closed a long');
  assert.ok(Math.abs(exits[0].netUsd - -1.05) < 1e-9);
  const r = rules();
  const checks = ticketChecks({ rules: r, coin: 'BTC', side: 'long', board: { '1h': null, '4h': null, '1d': null }, exits, rows: null, night: null, now: NOW, offset: 0 });
  assert.deepEqual(checks.map((c) => c.code), ['REENTRY_AFTER_GUARD']);
  assert.deepEqual(ticketChecks({ rules: r, coin: 'BTC', side: 'short', board: { '1h': null, '4h': null, '1d': null }, exits, rows: null, night: null, now: NOW, offset: 0 }), [], 'the other side was not closed');
  assert.deepEqual(guardExitsOfFills(null), []);
});

test('against the trend on all three frames: a yellow line while the rules say so', () => {
  const read = (way) => ({ way, adx: 30, close: 1, mean: 1, streak: 3, at: NOW });
  const down = { '1h': read('down'), '4h': read('down'), '1d': read('down') };
  const at = (r, side, board = down) => ticketChecks({ rules: r, coin: 'BTC', side, board, exits: [], rows: null, night: null, now: NOW, offset: 0 }).map((c) => c.code);
  assert.deepEqual(at(rules(), 'long'), ['AGAINST_TREND']);
  assert.deepEqual(at(rules(), 'short'), []);
  assert.deepEqual(at(rules({ warnAgainstTrend: false }), 'long'), [], 'the person turned it off');
  assert.deepEqual(at(rules(), 'long', { ...down, '1h': read('flat') }), [], 'not all three');
  assert.deepEqual(at(rules(), 'long', { ...down, '4h': null }), [], 'a frame not read');
});

test('money added after the day’s loss limit, and a position through the night', () => {
  const r = rules({ dayLimit: { lossUsd: 10 } });
  const lost = { coin: 'BTC', time: NOW - 2 * 3_600_000, price: 1, size: 1, side: 'sell', direction: '', fee: 0, builderFee: 0, closedPnl: -12, startPosition: null, hash: 'x', orderId: 1, tradeId: 1 };
  const rows = { since: Date.UTC(2026, 10, 9), at: NOW, fills: [lost], funding: [], ledger: [{ time: NOW - 3_600_000, hash: null, type: 'deposit', via: 'arbitrum', usdc: 25, fee: null, counterparty: null }] };
  const flat = { '1h': null, '4h': null, '1d': null };
  const topUp = ticketChecks({ rules: r, coin: 'BTC', side: 'long', board: flat, exits: [], rows, night: null, now: NOW, offset: 0 });
  assert.equal(topUp[0].code, 'TOPUP_AFTER_LIMIT');
  assert.equal(topUp[0].depositsUsd, 25);
  // 20:00 UTC: two hours before the night — the night check stands, with the night's own numbers.
  const evening = Date.UTC(2026, 10, 13, 20, 0);
  const hours = Array.from({ length: 31 * 24 }, (_, i) => {
    const t = evening - (31 * 24 - i) * 3_600_000;
    return { t, o: 100, h: 101, l: 96, c: 100 };
  });
  const night = ticketChecks({ rules: rules(), coin: 'BTC', side: 'long', board: flat, exits: [], rows: null, night: { price: 100, size: 2, guard: 95, stop: null, fundingHourly: 0.0000125, hours }, now: evening, offset: 0 });
  assert.equal(night.length, 1);
  assert.equal(night[0].code, 'OVERNIGHT');
  assert.equal(night[0].exitBy, 'guard');
  assert.ok(night[0].nights >= 29);
  assert.equal(ticketChecks({ rules: rules(), coin: 'BTC', side: 'long', board: flat, exits: [], rows: null, night: { price: 100, size: 2, guard: 95, stop: null, fundingHourly: null, hours }, now: NOW, offset: 0 }).length, 0, 'noon: no night ahead yet');
  assert.equal(PLAN.nightLeadHours, 4);
});

test('the Guard’s stop for a plan: where it would stand for this order, isolated only, and none with the Guard off', () => {
  const rates = { taker: null, maker: null, builderRides: true };
  const quote = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'market', size: { margin: PROBE_MARGIN_USD }, leverage: 10, margin: 'isolated', reduceOnly: false }, market: BTC, account: null, rates, book: null });
  const want = guardPlace({ side: 'long', entry: quote.ticket.entry, liquidation: quote.ticket.liquidationPrice, mark: BTC.mark, mid: BTC.mid, szDecimals: 5 }).trigger;
  const base = { on: true, side: 'long', margin: 'isolated', leverage: 10, quote: null, market: BTC, account: null, rates, book: null };
  assert.ok(want > 0 && want < 100_000);
  assert.equal(guardTrigger(base), want, 'no order typed yet: the same terms, a probe of $100');
  assert.equal(guardTrigger({ ...base, quote }), want, 'the ticket’s own quote');
  assert.equal(guardTrigger({ ...base, on: false }), null, 'the Guard is off on this market');
  assert.equal(guardTrigger({ ...base, margin: 'cross' }), null, 'cross: the person’s own stop');
  assert.equal(guardTrigger({ ...base, leverage: 1 }), null, 'a long at 1× has no liquidation, so no Guard');
});

test('a plan in the tickets: the professional one’s fields, the simple one’s amount and exits — never more than the plan', () => {
  const plan = planNow(draft(), ctx()).plan;
  assert.deepEqual(proPatch(plan, { kind: 'market' }, 5), { unit: 'coins', amount: String(plan.size), reduceOnly: false, tpsl: true, sl: '98000', tp: '106000' });
  assert.equal(proPatch(plan, { kind: 'scale' }, 5).kind, 'market', 'an algorithm takes no stop: a market order');
  assert.equal(proPatch(plan, { kind: 'limit' }, 5).kind, undefined, 'a limit stays a limit');
  const guarded = planNow(draft({ stop: '', target: '' }), ctx({ guard: 97_500 })).plan;
  assert.deepEqual(proPatch(guarded, { kind: 'market' }, 5), { unit: 'coins', amount: String(guarded.size), reduceOnly: false, tpsl: false, sl: '', tp: '' }, 'the Guard is the stop');
  assert.ok(Number(simpleAmount(plan)) <= plan.notionalUsd);
  assert.ok(plan.notionalUsd - Number(simpleAmount(plan)) < 0.01);
  assert.deepEqual(simpleExits(plan), { side: 'long', sl: 98_000, tp: 106_000 });
  assert.deepEqual(simpleExits(guarded), { side: 'long', sl: null, tp: null });
});
