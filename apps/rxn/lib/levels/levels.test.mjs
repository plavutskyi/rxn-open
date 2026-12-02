import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ChartSocket } from '../chart/socket.ts';
import { BookFeed, showBook } from '../book/feed.ts';
import { bookSocketOnly, countedHold, socketBook } from '../chart/feed.ts';
import { useMarket } from '../market/store.ts';
import { DAY_MS, HOUR_MS, NO_BIG_TRACK, trackBigOrders } from '../../engine/levels.ts';
import { bigOrderGrouping, bookMid, denserThan, reachPct, WIDE_REACH_PCT, wideGrouping } from './book.ts';
import { chartGroups, levelRows, LINE_EVERY_MS, NAME_SHARE, NEAR_LINE_PCT, nearPctFor, seenToday, spanParts, VIEW_HOURS } from './lines.ts';
import { DEFAULT_LEVEL_PREFS, readLevelPrefs } from './prefs.ts';
import { AFTER_PAUSE_MS, candleBody, candlesAsked, createLevelsReader, KEEP_MARKETS, LEVELS_ROOM, LOOK_AGAIN_MS, RETRY_MS, SHARED_READ, stillFresh, waitFor } from './read.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// ---------- Candles ----------

test('a read of the levels gives way to trading: room under the levels’ share, never into a pause', () => {
  assert.equal(waitFor(null, 30), 0, 'not a page: always room');
  assert.equal(waitFor({ spent: 100, pausedFor: 0, peers: 0 }, 30), 0);
  assert.equal(waitFor({ spent: LEVELS_ROOM - 29, pausedFor: 0, peers: 1 }, 30), LOOK_AGAIN_MS);
  assert.equal(waitFor({ spent: 0, pausedFor: 4_000, peers: 0 }, 30), 4_000 + AFTER_PAUSE_MS);
});

const T0 = Date.UTC(2026, 10, 28, 10, 0, 0);
const candles = (frame, at) => {
  const body = candleBody('BTC', frame, at);
  const ms = { '1h': HOUR_MS, '4h': 4 * HOUR_MS, '1d': 24 * HOUR_MS }[frame];
  const out = [];
  for (let t = body.req.startTime; t <= at; t += ms) out.push({ t, T: t + ms - 1, s: 'BTC', i: frame, o: '100', h: '101', l: '99', c: '100.5', v: '1', n: 1 });
  return out;
};

test('the levels ask the same reads as the trend’s lights, each frame once until a candle of it closes', async () => {
  let now = T0 + 30 * 60_000;
  const asked = [];
  const reader = createLevelsReader({
    now: () => now,
    info: async (body) => {
      asked.push(body);
      return candles(body.req.interval, now);
    },
  });
  const view = await reader.read('BTC');
  assert.deepEqual(asked.map((b) => b.req.interval), ['1h', '4h', '1d']);
  assert.deepEqual(asked[0], candleBody('BTC', '1h', now));
  assert.ok(view.candles['1h'].length > 700);
  assert.deepEqual(view.failed, []);
  now += 10 * 60_000;
  await reader.read('BTC');
  assert.equal(asked.length, 3, 'no candle closed: nothing read again');
  now = T0 + HOUR_MS + 20_000;
  await reader.read('BTC');
  assert.deepEqual(asked.slice(3).map((b) => b.req.interval), ['1h'], 'the hour closed: the hourly frame alone');
});

