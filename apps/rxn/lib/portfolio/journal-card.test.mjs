import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import { barsFor, barsInView, CARD_PREFIX, chartEndOf, drawnBy, fillLabels, fillMarks, frameOf, framesOf, fundingMarks, keepApart, lineOfDrawing, openingFrame, pageOf, resolutionOf, rollUp, tradeDrawings, viewRange } from './journal-chart.ts';
import { heardFor, heardRoom, heardToKeep, trackLevels, windowOf, HEARD_BYTES, HEARD_MOST } from './journal-heard.ts';

const T = Date.UTC(2026, 10, 25, 16, 40);
const S = 1_000;
const MIN = 60_000;
const HOUR = 60 * MIN;
const secondBars = (from, n) => Array.from({ length: n }, (_, i) => [from + i * S, 41.8 + i * 0.001, 41.81 + i * 0.001, 41.79 + i * 0.001, 41.805 + i * 0.001]);

test('the card opens a scalp of 48 seconds on one-second bars, a long trade on its minutes', () => {
  const scalp = { openedAt: T, closedAt: T + 48 * S, seconds: { bars: secondBars(T - 120 * S, 290), from: T - 120 * S, to: T + 170 * S }, minutes: { interval: '1m', grain: MIN, bars: [[T, 1, 1, 1, 1]] } };
  assert.equal(openingFrame(scalp), 's1');
  assert.deepEqual(framesOf(scalp).slice(0, 3), ['s1', 's5', 's15']);
  const unheard = { ...scalp, seconds: null };
  assert.equal(openingFrame(unheard), 'm1', 'no seconds heard: minutes');
  assert.equal(framesOf(unheard)[0], 'm1');
  const long = { openedAt: T, closedAt: T + 39 * MIN, seconds: null, minutes: { interval: '1m', grain: MIN, bars: [] } };
  assert.equal(openingFrame(long), 'm1');
  const days = { openedAt: T, closedAt: T + 3 * 86_400_000, seconds: null, minutes: { interval: '1h', grain: 3_600_000, bars: [] } };
  /* Three days with as long a history before it and a quarter after: four-hour bars hold it in a screen. */
  assert.equal(openingFrame(days), 'h4');
  /* A phone's narrower chart: a coarser frame, so the whole trade and its history are in sight. */
  assert.equal(openingFrame(long, 40), 'm5');
});

test('bars for a frame: seconds rolled up for 5s and 15s, minutes rolled up for coarser ones, none where nothing was kept', () => {
  const kept = { seconds: { bars: secondBars(T, 30), from: T, to: T + 30 * S }, minutes: { interval: '1m', grain: MIN, bars: Array.from({ length: 10 }, (_, i) => [T + i * MIN, 10 + i, 11 + i, 9 + i, 10.5 + i]) } };
  assert.equal(barsFor(kept, 's1').length, 30);
  assert.equal(barsFor(kept, 's5').length, 6);
  assert.equal(barsFor(kept, 's15').length, 2);
  assert.equal(barsFor(kept, 'm1').length, 10);
  const five = barsFor(kept, 'm5');
  assert.equal(five.length, 2);
  assert.deepEqual(five[0], [T, 10, 15, 9, 14.5]);
  assert.equal(barsFor({ ...kept, minutes: { interval: '5m', grain: 5 * MIN, bars: [] } }, 'm1'), null, 'a finer frame than kept is the venue’s');
  assert.equal(barsFor({ seconds: null, minutes: kept.minutes }, 's1'), null);
  assert.deepEqual(rollUp([[0, 1, 2, 0.5, 1.5], [1_000, 1.5, 3, 1, 2]], 5_000), [[0, 1, 3, 0.5, 2]]);
  /* Volumes add up; a bar without one leaves the sum without one. */
  assert.deepEqual(rollUp([[0, 1, 2, 0.5, 1.5, 3], [1_000, 1.5, 3, 1, 2, 4]], 5_000), [[0, 1, 3, 0.5, 2, 7]]);
  assert.deepEqual(rollUp([[0, 1, 2, 0.5, 1.5, 3], [1_000, 1.5, 3, 1, 2]], 5_000), [[0, 1, 3, 0.5, 2]]);
});

