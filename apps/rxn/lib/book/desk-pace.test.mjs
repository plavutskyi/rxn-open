import { test } from "node:test";
import assert from "node:assert/strict";

import { ChartSocket, PULSE_QUIET_MS } from "../chart/socket.ts";
import { freshTimesOf, HyperliquidChartSource } from "../chart/source.ts";
import { BookFeed, PACED_READS_A_MINUTE, READ_WEIGHT } from "./feed.ts";
import { DOM_DEPTH_OLD_MS, DOM_LIMIT_MS, domDepthPaces, domFreshness } from "../../engine/dom.ts";

/**
 * The desk of trading ladders on the venue's measured rhythm, replayed: four markets on the desk; the socket's whole
 * book (`l2Book`) every twelve seconds for each — as Hyperliquid sends it — the best prices (`bbo`) six times a second
 * with a pause now and then, and the info API answering a quarter of a second later with a book already three seconds
 * old. The page's own book feed and the chart source the ladders read, on a virtual clock: how much of the minute each
 * ladder may trade from (its best prices fresh), how old its depth gets, and what the reads weigh.
 */

const settle = () => new Promise((resolve) => setImmediate(resolve));

function fakeWs(onSend = () => {}) {
  const opened = [];
  const open = (url) => {
    const ws = { url, readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null };
    ws.send = (text) => {
      const message = JSON.parse(text);
      ws.sent.push(message);
      onSend(ws, message);
    };
    ws.close = () => {
      ws.readyState = 3;
      ws.onclose?.({});
    };
    ws.up = () => {
      ws.readyState = 1;
      ws.onopen?.({});
    };
    ws.say = (message) => ws.onmessage?.({ data: JSON.stringify(message) });
    opened.push(ws);
    return ws;
  };
  return { opened, open };
}

