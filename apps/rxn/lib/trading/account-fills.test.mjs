/**
 * The page's fills read again only for what is new: `readNewFills` against a
 * made-up Hyperliquid — the newest 2 000 whole once, then `userFillsByTime` from the newest row read, each fill once, the
 * newest first as `userFills` keeps them; a whole answer of new rows reads the newest 2 000 again. And what the page hands
 * the day limit (`dayFills`): the rows as sent, every fill from `from` on — and the day limit's own read the page takes in
 * turn (`fillsOfRead`): one read of the fills for both.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { FILLS_KEPT, fillsOfRead, readNewFills } = await import('./account.ts');

const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const T = 1_800_000_000_000;
const row = (oid, time, { coin = 'BTC', closedPnl = 0, cloid = null } = {}) => ({ coin, px: '100000', sz: '0.001', side: 'B', time, dir: 'Open Long', fee: '0.05', builderFee: '0.02', feeToken: 'USDC', closedPnl: String(closedPnl), startPosition: '0', hash: `0x${oid}`, oid, tid: oid * 10, crossed: true, cloid });

/** Hyperliquid's two lists over `fills`: `userFills` the newest 2 000, newest first; `userFillsByTime` from a time, oldest first, 2 000 at most. */
function venue(fills) {
  const asked = [];
  const ask = async (body) => {
    asked.push(body);
    const sorted = [...fills].sort((a, b) => a.time - b.time);
    if (body.type === 'userFills') return sorted.slice(-FILLS_KEPT).reverse();
    if (body.type === 'userFillsByTime') return sorted.filter((f) => f.time >= body.startTime).slice(0, FILLS_KEPT);
    return null;
  };
  return { asked, reader: { ask, now: () => T + 10_000 } };
}

test('nothing kept: the newest 2 000 whole — every fill the account has when fewer; the newest row any kind', async () => {
  const fills = [row(1, T - 3_000), row(2, T - 2_000, { cloid: '0xabc' }), row(3, T - 1_000, { coin: '#14731' })];
  const v = venue(fills);
  const read = await readNewFills(USER, null, null, v.reader);
  assert.deepEqual(v.asked.map((b) => b.type), ['userFills']);
  assert.deepEqual(read.fills.map((f) => f.orderId), [2, 1], 'perps only, the newest first');
  assert.equal(read.fills[0].cloid, '0xabc');
  assert.equal(read.newest, T - 1_000, 'the outcome fill’s moment: the next read goes on from it');
  assert.equal(read.added, true);
  assert.deepEqual(read.read, { at: T + 10_000, from: null, rows: [...fills].reverse() }, 'fewer than 2 000: every fill, from the first');
});

test('kept: only what is new — from the newest row read, that moment asked again, each fill once, the newest first', async () => {
  const fills = [row(1, T - 3_000), row(2, T - 2_000)];
  const v = venue(fills);
  const first = await readNewFills(USER, null, null, v.reader);
  /* Two fills land, one of them of the same moment as the newest read. */
  fills.push(row(3, T - 2_000), row(4, T - 500));
  const next = await readNewFills(USER, first.fills, first.newest, v.reader);
  assert.deepEqual(v.asked.at(-1), { type: 'userFillsByTime', user: USER, startTime: T - 2_000, aggregateByTime: false });
  assert.deepEqual(next.fills.map((f) => f.orderId), [4, 3, 2, 1]);
  assert.equal(next.added, true);
  assert.equal(next.newest, T - 500);
  assert.equal(next.read.from, T - 2_000, 'every fill from the moment asked');
  assert.deepEqual(next.read.rows, [row(2, T - 2_000), row(3, T - 2_000), row(4, T - 500)], 'as sent');
  /* Nothing new: one list of three rows, nothing added. */
  const quiet = await readNewFills(USER, next.fills, next.newest, v.reader);
  assert.equal(quiet.added, false);
  assert.deepEqual(quiet.fills.map((f) => f.orderId), [4, 3, 2, 1]);
  assert.equal(v.asked.filter((b) => b.type === 'userFills').length, 1, 'whole once');
});

test('the newest row read goes before the newest fill kept: outcome fills since are not read again and again', async () => {
  const v = venue([row(1, T - 60_000), ...Array.from({ length: 50 }, (_, i) => row(10 + i, T - 50_000 + i * 100, { coin: '#14731' }))]);
  const first = await readNewFills(USER, null, null, v.reader);
  assert.equal(first.fills.length, 1);
  await readNewFills(USER, first.fills, first.newest, v.reader);
  assert.equal(v.asked.at(-1).startTime, T - 50_000 + 49 * 100);
});