test('a page of kept bars as the chart asks: the newest, older than its oldest, newer than its newest', () => {
  const bars = Array.from({ length: 10 }, (_, i) => [i * MIN, 1, 1, 1, 1]);
  assert.deepEqual(pageOf(bars, 'init', null, 4).bars.map((b) => b[0] / MIN), [6, 7, 8, 9]);
  assert.equal(pageOf(bars, 'init', null, 4).older, true);
  assert.deepEqual(pageOf(bars, 'forward', 6 * MIN, 3).bars.map((b) => b[0] / MIN), [3, 4, 5]);
  assert.deepEqual(pageOf(bars, 'backward', 7 * MIN, 5).bars.map((b) => b[0] / MIN), [8, 9]);
  assert.equal(pageOf(bars, 'backward', 7 * MIN, 5).newer, false);
});

test('a frame and its resolution, both ways', () => {
  for (const f of ['s1', 's5', 's15', 'm1', 'm5', 'm15', 'h1', 'h4', 'd1']) assert.equal(frameOf(resolutionOf(f)), f);
  assert.equal(frameOf({ kind: 'tick', trades: 100 }), null);
  assert.equal(frameOf({ kind: 'time', unit: 'minute', span: 3 }), null);
});

test('the fills as the chart’s own marks and the funding as events', () => {
  const marks = fillMarks([{ t: T, px: 182.4, sz: 8, side: 'buy', fee: 0.8 }, { t: T + MIN, px: 186.2, sz: 6, side: 'sell', fee: 0.6 }]);
  assert.deepEqual(marks.map((m) => [m.kind, m.side, m.label, m.price, m.own]), [['trade', 'buy', 'B 8', '182.4', true], ['trade', 'sell', 'S 6', '186.2', true]]);
  assert.ok(marks.every((m) => m.id.startsWith(CARD_PREFIX)));
  const f = fundingMarks([{ t: T, usdc: -0.06 }], (u) => `Funding ${u}`);
  assert.deepEqual([f[0].kind, f[0].price, f[0].label], ['event', null, 'Funding -0.06']);
});

test('the trade’s own lines: the span, the average entry, each stop and target from when it stood to when it went', () => {
  const bars = [[T, 182, 183, 181.7, 182.5], [T + MIN, 182.5, 186.6, 182, 186]];
  const d = tradeDrawings({ openedAt: T, closedAt: T + 2 * MIN, entry: 182.2333, levels: [{ kind: 'stop', px: 180.6, from: T, to: T + MIN }, { kind: 'stop', px: 182.2, from: T + MIN, to: T + 2 * MIN }, { kind: 'take-profit', px: 186.8, from: T, to: T + 2 * MIN }], bars });
  assert.deepEqual(d.map((x) => [x.tool, x.style.color]), [['rect', 'muted'], ['trend', null], ['trend', 'down'], ['trend', 'down'], ['trend', 'up']]);
  assert.deepEqual(d[0].points.map((p) => p.price), ['186.6', '181.7']);
  assert.deepEqual(d[2].points.map((p) => [p.t, p.price]), [[T, '180.6'], [T + MIN, '180.6']]);
  assert.ok(d.every((x) => x.locked && x.id.startsWith(CARD_PREFIX)));
});

test('the person’s lines: levels and segments drawn by the close are taken; the card’s own and other tools are not', () => {
  const drawings = [
    { id: 'a1', tool: 'hline', points: [{ t: T - MIN, price: '184' }], createdAt: T - MIN },
    { id: 'b2', tool: 'trend', points: [{ t: T - 5 * MIN, price: '181' }, { t: T, price: '183' }], createdAt: T - 2 * MIN },
    { id: 'c3', tool: 'hline', points: [{ t: T + 9 * MIN, price: '190' }], createdAt: T + 9 * MIN },
    { id: 'd4', tool: 'fib', points: [{ t: T, price: '1' }, { t: T, price: '2' }], createdAt: T },
    { id: `${CARD_PREFIX}entry`, tool: 'trend', points: [{ t: T, price: '1' }, { t: T, price: '1' }], createdAt: T },
    { id: 'e5', tool: 'hline', points: [{ t: T, price: '185' }], createdAt: T, hidden: true },
  ];
  assert.deepEqual(drawnBy(drawings, T + MIN).map((l) => [l.id, l.kind]), [['a1', 'hline'], ['b2', 'segment']]);
  assert.equal(lineOfDrawing({ id: 'x', tool: 'hline', points: [{ t: T, price: 'abc' }] }), null);
});

