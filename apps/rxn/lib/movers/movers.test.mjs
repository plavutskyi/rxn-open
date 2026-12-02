import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createDayReader, DAY_HOLD_MS, DAY_KEEP_MS, DAY_LOCAL, DAY_PATH, DAY_ROOM, DAY_SHARE, DAY_WEIGHT, dayBody, dayCacheOf, dayCoinOf, dayRefusalOf, dayRefusalText, dayTextOf, HOURS_ASKED, HOURS_LAG_MS, HOURS_LOCAL, HOURS_PATH, HOURS_SHARE, HOURS_WEIGHT, hoursBody, hoursCacheOf, hoursUntil, LIST_FAILED_MS, LIST_KEEP_MS, minuteTake, parseDay, parseHours } from './day.ts';
import { dayPrefixOf, screenerTakes } from './day-serve.ts';
import { screenerOn } from './flag.ts';
import { AFTER_PAUSE_MS, candleWeight, FOR_SCREEN, LOOK_AGAIN_MS, OwnLog, ROOM, SCREEN_ROOM, SHARE, waitFor } from './pace.ts';
import { LIVE_LEAST, LIVE_MOST, liveCap, liveOrder, nextRead, planReads, STALE_MS, staleOf } from './queue.ts';

/**
 * The screener's reads give way to trading: no read into a pause, none past the room the tabs leave, half its
 * share in the background while another tab reads; the tiles on screen first.
 */

test('the switch: only `on` serves the page', () => {
  assert.equal(screenerOn({ RXN_SCREENER: 'on' }), true);
  assert.equal(screenerOn({ RXN_SCREENER: ' ON ' }), true);
  assert.equal(screenerOn({ RXN_SCREENER: '1' }), false);
  assert.equal(screenerOn({}), false);
});

test('a candle read weighs 20 and one more for each 60 candles', () => {
  assert.equal(candleWeight(24 * 3_600_000, 300_000), 24);
  assert.equal(candleWeight(2 * 3_600_000, 60_000), 22);
});

test('pace: a read goes while there is room', () => {
  assert.equal(waitFor({ spent: 100, pausedFor: 0, peers: 0 }, 100, 24, false, 0, 0), 0);
  assert.equal(waitFor(null, 0, 24, true, 0, 0), 0);
});

test('pace: never into a pause, and a while after it', () => {
  assert.equal(waitFor({ spent: 0, pausedFor: 4_000, peers: 0 }, 0, 24, false, 0, 0), 4_000 + AFTER_PAUSE_MS);
  // The screener's own hold after a 429 of its own.
  assert.equal(waitFor({ spent: 0, pausedFor: 0, peers: 0 }, 0, 24, false, 30_000, 10_000), 20_000);
});

test('pace: the tabs together keep room for trading', () => {
  assert.equal(waitFor({ spent: ROOM - 10, pausedFor: 0, peers: 0 }, ROOM - 10, 24, false, 0, 0), LOOK_AGAIN_MS);
  assert.equal(waitFor({ spent: ROOM - 24, pausedFor: 0, peers: 0 }, 0, 24, false, 0, 0), 0);
});

test('pace: its own share, halved in the background while another tab reads', () => {
  // Alone — the page's own lists beside it — the background up to the share less what it leaves the tiles on screen.
  assert.equal(waitFor({ spent: 420, pausedFor: 0, peers: 0 }, 400, 24, true, 0, 0), 0);
  assert.equal(waitFor({ spent: 450, pausedFor: 0, peers: 0 }, SHARE - FOR_SCREEN, 24, true, 0, 0), LOOK_AGAIN_MS);
  assert.equal(waitFor({ spent: 450, pausedFor: 0, peers: 0 }, SHARE - FOR_SCREEN, 24, false, 0, 0), 0);
  // Another tab open: the background reads stop at half the share; the tiles on screen do not.
  assert.equal(waitFor({ spent: 350, pausedFor: 0, peers: 1 }, 300, 24, true, 0, 0), LOOK_AGAIN_MS);
  assert.equal(waitFor({ spent: 350, pausedFor: 0, peers: 1 }, 300, 24, false, 0, 0), 0);
  assert.equal(waitFor({ spent: SHARE, pausedFor: 0, peers: 0 }, SHARE, 24, false, 0, 0), LOOK_AGAIN_MS);
});

test('pace: the tiles on screen keep room the background may not take', () => {
  assert.equal(waitFor({ spent: ROOM - SCREEN_ROOM, pausedFor: 0, peers: 0 }, 0, 24, true, 0, 0), LOOK_AGAIN_MS);
  assert.equal(waitFor({ spent: ROOM - SCREEN_ROOM, pausedFor: 0, peers: 0 }, 0, 24, false, 0, 0), 0);
});

test('own log: the last minute only', () => {
  const log = new OwnLog();
  log.add(0, 24);
  log.add(30_000, 24);
  assert.equal(log.spent(40_000), 48);
  assert.equal(log.spent(70_000), 24);
});

const base = { visible: [], pool: [], minute: false, read: new Set(), readMinute: new Set(), again: new Map(), now: 0 };

test('queue: the tiles on screen first, in order; then the rest of the pick, as given', () => {
  const q = { ...base, visible: ['INIT', 'SOXL'], pool: ['BTC', 'ETH', 'INIT'], read: new Set(['INIT']) };
  assert.deepEqual(nextRead(q), { coin: 'SOXL', kind: '5m', background: false });
  assert.deepEqual(nextRead({ ...q, read: new Set(['INIT', 'SOXL']) }), { coin: 'BTC', kind: '5m', background: true });
  assert.equal(nextRead({ ...q, read: new Set(['INIT', 'SOXL', 'BTC', 'ETH']) }), null);
});

test('queue: on 1 minute, the tiles on screen take their minute candles before the background', () => {
  const q = { ...base, visible: ['INIT'], pool: ['BTC'], minute: true, read: new Set(['INIT']) };
  assert.deepEqual(nextRead(q), { coin: 'INIT', kind: '1m', background: false });
  assert.deepEqual(nextRead({ ...q, readMinute: new Set(['INIT']) }), { coin: 'BTC', kind: '5m', background: true });
});