test('a minute full of trading holds the levels back; a failed read keeps the candles it had and tries again later', async () => {
  let now = T0 + 5 * 60_000;
  let load = { spent: LEVELS_ROOM, pausedFor: 0, peers: 1 };
  let fail = false;
  const asked = [];
  const reader = createLevelsReader({
    now: () => now,
    load: () => load,
    info: async (body) => {
      asked.push(body.req.interval);
      if (fail) throw new Error('429');
      return candles(body.req.interval, now);
    },
  });
  let view = await reader.read('BTC');
  assert.deepEqual(asked, []);
  assert.deepEqual(view.waiting, ['1h', '4h', '1d']);
  load = { spent: LEVELS_ROOM - 40, pausedFor: 0, peers: 1 };
  now += LOOK_AGAIN_MS;
  view = await reader.read('BTC');
  assert.deepEqual(asked, ['1h'], 'room for one read: the finest frame first, the rest wait');
  assert.deepEqual(view.waiting, ['4h', '1d']);
  load = null;
  now += LOOK_AGAIN_MS;
  await reader.read('BTC');
  assert.deepEqual(asked, ['1h', '4h', '1d']);
  fail = true;
  now = T0 + HOUR_MS + 20_000;
  view = await reader.read('BTC');
  assert.deepEqual(view.failed, ['1h']);
  assert.ok(view.candles['1h'].length > 700, 'the history read before still stands');
  await reader.read('BTC');
  assert.equal(asked.length, 4, 'not asked again before the retry');
  fail = false;
  now += RETRY_MS;
  view = await reader.read('BTC');
  assert.deepEqual(view.failed, []);
});

test('the candles of the last few markets are kept: a visit through many lets the oldest go, read again when it comes back', async () => {
  const now = T0 + 5 * 60_000;
  const asked = [];
  const reader = createLevelsReader({
    now: () => now,
    info: async (body) => {
      asked.push(body.req.coin);
      return candles(body.req.interval, now).map((c) => ({ ...c, s: body.req.coin }));
    },
  });
  const coins = Array.from({ length: KEEP_MARKETS + 1 }, (_, i) => `C${i}`);
  for (const coin of coins) await reader.read(coin);
  assert.deepEqual(reader.view('C0').candles, {}, 'the first market let go');
  assert.ok(reader.view('C1').candles['1h'].length > 0, 'the rest kept');
  assert.ok(reader.view(coins.at(-1)).candles['1d'].length > 0);
  const before = asked.length;
  await reader.read('C1');
  assert.equal(asked.length, before, 'a market still kept is not read again');
  await reader.read('C0');
  assert.deepEqual(asked.slice(before), ['C0', 'C0', 'C0'], 'the market let go is read again on its return');
  assert.deepEqual(reader.view('C2').candles, {}, 'and the oldest kept goes in its place');
});

test('the levels read the window the trend’s lights read: the same body is one read for the page’s reader', () => {
  // The lights' reader is trading code (behind the door); its window is read here as text, not imported.
  const lights = read('../plan/trend-read.ts');
  assert.match(lights, new RegExp(`spare: ${SHARED_READ.spare},`));
  assert.match(lights, new RegExp(`streak: ${SHARED_READ.streak},`));
  assert.match(lights, /nightDays: PLAN\.nightDays \+ 1,/);
  assert.match(lights, /lagMs: 15_000,/);
  assert.match(lights, /const rule = trendBars\(TREND_RULE\) \+ TREND_READ\.streak \+ TREND_READ\.spare;/);
  assert.match(lights, /return frame === '1h' \? Math\.max\(rule, TREND_READ\.nightDays \* 24 \+ TREND_READ\.spare\) : rule;/);
  assert.match(lights, /startTime: \(Math\.floor\(now \/ ms\) - candlesAsked\(frame\)\) \* ms, endTime: now/);
  assert.ok(candlesAsked('1h') > 700, 'the hourly frame reaches back a month');
  assert.equal(stillFresh('1h', T0 + 20_000, T0 + HOUR_MS - 1), true);
  assert.equal(stillFresh('1h', T0 + 20_000, T0 + HOUR_MS + 20_000), false);
});

// ---------- The book ----------

const level = (price, size = 1) => ({ price, size, orders: 1 });
const side = (from, step, n = 20) => Array.from({ length: n }, (_, i) => level(Number((from + step * i).toFixed(6))));

test('the fine book reaches a few steps on a dense market and the whole side on a thin one', () => {
  const btc = { bids: side(94_999, -1), asks: side(95_001, 1) };
  assert.equal(bookMid(btc), 95_000);
  assert.ok(reachPct(btc) < 0.03);
  const thin = { bids: side(0.99, -0.01, 8), asks: side(1.01, 0.01, 20) };
  assert.ok(reachPct(thin) >= 19 - 1e-9, 'eight bids are the whole side; the asks reach 19 %');
  assert.equal(reachPct({ bids: [], asks: [] }), null);
});