test('heard windows: the window over a short trade gives its seconds within two minutes of it, and the Demo stops it saw', () => {
  const bars = secondBars(T - 200 * S, 400);
  const levels = [{ kind: 'stop', px: 41.5, from: T, to: T + 30 * S }];
  const w = { coin: 'HYPE', place: 'demo', account: null, openAt: T - 2 * S, flatAt: T + 50 * S, bars, levels };
  const got = heardFor([w], { coin: 'HYPE', openedAt: T, closedAt: T + 48 * S, place: 'demo', account: null });
  assert.equal(got.seconds.from, T - 120 * S);
  assert.ok(got.seconds.bars.every(([t]) => t >= T - 120 * S && t <= T + 168 * S));
  assert.deepEqual(got.levels, levels);
  assert.equal(heardFor([w], { coin: 'BTC', openedAt: T, closedAt: T + 48 * S, place: 'demo', account: null }), null, 'another market');
  assert.equal(heardFor([w], { coin: 'HYPE', openedAt: T, closedAt: T + 48 * S, place: 'live', account: '0x' + '7a'.repeat(20) }), null, 'another place');
  const long = heardFor([{ ...w, flatAt: T + 20 * MIN }], { coin: 'HYPE', openedAt: T, closedAt: T + 20 * MIN, place: 'demo', account: null });
  assert.equal(long.seconds, null, 'a trade past fifteen minutes keeps no seconds');
});

test('heard windows read back as written, a damaged one is none; the room keeps the newest within its count and its size', () => {
  const w = { coin: 'SOL', place: 'live', account: '0x' + '7a'.repeat(20), openAt: T, flatAt: T + MIN, bars: [[T, 1, 2, 1, 2]], levels: [] };
  assert.deepEqual(windowOf(JSON.parse(JSON.stringify(w))), w);
  assert.equal(windowOf({ coin: '<x>', place: 'live' }), null);
  assert.deepEqual(windowOf({ ...w, bars: [[T, 1, 2, 1, 2, 0.5]] }).bars, [[T, 1, 2, 1, 2, 0.5]], 'a second keeps its volume');
  /* By count: the newest HEARD_MOST stay. */
  const many = Array.from({ length: HEARD_MOST + 5 }, (_, i) => ({ id: `w${i}`, flatAt: T + i, bytes: 100 }));
  assert.deepEqual(heardRoom(many), ['w4', 'w3', 'w2', 'w1', 'w0']);
  /* By size: never past HEARD_BYTES in all, the oldest go first. */
  const big = Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, flatAt: T + i, bytes: Math.floor(HEARD_BYTES / 4) }));
  assert.deepEqual(heardRoom(big), ['b1', 'b0']);
  assert.ok(HEARD_BYTES <= 2_000_000, 'well within what a browser gives a store of its own');
});

test('heardToKeep: seconds only for a trade short enough to keep them, within its margins; a long one keeps its stops alone or nothing', () => {
  const bars = secondBars(T - 600 * S, 2_400);
  const stop = [{ kind: 'stop', px: 41.5, from: T, to: T + 30 * S }];
  const short = heardToKeep({ coin: 'HYPE', place: 'demo', account: null, openAt: T, flatAt: T + 3 * MIN, bars, levels: stop });
  assert.ok(short.bars.length > 0 && short.bars.every(([t]) => t >= T - 140 * S && t <= T + 5 * MIN), 'the seconds of the trade and its margins');
  const long = heardToKeep({ coin: 'HYPE', place: 'demo', account: null, openAt: T, flatAt: T + 40 * MIN, bars, levels: stop });
  assert.deepEqual([long.bars.length, long.levels.length], [0, 1], 'a 40-minute trade keeps its stop, no seconds');
  assert.equal(heardToKeep({ coin: 'HYPE', place: 'live', account: '0x' + '7a'.repeat(20), openAt: T, flatAt: T + 40 * MIN, bars, levels: [] }), null, 'nothing to keep: none kept');
});

