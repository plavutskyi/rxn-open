import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readAccountRows, readAccountWeek, readsWanted, stale, weekOf, WEEK_READ } from './week-read.ts';
import { DAY_FILL_PAGE, DAY_FILL_PAGES, DAY_LIMIT_NONE } from '../../engine/day-limit.ts';
import { RULES_DEFAULT, sanitizeRules, weekBounds } from '../../engine/plan.ts';

const USER = '0x4B118f6e1D1b19437D8f07074684a3cb2b2b0EA7';
/** Friday 13 November 2026, noon UTC; its week from Monday 9 November, 00:00 UTC. */
const FRIDAY = Date.UTC(2026, 10, 13, 12, 0);
const MONDAY = Date.UTC(2026, 10, 9);

const fill = (time, closedPnl, fee = '0.05', i = time) => ({ coin: 'BTC', px: '100000.0', sz: '0.001', side: 'A', time, dir: 'Close Long', closedPnl: String(closedPnl), fee, builderFee: '0.01', feeToken: 'USDC', oid: i, tid: i, hash: `0x${String(i).padStart(64, '0')}`, startPosition: '0.001', crossed: true });
const funding = (time, usdc) => ({ time, hash: '0x0', delta: { type: 'funding', coin: 'BTC', usdc: String(usdc), szi: '0.001', fundingRate: '0.0000125', nSamples: null } });
const deposit = (time, usdc) => ({ time, hash: `0x${'d'.repeat(64)}`, delta: { type: 'deposit', usdc: String(usdc) } });

function venue({ fills = [], funds = [], ledger = [], fail = null } = {}) {
  const asked = [];
  return {
    asked,
    info: async (body) => {
      asked.push(body);
      if (fail === body.type) throw new Error('down');
      if (body.type === 'userFillsByTime') return fills.filter((f) => f.time >= body.startTime).slice(0, DAY_FILL_PAGE);
      if (body.type === 'userFunding') return funds.filter((f) => f.time >= body.startTime);
      if (body.type === 'userNonFundingLedgerUpdates') return ledger.filter((m) => m.time >= body.startTime);
      throw new Error(`not on the stand: ${body.type}`);
    },
  };
}

test('nothing set reads nothing; a budget reads the week, a daily loss limit the day’s deposits too', () => {
  assert.deepEqual(readsWanted(RULES_DEFAULT), { week: false, deposits: false });
  assert.deepEqual(readsWanted(sanitizeRules({ weeklyBudgetUsd: 20 })), { week: true, deposits: false });
  assert.deepEqual(readsWanted(sanitizeRules({ dayLimit: { lossUsd: 50 } })), { week: true, deposits: true });
});

test('the week from Monday’s midnight: the engine’s count of fills and funding, and its budget against it', async () => {
  const hl = venue({ fills: [fill(MONDAY - 3_600_000, -100), fill(MONDAY + 3_600_000, -12), fill(FRIDAY - 60_000, 4)], funds: [funding(MONDAY + 7_200_000, -0.4)] });
  const rows = await readAccountRows(hl.info, USER, FRIDAY, 0, false);
  assert.ok(rows);
  assert.equal(rows.since, weekBounds(FRIDAY, 0).since);
  assert.equal(rows.since, MONDAY);
  assert.equal(rows.fills.length, 2, 'Sunday’s loss is last week’s');
  assert.equal(rows.ledger, null, 'deposits not asked');
  const fills = hl.asked.find((b) => b.type === 'userFillsByTime');
  assert.deepEqual(fills, { type: 'userFillsByTime', user: USER, startTime: MONDAY, aggregateByTime: false });
  const rules = sanitizeRules({ weeklyBudgetUsd: 20 });
  const week = weekOf(rules, rows, FRIDAY, 0);
  // −12 − 0.05 + 4 − 0.05 − 0.4 = −8.5: the engine's count, both fees in.
  assert.equal(week.read, true);
  assert.ok(Math.abs(week.resultUsd - -8.5) < 1e-9, String(week.resultUsd));
  assert.ok(Math.abs(week.lossLeftUsd - 11.5) < 1e-9);
  assert.equal(week.reached, false);
});