test('a whole answer of new rows: more may be behind it — the newest 2 000 read again, every fill newer than its oldest moment', async () => {
  const fills = [row(1, T - 10_000_000)];
  const v = venue(fills);
  const first = await readNewFills(USER, null, null, v.reader);
  for (let i = 0; i < FILLS_KEPT + 10; i++) fills.push(row(100 + i, T - 5_000_000 + i));
  const next = await readNewFills(USER, first.fills, first.newest, v.reader);
  assert.deepEqual(v.asked.map((b) => b.type), ['userFills', 'userFillsByTime', 'userFills']);
  assert.equal(next.fills.length, FILLS_KEPT);
  assert.equal(next.fills[0].orderId, 100 + FILLS_KEPT + 9);
  const oldest = T - 5_000_000 + 10;
  assert.equal(next.read.from, oldest + 1, 'of its oldest moment some may be left out');
});

test('a read that is not a list of fills is not taken for none', async () => {
  const v = venue([row(1, T)]);
  const first = await readNewFills(USER, null, null, v.reader);
  await assert.rejects(readNewFills(USER, first.fills, first.newest, { ...v.reader, ask: async () => null }), /fills/);
  await assert.rejects(readNewFills(USER, null, null, { ...v.reader, ask: async () => ({ error: 'busy' }) }), /fills/);
});

test('the day limit’s own read taken as the page’s: each fill once, the newest first — only when it reaches back to the page’s newest', async () => {
  const { fills: kept } = await readNewFills(USER, null, null, venue([row(1, T - 4_000), row(2, T - 3_000), row(3, T - 2_000)]).reader);
  const listed = (rows) => rows.map((f) => ({ orderId: f.orderId, time: f.time }));
  /* The day read from its newest — the page's newest too — that moment asked again: one fill already kept, two new. */
  const day = { at: T, from: T - 2_000, rows: [row(3, T - 2_000), row(4, T - 1_000), row(5, T - 500, { coin: 'xyz:TSLA' })] };
  const taken = fillsOfRead(USER, kept, T - 2_000, day);
  assert.deepEqual(listed(taken.fills), [{ orderId: 5, time: T - 500 }, { orderId: 4, time: T - 1_000 }, { orderId: 3, time: T - 2_000 }, { orderId: 2, time: T - 3_000 }, { orderId: 1, time: T - 4_000 }]);
  assert.equal(taken.added, true);
  assert.equal(taken.newest, T - 500);
  assert.equal(taken.read, day, 'the read as the day made it: handed back, the day sees its own and takes nothing');
  assert.equal(fillsOfRead(USER, taken.fills, taken.newest, { ...day, at: T + 1 }).added, false, 'read again: nothing new');
  /* A read that begins after the page's newest leaves a gap: not taken — the page reads its own. */
  assert.equal(fillsOfRead(USER, kept, T - 2_000, { ...day, from: T - 1_999 }), null);
  /* Rows that are not fills are not taken for none. */
  assert.equal(fillsOfRead(USER, kept, T - 2_000, { ...day, rows: { error: 'busy' } }), null);
  /* The day's whole read from midnight reaches back to anything kept. */
  assert.equal(fillsOfRead(USER, kept, T - 2_000, { ...day, from: T - 86_400_000 }).fills.length, 5);
});