test('trackLevels: a practice stop from when it was first seen to when it went; moved — one ends, another starts', () => {
  let state = { levels: [], open: new Map() };
  state = trackLevels(state.levels, state.open, [{ id: 'o1', role: 'stop_loss', trigger: '180.6' }, { id: 'o2', role: 'take_profit', trigger: '186.8' }, { id: 'o3', role: 'limit', trigger: null }], T);
  state = trackLevels(state.levels, state.open, [{ id: 'o1', role: 'stop_loss', trigger: '182.2' }, { id: 'o2', role: 'take_profit', trigger: '186.8' }], T + MIN);
  state = trackLevels(state.levels, state.open, [], T + 2 * MIN);
  const all = [...state.levels].sort((a, b) => a.from - b.from || a.px - b.px);
  assert.deepEqual(all.map((l) => [l.kind, l.px, l.from, l.to]), [['stop', 180.6, T, T], ['take-profit', 186.8, T, T + MIN], ['stop', 182.2, T + MIN, T + MIN]]);
  assert.equal(state.open.size, 0);
});

test("viewRange: the bars a chart this wide opens on, to where it stops, with the room it leaves under and over them", () => {
  assert.equal(barsInView(1116), 102);
  assert.equal(barsInView(358), 26);
  assert.equal(chartEndOf(T, T + 19 * MIN, MIN, T + HOUR), T + 24 * MIN, "a quarter of the trade after the close, on a bar's edge");
  /* Bars from an hour and a half before the open: the low of 90 is 40 bars back — on a wide chart, not on a phone's. */
  const bars = Array.from({ length: 121 }, (_, i) => { const t = T - 96 * MIN + i * MIN; const lo = i === 56 ? 90 : 99; return [t, 100, 101, lo, 100]; });
  const end = chartEndOf(T, T + 19 * MIN, MIN, T + HOUR);
  const wide = viewRange(bars, end, barsInView(1116), MIN);
  assert.deepEqual([wide.lo, wide.hi].map((x) => Number(x.toFixed(6))), [88.9, 103.2]);
  const phone = viewRange(bars, end, barsInView(358), MIN);
  assert.deepEqual([phone.lo, phone.hi].map((x) => Number(x.toFixed(6))), [98.8, 101.4]);
  assert.equal(viewRange(bars.slice(30), end, barsInView(1116), MIN), null, "the chart opens on bars older than the kept ones: their prices are not known");
});