test('the wide grouping: the finest whose twenty steps reach the wide reach', () => {
  assert.deepEqual(wideGrouping(95_000, 5), { id: '3', step: 100 });
  assert.ok(wideGrouping(95_000, 5).step * 20 >= (95_000 * WIDE_REACH_PCT) / 100);
  // Ether at 3 000: one dollar a step reaches 20 dollars, 0.7 %; ten dollars a step reaches 200.
  assert.deepEqual(wideGrouping(3_000, 4), { id: '3', step: 10 });
  assert.equal(wideGrouping(0, 5), null);
});

test('the big orders’ book: the fine one when it reaches, the wide one only beside a dense fine book', () => {
  const dense = { bids: side(94_999, -1), asks: side(95_001, 1) };
  assert.equal(bigOrderGrouping(dense, 5), '3');
  assert.equal(denserThan(dense, 100), true);
  // A fine book whose every level sits on the wide step: a message of it would pass for the wide grouping's.
  const round = { bids: side(94_900, -100), asks: side(95_100, 100) };
  assert.equal(denserThan(round, 100), false);
  assert.equal(bigOrderGrouping(round, 5), 'full');
  const thin = { bids: side(0.99, -0.01, 8), asks: side(1.01, 0.01) };
  assert.equal(bigOrderGrouping(thin, 2), 'full');
  assert.equal(bigOrderGrouping(null, 5), null);
  assert.equal(bigOrderGrouping(dense, null), null);
});

