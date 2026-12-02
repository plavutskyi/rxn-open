import { test } from 'node:test';
import assert from 'node:assert/strict';

import { demoRows, demoTallies, holdAfterTrades, SEEN_KEPT } from './hold-demo.ts';
import { HOLDS_KEY, parseHold } from './hold-store.ts';
import { HOLD, HOLD_START, holdEntered, holdNet, holdOf, NO_BOOKS } from '../../engine/hold.ts';
import { BOT_RULES, MANDATE } from '../../engine/mandate.ts';
import { HOLD_FACTS } from '../docs.ts';
import { makePlan, sanitizeRules, weekStanding } from '../../engine/plan.ts';

/**
 * In Demo: the paper account's week and day as «My rules» count them, and what a held plan's market did — its
 * entry, its close and how, its fees — read once.
 */

/** Wednesday 11 Nov 2026, 12:00 UTC; that week's Monday. */
const WED = Date.UTC(2026, 10, 11, 12);
const MON = Date.UTC(2026, 10, 9);
const line = (o) => ({ id: `l${o.t}`, coin: 'BTC', what: 'close', side: 'sell', price: '100000', size: '0.001', fee: '0.05', realised: '0', ...o });

test('the paper week and day: closed results less the fee, plus funding; a rejected order is nothing', () => {
  const ledger = [
    line({ t: MON - 1, realised: '-50' }),
    line({ t: MON + 1_000, realised: '-3', fee: '0.1' }),
    line({ t: WED - 3_600_000, realised: '2', fee: '0.1' }),
    line({ t: WED - 60_000, what: 'funding', side: null, price: null, size: null, fee: '0', realised: '-0.2' }),
    line({ t: WED - 30_000, what: 'rejected', realised: '-99' }),
  ];
  const { fills, funding } = demoRows(ledger);
  assert.equal(fills.length, 3);
  assert.equal(funding.length, 1);
  const t = demoTallies(ledger, false, WED, 0);
  assert.ok(Math.abs(t.week.result - (-3 - 0.1 + 2 - 0.1 - 0.2)) < 1e-9, 'last week’s loss is not this week’s');
  assert.ok(Math.abs(t.day.result - (2 - 0.1 - 0.2)) < 1e-9);
  const r = sanitizeRules({ weeklyBudgetUsd: 20 });
  const week = weekStanding(r, t.week, WED, 0);
  assert.equal(week.read, true);
  assert.ok(Math.abs(week.lossLeftUsd - (20 - 1.4)) < 1e-9);
});

test('a journal cut after the week began cannot say the week: not read, never zero', () => {
  const ledger = [line({ t: WED - 3_600_000, realised: '-5' })];
  const t = demoTallies(ledger, true, WED, 0);
  assert.equal(t.week, null, 'lines before it were cut away: the week is not whole');
  assert.equal(t.day, null);
  assert.notEqual(demoTallies(ledger, false, WED, 0).week, null, 'nothing cut: what is there is the week');
  assert.equal(weekStanding(sanitizeRules({ weeklyBudgetUsd: 20 }), null, WED, 0).read, false);
});

const trade = (o) => ({ id: `p${o.t}`, cause: 'market', side: 'buy', price: '100000', size: '0.0006', fee: '0.03', realised: '0', position_after: '0.0006', ...o });
const base = (o = {}) => ({ state: HOLD_START, startedAt: WED, side: 'long', books: NO_BOOKS, pending: { kind: 'enter', at: WED }, seen: [], ...o });

test('its entry: the order at the market it sent, on its side, after it began — read once', () => {
  const before = trade({ t: WED - 1 });
  const entry = trade({ t: WED + 1_000 });
  const read = holdAfterTrades(base(), [before, entry], { generation: 1, guardAt: null });
  assert.equal(read.state.phase, 'holding');
  assert.deepEqual(read.state.entered, { price: 100_000, size: 0.0006, at: WED + 1_000 });
  assert.equal(read.pending, null);
  assert.ok(Math.abs(read.books.fees - 0.03) < 1e-12);
  const again = holdAfterTrades({ ...base(), ...read, startedAt: WED, side: 'long' }, [before, entry], { generation: 1, guardAt: null });
  assert.equal(again.books.fees, read.books.fees, 'a trade read once is not counted twice');
  assert.equal(holdAfterTrades(base({ pending: null }), [entry], { generation: 1, guardAt: null }).state.phase, 'waiting', 'an order it did not send is not its entry');
  assert.equal(holdAfterTrades(base(), [trade({ t: WED + 1_000, side: 'sell', position_after: '-0.0006' })], { generation: 1, guardAt: null }).state.phase, 'waiting', 'the other side is not its entry');
  assert.equal(holdAfterTrades(base(), [trade({ t: WED + 1_000, cause: 'rejected' })], { generation: 1, guardAt: null }).pending, null, 'a rejected entry frees it to try again');
  const limit = trade({ t: WED + 1_000, cause: 'limit', order: 'paper-7' });
  assert.equal(holdAfterTrades(base(), [limit], { generation: 1, guardAt: null }).state.phase, 'waiting', 'a limit is no entry at the market');
  assert.equal(holdAfterTrades(base(), [limit], { generation: 1, guardAt: null, isMarket: (o) => o === 'paper-7' }).state.phase, 'holding', 'the order at the market, filled as the limit that bounds it');
});