test('the page reads its fills through it — as it opens and after — hands each read to the day limit and takes the day limit’s', () => {
  const store = readFileSync(new URL('./store.ts', import.meta.url), 'utf8');
  assert.match(store, /readNewFills\(owner, null\)/, 'as the page opens');
  assert.match(store, /readNewFills\(owner, get\(\)\.fills, fillsRead\?\.owner === owner \? fillsRead\.newest : null, \{\}, get\(\)\.spotFills\)/, 'after: only what is new');
  assert.doesNotMatch(store, /await readFills\(owner\)/, 'never the newest 2 000 whole again by itself');
  assert.match(store, /if \(read\.added\) toolsForDay\(\)\?\.dayForget\(read\.read\.at\);/, 'new fills tell the day, as of when the read began — the read holds them');
  assert.match(store, /dayFills: \(\) => \(fillsRead\?\.owner === owner && get\(\)\.owner === owner \? fillsRead\.read : null\)/, 'the day counts from the page’s read');
  assert.match(store, /const read = toolsForDay\(\)\?\.dayFillsRead\(\) \?\? null;[\s\S]*?const taken = fillsOfRead\(owner, kept, fillsRead\.newest, read, get\(\)\.spotFills\);/, 'the page takes the day’s read');
  assert.match(store, /const dayReads = toolsForDay\(\)\?\.dayPacing\(\) === true && Date\.now\(\) - fillsDueAt < FILLS_RETRY_MS;\s*\/\*[^*]*\*\/\s*if \(fillsDue && !dayReads && /, 'while an algorithm paces the day, the page waits for its read');
});

test('a TWAP’s slices filled since the page last read its TWAPs: the dexes told to the day limit — none when nothing more executed', async () => {
  const { twapsFilled } = await import('./store.ts');
  const twap = (coin, executed, startedAt = T) => ({ twapId: 1, coin, side: 'short', size: 10, executed, executedUsd: executed * 400, minutes: 5, reduceOnly: true, startedAt, status: 'activated', running: true });
  assert.deepEqual(twapsFilled([twap('xyz:TSLA', 2), twap('BTC', 0.01, T + 1)], [twap('xyz:TSLA', 2), twap('BTC', 0.01, T + 1)]), [], 'nothing more executed');
  assert.deepEqual(twapsFilled([twap('xyz:TSLA', 2), twap('BTC', 0.01, T + 1)], [twap('xyz:TSLA', 4), twap('BTC', 0.02, T + 1)]), ['xyz', ''], 'a slice on each');
  assert.deepEqual(twapsFilled(null, [twap('xyz:TSLA', 1)]), ['xyz'], 'not read before: what executed counts');
  assert.deepEqual(twapsFilled([twap('xyz:TSLA', 2)], null), [], 'not read now: nothing told');
});

/**
 * The spot pairs' fills of the same reads: the pro desk's day counts them beside the perpetuals'. The account's
 * list reads perpetuals only (`parseDexFills` leaves «@107» and «PURR/USDC» out, and every fee not in USDC): the desk's
 * Live day saw no spot trade at all. The reads keep them apart, each once, as they keep the perpetuals'.
 */
const spot = (oid, time, coin = '@107', side = 'B') => ({ coin, px: '40', sz: '1', side, time, dir: side === 'B' ? 'Buy' : 'Sell', fee: side === 'B' ? '0.0004' : '0.03', builderFee: '0', feeToken: side === 'B' ? 'HYPE' : 'USDC', closedPnl: side === 'B' ? '0' : '2', startPosition: '0', hash: `0x${oid}`, oid, tid: oid * 10, crossed: true });

test('spot fills ride beside the perpetuals: read once whole, then only what is new, each once — and a spot fill alone is news', async () => {
  const fills = [row(1, T - 3_000), spot(2, T - 2_500)];
  const v = venue(fills);
  const first = await readNewFills(USER, null, null, v.reader);
  assert.deepEqual(first.fills.map((f) => f.orderId), [1], 'the account’s list: perpetuals only, as before');
  assert.deepEqual(first.spot.map((f) => [f.coin, f.orderId, f.feeToken]), [['@107', 2, 'HYPE']], 'the old reads dropped it');
  assert.equal(first.spotAdded, true);
  /* A spot sale lands, nothing on the perpetuals. */
  fills.push(spot(3, T - 1_000, 'PURR/USDC', 'A'));
  const next = await readNewFills(USER, first.fills, first.newest, v.reader, first.spot);
  assert.equal(next.added, false, 'no perpetual moved');
  assert.equal(next.spotAdded, true);
  assert.deepEqual(next.spot.map((f) => f.orderId), [3, 2]);
  /* Read again: nothing new, nothing twice. */
  const quiet = await readNewFills(USER, next.fills, next.newest, v.reader, next.spot);
  assert.equal(quiet.spotAdded, false);
  assert.deepEqual(quiet.spot.map((f) => f.orderId), [3, 2]);
  /* The day limit's own read taken in turn: its spot rows too. */
  const taken = fillsOfRead(USER, quiet.fills, quiet.newest, { at: T + 20_000, from: T - 1_000, rows: [spot(3, T - 1_000, 'PURR/USDC', 'A'), spot(4, T - 100)] }, quiet.spot);
  assert.equal(taken.added, false);
  assert.equal(taken.spotAdded, true);
  assert.deepEqual(taken.spot.map((f) => f.orderId), [4, 3, 2]);
});

test('the store keeps the spot fills with every read, reads the fills when the coins held in spot move, and the live hand counts them', () => {
  const store = readFileSync(new URL('./store.ts', import.meta.url), 'utf8');
  assert.match(store, /set\(\{ fills: read\.fills, spotFills: read\.spot \}\);/);
  assert.match(store, /fills: early, spotFills: first\?\.spot \?\? null, twaps/);
  assert.match(store, /if \(taken\.spotAdded\) set\(\{ spotFills: taken\.spot \}\);\n    if \(!taken\.added\) return;/, 'a spot fill alone is kept: the read moved past it');
  assert.match(store, /if \(spot && coinsBefore !== null && coinsBefore !== spotCoinsKey\(spot\)\) \{\n        if \(!fillsDue\) fillsDueAt = Date\.now\(\);\n        fillsDue = true;/, 'a spot limit filled later: its fill is read');
  const hand = readFileSync(new URL('../../components/trading/ProDomHand.tsx', import.meta.url), 'utf8');
  assert.match(hand, /const spotDayOf = \(since: number\) => \(spotFills \? spotDayFills\(spotFills, \(coin\) => pairs\.get\(coin\) \?\? null, since\) : null\);\n    const first = spotDayOf\(dayBounds\(Date\.now\(\), offset\)\.since\);\n    const day = fills && first && first\.foreign\.length === 0 \? \[\.\.\.perpDayFills\(fills\), \.\.\.first\.fills\] : null;/);
  assert.match(hand, /const spotDay = spotDayOf\(since\);\n      if \(spotFills && \(!spotDay \|\| spotDay\.foreign\.length > 0\)\) return null;/, "today's spot trades read as the limits ask, past midnight too");
  assert.doesNotMatch(hand, /f\.closedPnl - f\.fee - f\.builderFee/, 'the day’s sums are the engine’s');
});