test('a grouping held for a chart’s big orders follows the socket alone while nothing else holds it and no ladder draws it', () => {
  const hold = countedHold(() => () => {});
  assert.equal(bookSocketOnly('BTC', '3'), false, 'nothing held: as before');
  const mark = socketBook('BTC', '3');
  const levels = hold('BTC', '3', () => {});
  const markAgain = socketBook('BTC', '3');
  const levelsAgain = hold('BTC', '3', () => {});
  assert.equal(bookSocketOnly('BTC', '3'), true);
  assert.equal(bookSocketOnly('BTC', 'full'), false, 'the ticket’s fine book is read as ever');
  const desk = hold('BTC', '3', () => {});
  assert.equal(bookSocketOnly('BTC', '3'), false, 'the desk’s coarser book of a window holds it too: read at its pace');
  desk();
  assert.equal(bookSocketOnly('BTC', '3'), true);
  const unshow = showBook('BTC', '3');
  assert.equal(bookSocketOnly('BTC', '3'), false, 'a ladder draws it: read as a ladder’s');
  unshow();
  levelsAgain();
  markAgain();
  assert.equal(bookSocketOnly('BTC', '3'), true, 'held by another chart still');
  levels();
  levels();
  mark();
  mark();
  assert.equal(bookSocketOnly('BTC', '3'), false, 'let go twice is let go once');
  assert.match(read('../book/feed.ts'), /if \(this\.deps\.socketOnly\?\.\(entry\.coin, entry\.grouping\)\) return false;\n\s+if \(this\.pacedNow\(entry\) !== null\)/, 'asked before the desk’s pace');
  assert.match(read('../chart/feed.ts'), /socketOnly: bookSocketOnly/, 'the page’s book feed follows it');
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('a book short of levels is read over the info API for the ticket, never at the grouping held for the levels', async () => {
  const opened = [];
  const open = (url) => {
    const ws = { url, readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null };
    ws.send = (text) => ws.sent.push(JSON.parse(text));
    ws.close = () => {
      ws.readyState = 3;
      ws.onclose?.({});
    };
    opened.push(ws);
    return ws;
  };
  let clock = 1_700_000_000_000;
  // No real timers: the socket's and the feed's waits never run here, and nothing holds the test open.
  const noTimer = { setTimer: () => null, clearTimer: () => {} };
  const socket = new ChartSocket({ open, now: () => clock, ...noTimer });
  const reads = [];
  const only = new Set(['BTC|3']);
  const feed = new BookFeed({
    socket,
    market: async () => ({ szDecimals: 5 }),
    snapshot: async (coin, grouping) => {
      reads.push(grouping);
      return null;
    },
    socketOnly: (coin, grouping) => only.has(`${coin}|${grouping}`),
    shown: () => false,
    hidden: () => false,
    onVisible: () => () => {},
    now: () => clock,
    ...noTimer,
  });
  feed.hold('BTC', 'full', () => {});
  feed.hold('BTC', '3', () => {});
  await settle();
  const ws = opened[0];
  ws.readyState = 1;
  ws.onopen?.({});
  await settle();
  const fine = { coin: 'BTC', time: clock, levels: [side(94_999, -1).map((l) => ({ px: String(l.price), sz: '1', n: 1 })), side(95_001, 1).map((l) => ({ px: String(l.price), sz: '1', n: 1 }))] };
  const wide = { coin: 'BTC', time: clock, levels: [side(94_900, -100).map((l) => ({ px: String(l.price), sz: '1', n: 1 })), side(95_100, 100).map((l) => ({ px: String(l.price), sz: '1', n: 1 }))] };
  ws.onmessage?.({ data: JSON.stringify({ channel: 'l2Book', data: fine }) });
  ws.onmessage?.({ data: JSON.stringify({ channel: 'l2Book', data: wide }) });
  // The top runs far past both books: each side is short of levels to price an order on.
  clock += 100;
  ws.onmessage?.({ data: JSON.stringify({ channel: 'bbo', data: { coin: 'BTC', time: clock, bbo: [{ px: '96990', sz: '1', n: 1 }, { px: '96991', sz: '1', n: 1 }] } }) });
  await settle();
  assert.ok(reads.includes('full'), 'the ticket’s book is read as before');
  assert.ok(!reads.includes('3'), 'the levels’ grouping never is');
});

// ---------- Rows ----------

const at = (price, touches = 2, frames = ['1h']) => ({ price, low: price, high: price, touches, highs: 1, lows: 1, first: price, last: price, frames });

test('the rows a chart draws: nearest levels each side, the day, one line of each kind, the big orders — what is kept on', () => {
  const reading = {
    frames: { '1h': 'ok', '4h': 'ok', '1d': null },
    levels: [at(90), at(98, 3, ['1h', '4h']), at(99), at(101, 4), at(103), at(105)],
    lines: [{ kind: 'support', frame: '4h', from: { t: 0, price: 95 }, to: { t: LINE_EVERY_MS, price: 96 }, touches: 3, last: LINE_EVERY_MS, tolerance: 0.1 }],
  };
  const day = { high: 102.5, low: 97.5, from: 0 };
  const big = [{ side: 'bid', price: 99.5, usd: 2_400_000, pct: -0.5, since: 0, eatMs: 600_000 }];
  const now = 2 * LINE_EVERY_MS + 30_000;
  const rows = levelRows({ reading, day, big, show: DEFAULT_LEVEL_PREFS.show, price: 100, now });
  assert.deepEqual(rows.map((r) => [r.kind, r.price]), [
    ['level', 103],
    ['dayHigh', 102.5],
    ['level', 101],
    ['big', 99.5],
    ['level', 99],
    ['level', 98],
    ['dayLow', 97.5],
    ['line', 97],
  ]);
  const line = rows.find((r) => r.kind === 'line');
  assert.equal(line.way, 'up');
  assert.equal(line.pct, -3);
  assert.equal(rows.find((r) => r.price === 98).frames.join(), '1h,4h');
  const quiet = levelRows({ reading, day, big, show: { levels: false, day: true, lines: false, big: false }, price: 100, now });
  assert.deepEqual(quiet.map((r) => r.kind), ['dayHigh', 'dayLow']);
  assert.deepEqual(levelRows({ reading, day: null, big: [], show: DEFAULT_LEVEL_PREFS.show, price: null, now }), [], 'no price yet: nothing to be near');
});

test('a trend line’s row holds its price through the minute: the chart is handed no new line at every tick', () => {
  const reading = { frames: { '1h': 'ok', '4h': null, '1d': null }, levels: [], lines: [{ kind: 'support', frame: '1h', from: { t: 0, price: 95 }, to: { t: HOUR_MS, price: 96 }, touches: 3, last: HOUR_MS, tolerance: 0.1 }] };
  const rowAt = (now) => levelRows({ reading, day: null, big: [], show: DEFAULT_LEVEL_PREFS.show, price: 97, now })[0];
  const start = 2 * HOUR_MS;
  const ticks = [0, 2_000, 30_000, 58_000].map((ms) => rowAt(start + ms));
  assert.ok(ticks.every((row) => row.price === 97 && row.id === ticks[0].id), 'the same price and id through the minute');
  assert.ok(rowAt(start + LINE_EVERY_MS).price > 97, 'the next minute: where the line stands then');
  assert.equal(LINE_EVERY_MS, 60_000);
});

test('the day’s range takes the prices seen today only: past midnight UTC yesterday’s high and low are let go', () => {
  const day = Math.floor(T0 / DAY_MS);
  const seen = { coin: 'BTC', day, high: 98_000, low: 96_000 };
  assert.equal(seenToday(seen, 'BTC', T0), seen);
  assert.equal(seenToday(seen, 'ETH', T0), null, 'another market’s');
  assert.equal(seenToday(seen, 'BTC', (day + 1) * DAY_MS), null, 'midnight: a new day');
  assert.equal(seenToday(null, 'BTC', T0), null);
});

test('rows closer than a tenth of a percent stand on the chart as one line, the order in the book leading', () => {
  const row = (kind, price, extra = {}) => ({ id: `${kind}:${price}`, kind, price, pct: 0, ...extra });
  const rows = [row('level', 96_776.5, { touches: 2, frames: ['1h'] }), row('big', 96_800, { side: 'bid', usd: 7.7e6, since: 0, eatMs: null }), row('dayHigh', 97_582), row('line', 97_637, { line: 'resistance', way: 'down', touches: 5, frame: '1h' }), row('level', 97_776, { touches: 5, frames: ['1h'] })];
  const groups = chartGroups(rows, 97_400);
  assert.deepEqual(groups.map((g) => g.map((r) => r.kind)), [['level'], ['line', 'dayHigh'], ['big', 'level']]);
  assert.equal(groups[2][0].price, 96_800, 'the line stands at the order’s price');
  assert.equal(NEAR_LINE_PCT, 0.1);
  assert.deepEqual(chartGroups(rows, 97_400, 0).map((g) => g.length), [1, 1, 1, 1, 1]);
  assert.deepEqual(chartGroups([], null), []);
});

test('names stand apart by the range the chart shows: a wide swing joins rows further apart, a phone’s short chart more', () => {
  const hours = (lo, hi) => Array.from({ length: VIEW_HOURS + 10 }, (_, i) => ({ t: i, o: lo, h: i === 20 ? hi : lo + 1, l: lo, c: lo }));
  assert.equal(nearPctFor(hours(100, 101.5), 100, NAME_SHARE.desk), NEAR_LINE_PCT, 'a calm chart: the least');
  assert.ok(Math.abs(nearPctFor(hours(100, 112), 100, NAME_SHARE.desk) - 12 * NAME_SHARE.desk) < 1e-9);
  assert.ok(nearPctFor(hours(100, 112), 100, NAME_SHARE.phone) > nearPctFor(hours(100, 112), 100, NAME_SHARE.desk));
  assert.equal(nearPctFor([], 100, NAME_SHARE.desk), NEAR_LINE_PCT);
  assert.equal(nearPctFor(hours(100, 112), null, NAME_SHARE.desk), NEAR_LINE_PCT);
});

test('a phone shows the nearest level each side', () => {
  const reading = { frames: { '1h': 'ok', '4h': null, '1d': null }, levels: [at(97), at(98), at(102), at(103)], lines: [] };
  const rows = levelRows({ reading, day: null, big: [], show: DEFAULT_LEVEL_PREFS.show, price: 100, now: 0, each: 1 });
  assert.deepEqual(rows.map((r) => r.price), [102, 98]);
});

test('rows keep their ids while they are the same thing; a big order’s life in minutes and hours', () => {
  let track = NO_BIG_TRACK;
  const book = { bids: [{ price: 99, size: 10_000 }, ...Array.from({ length: 10 }, (_, i) => ({ price: 98 - i * 0.1, size: 10 }))], asks: Array.from({ length: 10 }, (_, i) => ({ price: 101 + i * 0.1, size: 10 })) };
  track = trackBigOrders(track, book, null, 0).track;
  const shown = trackBigOrders(track, book, null, 7_000).shown;
  const ids = (n) => levelRows({ reading: null, day: null, big: shown, show: DEFAULT_LEVEL_PREFS.show, price: 100, now: n }).map((r) => r.id);
  assert.deepEqual(ids(0), ids(60_000));
  assert.deepEqual(spanParts(30_000), { h: 0, m: 0 });
  assert.deepEqual(spanParts(7 * 60_000 + 5), { h: 0, m: 7 });
  assert.deepEqual(spanParts(125 * 60_000), { h: 2, m: 5 });
});

test('the device’s choice: off until turned on, each kind on unless turned off, anything broken the defaults', () => {
  assert.deepEqual(readLevelPrefs(null), DEFAULT_LEVEL_PREFS);
  assert.equal(DEFAULT_LEVEL_PREFS.on, false);
  assert.deepEqual(readLevelPrefs('{"on":true,"show":{"big":false}}'), { on: true, show: { levels: true, day: true, lines: true, big: false } });
  assert.deepEqual(readLevelPrefs('{"on":"yes"}'), DEFAULT_LEVEL_PREFS);
  assert.deepEqual(readLevelPrefs('not json'), DEFAULT_LEVEL_PREFS);
  assert.deepEqual(readLevelPrefs('null'), DEFAULT_LEVEL_PREFS);
});

// ---------- The chart ----------

test('the chart draws levels only on live candles, with the build’s switch and the person’s own on', () => {
  const chart = read('../../components/chart/SuperChart.tsx');
  const levels = read('../../components/chart/Levels.tsx');
  assert.match(chart, /const levelsActive = CHART_LEVELS && !replay && shown === 'candles';/, 'a replay of another day and the tick line draw none');
  // The person's own signal levels (the desk's, synced) stand beside their alerts; what the chart finds itself — last.
  assert.match(chart, /\.\.\.alertLevels, \.\.\.signalLevelLines, \.\.\.levelLines\]/);
  assert.match(chart, /if \(replay \|\| sigLevels\.length === 0\) return \[\];/, 'a signal level is the market of now too: a replay draws none');
  // A build without the switch mounts nothing of the levels: no look at the price, no device's choice read, no card.
  assert.match(chart, /\{CHART_LEVELS && <LevelsKeeper coin=\{coin\} active=\{levelsActive\}/);
  assert.match(chart, /\{CHART_LEVELS && !replay && <LevelsButton \/>\}/);
  // The person's switch off, or the chart not on live candles: not a look at the price either.
  assert.match(levels, /return on && active \? <LevelsCounter coin=\{coin\} phone=\{phone\} \/> : null;/);
  // The button hears only the device's choice; the open card what stands on the chart, field by field.
  assert.doesNotMatch(levels, /useLevelsNow\(\)/);
  // The big orders' book is chosen again at every look from the fine book, never by the price alone.
  assert.match(levels, /const source = bigOrderBook\(/);
  assert.doesNotMatch(levels, /wideGrouping|FINE_WAIT_MS/);
  // The fine book is looked at, never held: the ticket and the book block hold it.
  assert.doesNotMatch(levels, /holdBook\(coin, 'full'/);
  assert.match(levels, /seenToday\(seen\.current, coin, now\)/, 'yesterday’s prices are not today’s range');
  const css = read('../../components/chart/chart.module.css');
  assert.equal(css.match(/^\.levelState \{/gm).length, 1);
  assert.match(css, /^\.levelHint \{\n  padding-top: 0;\n\}/m, 'the hint keeps no space above it');
});
