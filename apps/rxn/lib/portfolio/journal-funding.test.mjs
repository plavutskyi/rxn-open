import { test } from 'node:test';
import assert from 'node:assert/strict';

import { closedTradesOf } from './journal-build.ts';
import { FUNDING_KEPT_ROWS, FUNDING_SETTLE_MS, fundingParts, fundingReadFor, fundingToKeep, NO_FUNDING, readTradesFunding, unfundedWhy } from './journal-funding.ts';

/*
 * The funding of rxn.gg/journal's trades as the engine plans it (`ownFundingSpans`, `unreadParts`) and the shared reader
 * reads it (`own-funding.ts`): the newest trades first, what was read kept for the next visit, a span with no hour mark
 * not asked, a page that ends on a moment several markets paid, a HIP-3 market read only on the dex shown to give its
 * hours, and why a trade is after fees only, in its own words.
 */

const ME = '0x' + '7a'.repeat(20);
const H = 3_600_000;
const NOW = Date.UTC(2026, 10, 27, 12, 0);
let tid = 1;

/** One trade: bought at `from`, sold at `to`, of `coin`. */
const trade = (coin, from, to, sz = 1) => [
  { coin, px: '100', sz: String(sz), side: 'B', time: from, startPosition: '0', dir: 'Open Long', closedPnl: '0', oid: tid, tid: tid++, fee: '0.01', feeToken: 'USDC' },
  { coin, px: '101', sz: String(sz), side: 'A', time: to, startPosition: String(sz), dir: 'Close Long', closedPnl: String(sz), oid: tid, tid: tid++, fee: '0.01', feeToken: 'USDC' },
];

/**
 * The venue's `userFunding`: a row each hour mark a market was held, oldest first from `startTime` to `endTime`, 500 a
 * page; `unseen` — markets held all the while that the fills read do not show (a position opened before the oldest fill).
 */
function venue(fills, unseen = []) {
  const rows = [];
  const held = closedTradesOf(fills, ME).map((t) => ({ coin: t.coin, from: t.openedAt, to: t.closedAt }));
  const span = { from: Math.min(...held.map((h) => h.from)), to: Math.max(...held.map((h) => h.to)) };
  for (const coin of unseen) held.push({ coin, ...span });
  const first = Math.min(...held.map((h) => h.from));
  const last = Math.max(...held.map((h) => h.to));
  for (let hour = Math.ceil(first / H) * H; hour <= last; hour += H) for (const h of held) if (hour > h.from && hour < h.to) rows.push({ time: hour + 3_000, hash: '0x' + '0'.repeat(64), delta: { type: 'funding', coin: h.coin, usdc: '-0.01', szi: '1', fundingRate: '0.00001' } });
  rows.sort((a, b) => a.time - b.time || a.delta.coin.localeCompare(b.delta.coin));
  const asked = [];
  const ask = async (body) => {
    asked.push(body);
    if (body.type !== 'userFunding') throw new Error('unasked');
    return rows.filter((r) => r.time >= body.startTime && r.time <= body.endTime).slice(0, 500);
  };
  return { rows, ask, asked };
}

const tradesOf = (fills) => closedTradesOf(fills, ME).sort((a, b) => b.closedAt - a.closedAt);
const readOf = (kept) => (t) => fundingReadFor({ coin: t.coin, openedAt: t.openedAt, closedAt: t.closedAt }, kept, NOW);

test('a chain of 12 trades over 60 days on 3 markets (4 300 rows): the NEWEST trades are read whole first, the rest says so; the next visit reads on', async () => {
  const fills = [];
  for (let i = 0; i < 12; i += 1) {
    const from = NOW - 60 * 24 * H + i * 5 * 24 * H;
    for (const coin of ['BTC', 'ETH', 'SOL']) fills.push(...trade(coin, from, from + 5 * 24 * H - 2 * H));
  }
  const { rows, ask } = venue(fills);
  assert.ok(rows.length > 4_000, `rows ${rows.length}`);
  const first = await readTradesFunding(ask, ME, fills, NO_FUNDING, NOW, 8);
  assert.equal(first.whole, false);
  const trades = tradesOf(fills);
  const read = readOf(first.kept);
  assert.ok(trades.slice(0, 12).every(read), 'the four newest trades of each market read whole');
  assert.ok(!trades.every(read), 'not all of them: the oldest say so');
  /* The next visit goes on from what was kept, and reads only what is left. */
  const second = await readTradesFunding(ask, ME, fills, first.kept, NOW, 8);
  assert.equal(second.whole, true);
  assert.ok(trades.every(readOf(second.kept)), 'every trade read whole after the second visit');
  assert.equal(second.kept.rows.length, rows.length, 'each row once');
});