test('live streams: a hard cap, shared out among the tabs that read the venue, never under one screen of tiles', () => {
  assert.equal(liveCap(0), LIVE_MOST);
  assert.equal(liveCap(1), LIVE_MOST / 2);
  assert.equal(liveCap(2), LIVE_MOST / 3);
  assert.equal(liveCap(9), LIVE_LEAST);
  assert.ok(LIVE_MOST <= 150, 'a small part of the 1 000 an address may hold');
  // The tiles on screen first, then the grid, then the pick; read ones only; each once; never past the cap.
  const read = new Set(['A', 'B', 'C', 'D', 'E', 'F']);
  assert.deepEqual(liveOrder([['C', 'X'], ['A', 'C', 'B'], ['F', 'E', 'D']], read, 4), ['C', 'A', 'B', 'F']);
  const many = Array.from({ length: 500 }, (_, i) => `M${i}`);
  assert.equal(liveOrder([many.slice(0, 12), many, many], new Set(many), liveCap(0)).length, LIVE_MOST);
});

test('live streams: a read market kept live by nobody stands still and is read again once old', () => {
  const read = new Set(['A', 'B', 'C']);
  const heard = new Map([['A', 0], ['B', 0], ['C', STALE_MS]]);
  assert.deepEqual([...staleOf(read, new Set(['A']), heard, STALE_MS + 1)], ['B']);
});

test('queue: a pick is whole before anything is read twice — then the markets whose candles stand still', () => {
  const q = { ...base, visible: ['V'], pool: ['BIG', 'MID', 'NEW'], read: new Set(['V', 'BIG', 'MID']), stale: new Set(['BIG']) };
  assert.deepEqual(nextRead(q), { coin: 'NEW', kind: '5m', background: true });
  assert.deepEqual(nextRead({ ...q, read: new Set(['V', 'BIG', 'MID', 'NEW']) }), { coin: 'BIG', kind: '5m', background: true });
  // On screen, a tile whose candles stand still is read again first.
  assert.deepEqual(nextRead({ ...q, stale: new Set(['V']) }), { coin: 'V', kind: '5m', background: false });
});

test('queue: a failed read waits its turn', () => {
  const q = { ...base, visible: ['A', 'B'], again: new Map([['5m:A', 10_000]]), now: 5_000 };
  assert.equal(nextRead(q).coin, 'B');
  assert.equal(nextRead({ ...q, now: 10_000 }).coin, 'A');
});

test('queue: the rest of the grid is read ahead of the scroll — in its order, in the background, before the rest of the pick', () => {
  const q = { ...base, visible: ['A', 'B'], shown: ['A', 'B', 'C', 'D'], pool: ['Z', 'D', 'C'], read: new Set(['A', 'B']) };
  assert.deepEqual(nextRead(q), { coin: 'C', kind: '5m', background: true });
  assert.deepEqual(nextRead({ ...q, read: new Set(['A', 'B', 'C']) }), { coin: 'D', kind: '5m', background: true });
  assert.deepEqual(nextRead({ ...q, read: new Set(['A', 'B', 'C', 'D']) }), { coin: 'Z', kind: '5m', background: true });
  // The tiles on screen still come first.
  assert.deepEqual(nextRead({ ...q, read: new Set() }), { coin: 'A', kind: '5m', background: false });
  // A grid read ahead goes straight to the venue within the background's pace, never by the server.
  assert.deepEqual(ways(plan({ visible: ['A'], shown: ['A', 'B', 'C'] })), ['server:5m:A', 'venue:5m:B', 'venue:5m:C']);
});

test('queue: a read under way is passed over — a screen of tiles is read together, not one after another', () => {
  const q = { ...base, visible: ['A', 'B', 'C'], pool: ['D'], minute: true, read: new Set(['C']) };
  assert.equal(nextRead({ ...q, busy: new Set(['5m:A']) }).coin, 'B');
  // A tile's minute candles are another read: they may go while its day is still on the way.
  assert.deepEqual(nextRead({ ...q, busy: new Set(['5m:A', '5m:B']) }), { coin: 'A', kind: '1m', background: false });
  assert.deepEqual(nextRead({ ...q, busy: new Set(['5m:A', '5m:B', '1m:A']) }), { coin: 'B', kind: '1m', background: false });
  const all = new Set(['5m:A', '5m:B', '1m:A', '1m:B', '1m:C']);
  assert.deepEqual(nextRead({ ...q, busy: all }), { coin: 'D', kind: '5m', background: true });
  assert.equal(nextRead({ ...q, pool: [], busy: all }), null);
});

// ---------- Several reads at once ----------

const plan = (over) =>
  planReads({
    ...base,
    atOnce: 4,
    directAtOnce: 2,
    direct: 0,
    server: () => true,
    pace: () => 0,
    weightOf: (kind) => (kind === '5m' ? 24 : 22),
    ...over,
  });
const ways = (p) => p.reads.map((r) => `${r.way}:${r.kind}:${r.coin}`);

test('plan: the tiles on screen go together by the server; the background straight to the venue, never by the server', () => {
  const p = plan({ visible: ['A', 'B'], pool: ['C', 'D', 'E'] });
  assert.deepEqual(ways(p), ['server:5m:A', 'server:5m:B', 'venue:5m:C', 'venue:5m:D']);
  assert.equal(p.waitMs, 0);
  // Never more under way than the cap, those already under way counted; never the same market twice.
  assert.deepEqual(ways(plan({ visible: ['A', 'B'], pool: ['C'], busy: new Set(['5m:A', '5m:X', '5m:Y']) })), ['server:5m:B']);
  // A server that is not asked: every read goes to the venue, two at most at once.
  assert.deepEqual(ways(plan({ visible: ['A', 'B', 'C'], server: () => false })), ['venue:5m:A', 'venue:5m:B']);
});

test('plan: a tile on screen held back by the pace does not hold up the tiles behind it', () => {
  // A — the server would not take it; the pace holds the venue: B and C still go by the server.
  const p = plan({ visible: ['A', 'B', 'C'], pool: ['D'], server: (c) => c !== 'A', pace: () => 5_000 });
  assert.deepEqual(ways(p), ['server:5m:B', 'server:5m:C']);
  assert.equal(p.waitMs, 5_000);
  // On 1 minute, a tile's minute candles go only straight to the venue: held, and the next tile's day still goes.
  const q = plan({ visible: ['A', 'B'], minute: true, read: new Set(['A']), pace: (next) => (next.kind === '1m' ? 3_000 : 0) });
  assert.deepEqual(ways(q), ['server:5m:B']);
  assert.equal(q.waitMs, 3_000);
});