test('its close and how: the stop, the take, the Guard, by hand, its own exit; every fee and funding counted', () => {
  const held = holdEntered(HOLD_START, { price: 100_000, size: 0.0006, at: WED });
  const holding = (o = {}) => base({ state: held, pending: null, ...o });
  const close = (o) => trade({ t: WED + 60_000, side: 'sell', position_after: '0', ...o });
  const end = (o, more = {}, guardAt = null) => holdAfterTrades(holding(more), [close(o)], { generation: 1, guardAt }).state.end;
  assert.equal(end({ cause: 'stop_loss', price: '99000', realised: '-0.6' }), 'WRONG');
  assert.equal(end({ cause: 'take_profit', price: '102000', realised: '1.2' }), 'DONE');
  assert.equal(end({ cause: 'liquidation' }), 'LIQUIDATED');
  assert.equal(end({ cause: 'close', price: '96000' }, {}, 96_500), 'GUARD', 'a close at or past the Guard’s place is the Guard’s');
  assert.equal(end({ cause: 'close', price: '100500' }, {}, 96_500), 'CLOSED', 'any other close is by hand');
  assert.equal(end({ cause: 'market', price: '98990' }, { pending: { kind: 'exit', why: 'WRONG', at: WED } }), 'WRONG', 'its own exit at «where I’m wrong»');
  const funding = trade({ t: WED + 30_000, cause: 'funding', side: null, price: null, size: null, fee: '0', realised: '-0.01', position_after: '0.0006' });
  const read = holdAfterTrades(holding(), [funding, close({ cause: 'take_profit', price: '102000', realised: '1.2', fee: '0.03' })], { generation: 1, guardAt: null });
  assert.ok(Math.abs(read.books.funding + 0.01) < 1e-12);
  assert.ok(Math.abs(holdNet(read.books, null) - (1.2 - 0.03 - 0.01)) < 1e-12);
  assert.ok(Math.abs(holdNet({ realised: 0, fees: 0.03, funding: 0 }, { size: 0.0006, entry: 100_000, mark: 101_000 }) - (0.6 - 0.03)) < 1e-12, 'open at the mark');
  assert.ok(Math.abs(holdNet({ realised: 0, fees: 0, funding: 0 }, { size: -1, entry: 100, mark: 90 }) - 10) < 1e-12, 'a short gains as the price falls');
});

test('a book made again reads its trades anew only by its generation; the keys kept are the newest', () => {
  const many = Array.from({ length: SEEN_KEPT + 50 }, (_, i) => trade({ t: WED - 10_000 - i, id: `old${i}` }));
  const read = holdAfterTrades(base(), many, { generation: 2, guardAt: null });
  assert.equal(read.seen.length, SEEN_KEPT);
  assert.equal(read.state.phase, 'waiting', 'trades from before it began are nothing of its');
});

test('a kept hold is read back whole or not at all', () => {
  const rules = sanitizeRules({ weeklyBudgetUsd: 20 });
  const week = weekStanding(rules, { since: MON, until: MON + 7 * 86_400_000, result: 0, closed: 0, fees: 0, funding: 0, volume: 0, orders: 0 }, WED, 0);
  const plan = makePlan({ coin: 'BTC', szDecimals: 5, side: 'long', why: 'level', price: 100_000, stop: 99_000, guard: null, target: 102_000, takerRate: 0.0005, rules, week, now: WED }).plan;
  const res = holdOf({ plan, szDecimals: 5, rules, week, day: null, exits: [], price: 100_000, takerRate: 0.0005, marketMaxLeverage: 40, freeUsd: 10_000, fundingHourly: 0, account: '0x0000000000000000000000000000000000000001', agent: '0x0000000000000000000000000000000000000002', network: 'testnet', chainId: 1, runId: '0x0123456789abcdef', keyValidUntil: WED + 30 * 86_400_000, runs: [], revoked: new Set(), accountValueUsd: 10_000, now: WED });
  assert.equal(res.ok, true, res.problem);
  const kept = { id: res.mandate.runId, coin: 'BTC', plan, params: res.params, mandate: res.mandate, rulesOf: 'demo', state: HOLD_START, startedAt: WED, books: NO_BOOKS, pending: null, seen: [], wait: null, said: null, guardAt: null };
  const back = parseHold(JSON.parse(JSON.stringify(kept)));
  assert.ok(back);
  assert.deepEqual(back.params, res.params);
  assert.equal(parseHold({ ...kept, params: { ...res.params, size: res.params.size * 10 } }), null, 'parameters other than the mandate’s hash: none');
  assert.equal(parseHold({ ...kept, coin: 'ETH' }), null);
  assert.equal(parseHold({ ...kept, plan: { ...plan, why: 'luck' } }), null, 'half a plan is none');
  assert.equal(parseHold({ ...kept, state: { phase: 'maybe' } }), null);
  assert.equal(parseHold({ ...kept, mandate: { ...res.mandate, maxLossUsd: -1 } }), null);
  assert.equal(HOLDS_KEY, 'rxn.practice.holds.v1', 'kept under Demo’s own name');
});

test('the docs say the engine’s own figures: how long it waits to enter and holds, the highest leverage, the position to the loss limit', () => {
  assert.equal(HOLD_FACTS.entryHours * 3_600_000, HOLD.entryMs);
  assert.equal(HOLD_FACTS.holdDays * 86_400_000, HOLD.holdMs);
  assert.equal(HOLD_FACTS.maxLeverage, BOT_RULES.plan.maxLeverage);
  assert.equal(HOLD_FACTS.notionalPerLoss, MANDATE.notionalPerLoss);
});