test('10 separate trades a day apart: the hours between hold nothing — one span, one page, every trade read', async () => {
  const fills = [];
  for (let d = 0; d < 10; d += 1) fills.push(...trade('BTC', NOW - (10 - d) * 24 * H, NOW - (10 - d) * 24 * H + 3 * H));
  const { ask, asked } = venue(fills);
  const got = await readTradesFunding(ask, ME, fills, NO_FUNDING, NOW, 6);
  assert.equal(asked.length, 1, 'one read for all ten');
  assert.ok(tradesOf(fills).every(readOf(got.kept)));
});

test('scalps with no hour mark in them are read without asking; the day-long trade before them gets every payment', async () => {
  const day = trade('ETH', NOW - 30 * H, NOW - 6 * H);
  const scalps = [];
  for (let i = 0; i < 6; i += 1) scalps.push(...trade('ETH', NOW - 5 * H + i * 10 * 60_000 + 60_000, NOW - 5 * H + i * 10 * 60_000 + 108_000));
  const fills = [...day, ...scalps];
  const { ask, asked } = venue(fills);
  const parts = fundingParts(fills, ME, NO_FUNDING, NOW);
  assert.ok(parts.length >= 1);
  const got = await readTradesFunding(ask, ME, fills, NO_FUNDING, NOW, 6);
  assert.equal(asked.length, 1, 'only the day-long trade is asked for');
  assert.equal(got.kept.rows.length, 23, 'a payment every hour mark it was held');
  assert.ok(tradesOf(fills).every(readOf(got.kept)), 'every trade read: a scalp with no hour mark pays nothing');
});

test('a page that ends inside a moment three markets paid goes on from that moment: no row of it is lost, none counted twice', async () => {
  /* One market the fills show, held 200 hours — a piece of about 200 rows as planned — and two the fills do not show, held
     all the while: about 600 rows in it, the page's 500th row and the next one paid at the same moment. */
  const fills = trade('BTC', NOW - 201 * H, NOW - H - 60_000);
  const { rows, ask, asked } = venue(fills, ['ETH', 'SOL']);
  assert.ok(rows.length > 500);
  assert.equal(rows[499].time, rows[500].time, 'the page ends inside a moment: «from the last row + 1» would lose its other rows');
  const got = await readTradesFunding(ask, ME, fills, NO_FUNDING, NOW, 6);
  assert.equal(asked.length, 2);
  assert.equal(asked[1].startTime, rows[499].time, 'the second page starts on the last moment of the first, not past it');
  assert.equal(got.kept.rows.length, rows.length, 'no row lost');
  assert.equal(new Set(got.kept.rows.map((r) => `${r.time}:${r.coin}`)).size, rows.length, 'none twice');
  assert.ok(tradesOf(fills).every(readOf(got.kept)));
});

test('HIP-3: a dex shown live to give its hours whole is read and funded like a perp, every payment of it', async () => {
  const fills = [...trade('xyz:TSLA', NOW - 20 * H, NOW - 2 * H), ...trade('io:NVDA', NOW - 20 * H, NOW - 2 * H)];
  const { rows, ask } = venue(fills);
  const got = await readTradesFunding(ask, ME, fills, NO_FUNDING, NOW, 6);
  for (const coin of ['xyz:TSLA', 'io:NVDA']) {
    const t = tradesOf(fills).find((x) => x.coin === coin);
    assert.equal(readOf(got.kept)(t), true, `${coin}: read whole`);
    assert.equal(got.kept.rows.filter((r) => r.coin === coin).length, rows.filter((r) => r.delta.coin === coin).length, `${coin}: every payment`);
  }
});