test('not read is not zero: a failed list, a foreign fee token, or another week’s rows leave the week unread', async () => {
  const rules = sanitizeRules({ weeklyBudgetUsd: 20 });
  assert.equal(await readAccountRows(venue({ fail: 'userFunding' }).info, USER, FRIDAY, 0, false), null);
  const foreign = { ...fill(MONDAY + 60_000, -1), feeToken: 'HYPE' };
  assert.equal(await readAccountRows(venue({ fills: [foreign] }).info, USER, FRIDAY, 0, false), null);
  const unread = weekOf(rules, null, FRIDAY, 0);
  assert.equal(unread.set, true);
  assert.equal(unread.read, false);
  const last = await readAccountRows(venue().info, USER, FRIDAY - 7 * 86_400_000, 0, false);
  assert.equal(weekOf(rules, last, FRIDAY, 0).read, false, 'last week’s rows say nothing of this one');
  assert.equal(weekOf(RULES_DEFAULT, null, FRIDAY, 0).set, false, 'no budget: nothing to read, nothing stops');
});

test('a full page goes on from its newest fill, each fill once', async () => {
  const many = Array.from({ length: DAY_FILL_PAGE + 5 }, (_, i) => fill(MONDAY + 1_000 + Math.floor(i / 2) * 1_000, -0.001, '0', i + 1));
  const hl = venue({ fills: many });
  const rows = await readAccountRows(hl.info, USER, FRIDAY, 0, false);
  assert.equal(rows.fills.length, many.length);
  assert.equal(hl.asked.filter((b) => b.type === 'userFillsByTime').length, 2);
});

test('the day’s deposits ride along when a daily loss limit asks for them', async () => {
  const hl = venue({ ledger: [deposit(FRIDAY - 86_400_000, 50), deposit(FRIDAY - 3_600_000, 20)] });
  const rows = await readAccountRows(hl.info, USER, FRIDAY, 0, true);
  assert.equal(rows.ledger.length, 1, 'today’s only');
  assert.equal(rows.ledger[0].usdc, 20);
  assert.equal(await readAccountRows(venue({ fail: 'userNonFundingLedgerUpdates' }).info, USER, FRIDAY, 0, true), null);
  assert.equal(DAY_LIMIT_NONE.lossUsd, null);
});

test('a read stands a short while, and not past a new fill or the week’s end', () => {
  const rows = { since: MONDAY, at: FRIDAY, fills: [], funding: [], ledger: null };
  assert.equal(stale(rows, FRIDAY + 10_000, 0, null), false);
  assert.equal(stale(rows, FRIDAY + WEEK_READ.keepMs, 0, null), true);
  assert.equal(stale(rows, FRIDAY + 10_000, 0, FRIDAY + 5_000), true, 'the page saw a newer fill');
  assert.equal(stale(rows, FRIDAY + 10_000, 0, FRIDAY - 60_000), false, 'a fill the read already holds');
  assert.equal(stale(rows, Date.UTC(2026, 10, 16, 0, 0, 5), 0, null), true, 'Monday: a new week');
  assert.equal(stale(null, FRIDAY, 0, null), true);
});

test('why the week was not read: a list that failed is asked again; a week of more trades than are read, or a fee in another token, cannot be counted whole', async () => {
  assert.deepEqual(await readAccountWeek(venue({ fail: 'userFillsByTime' }).info, USER, FRIDAY, 0, false), { rows: null, unread: 'failed' });
  const foreign = { ...fill(MONDAY + 60_000, -1), feeToken: 'HYPE' };
  assert.deepEqual(await readAccountWeek(venue({ fills: [foreign] }).info, USER, FRIDAY, 0, false), { rows: null, unread: 'uncountable' });
  /* Every page full, past the last page read: the week holds more than is read — the next read would find no fewer. */
  const many = Array.from({ length: DAY_FILL_PAGE * DAY_FILL_PAGES + 1 }, (_, i) => fill(MONDAY + 1_000 + i * 1_000, -0.001, '0', i + 1));
  const hl = venue({ fills: many });
  assert.deepEqual(await readAccountWeek(hl.info, USER, FRIDAY, 0, false), { rows: null, unread: 'uncountable' });
  assert.equal(hl.asked.filter((b) => b.type === 'userFillsByTime').length, DAY_FILL_PAGES, 'no page past the last');
  const read = await readAccountWeek(venue({ fills: [fill(MONDAY + 1_000, -1)] }).info, USER, FRIDAY, 0, false);
  assert.equal(read.unread, null);
  assert.equal(read.rows.fills.length, 1);
});