test('plan: the background waits in line — held back by the pace or by the reads straight to the venue under way', () => {
  const held = plan({ pool: ['C', 'D'], pace: () => 7_000 });
  assert.deepEqual(ways(held), []);
  assert.equal(held.waitMs, 7_000);
  const full = plan({ pool: ['C', 'D'], direct: 2, busy: new Set(['5m:X', '5m:Y']) });
  assert.deepEqual(ways(full), []);
  assert.equal(full.waitMs, 0, 'a read under way frees a place: the next turn comes when it ends');
  // The reads this plan sends are counted into the pace of the next.
  const extras = [];
  plan({ pool: ['C', 'D', 'E'], pace: (_n, extra) => (extras.push(extra), 0) });
  assert.deepEqual(extras, [0, 24]);
});

// ---------- A day of candles from RXN's server ----------

const venueAnswer = (status, text) => ({ status, ok: status >= 200 && status < 300, text: async () => text });
const BARS = JSON.stringify([{ t: 1_000, T: 300_999, s: 'BTC', i: '5m', o: '1', c: '2', h: '3', l: '0.5', v: '10', n: 4 }]);
const META = JSON.stringify({ universe: [{ name: 'BTC' }, { name: 'ETH' }, { name: 'kPEPE' }] });
const DEXES = JSON.stringify([null, { name: 'xyz' }, { name: 'flx' }]);
const XYZ = JSON.stringify({ universe: [{ name: 'xyz:TSLA' }] });

/** A venue that answers each kind of read; what it was asked, in order. */
function fakeVenue(over = {}) {
  const asked = [];
  const answers = { meta: META, perpDexs: DEXES, 'meta:xyz': XYZ, candleSnapshot: BARS, ...over };
  const fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    const kind = body.type === 'meta' && body.dex ? `meta:${body.dex}` : body.type;
    asked.push(kind === 'candleSnapshot' ? `candles:${body.req.coin}` : kind);
    const a = answers[kind];
    return typeof a === 'number' ? venueAnswer(a, 'null') : venueAnswer(200, a ?? 'null');
  };
  return { asked, fetch };
}

test('day: only a market name is asked — a perp, or a HIP-3 market with its dex', () => {
  const coin = (c) => dayCoinOf(new URLSearchParams(c === null ? '' : `c=${encodeURIComponent(c)}`));
  assert.equal(coin('BTC'), 'BTC');
  assert.equal(coin('kPEPE'), 'kPEPE');
  assert.equal(coin('xyz:TSLA'), 'xyz:TSLA');
  for (const bad of [null, '', '../x', 'a b', 'BTC,ETH', '@107', 'x'.repeat(25), 'a:b:c']) assert.equal(coin(bad), null, String(bad));
  // Anything asked besides the name would be kept apart by the CDN: refused before any weight.
  assert.equal(dayCoinOf(new URLSearchParams('c=BTC&z=1')), null);
  assert.equal(dayCoinOf(new URLSearchParams('c=BTC&c=ETH')), null);
  assert.deepEqual(dayBody('BTC', 90_000_000), { type: 'candleSnapshot', req: { coin: 'BTC', interval: '5m', startTime: 90_000_000 - 86_400_000, endTime: 90_000_000 } });
  assert.equal(DAY_WEIGHT, 24);
});

test('day: a name the venue does not list costs nothing past its lists — kept ten minutes', async () => {
  const venue = fakeVenue();
  const reader = createDayReader({ infoUrl: 'https://venue/info', fetch: venue.fetch, now: () => 1_000_000 });
  assert.deepEqual(await reader.read('NOPE'), { kind: 'unknown' });
  assert.deepEqual(await reader.read('abc:TSLA'), { kind: 'unknown' }, 'a dex the venue does not list');
  assert.deepEqual(await reader.read('xyz:NOPE'), { kind: 'unknown' });
  assert.equal((await reader.read('xyz:TSLA')).kind, 'read');
  assert.equal((await reader.read('kPEPE')).kind, 'read');
  assert.deepEqual(venue.asked, ['meta', 'perpDexs', 'meta:xyz', 'candles:xyz:TSLA', 'candles:kPEPE']);
  assert.ok(LIST_KEEP_MS >= 5 * 60_000);
});

test('day: one read for every visitor of the moment — never past its candle, nor past a few seconds', async () => {
  const open = 300_000 * 4_000;
  let clock = open + 200_000;
  const venue = fakeVenue();
  const reader = createDayReader({ infoUrl: 'https://venue/info', fetch: venue.fetch, now: () => clock });
  const [a, b] = await Promise.all([reader.read('BTC'), reader.read('BTC')]);
  assert.equal(a, b);
  assert.deepEqual(a, { kind: 'read', read: { at: open + 200_000, text: BARS } });
  clock += DAY_KEEP_MS - 1;
  await reader.read('BTC');
  assert.equal(venue.asked.filter((x) => x === 'candles:BTC').length, 1);
  clock += 1;
  await reader.read('BTC');
  assert.equal(venue.asked.filter((x) => x === 'candles:BTC').length, 2, 'a few seconds, no more');
  // Read a moment before the candle closes, asked a moment after: read again.
  clock = open + 299_000;
  await reader.read('ETH');
  clock = open + 300_500;
  await reader.read('ETH');
  assert.equal(venue.asked.filter((x) => x === 'candles:ETH').length, 2, 'never across a candle');
  // The page's side: when, and the candles; anything else is no answer.
  const day = parseDay(JSON.parse(dayTextOf(a.read)));
  assert.equal(day.kind, 'day');
  assert.equal(day.at, open + 200_000);
  assert.equal(day.bars[0].t, 1_000);
  for (const bad of [null, [], { at: 'x', bars: [] }, { at: 5 }, { at: -1, bars: [] }]) assert.equal(parseDay(bad), null);
});

test('day: the CDN keeps an answer a few seconds at most, and never past the candle it was read in', () => {
  const open = 300_000 * 4_000;
  assert.equal(dayCacheOf(open + 1_000, open + 1_000), `public, max-age=0, s-maxage=${DAY_KEEP_MS / 1_000}`);
  assert.equal(dayCacheOf(open + 1_000, open + 4_000), `public, max-age=0, s-maxage=${DAY_KEEP_MS / 1_000 - 3}`);
  assert.equal(dayCacheOf(open + 296_000, open + 296_000), 'public, max-age=0, s-maxage=4');
  assert.equal(dayCacheOf(open + 299_500, open + 299_500), 'no-store');
  assert.equal(dayCacheOf(open + 1_000, open + 1_000 + DAY_KEEP_MS), 'no-store');
  assert.doesNotMatch(dayCacheOf(open, open), /stale-while-revalidate/);
});