function virtualTime(start = 1_700_000_000_000) {
  const clock = { now: start };
  let timers = [];
  let seq = 0;
  return {
    clock,
    setTimer: (run, ms) => {
      const t = { run, at: clock.now + Math.max(0, ms), seq: seq++, done: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      if (t) t.done = true;
    },
    async advance(ms) {
      const end = clock.now + ms;
      await settle();
      for (;;) {
        timers = timers.filter((t) => !t.done);
        const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
        if (!next) break;
        clock.now = Math.max(clock.now, next.at);
        next.done = true;
        next.run();
        await settle();
      }
      clock.now = end;
      await settle();
    },
  };
}

const MARKETS = [
  { coin: "BTC", sz: 5, price: 95_000, step: "1" },
  { coin: "ETH", sz: 4, price: 3_000, step: "0.1" },
  { coin: "SOL", sz: 2, price: 150, step: "0.01" },
  { coin: "HYPE", sz: 2, price: 30, step: "0.001" },
];

/** One minute of the desk on the venue's rhythm: `paced` — the desk's depth reads on; `focus` — the ladder under the pointer. */
async function minute({ paced, focus = 0, seed = 11 }) {
  const ws = fakeWs();
  const vt = virtualTime();
  let rnd = seed;
  const random = () => (rnd = (rnd * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31;
  const prices = new Map(MARKETS.map((m) => [m.coin, m.price]));
  const stepOf = new Map(MARKETS.map((m) => [m.coin, Number(m.step)]));
  const levels = (coin, at) => {
    const px = prices.get(coin);
    const step = stepOf.get(coin);
    const side = (dir) => Array.from({ length: 20 }, (_, i) => ({ px: (px + dir * step * (i + 1)).toFixed(6), sz: "1", n: 1 }));
    return { coin, time: at, levels: [side(-1), side(1)] };
  };
  const paces = domDepthPaces(MARKETS.length, focus);
  const paceOf = new Map(MARKETS.map((m, i) => [m.coin, paces[i]]));
  const reads = [];
  const socket = new ChartSocket({ open: ws.open, setTimer: vt.setTimer, clearTimer: vt.clearTimer, now: () => vt.clock.now });
  const feed = new BookFeed({
    socket,
    market: async (coin) => ({ szDecimals: MARKETS.find((m) => m.coin === coin).sz }),
    /* The info API: a quarter of a second to answer, with a book three seconds old. */
    snapshot: (coin) => {
      reads.push({ coin, at: vt.clock.now });
      return new Promise((resolve) => vt.setTimer(() => resolve(levels(coin, vt.clock.now - 3_000)), 250));
    },
    reads: () => !paced ? false : true,
    pace: paced ? (coin) => paceOf.get(coin) ?? null : undefined,
    hidden: () => false,
    onVisible: () => () => {},
    now: () => vt.clock.now,
    setTimer: vt.setTimer,
    clearTimer: vt.clearTimer,
  });
  const source = new HyperliquidChartSource({
    socket,
    market: async (coin) => {
      const m = MARKETS.find((x) => x.coin === coin);
      return { coin, szDecimals: m.sz, symbol: `${coin}-USD`, price: m.price };
    },
    holdBook: (coin, grouping, listener) => feed.hold(coin, grouping, listener),
    now: () => vt.clock.now,
    setTimer: vt.setTimer,
    clearTimer: vt.clearTimer,
  });
  const last = new Map();
  for (const m of MARKETS) source.subscribeBook(m.coin, m.step, (book) => last.set(m.coin, book));
  await settle();
  const w = ws.opened[0];
  w.up();
  await vt.advance(10);
  /* The venue's own rhythm, per market: the socket's whole book every 12 s, each market in its own phase; the bbo. */
  const nextBook = new Map(MARKETS.map((m, i) => [m.coin, vt.clock.now + 50 + i * 2_900]));
  const nextTop = new Map(MARKETS.map((m) => [m.coin, vt.clock.now + 100]));
  for (const m of MARKETS) w.say({ channel: "l2Book", data: levels(m.coin, vt.clock.now) });
  const start = vt.clock.now;
  const samples = new Map(MARKETS.map((m) => [m.coin, { live: 0, old: 0, n: 0, worstDepth: 0, statusLive: 0 }]));
  for (let t = 0; t < 70_000; t += 50) {
    for (const m of MARKETS) {
      if (vt.clock.now >= nextTop.get(m.coin)) {
        prices.set(m.coin, prices.get(m.coin) + (random() < 0.5 ? -1 : 1) * stepOf.get(m.coin));
        const b = levels(m.coin, vt.clock.now);
        w.say({ channel: "bbo", data: { coin: m.coin, time: vt.clock.now, bbo: [b.levels[0][0], b.levels[1][0]] } });
        nextTop.set(m.coin, vt.clock.now + 100 + random() * 120 + (random() < 0.01 ? 900 : 0));
      }
      if (vt.clock.now >= nextBook.get(m.coin)) {
        w.say({ channel: "l2Book", data: levels(m.coin, vt.clock.now) });
        nextBook.set(m.coin, vt.clock.now + 12_000);
      }
    }
    await vt.advance(50);
    /* The first ten seconds settle; the minute after is measured. */
    if (vt.clock.now - start < 10_000) continue;
    for (const m of MARKETS) {
      const book = last.get(m.coin);
      const s = samples.get(m.coin);
      s.n += 1;
      if (book?.status.state === "live") s.statusLive += 1;
      if (!book?.fresh) continue;
      const at = domFreshness(book.fresh, vt.clock.now);
      if (at.live) s.live += 1;
      if (at.depthOld) s.old += 1;
      s.worstDepth = Math.max(s.worstDepth, at.depthAgeMs ?? Infinity);
    }
  }
  const measured = reads.filter((r) => r.at - start >= 10_000);
  return { samples, reads: measured, paces, counted: feed.readsThisMinute() };
}

test("four ladders on the venue's measured rhythm: each trades from fresh prices 95 % of the minute and more, its depth never 8 s old, the reads inside weight 240", async (t) => {
  const { samples, reads, paces, counted } = await minute({ paced: true, focus: 0 });
  const perMinute = (coin) => reads.filter((r) => r.coin === coin).length;
  for (const [i, m] of MARKETS.entries()) {
    const s = samples.get(m.coin);
    const live = s.live / s.n;
    t.diagnostic(`${m.coin}: live ${(live * 100).toFixed(1)} %, depth old ${((s.old / s.n) * 100).toFixed(1)} %, depth at most ${(s.worstDepth / 1_000).toFixed(1)} s, ${perMinute(m.coin)} reads a minute (every ${paces[i]} ms)`);
    assert.ok(live >= 0.95, `${m.coin} live ${(live * 100).toFixed(1)} %`);
    assert.equal(s.old, 0, `${m.coin}: depth never past ${DOM_DEPTH_OLD_MS} ms`);
  }
  assert.ok(perMinute("BTC") >= 45, "the ladder under the pointer about once a second from the last answer");
  assert.ok(reads.length <= PACED_READS_A_MINUTE, `${reads.length} reads a minute`);
  assert.ok(reads.length * READ_WEIGHT <= 240, `weight ${reads.length * READ_WEIGHT} of the 1,200 an address may spend`);
  assert.ok(counted.paced <= PACED_READS_A_MINUTE && counted.shown === 0, "counted as the desk's own");
  t.diagnostic(`all four: ${reads.length} reads, weight ${reads.length * READ_WEIGHT} a minute`);
});

test("before: pinned ladders on the socket alone — whole books every 12 s — stand old about a third of the minute", async (t) => {
  const { samples, reads } = await minute({ paced: false });
  assert.equal(reads.length, 0, "no read over the info API");
  for (const m of MARKETS) {
    const s = samples.get(m.coin);
    const live = s.statusLive / s.n;
    t.diagnostic(`${m.coin}: live by the book's status ${(live * 100).toFixed(1)} %`);
    assert.ok(live < 0.8, `${m.coin} ${(live * 100).toFixed(1)} %: the old rule went old between the socket's books`);
  }
});

test("the pointer moves to another ladder: its pace follows, the one it left slows down", async () => {
  const one = domDepthPaces(4, 0);
  const two = domDepthPaces(4, 2);
  assert.deepEqual([one[0], one[2]], [1_000, 3_000]);
  assert.deepEqual([two[0], two[2]], [3_000, 1_000]);
});

/* ------------------------------------------------------------ a quiet market -- */

const QUIET = [
  /* An alt, and a HIP-3 market: the top stands 2–10 s at a time. */
  { coin: "ZRO", sz: 1, price: 2.1, step: "0.0001" },
  { coin: "xyz:XYZ100", sz: 4, price: 25_000, step: "1" },
];

/**
 * A minute of quiet markets on the desk, through the page's own socket, book feed and chart source: the top changes
 * every 2–10 s, the socket's whole book every 12 s, the desk's reads three seconds old at their paces; the desk's pulse
 * held — the venue answers a ping 80 ms later, unless `answers` is false from `deadAt` on (the connection stops talking
 * but never closes). How much of the minute each ladder may trade from, by the socket's last word and by the bbo's age.
 */
async function quietMinute({ deadAt = null, seed = 5 } = {}) {
  const vt = virtualTime();
  const start0 = vt.clock.now;
  let pings = 0;
  const dead = () => deadAt !== null && vt.clock.now - start0 >= deadAt;
  const ws = fakeWs((socket, message) => {
    if (message.method !== "ping") return;
    pings += 1;
    if (!dead()) vt.setTimer(() => !dead() && socket.say({ channel: "pong" }), 80);
  });
  let rnd = seed;
  const random = () => (rnd = (rnd * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31;
  const prices = new Map(QUIET.map((m) => [m.coin, m.price]));
  const stepOf = new Map(QUIET.map((m) => [m.coin, Number(m.step)]));
  const levels = (coin, at) => {
    const px = prices.get(coin);
    const step = stepOf.get(coin);
    const side = (dir) => Array.from({ length: 20 }, (_, i) => ({ px: (px + dir * step * (i + 1)).toFixed(6), sz: "1", n: 1 }));
    return { coin, time: at, levels: [side(-1), side(1)] };
  };
  const paces = domDepthPaces(QUIET.length, 0);
  const paceOf = new Map(QUIET.map((m, i) => [m.coin, paces[i]]));
  const socket = new ChartSocket({ open: ws.open, setTimer: vt.setTimer, clearTimer: vt.clearTimer, now: () => vt.clock.now });
  const feed = new BookFeed({
    socket,
    market: async (coin) => ({ szDecimals: QUIET.find((m) => m.coin === coin).sz }),
    snapshot: (coin) => new Promise((resolve) => vt.setTimer(() => resolve(levels(coin, vt.clock.now - 3_000)), 250)),
    reads: () => true,
    pace: (coin) => paceOf.get(coin) ?? null,
    hidden: () => false,
    onVisible: () => () => {},
    now: () => vt.clock.now,
    setTimer: vt.setTimer,
    clearTimer: vt.clearTimer,
  });
  const source = new HyperliquidChartSource({
    socket,
    market: async (coin) => {
      const m = QUIET.find((x) => x.coin === coin);
      return { coin, szDecimals: m.sz, symbol: coin, price: m.price };
    },
    holdBook: (coin, grouping, listener) => feed.hold(coin, grouping, listener),
    now: () => vt.clock.now,
    setTimer: vt.setTimer,
    clearTimer: vt.clearTimer,
  });
  const last = new Map();
  for (const m of QUIET) source.subscribeBook(m.coin, m.step, (book) => last.set(m.coin, book));
  /* The desk holds the socket's pulse while it stands. */
  socket.pulse();
  await settle();
  const w = ws.opened[0];
  w.up();
  await vt.advance(10);
  const nextBook = new Map(QUIET.map((m, i) => [m.coin, vt.clock.now + 50 + i * 5_000]));
  const nextTop = new Map(QUIET.map((m) => [m.coin, vt.clock.now + 100]));
  for (const m of QUIET) w.say({ channel: "l2Book", data: levels(m.coin, vt.clock.now) });
  const start = vt.clock.now;
  const samples = new Map(QUIET.map((m) => [m.coin, { live: 0, byAge: 0, n: 0, worstTop: 0, longestQuiet: 0, deadLive: 0, deadN: 0 }]));
  let pingsAtStart = 0;
  for (let t = 0; t < 70_000; t += 50) {
    for (const m of QUIET) {
      if (vt.clock.now >= nextTop.get(m.coin)) {
        prices.set(m.coin, prices.get(m.coin) + (random() < 0.5 ? -1 : 1) * stepOf.get(m.coin));
        const b = levels(m.coin, vt.clock.now);
        if (!dead()) w.say({ channel: "bbo", data: { coin: m.coin, time: vt.clock.now, bbo: [b.levels[0][0], b.levels[1][0]] } });
        nextTop.set(m.coin, vt.clock.now + 2_000 + random() * 8_000);
      }
      if (vt.clock.now >= nextBook.get(m.coin)) {
        if (!dead()) w.say({ channel: "l2Book", data: levels(m.coin, vt.clock.now) });
        nextBook.set(m.coin, vt.clock.now + 12_000);
      }
    }
    await vt.advance(50);
    if (vt.clock.now - start < 10_000) continue;
    if (vt.clock.now - start < 10_050) pingsAtStart = pings;
    for (const m of QUIET) {
      const times = freshTimesOf(last.get(m.coin));
      const s = samples.get(m.coin);
      if (!times) continue;
      const at = domFreshness(times, vt.clock.now);
      if (deadAt !== null && vt.clock.now - start0 >= deadAt) {
        s.deadN += 1;
        if (at.live && vt.clock.now - start0 >= deadAt + DOM_LIMIT_MS) s.deadLive += 1;
        continue;
      }
      s.n += 1;
      if (at.live) s.live += 1;
      if (domFreshness({ ...times, followed: false }, vt.clock.now).live) s.byAge += 1;
      s.worstTop = Math.max(s.worstTop, at.topAgeMs ?? Infinity);
      s.longestQuiet = Math.max(s.longestQuiet, at.quietMs ?? 0);
    }
  }
  return { samples, pings: pings - pingsAtStart };
}

test("quiet markets — an alt and a HIP-3 market, the top still 2–10 s at a time: with the socket answering, each trades the whole minute; by the bbo's age it would stand old most of it", async (t) => {
  const { samples, pings } = await quietMinute();
  for (const m of QUIET) {
    const s = samples.get(m.coin);
    t.diagnostic(`${m.coin}: live ${((s.live / s.n) * 100).toFixed(1)} % (by the bbo's age ${((s.byAge / s.n) * 100).toFixed(1)} %), best prices at most ${s.worstTop} ms old, the top stood up to ${(s.longestQuiet / 1_000).toFixed(1)} s`);
    assert.equal(s.live, s.n, `${m.coin}: live the whole minute`);
    assert.ok(s.worstTop < DOM_LIMIT_MS, `${m.coin}: the best prices at most ${s.worstTop} ms old`);
    assert.ok(s.longestQuiet >= 5_000, `${m.coin}: the top did stand still for seconds (${s.longestQuiet} ms)`);
    assert.ok(s.byAge / s.n < 0.5, `${m.coin}: by the bbo's age ${((s.byAge / s.n) * 100).toFixed(1)} %`);
  }
  t.diagnostic(`the pulse: ${pings} pings in the minute (at most ${Math.ceil(60_000 / PULSE_QUIET_MS)})`);
  assert.ok(pings <= Math.ceil(60_000 / PULSE_QUIET_MS) + 1, `${pings} pings`);
});

test("a connection that stops talking but never closes: a second after its last word, nothing opens on any ladder", async () => {
  const { samples } = await quietMinute({ deadAt: 40_000 });
  for (const m of QUIET) {
    const s = samples.get(m.coin);
    assert.equal(s.live, s.n, `${m.coin}: live while the socket talked`);
    assert.ok(s.deadN > 0);
    assert.equal(s.deadLive, 0, `${m.coin}: never live a second after the socket went silent`);
  }
});

test("the pulse: a quiet socket pings once it has heard nothing for a while; a busy one never; let go, it stops", async () => {
  const vt = virtualTime();
  const ws = fakeWs();
  const socket = new ChartSocket({ open: ws.open, setTimer: vt.setTimer, clearTimer: vt.clearTimer, now: () => vt.clock.now });
  socket.hold({ type: "bbo", coin: "BTC" }, () => {});
  const w = ws.opened[0];
  w.up();
  const pings = () => w.sent.filter((m) => m.method === "ping").length;
  await vt.advance(5_000);
  assert.equal(pings(), 0, "no pulse held: nothing but the venue's minute ping");
  const release = socket.pulse();
  /* Busy: a message every 100 ms — no ping. */
  for (let i = 0; i < 30; i += 1) {
    w.say({ channel: "bbo", data: { coin: "BTC", time: vt.clock.now, bbo: [{ px: "1", sz: "1", n: 1 }, { px: "2", sz: "1", n: 1 }] } });
    await vt.advance(100);
  }
  assert.equal(pings(), 0, "the venue's data says the connection lives");
  assert.equal(socket.heardAt, vt.clock.now - 100);
  await vt.advance(3_000);
  assert.ok(pings() >= 4 && pings() <= 10, `quiet: ${pings()} pings in 3 s`);
  w.say({ channel: "pong" });
  assert.equal(socket.heardAt, vt.clock.now, "a pong is a word");
  release();
  const before = pings();
  await vt.advance(3_000);
  assert.equal(pings(), before, "let go: no more pings");
  w.close();
  assert.equal(socket.heardAt, null, "down: nothing heard");
});