test('why a trade is after fees only: the venue, settling for five minutes, not read yet, or kept past the fills — each its own', () => {
  /* A dex the venue is not shown to give the funding of (new, or not read so): its own words first — no read would help. */
  assert.equal(unfundedWhy({ coin: 'newdex:US500', closedAt: NOW - 1_000 }, NOW, true), 'venue');
  assert.equal(unfundedWhy({ coin: 'para:DRV', closedAt: NOW - 3 * H }, NOW, true), 'unread', 'a dex shown so: not read yet, as any perp');
  assert.equal(unfundedWhy({ coin: 'BTC', closedAt: NOW - 60_000 }, NOW, true), 'settling');
  assert.equal(unfundedWhy({ coin: 'BTC', closedAt: NOW - FUNDING_SETTLE_MS }, NOW, true), 'unread');
  assert.equal(unfundedWhy({ coin: 'BTC', closedAt: NOW - 3 * H }, NOW, false), 'old', 'not among the fills read: nothing plans its hours');
});

test('a twelve-minute trade within one hour is funded at once — no hour mark, nothing paid — even the minute it closes', () => {
  const fills = trade('SOL', NOW - 47 * 60_000, NOW - 35 * 60_000);
  const [t] = tradesOf(fills);
  assert.equal(readOf(NO_FUNDING)(t), true);
  assert.equal(fundingReadFor(t, NO_FUNDING, t.closedAt + 1_000), true, 'the moment after it closed');
  /* Over the hour mark: settling for five minutes, then read. */
  const over = tradesOf(trade('SOL', NOW - 10 * 60_000, NOW + 5 * 60_000))[0];
  assert.equal(fundingReadFor(over, { rows: [], read: [{ from: over.openedAt, to: over.closedAt - 60_000 }] }, over.closedAt + 60_000), false);
  assert.equal(fundingReadFor(over, { rows: [], read: [{ from: over.openedAt, to: over.closedAt }] }, over.closedAt + FUNDING_SETTLE_MS), true);
});

test('fundingToKeep past 20 000 rows: the newest kept, a span the cut falls inside keeps its newer part — the next visit reads only the older hours', () => {
  const rows = Array.from({ length: FUNDING_KEPT_ROWS + 50 }, (_, i) => ({ time: NOW - (FUNDING_KEPT_ROWS + 50 - i) * 60_000, coin: 'BTC', usdc: -0.01, size: 1, rate: null }));
  const read = [{ from: NOW - 400 * 24 * H, to: NOW - 300 * 24 * H }, { from: rows[0].time - 1, to: NOW }];
  const kept = fundingToKeep({ rows, read });
  assert.ok(kept.rows.length <= FUNDING_KEPT_ROWS && kept.rows.length >= FUNDING_KEPT_ROWS - 1);
  assert.equal(kept.rows.at(-1).time, rows.at(-1).time, 'the newest stay');
  assert.deepEqual(kept.read, [{ from: kept.rows[0].time - 60_000 + 1, to: NOW }], 'the span cut to the rows kept, not dropped; the older one, past the rows, goes');
  assert.ok(kept.rows.every((r) => r.time >= kept.read[0].from));
  /* Several markets paid at the cut's moment: the moment goes whole, never half of it kept as read. */
  const same = [...Array.from({ length: FUNDING_KEPT_ROWS - 1 }, (_, i) => ({ time: NOW - i - 10, coin: 'BTC', usdc: 0, size: 1, rate: null })).reverse()];
  const many = [{ time: NOW - 100_000, coin: 'ETH', usdc: 0, size: 1, rate: null }, { time: NOW - 100_000, coin: 'SOL', usdc: 0, size: 1, rate: null }, ...same];
  const cut = fundingToKeep({ rows: many, read: [{ from: NOW - 200_000, to: NOW }] });
  assert.ok(!cut.rows.some((r) => r.time === NOW - 100_000), 'neither row of the cut moment kept');
  assert.equal(cut.read[0].from, NOW - 100_000 + 1);
  /* Within the room: as it was. */
  assert.deepEqual(fundingToKeep({ rows: rows.slice(0, 10), read }), { rows: rows.slice(0, 10), read });
});

test('an unknown HIP-3 dex: never asked for, never called read — after fees only, in the venue’s own words', async () => {
  const fills = trade('newdex:TSLA', NOW - 20 * H, NOW - 2 * H);
  const { ask, asked } = venue(fills);
  const got = await readTradesFunding(ask, ME, fills, NO_FUNDING, NOW, 6);
  const [t] = tradesOf(fills);
  assert.equal(asked.length, 0, 'its hours are not asked for');
  assert.equal(readOf(got.kept)(t), false);
  assert.equal(unfundedWhy(t, NOW, true), 'venue');
});