test('day: within the budget — past it, busy with when there is room again; a kept read still answers', async () => {
  let clock = 0;
  const venue = fakeVenue();
  const take = minuteTake(DAY_LOCAL, () => clock);
  const reader = createDayReader({ infoUrl: 'https://venue/info', fetch: venue.fetch, now: () => clock, take });
  // The list first (20), then reads of 24 while the minute has room: 20 + 5 × 24 = 140 of 150.
  for (let i = 0; i < 5; i++) {
    clock = i * DAY_KEEP_MS;
    assert.equal((await reader.read('BTC')).kind, 'read', `read ${i}`);
  }
  clock = 4 * DAY_KEEP_MS + 9_000;
  const busy = await reader.read('ETH');
  // The list's weight and the first read leave the minute at 60 s: from 49 s, 11 s.
  assert.deepEqual(busy, { kind: 'busy', retryInMs: 11_000 });
  assert.equal((await reader.read('BTC')).kind, 'read', 'kept a moment ago: answered without weight');
  clock = 70_000;
  assert.equal((await reader.read('ETH')).kind, 'read');
  // The shared budget's own refusal (`lib/v1/budget.ts` throws with `retryInMs`) is passed on — and remembered: the
  // budget is not asked again (a Redis command each) until then.
  let t2 = 0;
  let takes = 0;
  const refusing = createDayReader({ infoUrl: 'https://venue/info', fetch: fakeVenue().fetch, now: () => t2, take: async () => { takes += 1; throw Object.assign(new Error('spent'), { retryInMs: 12_000 }); } });
  assert.deepEqual(await refusing.read('BTC'), { kind: 'busy', retryInMs: 12_000 });
  t2 = 2_000;
  assert.deepEqual(await refusing.read('ETH'), { kind: 'busy', retryInMs: 10_000 });
  assert.equal(takes, 1);
  t2 = 12_000;
  await refusing.read('ETH');
  assert.equal(takes, 2);
});

test('day: the venue busy holds the instance a minute; a venue failing is `failed`, and nothing failed is kept', async () => {
  let clock = 0;
  const venue = fakeVenue({ candleSnapshot: 429 });
  const reader = createDayReader({ infoUrl: 'https://venue/info', fetch: venue.fetch, now: () => clock });
  assert.deepEqual(await reader.read('BTC'), { kind: 'busy', retryInMs: DAY_HOLD_MS });
  clock = 30_000;
  const asked = venue.asked.length;
  assert.deepEqual(await reader.read('ETH'), { kind: 'busy', retryInMs: DAY_HOLD_MS - 30_000 });
  assert.equal(venue.asked.length, asked, 'nothing asked of the venue during the hold');
  const failing = fakeVenue({ candleSnapshot: 500 });
  const r2 = createDayReader({ infoUrl: 'https://venue/info', fetch: failing.fetch });
  assert.deepEqual(await r2.read('BTC'), { kind: 'failed' });
  assert.deepEqual(await r2.read('BTC'), { kind: 'failed' });
  assert.equal(failing.asked.filter((x) => x === 'candles:BTC').length, 2, 'the failure was not kept');
  // Lists that cannot be read: failed, not unknown — remembered a few seconds, then asked again.
  let t3 = 0;
  const noLists = fakeVenue({ meta: 500 });
  const r3 = createDayReader({ infoUrl: 'https://venue/info', fetch: noLists.fetch, now: () => t3 });
  assert.deepEqual(await r3.read('BTC'), { kind: 'failed' });
  await r3.read('ETH');
  assert.deepEqual(noLists.asked, ['meta']);
  t3 = LIST_FAILED_MS;
  await r3.read('ETH');
  assert.deepEqual(noLists.asked, ['meta', 'meta']);
  // An empty list is no list: not every name unknown for ten minutes.
  const empty = fakeVenue({ meta: JSON.stringify({ universe: [] }) });
  const r4 = createDayReader({ infoUrl: 'https://venue/info', fetch: empty.fetch });
  assert.deepEqual(await r4.read('BTC'), { kind: 'failed' });
  const thrown = createDayReader({ infoUrl: 'https://venue/info', fetch: async () => { throw new Error('network'); } });
  assert.deepEqual(await thrown.read('BTC'), { kind: 'failed' });
});

test('day: what the page does with a refusal — absent, held for every market, or this market by the page itself', () => {
  // Said in the body of a 200 that is never kept: no error in the page's console for a busy server.
  const said = (answer) => parseDay(JSON.parse(dayRefusalText(answer))).refusal;
  assert.deepEqual(said({ kind: 'busy', retryInMs: 42_000 }), { kind: 'held', ms: 42_000, market: false });
  assert.deepEqual(said({ kind: 'busy', retryInMs: 1 }), { kind: 'held', ms: 5_000, market: false });
  assert.deepEqual(said({ kind: 'busy', retryInMs: 9_999_000 }), { kind: 'held', ms: 120_000, market: false });
  assert.deepEqual(said({ kind: 'failed' }), { kind: 'held', ms: 20_000, market: true }, 'the venue failing from the server: all markets a while, this one for good');
  assert.deepEqual(said({ kind: 'unknown' }), { kind: 'market' });
  // An error status (a host in between, a deployment without the route) says the same in its own way.
  assert.deepEqual(dayRefusalOf(404, null), { kind: 'off' });
  assert.deepEqual(dayRefusalOf(503, '42'), { kind: 'held', ms: 42_000, market: false });
  assert.deepEqual(dayRefusalOf(503, null), { kind: 'held', ms: 20_000, market: false });
  assert.deepEqual(dayRefusalOf(502, null), { kind: 'held', ms: 20_000, market: true });
  assert.deepEqual(dayRefusalOf(400, null), { kind: 'market' });
});