test("the lines are named on the chart — a moved stop says where from — and each fill carries its size, one label a bar", () => {
  const words = { entry: (px) => `Avg entry ${px}`, exit: (px) => `Exit ${px}`, stop: (px) => `Stop ${px}`, stopMoved: (from, px) => `Stop ${from} → ${px}`, target: (px) => `Target ${px}`, price: (px) => px.toFixed(2) };
  const d = tradeDrawings({ openedAt: T, closedAt: T + 2 * MIN, entry: 182.2333, exit: 185.65, levels: [{ kind: "stop", px: 180.6, from: T, to: T + MIN }, { kind: "stop", px: 182.2, from: T + MIN, to: T + 2 * MIN }, { kind: "take-profit", px: 186.8, from: T, to: T + 2 * MIN }], bars: [], words });
  assert.deepEqual(d.filter((x) => x.tool === "text").map((x) => x.props.text), ["Avg entry 182.23", "Stop 180.60", "Stop 182.20", "Target 186.80", "Exit 185.65"]);
  /* A name never stands closer to the chart's right edge than a name is long; a narrow chart names nothing. */
  const end = T + 2 * MIN + 3 * MIN;
  assert.ok(d.filter((x) => x.tool === "text").every((x) => x.points[0].t <= end - 18 * MIN));
  assert.equal(tradeDrawings({ openedAt: T, closedAt: T + 2 * MIN, entry: 1, exit: 2, levels: [], bars: [], words, narrow: true }).filter((x) => x.tool === "text").length, 0);
  /* A stop past the chart's prices says so. */
  const below = { ...words, below: (l) => `↓ ${l} — below the chart` };
  const bars = [...Array.from({ length: 110 }, (_, i) => [T - (111 - i) * MIN, 182, 183, 181.5, 182.5]), [T - MIN, 182, 183, 181.5, 182.5], [T, 182.5, 186, 182, 185]];
  const range = viewRange(bars, chartEndOf(T, T + 2 * MIN, MIN, T + HOUR), barsInView(1100), MIN);
  const far = tradeDrawings({ openedAt: T, closedAt: T + 2 * MIN, entry: 182.2, levels: [{ kind: "stop", px: 175, from: T, to: T + MIN }, { kind: "stop", px: 181.2, from: T + MIN, to: T + 2 * MIN }], bars, words: below, range });
  assert.equal(far.find((x) => x.id.includes("stop-label-0")).props.text, "↓ Stop 175.00 — below the chart");
  assert.equal(far.find((x) => x.id.includes("stop-label-1")).props.text, "Stop 181.20", "a stop in the room the chart leaves under its candles is on it");
  const labels = fillLabels([{ t: T, px: 100, sz: 8, side: "buy", fee: 0 }, { t: T + 10_000, px: 101, sz: 4, side: "buy", fee: 0 }, { t: T + 3 * MIN, px: 110, sz: 12, side: "sell", fee: 0 }], MIN);
  assert.deepEqual(labels.map((l) => [l.props.text, l.points[0].price]), [["+12", "100.3333333"], ["−12", "110"]]);
  assert.deepEqual(fillLabels([{ t: T, px: 100, sz: 8, side: "buy", fee: 0 }, { t: T + 10_000, px: 101, sz: 4, side: "buy", fee: 0 }], S).map((l) => l.props.text), ["+8", "+4"]);
  /* A sell a bar after a buy at the same price would stand on its label: it moves a line down. */
  const near = [{ t: T, px: 164.18, sz: 343.409, side: "buy", fee: 0 }, { t: T + 4 * HOUR, px: 163.62, sz: 343.367, side: "sell", fee: 0 }, { t: T + 40 * HOUR, px: 151.63, sz: 0.042, side: "sell", fee: 0 }];
  const moved = fillLabels(near, 4 * HOUR, 1, 60);
  /* The buy's size would run over the sell's mark a bar on: it moves a line up, and the sell's stays by its fill. */
  assert.deepEqual(moved.map((l) => [l.props.text, Number(Number(l.points[0].price).toFixed(2))]), [["+343.409", 168.59], ["−343.367", 163.62], ["−0.042", 151.63]]);
  /* A name meets a fill's size: the size stays by its fill, the name moves a line off — away from it. */
  const names = tradeDrawings({ openedAt: T, closedAt: T + 56 * HOUR, entry: 77.332, exit: 71.324, levels: [], bars: [], words, frameMs: 4 * HOUR });
  const flip = [{ t: T, px: 77.332, sz: 60.2, side: "sell", fee: 0 }, { t: T + 56 * HOUR, px: 71.324, sz: 60.2, side: "buy", fee: 0 }];
  const apart = keepApart([...fillLabels(flip, 4 * HOUR, 1, 20), ...names.filter((d) => d.tool === "text")], 20, 4 * HOUR);
  const at = (text) => Number(apart.find((d) => d.props.text === text).points[0].price);
  assert.equal(at("−60.2"), 77.332);
  assert.ok(Math.abs(at("Avg entry 77.33") - 77.332) >= 20 * 0.07, "the entry's name is off the size of the fill at its price");
  const crowd = [1, 2, 3, 4, 5].map((n) => ({ t: T + (n - 1) * 4 * HOUR, px: 164.18, sz: 1.2345 + n / 100_000, side: "buy", fee: 0 }));
  assert.deepEqual(fillLabels(crowd, 4 * HOUR, 1, 100).map((l) => l.props.text), ["+1.23451", "+1.23452", "+1.23453", "+1.23455"], "one with no room left three lines up: the mark alone");
  assert.deepEqual(fillLabels([{ t: T, px: 100, sz: 1, side: "buy", fee: 0 }, { t: T + MIN, px: 130, sz: 1, side: "sell", fee: 0 }], MIN, 1, 60).map((l) => l.points[0].price), ["100", "130"], "far apart in price, both where they were");
  /* On a phone fills a few bars apart are one label: «+8» never hides under «+4». */
  assert.deepEqual(fillLabels([{ t: T, px: 100, sz: 8, side: "buy", fee: 0 }, { t: T + 4 * MIN, px: 101, sz: 4, side: "buy", fee: 0 }], 5 * MIN, 4).map((l) => l.props.text), ["+12"]);
});