test('day: the server shares the public REST budget — under its own share of it — and answers only with the screener on', async () => {
  const { v1PrefixOf } = await import('../v1/server.ts');
  for (const env of [{}, { VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' }, { VERCEL_ENV: ' development ' }]) assert.equal(dayPrefixOf(env), v1PrefixOf(env), JSON.stringify(env));
  const { V1_LIMITS } = await import('../v1/limits.ts');
  assert.ok(DAY_SHARE <= V1_LIMITS.weightPerMinute / 2, 'the public REST, replays and push keep at least half');
  assert.ok(DAY_LOCAL <= V1_LIMITS.localWeightPerMinute / 2);
  const { readFileSync } = await import('node:fs');
  const route = readFileSync(new URL('../../app/api/movers/day/route.ts', import.meta.url), 'utf8');
  // With the screener or with Today, whose charts read the same day of candles.
  assert.match(route, /if \(!screenerOn\(\) && !todayOn\(\)\) return new NextResponse\(null, \{ status: 404/);
  assert.match(route, /'cache-control': dayCacheOf\(got\.read\.at, Date\.now\(\)\)/);
  assert.match(route, /if \(got\.kind !== 'read'\) return new NextResponse\(dayRefusalText\(got\), \{ headers: \{ 'content-type': 'application\/json', \.\.\.NO_STORE \} \}\)/);
  assert.equal(DAY_PATH, '/api/movers/day');
});

test('the desk: a tile links the market in the address, a HIP-3 market with its dex', async () => {
  const { deskHrefOf, deskParamOf, isPerpName, deskInstrumentOf, deskWindowOf } = await import('./desk.ts');
  assert.equal(deskHrefOf('BTC'), '/desk?market=BTC');
  assert.equal(deskHrefOf('xyz:TSLA'), '/desk?market=xyz:TSLA');
  assert.equal(deskParamOf('?market=xyz:TSLA&x=1'), 'xyz:TSLA');
  assert.equal(deskParamOf('?x=1'), null);
  assert.equal(deskParamOf(''), null);
  // Written as a perp or not: anything else is let go without a look.
  for (const ok of ['BTC', 'kPEPE', 'xyz:TSLA', 'flx:GOLD']) assert.equal(isPerpName(ok), true, ok);
  for (const bad of ['', '@107', 'BTC/USDC', '<script>', 'xyz:', ':TSLA', 'a'.repeat(30)]) assert.equal(isPerpName(bad), false, bad);
  assert.deepEqual(deskInstrumentOf('BTC'), { coin: 'BTC', kind: 'perp' });
  assert.deepEqual(deskInstrumentOf('xyz:TSLA'), { coin: 'TSLA', kind: 'perp', dex: 'xyz' });
});

test('the desk: only a market the lists themselves name — never a name every object carries', async () => {
  const { isListedIn } = await import('./desk.ts');
  const known = { BTC: { coin: 'BTC' }, 'xyz:TSLA': { coin: 'xyz:TSLA' } };
  assert.equal(isListedIn(known, 'BTC'), true);
  assert.equal(isListedIn(known, 'xyz:TSLA'), true);
  for (const name of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__', '', 'ETH', 'B'.repeat(200)]) assert.equal(isListedIn(known, name), false, name);
  // A list built with no prototype at all reads the same.
  assert.equal(isListedIn(Object.assign(Object.create(null), { SOL: {} }), 'SOL'), true);
});

test('the desk: the first chart of the page takes the market, else the first book; neither — nothing', async () => {
  const { deskWindowOf } = await import('./desk.ts');
  const types = { q: 'quotes', b: 'dom', c: 'chart', c2: 'chart', t: 'tape' };
  const typeOf = (id) => types[id];
  assert.equal(deskWindowOf(['q', 'b', 'c', 'c2'], typeOf), 'c');
  assert.equal(deskWindowOf(['q', 'b', 't'], typeOf), 'b');
  assert.equal(deskWindowOf(['q', 't'], typeOf), null);
  assert.equal(deskWindowOf([], typeOf), null);
});

test('rxn.gg/screener is a page in every language — the language menu opens it in the one chosen, and an English address leads whom chose another language to theirs', async () => {
  const { existsSync } = await import('node:fs');
  const { isLocalizedPath, switchPath, LIVE_LOCALES } = await import('../../i18n/config.ts');
  const { languageDoorOf } = await import('../route.ts');
  assert.equal(isLocalizedPath('/screener'), true);
  for (const locale of LIVE_LOCALES) {
    if (locale === 'en') continue;
    assert.equal(switchPath('/screener', locale), `/${locale}/screener`, locale);
    assert.equal(switchPath(`/${locale}/screener`, 'en'), '/screener', `${locale} → en`);
    assert.equal(languageDoorOf('/screener', locale), `/${locale}/screener`, `${locale}: the English address leads to the chosen language`);
    assert.ok(existsSync(new URL(`../../app/${locale}/screener/page.tsx`, import.meta.url)), `${locale}: the page is there`);
  }
  assert.equal(languageDoorOf('/screener', 'en'), null, 'English stays');
});

// ---------- Near a level ----------

test('queue: Near a level reads its pick’s hours where the other picks read their day — the tiles on screen still first', () => {
  const q = { ...base, hours: true, visible: ['A'], shown: ['A', 'B'], pool: ['Z', 'A', 'B'], read: new Set(), readHours: new Set() };
  assert.deepEqual(nextRead(q), { coin: 'A', kind: '5m', background: false }, 'a tile’s picture first');
  assert.deepEqual(nextRead({ ...q, read: new Set(['A']) }), { coin: 'A', kind: '1h', background: false }, 'then its levels');
  assert.deepEqual(nextRead({ ...q, read: new Set(['A']), readHours: new Set(['A']) }), { coin: 'B', kind: '5m', background: true }, 'the rest of the grid’s pictures');
  const grid = { ...q, read: new Set(['A', 'B']), readHours: new Set(['A']) };
  assert.deepEqual(nextRead(grid), { coin: 'Z', kind: '1h', background: true }, 'the pick’s hours, the busiest first');
  assert.deepEqual(nextRead({ ...grid, readHours: new Set(['A', 'Z']) }), { coin: 'B', kind: '1h', background: true });
  // Whole, the pick reads again only the hours an hour has closed since — never the pool's days.
  const whole = { ...grid, readHours: new Set(['A', 'Z', 'B']) };
  assert.equal(nextRead(whole), null);
  assert.deepEqual(nextRead({ ...whole, staleHours: new Set(['B']) }), { coin: 'B', kind: '1h', background: true });
  assert.deepEqual(nextRead({ ...whole, staleHours: new Set(['A']) }), { coin: 'A', kind: '1h', background: false }, 'a tile on screen first');
  // A stale market whose last answer was an older copy (let go, `againAt` set) waits for it — on screen or not.
  const waits = { ...whole, staleHours: new Set(['A', 'B']), again: new Map([['1h:A', base.now + 30_000], ['1h:B', base.now + 30_000]]) };
  assert.equal(nextRead(waits), null, 'nothing asked at once for the same copy');
  assert.deepEqual(nextRead({ ...waits, now: base.now + 30_000 }), { coin: 'A', kind: '1h', background: false }, 'asked again once the wait is over');
  // With a floor on trades the pick needs the day of each market too: after every market's hours.
  const days = { ...grid, days: true };
  assert.deepEqual(nextRead(days), { coin: 'Z', kind: '1h', background: true });
  assert.deepEqual(nextRead({ ...days, readHours: new Set(['A', 'Z', 'B']) }), { coin: 'Z', kind: '5m', background: true });
  // Without it, nothing of the hours is read.
  assert.deepEqual(nextRead({ ...q, hours: false, read: new Set(['A', 'B']) }), { coin: 'Z', kind: '5m', background: true });
});

test('queue: till the first page of tiles stands, the pick’s hours go as the tiles on screen — the first screen fills first', () => {
  const q = { ...base, hours: true, visible: [], shown: [], pool: ['Z', 'Y', 'X'], readHours: new Set(), firstPage: 2 };
  assert.deepEqual(nextRead(q), { coin: 'Z', kind: '1h', background: false }, 'nothing on screen yet: the busiest market’s hours');
  // One tile found: its picture first, then the hours the page still waits on.
  const one = { ...q, visible: ['Y'], shown: ['Y'], readHours: new Set(['Z', 'Y']) };
  assert.deepEqual(nextRead(one), { coin: 'Y', kind: '5m', background: false });
  assert.deepEqual(nextRead({ ...one, read: new Set(['Y']) }), { coin: 'X', kind: '1h', background: false });
  // The page stands: the rest of the pick in the background.
  const two = { ...one, visible: ['Y', 'Z'], shown: ['Y', 'Z'], read: new Set(['Y', 'Z']) };
  assert.deepEqual(nextRead(two), { coin: 'X', kind: '1h', background: true });
  // Scrolled so that a row stands on screen: the grid still holds its page — nothing goes ahead of the background.
  assert.deepEqual(nextRead({ ...two, visible: ['Z'] }), { coin: 'X', kind: '1h', background: true });
  // Without a page given, as any pick: the hours in the background.
  assert.deepEqual(nextRead({ ...q, firstPage: undefined }), { coin: 'Z', kind: '1h', background: true });
});

test('plan: a market’s hours go by the server first, in the background too; the server busy with them, the first page’s go straight within the pace of the tiles on screen', () => {
  const q = { hours: true, visible: ['A'], shown: ['A', 'X', 'Y', 'Z'], pool: ['A', 'B', 'C', 'D'], read: new Set(['A', 'X', 'Y', 'Z']), readHours: new Set(), firstPage: 4 };
  assert.deepEqual(ways(plan(q)), ['server:1h:A', 'server:1h:B', 'server:1h:C', 'server:1h:D']);
  // The server busy with hours: straight to the venue within the pace — the background in line.
  assert.deepEqual(ways(plan({ ...q, server: (coin, kind) => kind !== '1h' })), ['venue:1h:A', 'venue:1h:B']);
  assert.deepEqual(ways(plan({ ...q, server: () => false, pace: (next) => (next.background ? 5_000 : 0) })), ['venue:1h:A']);
  // The first page not yet whole: its hours go as the tiles on screen — the background's pace does not hold them.
  const first = { ...q, visible: [], shown: [], read: new Set() };
  assert.deepEqual(ways(plan({ ...first, server: () => false, pace: (next) => (next.background ? 5_000 : 0) })), ['venue:1h:A', 'venue:1h:B']);
  // The day of a tile on screen still goes by the server; the background's days never do.
  assert.deepEqual(ways(plan({ visible: ['A'], pool: ['B'] })), ['server:5m:A', 'venue:5m:B']);
});

test('page: hours count from when they were read — an answer the CDN kept never makes the half-made candle whole, nor stays fresh the hour after', async () => {
  const { hoursKept, levelsOfHours, HOURS_AGAIN_MS } = await import('./hours-pick.ts');
  const { LEVEL_RULES } = await import('../../engine/levels.ts');
  const ten = Date.UTC(2026, 10, 28, 10);
  // Read by the server at 10:30, served by the CDN till its hour closed — and come at 11:00:16 (a clock a little ahead, or late).
  const at = ten + 30 * 60_000;
  const came = ten + 3_600_000 + 16_000;
  // Exactly the hours the hourly frame needs to stand, the last of them the 10:00 candle, half made at 10:30.
  const n = LEVEL_RULES['1h'].minBars;
  const raw = Array.from({ length: n }, (_, i) => {
    const t = ten - (n - 1 - i) * 3_600_000;
    const p = 100 + 3 * Math.sin(i / 3);
    return { t, T: t + 3_599_999, s: 'X', i: '1h', o: String(p), c: String(p + 0.5), h: String(p + 1), l: String(p - 1), v: '1000', n: 50 };
  });
  const kept = hoursKept(raw, at, came);
  assert.deepEqual(kept.levels, levelsOfHours(raw, at), 'the levels as of 10:30');
  assert.equal(kept.levels.state, 'few', 'as of 10:30 the 10:00 candle was being built: an hour short');
  assert.notEqual(levelsOfHours(raw, came).state, 'few', 'counted by the clock it came at, the half-made candle passes for closed');
  assert.equal(kept.at, at);
  assert.equal(hoursUntil(kept.at), ten + 3_600_000 + HOURS_LAG_MS, 'fresh till 11:00:15, not 12:00:15');
  assert.equal(kept.againAt, came + HOURS_AGAIN_MS, 'its hour closed already: asked again a while on — the same copy would come back at once');
  assert.equal(hoursKept(raw, at, at + 5_000).againAt, null, 'come in time: read again once its hour closes');
  // Hours read later are not taken back by an older copy — and its market waits a while: asked at once, the CDN would
  // bring the same copy back, ask after ask, till its copy ran out by the server's clock.
  assert.deepEqual(hoursKept(raw, at, came, at + 1), { levels: null, againAt: came + HOURS_AGAIN_MS }, 'an older copy: let go, asked again a while on');
  // The page keeps the answer's own time: the server's read of it, or its own ask of the venue — never when it came.
  const { readFileSync } = await import('node:fs');
  const feed = readFileSync(new URL('./feed.ts', import.meta.url), 'utf8');
  assert.match(feed, /if \(day\.kind === 'hours'\) return await keepHours\(coin, day\.bars, day\.at\);/);
  assert.match(feed, /const now = Date\.now\(\);[\s\S]*if \(next\.kind === '1h'\) await keepHours\(next\.coin, body, now\);/);
  assert.match(feed, /const got = hoursKept\(raw, at, Date\.now\(\), hoursAt\.get\(coin\)\);[\s\S]*hoursAt\.set\(coin, got\.at\);/);
  // The wait is set before a let-go copy returns: the market is never left stale and free to be asked at once.
  assert.match(feed, /const got = hoursKept\(raw, at, Date\.now\(\), hoursAt\.get\(coin\)\);\s*if \(got\.againAt !== null\) again\.set\(`1h:\$\{coin\}`, got\.againAt\);[\s\S]*?if \(got\.levels === null\) return;/);
  assert.doesNotMatch(feed, /levelsOfHours\(raw, Date\.now\(\)\)|keepHours\([^)]*Date\.now\(\)\)/);
});

test('server: a market’s hours are the chart’s own read of its hourly frame, weight 32, kept till their hour closes', async () => {
  const { candleBody, candlesAsked, SHARED_READ } = await import('../levels/read.ts');
  const { weightOf } = await import('../market/info.ts');
  const { FOUR_HOUR_BARS } = await import('../../engine/hour-levels.ts');
  const at = Date.UTC(2026, 10, 28, 10, 20);
  // Written out in `day.ts` so the screener's page loads none of the levels' code — and held the same as the chart's.
  assert.equal(HOURS_ASKED, candlesAsked('1h'));
  assert.equal(HOURS_LAG_MS, SHARED_READ.lagMs);
  for (const t of [at, Date.UTC(2026, 10, 28, 11), Date.UTC(2026, 10, 28, 11) - 1]) assert.deepEqual(hoursBody('BTC', t), candleBody('BTC', '1h', t));
  assert.equal(HOURS_WEIGHT, 32);
  assert.equal(HOURS_WEIGHT, weightOf(hoursBody('BTC', at)), 'as the page’s reader weighs it');
  assert.equal(FOUR_HOUR_BARS, candlesAsked('4h'), 'the joined four-hour frame keeps the chart’s window');
  assert.equal(HOURS_PATH, '/api/movers/hours');
  // Kept till the hour closes, a few seconds late as the chart counts it.
  const hour = Date.UTC(2026, 10, 28, 11);
  assert.equal(hoursUntil(at), hour + SHARED_READ.lagMs);
  assert.equal(hoursUntil(hour + 5_000), hour + SHARED_READ.lagMs, 'a read in the first seconds still has the last hour open');
  assert.equal(hoursUntil(hour + SHARED_READ.lagMs), hour + 3_600_000 + SHARED_READ.lagMs);
  assert.equal(hoursCacheOf(at, at), `public, max-age=0, s-maxage=${(hour + SHARED_READ.lagMs - at) / 1_000}`);
  assert.equal(hoursCacheOf(at, hour + SHARED_READ.lagMs - 500), 'no-store');

  let clock = at;
  const HOURS = JSON.stringify([{ t: hour - 3_600_000, T: hour - 1, s: 'BTC', i: '1h', o: '1', c: '2', h: '3', l: '0.5', v: '10', n: 4 }]);
  const venue = fakeVenue({ candleSnapshot: HOURS });
  // The budget is not what this asks: the reads within the minute here would pass the hours' own ceiling.
  const open = async () => {};
  const reader = createDayReader({ infoUrl: 'https://venue/info', fetch: venue.fetch, now: () => clock, take: open, takeHours: open });
  const read = await reader.read('BTC', 'hours');
  assert.deepEqual(read, { kind: 'read', read: { at, text: HOURS } });
  clock = hour + SHARED_READ.lagMs - 1;
  assert.equal(await reader.read('BTC', 'hours'), read, 'one read till the hour closes');
  await reader.read('BTC');
  assert.equal(venue.asked.filter((x) => x === 'candles:BTC').length, 2, 'the day is a read of its own');
  clock = hour + SHARED_READ.lagMs;
  await reader.read('BTC', 'hours');
  assert.equal(venue.asked.filter((x) => x === 'candles:BTC').length, 3, 'the next hour reads again');
  // The page's side: the venue's candles as it wrote them, and the levels from them where their code is.
  const hours = parseHours(JSON.parse(dayTextOf(read.read)));
  assert.deepEqual(hours, { kind: 'hours', at, bars: JSON.parse(HOURS) });
  const { levelsOfHours } = await import('./hours-pick.ts');
  assert.deepEqual(levelsOfHours(hours.bars, at), { state: 'few', levels: [] }, 'one hour: too little history');
  assert.deepEqual(levelsOfHours(null, at), { state: 'few', levels: [] });
  assert.deepEqual(parseHours({ refused: 'busy', retryInMs: 9_000 }), { kind: 'refused', refusal: { kind: 'held', ms: 9_000, market: false } });
  assert.equal(parseHours(null), null);
});

test('server: the hours answer only with the screener and levels on the chart both on', async () => {
  const { readFileSync } = await import('node:fs');
  const route = readFileSync(new URL('../../app/api/movers/hours/route.ts', import.meta.url), 'utf8');
  assert.match(route, /if \(\(!screenerOn\(\) && !todayOn\(\)\) \|\| !CHART_LEVELS\) return new NextResponse\(null, \{ status: 404/);
  assert.match(route, /dayReaderOf\(HL\.info\)\.read\(coin, 'hours'\)/);
  assert.match(route, /'cache-control': hoursCacheOf\(got\.read\.at, Date\.now\(\)\)/);
  // Without levels the screener asks nothing of it, and the page is as before.
  const screener = readFileSync(new URL('../../components/movers/Screener.tsx', import.meta.url), 'utf8');
  assert.match(screener, /const VIEWS_HERE = viewsOf\(CHART_LEVELS\)/);
  assert.match(screener, /if \(CHART_LEVELS\) hold\.current\?\.want\([^\n]*\{ hours, days, firstPage \}\);\n\s*else hold\.current\?\.want\(list\(visibleKey\), list\(shownKey\), list\(poolKey\), frame === '1m'\);/);
  assert.match(screener, /return CHART_LEVELS \? \{ \.\.\.row, level: /);
});

/**
 * The server's budget while the hours of Near a level refill — every hour, every answer of the CDN gone at once: a read of
 * hours asked every quarter of a second for ten minutes, the public REST spending beside it, and for the first five a day
 * of a tile on screen asked every ten seconds, each a market not kept. What the days were answered, how many hours were
 * read once the days went quiet, and what the hours took a minute at the most.
 */
async function refill({ oneCeiling = false, minutes = 10 } = {}) {
  const { memoryWindow } = await import('../v1/window.ts');
  const { sharedWeight } = await import('../v1/budget.ts');
  const { V1_LIMITS } = await import('../v1/limits.ts');
  const coins = Array.from({ length: 400 }, (_, i) => `C${i}`);
  const venue = fakeVenue({ meta: JSON.stringify({ universe: coins.map((name) => ({ name })) }) });
  let clock = Date.UTC(2026, 10, 28, 11, 0, 15);
  const window = memoryWindow();
  const takes = screenerTakes(window, () => clock);
  // As before: the hours under the days' own ceiling.
  const budget = oneCeiling ? { take: takes.take, takeHours: takes.take } : takes;
  const reader = createDayReader({ infoUrl: 'https://venue/info', fetch: venue.fetch, now: () => clock, ...budget });
  const rest = sharedWeight(window, () => clock, V1_LIMITS.weightPerMinute);
  const days = { read: 0, busy: 0 };
  const hourReads = [];
  let quiet = 0;
  let next = 0;
  for (let ms = 0; ms < minutes * 60_000; ms += 250) {
    clock += 250;
    if (ms % 60_000 === 0) await rest.take(30).catch(() => {});
    if (ms < (minutes / 2) * 60_000 && ms % 10_000 === 0) {
      const got = await reader.read(`C${399 - Math.floor(ms / 10_000)}`);
      days[got.kind === 'read' ? 'read' : 'busy'] += 1;
    }
    const got = await reader.read(coins[next % 300], 'hours');
    if (got.kind === 'read') {
      hourReads.push(clock);
      if (ms >= (minutes / 2) * 60_000) quiet += 1;
      next += 1;
    }
  }
  const mostAMinute = Math.max(0, ...hourReads.map((t) => hourReads.filter((u) => u <= t && t - u < 60_000).length)) * HOURS_WEIGHT;
  return { days, hours: hourReads.length, quiet, mostAMinute };
}

test('server: while the hours refill, the days of the tiles on screen are always answered — the hours stop sooner', async () => {
  assert.equal(HOURS_SHARE, DAY_SHARE - DAY_ROOM);
  assert.ok(DAY_ROOM >= 6 * DAY_WEIGHT, 'six days a minute past whatever the hours read');
  assert.ok(HOURS_LOCAL <= DAY_LOCAL - 3 * DAY_WEIGHT);
  const split = await refill();
  assert.deepEqual(split.days, { read: 30, busy: 0 }, 'every day answered while the hours refill');
  assert.ok(split.quiet >= 12, `the days quiet, the hours go: ${split.quiet} in five minutes`);
  assert.ok(split.mostAMinute <= HOURS_SHARE, `the hours took ${split.mostAMinute} a minute at the most`);
  // One ceiling for both, as before: the hours take the minute, and the days are refused.
  const one = await refill({ oneCeiling: true });
  assert.ok(one.days.busy >= 15, `one ceiling: ${one.days.busy} of 30 days refused`);
});

test('server: a refusal of the hours holds the hours alone; one of the days holds both', async () => {
  let clock = 0;
  const venue = fakeVenue();
  let hoursOpen = false;
  let daysOpen = true;
  let asked = { day: 0, hours: 0 };
  const reader = createDayReader({
    infoUrl: 'https://venue/info',
    fetch: venue.fetch,
    now: () => clock,
    take: async () => {
      asked.day += 1;
      if (!daysOpen) throw Object.assign(new Error('spent'), { retryInMs: 30_000 });
    },
    takeHours: async () => {
      asked.hours += 1;
      if (!hoursOpen) throw Object.assign(new Error('spent'), { retryInMs: 20_000 });
    },
  });
  assert.deepEqual(await reader.read('BTC', 'hours'), { kind: 'busy', retryInMs: 20_000 });
  clock = 1_000;
  assert.equal((await reader.read('BTC')).kind, 'read', 'the days still go');
  assert.deepEqual(await reader.read('ETH', 'hours'), { kind: 'busy', retryInMs: 19_000 }, 'remembered: the budget is not asked again');
  assert.equal(asked.hours, 1);
  hoursOpen = true;
  daysOpen = false;
  clock = 21_000;
  assert.deepEqual(await reader.read('ETH'), { kind: 'busy', retryInMs: 30_000 });
  clock = 22_000;
  assert.deepEqual(await reader.read('kPEPE', 'hours'), { kind: 'busy', retryInMs: 29_000 }, 'the days refused: the budget is past the hours’ ceiling too');
  assert.equal(asked.hours, 1);
});

test('top-bar Screener link appears beside Markets only when routes.screener is on', async () => {
  const { mainOf, placeOf, tabsOf } = await import('../bar/nav.ts');
  const { rowOf } = await import('../bar/groups.ts');
  const { footOf } = await import('../chrome.ts');
  const off = { predictions: false, screener: false };
  const on = { predictions: false, screener: true };
  assert.ok(!mainOf(off).some((l) => l.id === 'screener'), 'off: no Screener link in flat bar');
  assert.ok(mainOf(on).some((l) => l.id === 'screener'), 'on: Screener link in flat bar');
  const onIds = rowOf(on).map((e) => (e.kind === 'link' ? e.link.id : e.group.id));
  const offIds = rowOf(off).map((e) => (e.kind === 'link' ? e.link.id : e.group.id));
  assert.ok(!offIds.includes('screener'), 'off: no Screener in grouped bar');
  assert.ok(onIds.includes('screener'), 'on: Screener in grouped bar');
  assert.equal(onIds.indexOf('screener'), onIds.indexOf('markets') + 1, 'Screener stands directly beside Markets');
  assert.equal(placeOf('/screener', '', on), 'screener');
  assert.equal(placeOf('/screener', '', off), null);
  // A phone: the screener is a tab of its own, in the middle of the foot — never behind Markets.
  assert.deepEqual(tabsOf(on).find((tab) => tab.id === 'screener'), { id: 'screener', place: 'screener', href: '/screener', holds: ['screener'] }, 'on: a tab of its own on a phone');
  assert.equal(tabsOf(on)[0].href, '/markets', 'Markets is the list of every market');
  assert.ok(!tabsOf(off).some((tab) => tab.id === 'screener'), 'off: no such tab');
  assert.ok(footOf(on)[0][1].some(([, name]) => name === 'nav.screener'), 'on: Screener link in Trade footer column');
  assert.ok(!footOf(off)[0][1].some(([, name]) => name === 'nav.screener'), 'off: no Screener link in Trade footer column');
});