test('the recorder stands only with the page: the root mounts its door behind RXN_JOURNAL_PAGE, the door loads it on the trading pages alone, nothing else imports it', () => {
  const read = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
  assert.match(read('components/Root.tsx'), /\{JOURNAL_PAGE && <JournalEar \/>\}/);
  assert.match(read('components/portfolio/JournalEar.tsx'), /dynamic\(\(\) => import\('\.\/JournalRecorder'\)/);
  const slash = (f) => f.split(String.fromCharCode(92)).join('/');
  const users = readdirSync(new URL('../../components/', import.meta.url), { recursive: true }).map(slash).filter((f) => /\.tsx?$/.test(f) && read(`components/${f}`).includes('JournalRecorder'));
  assert.deepEqual(users.sort(), ['portfolio/JournalEar.tsx', 'portfolio/JournalRecorder.tsx']);
});

test('journalWait: the journal reads after trading — never into a pause, within its share, half of it beside a terminal; a card opened goes before the background', async () => {
  const { journalWait, readWeight, SHARE, ROOM, FOR_CARD, BUSY_HOLD_MS } = await import('./journal-pace.ts');
  const quiet = { spent: 0, pausedFor: 0, peers: 0 };
  assert.equal(journalWait(quiet, 0, 120, 0, T), 0, 'nothing spent: it goes');
  assert.ok(journalWait({ ...quiet, pausedFor: 4_000 }, 0, 20, 0, T) > 4_000, 'a pause: waited out and more');
  assert.equal(journalWait(quiet, 0, 20, T + BUSY_HOLD_MS, T), BUSY_HOLD_MS, 'its own 429: a minute');
  assert.ok(journalWait(quiet, SHARE - 100, 120, 0, T) > 0, 'past its share: it waits');
  assert.ok(journalWait({ ...quiet, peers: 1 }, SHARE / 2 - 100, 120, 0, T) > 0, 'beside a terminal: half the share');
  assert.ok(journalWait({ ...quiet, spent: ROOM - 50 }, 10, 120, 0, T) > 0, 'the tabs near the room: it waits for trading');
  const between = SHARE - FOR_CARD - 50;
  assert.equal(journalWait(quiet, between, 60, 0, T), 0, 'a card opened reads');
  assert.ok(journalWait(quiet, between, 60, 0, T, true) > 0, 'the background leaves it the room');
  assert.equal(readWeight({ type: 'userFills', user: '0x' }), 120);
  assert.equal(readWeight({ type: 'candleSnapshot', req: { interval: '1m', startTime: 0, endTime: 600 * 60_000 } }), 30);
});

test('readAfterTrading: the fills wait their turn at most FIRST_WAIT_MS, then go; the background waits for room; a busy venue holds the journal a minute; the page is told while a read waits', async () => {
  const { readAfterTrading, paceState, FIRST_WAIT_MS, BUSY_HOLD_MS } = await import('./journal-pace.ts');
  let clock = T;
  const told = [];
  const deps = (load) => ({ load, now: () => clock, pause: async (ms) => void (clock += ms), onWaiting: (on) => told.push(on) });
  /* The other tabs keep the room full, short of the ceiling: the fills still go, FIRST_WAIT_MS later. */
  const full = { spent: 600, pausedFor: 0, peers: 1 };
  let state = paceState();
  const at = clock;
  assert.equal(await readAfterTrading(async () => 'fills', 120, { first: true }, state, deps(() => full)), 'fills');
  assert.ok(clock - at >= FIRST_WAIT_MS && clock - at < FIRST_WAIT_MS + 2_000, `${clock - at} ms`);
  assert.deepEqual(told, [true, false], 'the page was told it waited, then that it no longer does');
  /* The background waits as long as the room is full: here, until the tabs spend less. */
  let spent = 640;
  const bgAt = clock;
  const bg = readAfterTrading(async () => 'candles', 30, { background: true }, (state = paceState()), { ...deps(() => ({ spent, pausedFor: 0, peers: 0 })), pause: async (ms) => { clock += ms; if (clock - bgAt > 30_000) spent = 100; } });
  assert.equal(await bg, 'candles');
  assert.ok(clock - bgAt > 30_000, 'it waited for trading');
  /* A 429: the journal holds a minute, asks once more, and the next read waits the hold out. */
  state = paceState();
  let tries = 0;
  const busy = Object.assign(new Error('429'), { status: 429 });
  const holdAt = clock;
  assert.equal(await readAfterTrading(async () => (++tries === 1 ? Promise.reject(busy) : 'orders'), 120, {}, state, deps(() => ({ spent: 0, pausedFor: 0, peers: 0 }))), 'orders');
  assert.equal(tries, 2);
  assert.ok(clock - holdAt >= BUSY_HOLD_MS, 'the second ask waited the hold out');
  /* A read let go (a timeout of the page's reader) counts as busy too; the fills are not asked twice. */
  state = paceState();
  await assert.rejects(readAfterTrading(async () => Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' })), 120, { first: true }, state, deps(() => null)));
  assert.ok(state.heldUntil > clock, 'the journal holds after it');
});

test('readAfterTrading `first`: the fills go at the 8th second whatever the other tabs hold — 800 a minute steady, or a pause of theirs; only the journal’s own hold keeps them longer', async () => {
  const { readAfterTrading, paceState, FIRST_WAIT_MS, BUSY_HOLD_MS } = await import('./journal-pace.ts');
  let clock = T;
  const told = [];
  /* A terminal, a desk and a screener open beside it: 800 a minute, for good — past the room and near the ceiling. */
  const busy = { load: () => ({ spent: 800, pausedFor: 0, peers: 3 }), now: () => clock, pause: async (ms) => void (clock += ms), onWaiting: (on) => told.push(on) };
  let at = clock;
  assert.equal(await readAfterTrading(async () => 'fills', 120, { first: true }, paceState(), busy), 'fills');
  assert.ok(clock - at >= FIRST_WAIT_MS && clock - at < FIRST_WAIT_MS + 1_500, `went at ${clock - at} ms`);
  assert.deepEqual(told, [true, false], 'the page said trading goes first while it waited');
  /* Their pause: the page's own reader waits it out; the journal does not add to it. */
  at = clock;
  await readAfterTrading(async () => 'fills', 120, { first: true }, paceState(), { ...busy, load: () => ({ spent: 800, pausedFor: 20_000, peers: 3 }) });
  assert.ok(clock - at >= FIRST_WAIT_MS && clock - at < FIRST_WAIT_MS + 1_500, `went at ${clock - at} ms`);
  /* Its own minute of silence after the venue found it busy: waited out. */
  const held = paceState();
  held.heldUntil = clock + BUSY_HOLD_MS;
  at = clock;
  await readAfterTrading(async () => 'fills', 120, { first: true }, held, busy);
  assert.ok(clock - at >= BUSY_HOLD_MS, `${clock - at} ms`);
  /* The orders at the same load still give way to trading (`BOUND_ROOM`): not the fills' rule. */
  let spent = 800;
  const t0 = clock;
  await readAfterTrading(async () => 'orders', 120, { most: FIRST_WAIT_MS }, paceState(), { ...busy, load: () => ({ spent, pausedFor: 0, peers: 3 }), pause: async (ms) => { clock += ms; if (clock - t0 > 30_000) spent = 500; } });
  assert.ok(clock - t0 > 30_000, 'the orders waited for the tabs to come down');
});

test('readAfterTrading: the 8-second bound gives way to trading — near the venue’s ceiling a read waits on, the page told, and goes once the tabs come down', async () => {
  const { readAfterTrading, paceState, FIRST_WAIT_MS, BOUND_ROOM, PAGE_BUDGET, TRADING_KEEPS } = await import('./journal-pace.ts');
  const { BUDGET } = await import('../market/info.ts');
  assert.equal(PAGE_BUDGET, BUDGET, 'the page reader’s own budget');
  assert.equal(BOUND_ROOM, BUDGET - TRADING_KEEPS);
  let clock = T;
  const told = [];
  /* The other tabs spend 640 a minute: the orders (120) would bring all tabs to 760, past BOUND_ROOM — they wait. */
  let spent = 640;
  const at = clock;
  const deps = { load: () => ({ spent, pausedFor: 0, peers: 1 }), now: () => clock, pause: async (ms) => { clock += ms; if (clock - at > 90_000) spent = 600; }, onWaiting: (on) => told.push(on) };
  assert.equal(await readAfterTrading(async () => 'orders', 120, { most: FIRST_WAIT_MS }, paceState(), deps), 'orders');
  assert.ok(clock - at > 90_000, `waited on near the ceiling: ${clock - at} ms`);
  assert.deepEqual(told, [true, false], 'the page said trading goes first while it waited');
  /* A light read at the same load stays within it: past its wait, it goes. */
  spent = 640;
  const light = clock;
  assert.equal(await readAfterTrading(async () => 'funding', 45, { background: true, most: FIRST_WAIT_MS }, paceState(), { ...deps, pause: async (ms) => void (clock += ms) }), 'funding');
  assert.ok(clock - light >= FIRST_WAIT_MS && clock - light < FIRST_WAIT_MS + 2_000, `${clock - light} ms`);
});

test('readAfterTrading: the journal’s own minute of silence after a 429, and the venue’s pause, are waited out whole — the 8-second bound is for trading’s room only', async () => {
  const { readAfterTrading, paceState, FIRST_WAIT_MS, BUSY_HOLD_MS } = await import('./journal-pace.ts');
  let clock = T;
  const quiet = { load: () => ({ spent: 0, pausedFor: 0, peers: 0 }), now: () => clock, pause: async (ms) => void (clock += ms) };
  /* A 429 of its own: the next reads — the orders, a card's candles, even the fills — wait the minute out. */
  for (const how of [{ most: FIRST_WAIT_MS }, { background: true, most: FIRST_WAIT_MS }, { first: true }]) {
    const state = paceState();
    state.heldUntil = clock + BUSY_HOLD_MS;
    const at = clock;
    assert.equal(await readAfterTrading(async () => 'read', 45, how, state, quiet), 'read');
    assert.ok(clock - at >= BUSY_HOLD_MS, `${JSON.stringify(how)}: waited ${clock - at} ms, the whole minute`);
  }
  /* The venue's pause: waited out, however long, then a little more. */
  let paused = 30_000;
  const pausing = { ...quiet, load: () => ({ spent: 0, pausedFor: paused, peers: 0 }), pause: async (ms) => { clock += ms; paused = Math.max(0, paused - ms); } };
  const at = clock;
  assert.equal(await readAfterTrading(async () => 'orders', 120, { most: FIRST_WAIT_MS }, paceState(), pausing), 'orders');
  assert.ok(clock - at >= 30_000, `${clock - at} ms`);
  /* The hold over and the room full: the bound counts from then, not from the hold's start. */
  const state = paceState();
  state.heldUntil = clock + 20_000;
  const full = { ...quiet, load: () => ({ spent: 640, pausedFor: 0, peers: 1 }) };
  const from = clock;
  await readAfterTrading(async () => 'read', 45, { most: FIRST_WAIT_MS }, state, full);
  assert.ok(clock - from >= 20_000 + FIRST_WAIT_MS && clock - from < 20_000 + FIRST_WAIT_MS + 2_000, `${clock - from} ms`);
});

test('readAfterTrading `most`: tabs that keep the room full for good never hold the orders, the funding or a card’s candles off past it', async () => {
  const { readAfterTrading, paceState, FIRST_WAIT_MS } = await import('./journal-pace.ts');
  let clock = T;
  const told = [];
  /* Other tabs trade without pause, a terminal beside: with each read counted in, all tabs stand at 660 — past the 650 of
     room, short of the ceiling — and the room never frees. */
  let weightNow = 0;
  const deps = { load: () => ({ spent: 660 - weightNow, pausedFor: 0, peers: 1 }), now: () => clock, pause: async (ms) => void (clock += ms), onWaiting: (on) => told.push(on) };
  for (const [what, weight, how] of [['orders', 120, { most: FIRST_WAIT_MS }], ['a card’s candles', 22, { most: FIRST_WAIT_MS }], ['funding', 45, { background: true, most: FIRST_WAIT_MS }]]) {
    const at = clock;
    weightNow = weight;
    assert.equal(await readAfterTrading(async () => what, weight, how, paceState(), deps), what);
    assert.ok(clock - at >= FIRST_WAIT_MS && clock - at < FIRST_WAIT_MS + 2_000, `${what}: ${clock - at} ms`);
  }
  assert.deepEqual(told, [true, false, true, false], 'the page is told while the orders and the card wait; the funding behind it says so itself');
  /* Without `most` a read waits as long as the room is full: here a minute and more, still waiting. */
  const at = clock;
  const stuck = readAfterTrading(async () => 'never', 45, {}, paceState(), { ...deps, pause: async (ms) => { clock += ms; if (clock - at > 120_000) throw new Error('still waiting'); } });
  await assert.rejects(stuck, /still waiting/);
});
