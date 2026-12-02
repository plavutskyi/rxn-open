import { test } from "node:test";
import assert from "node:assert/strict";

import {
  CANDLES_AGAIN_MS,
  SERVER_AFTER_MS,
  ALIVE_EVERY_MS,
  BarPacer,
  BOOK_ALIVE_MS,
  BOOK_RENEW_MS,
  domBookOf,
  groupingFor,
  FOLLOW_AFTER,
  HOUR_MS,
  FIRST_PAGE_MS,
  HyperliquidChartSource,
  keptPageFits,
  nextFundingAt,
  parseFunding,
  perpContextOf,
  delistedStatus,
  TRADES_ALIVE_MS,
} from "./source.ts";

/** A clock that moves only when told, with the timers it fires on the way. */
function fakeClock(start = 1_000_000) {
  let now = start;
  let seq = 0;
  const timers = new Map();
  return {
    now: () => now,
    set: (run, ms) => {
      seq += 1;
      timers.set(seq, { at: now + ms, run });
      return seq;
    },
    clear: (id) => timers.delete(id),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].run();
      }
      now = end;
    },
  };
}

/** The chart socket as the source sees it: what is held, and a hand to push data and drop the line. */
function fakeSocket() {
  const holds = new Map();
  const states = new Set();
  return {
    up: true,
    holds,
    hold(sub, listener) {
      const key = sub.type === "trades" ? `trades:${sub.coin}` : `candle:${sub.coin}:${sub.interval}`;
      holds.set(key, listener);
      return () => holds.delete(key);
    },
    onState(listener) {
      states.add(listener);
      return () => states.delete(listener);
    },
    state(s) {
      this.up = s === "open";
      for (const l of states) l(s);
    },
    push(key, data) {
      holds.get(key)?.(data);
    },
  };
}

const MARKETS = { BTC: { coin: "BTC", szDecimals: 5, symbol: "BTC-USD", price: 77_574 }, "xyz:XYZ100": { coin: "xyz:XYZ100", szDecimals: 4, symbol: "xyz:XYZ100-USD", price: 28_459 } };
const bar = (t, c = "100.0") => ({ t, o: "100.0", h: c, l: "100.0", c, v: "1", turnover: null, trades: 1 });
const candle = (t, c = "77600.0", s = "BTC", i = "1m") => ({ t, T: t + 59_999, s, i, o: "77574.0", c, h: "77610.0", l: "77570.0", v: "3.2", n: 40 });
const tick = () => new Promise((r) => setTimeout(r, 0));
const H = "0x" + "a".repeat(64);
const trade = (tid, time, px, sz = "0.1", side = "B") => ({ coin: "BTC", side, px, sz, time, hash: H, tid, users: [] });

/** The page's book feed as the source holds it: each hold by market and grouping, and a hand to send it a view. */
function fakeBooks() {
  const holds = [];
  return {
    holds,
    hold(coin, grouping, listener) {
      const held = { coin, grouping, listener, on: true };
      holds.push(held);
      return () => {
        held.on = false;
      };
    },
    send(view) {
      for (const h of holds) if (h.on && h.coin === view.coin && h.grouping === view.grouping) h.listener(view);
    },
    live: () => holds.filter((h) => h.on).map((h) => `${h.coin}|${h.grouping}`),
  };
}

function make(over = {}) {
  const clock = fakeClock();
  const socket = fakeSocket();
  const books = fakeBooks();
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push(JSON.parse(init.body));
    return { ok: true, json: async () => over.candles ?? [] };
  };
  const source = new HyperliquidChartSource({
    socket,
    market: async (coin) => MARKETS[coin] ?? null,
    ...(over.books === false ? {} : { holdBook: books.hold.bind(books) }),
    ...(over.delisted ? { delisted: over.delisted } : {}),
    fetchImpl,
    now: clock.now,
    setTimer: clock.set,
    clearTimer: clock.clear,
  });
  return { clock, socket, source, asked, books };
}

test("the pacer: a new open at once after the last state of the bar before it; one open at most once a second; an older open never", () => {
  const clock = fakeClock();
  const sent = [];
  const pacer = new BarPacer((b) => sent.push(`${b.t}:${b.c}`), clock);
  pacer.push(bar(60_000, "1"));
  pacer.push(bar(60_000, "2"));
  pacer.push(bar(60_000, "3"));
  assert.deepEqual(sent, ["60000:1"]);
  clock.advance(1_000);
  assert.deepEqual(sent, ["60000:1", "60000:3"], "the newest change, a second later");
  pacer.push(bar(60_000, "4"));
  pacer.push(bar(120_000, "5"));
  assert.deepEqual(sent.slice(2), ["60000:4", "120000:5"], "the bar's last state goes out right before the next opens");
  pacer.push(bar(60_000, "6"));
  assert.equal(sent.length, 4, "an older open never comes");
  assert.equal(pacer.openShown, 120_000);
  pacer.push(bar(120_000, "7"));
  pacer.stop();
  clock.advance(5_000);
  assert.equal(sent.length, 4, "nothing after the stop");
});

test("the instrument comes from the venue's list; a market it does not list is an error, never a guess", async () => {
  const { source } = make();
  const ins = await source.instrument("xyz:XYZ100");
  assert.equal(ins.symbol, "xyz:XYZ100-USD");
  assert.equal(ins.tick, "1");
  await assert.rejects(source.instrument("NOPE"), /lists no market/);
});

test("a first page the venue failed or gave empty is read again — the chart never stands without its candles", async () => {
  const clock = fakeClock();
  const answers = [{ ok: false, json: async () => null }, { ok: true, json: async () => [] }, { ok: true, json: async () => [candle(940_000)] }];
  let asked = 0;
  const source = new HyperliquidChartSource({
    socket: fakeSocket(),
    market: async (coin) => MARKETS[coin] ?? null,
    fetchImpl: async () => answers[Math.min(asked++, answers.length - 1)],
    now: clock.now,
    setTimer: clock.set,
    clearTimer: clock.clear,
  });
  const paging = source.history({ instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: { kind: "last" }, load: "init", timestamp: null, limit: 3 });
  for (const pause of CANDLES_AGAIN_MS.slice(0, 2)) {
    await tick();
    await tick();
    clock.advance(pause);
  }
  const page = await paging;
  assert.equal(asked, 3);
  assert.equal(page.bars.length, 1);
  // An older page may truly be empty: read once.
  const older = await source.history({ instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: { kind: "last" }, load: "forward", timestamp: 100_000, limit: 3 });
  assert.equal(asked, 4);
  assert.ok(older.bars.length <= 1);
});

test("a chart the venue fails, answers empty or keeps waiting takes its first page from RXN's server", async () => {
  const init = { instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: { kind: "last" }, load: "init", timestamp: null, limit: 3 };
  const make2 = (venueAnswer) => {
    const clock = fakeClock();
    const served = [];
    const source = new HyperliquidChartSource({
      socket: fakeSocket(),
      market: async (coin) => MARKETS[coin] ?? null,
      fetchImpl: venueAnswer,
      serverPage: async (coin, resolution) => (served.push([coin, resolution.unit]), [{ t: 940_000, o: "1", h: "1", l: "1", c: "2", v: "1", turnover: null, trades: 1 }]),
      now: clock.now,
      setTimer: clock.set,
      clearTimer: clock.clear,
    });
    return { clock, served, source };
  };
  // The venue refuses: the server's page at once, no pause.
  const refused = make2(async () => ({ ok: false, status: 429, json: async () => null }));
  const a = await refused.source.history(init);
  assert.equal(a.bars.at(-1).c, "2");
  assert.deepEqual(refused.served, [["BTC", "minute"]]);
  // The venue answers nothing: the server's.
  const empty = make2(async () => ({ ok: true, json: async () => [] }));
  assert.equal((await empty.source.history(init)).bars.length, 1);
  // The venue keeps the chart waiting: past the pause the server is asked beside it, and its page stands.
  const slow = make2(() => new Promise(() => {}));
  const paging = slow.source.history(init);
  await tick();
  await tick();
  slow.clock.advance(SERVER_AFTER_MS);
  assert.equal((await paging).bars.at(-1).c, "2");
  // The newer bars a chart reads after its first page come the same way when the venue keeps them.
  const newer = make2(() => new Promise(() => {}));
  const reading = newer.source.history({ ...init, load: "backward", timestamp: 880_000 });
  await tick();
  await tick();
  newer.clock.advance(SERVER_AFTER_MS);
  assert.deepEqual((await reading).bars.map((b) => b.t), [940_000]);
  // The venue in time: the server is never asked.
  const quick = make2(async () => ({ ok: true, json: async () => [candle(940_000)] }));
  await quick.source.history(init);
  assert.equal(quick.served.length, 0);
});

test("a page of candles: one ask of candleSnapshot for the page's span, the newest page says older bars stand before it", async () => {
  // The clock stands at 1 000 000: a page of three minutes starts at 820 000, so the bar at 400 000 is outside it.
  const { source, asked, clock } = make({ candles: [candle(400_000), candle(880_000), candle(940_000, "77650.0")] });
  const page = await source.history({ instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: { kind: "last" }, load: "init", timestamp: null, limit: 3 });
  assert.deepEqual(asked[0], { type: "candleSnapshot", req: { coin: "BTC", interval: "1m", startTime: clock.now() - 180_000, endTime: clock.now() } });
  assert.equal(page.bars.length, 2, "only bars inside the span");
  assert.equal(page.display_step, "1");
  assert.equal(page.status.state, "live");
  assert.equal(page.status.source.id, "hyperliquid");
  assert.equal(page.more.backward, false);
  await assert.rejects(source.history({ instrument: "BTC", resolution: { kind: "time", unit: "week", span: 1 }, basis: {}, load: "init", timestamp: null, limit: 5 }), /no such interval/);
});

test("a market brought back onto the chart within its forming candle opens on the page read moments ago; a closed candle is read again", async () => {
  // The clock at 1 000 000: the last minute candle formed at 960 000 and runs to 1 020 000.
  const { source, asked, clock } = make({ candles: [candle(900_000), candle(960_000, "77650.0")] });
  const first = { instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: { kind: "last" }, load: "init", timestamp: null, limit: 3 };
  const a = await source.history(first);
  assert.equal(asked.length, 1);
  clock.advance(10_000);
  const b = await source.history(first);
  assert.equal(asked.length, 1, "the same forming candle: no second candleSnapshot");
  assert.deepEqual(b.bars, a.bars);
  b.bars.pop();
  assert.equal((await source.history(first)).bars.length, a.bars.length, "a copy each time: the chart's own changes stay its own");
  await source.history({ ...first, resolution: { kind: "time", unit: "minute", span: 5 } });
  assert.equal(asked.length, 2, "another interval is another page");
  await source.history({ ...first, load: "backward", timestamp: 800_000 });
  assert.equal(asked.length, 3, "an older page is never kept");
  clock.advance(15_000); // 1 025 000: the candle of 960 000 has closed
  await source.history(first);
  assert.equal(asked.length, 4, "a candle closed since is read again, never shown half-way");
  // The rule itself: within a minute, and only while the last candle forms.
  const page = { at: 0, bars: [candle(0)] };
  assert.equal(keptPageFits(page, 60_000, 59_999), true);
  assert.equal(keptPageFits(page, 60_000, 60_000), false, "its candle closed");
  assert.equal(keptPageFits({ at: 0, bars: [candle(0)] }, 3_600_000, FIRST_PAGE_MS), false, "never past a minute, whatever the interval");
  assert.equal(keptPageFits({ at: 0, bars: [] }, 60_000, 1), false, "an empty page is read again");
});

test("a page of seconds: the trades heard since the chart opened, folded to the span; no older page ever", async () => {
  const { source, socket, clock } = make();
  const waiting = source.history({ instrument: "BTC", resolution: { kind: "time", unit: "second", span: 1 }, basis: {}, load: "init", timestamp: null, limit: 100 });
  await tick();
  socket.push("trades:BTC", [trade(1, 990_100, "77574.0"), trade(2, 990_600, "77580.0"), trade(3, 991_200, "77571.0")]);
  const page = await waiting;
  assert.deepEqual(page.bars.map((b) => [b.t, b.o, b.c]), [[990_000, "77574.0", "77580.0"], [991_000, "77571.0", "77571.0"]]);
  assert.equal(page.more.forward, false);
  // A quiet market: the page waits a few seconds for the socket's first trades, then answers what it has.
  const quiet = source.history({ instrument: "xyz:XYZ100", resolution: { kind: "time", unit: "second", span: 5 }, basis: {}, load: "init", timestamp: null, limit: 100 });
  await tick();
  clock.advance(4_000);
  assert.deepEqual((await quiet).bars, []);
});

test("the live candle: the socket's candle once the venue named the market, paced; a drop says stale, the return reloads what was missed", async () => {
  const { source, socket, clock } = make();
  const events = [];
  const stop = source.subscribe({ instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: {} }, (e) => events.push(e));
  await tick();
  assert.ok(socket.holds.has("candle:BTC:1m"));
  socket.push("candle:BTC:1m", candle(960_000));
  socket.push("candle:BTC:1m", candle(960_000, "77700.0"));
  assert.deepEqual(events.map((e) => e.type), ["bar"]);
  assert.equal(events[0].bar.c, "77600.0");
  assert.equal(events[0].status.state, "live");
  clock.advance(1_000);
  assert.equal(events[1].bar.c, "77700.0");
  socket.state("down");
  assert.equal(events.at(-1).type, "status");
  assert.equal(events.at(-1).status.state, "stale");
  socket.state("open");
  assert.equal(events.at(-1).type, "corrected");
  assert.equal(events.at(-1).correction.from, 960_000);
  stop();
  assert.ok(!socket.holds.has("candle:BTC:1m"), "the ask is let go");
  const before = events.length;
  clock.advance(ALIVE_EVERY_MS * 3);
  assert.equal(events.length, before, "nothing after the unsubscribe");
});

test("a quiet market stays live: the chart hears the socket's state every few seconds", async () => {
  const { source, socket, clock } = make();
  const events = [];
  source.subscribe({ instrument: "xyz:XYZ100", resolution: { kind: "time", unit: "hour", span: 1 }, basis: {} }, (e) => events.push(e));
  await tick();
  clock.advance(ALIVE_EVERY_MS);
  assert.deepEqual(events.map((e) => [e.type, e.status.state]), [["status", "live"]]);
  socket.up = false;
  clock.advance(ALIVE_EVERY_MS);
  assert.equal(events.at(-1).status.state, "stale");
});

test("a market its venue delisted is never «Live»: its candles are its last ones — stale, its market halted — from the first page on, and once the venue's list says so", async () => {
  const gone = new Set(["xyz:XYZ100"]);
  const { source, socket, clock } = make({ delisted: (coin) => gone.has(coin), candles: [candle(940_000, "28400.0", "xyz:XYZ100")] });
  const page = await source.history({ instrument: "xyz:XYZ100", resolution: { kind: "time", unit: "minute", span: 1 }, basis: { kind: "last" }, load: "init", timestamp: null, limit: 3 });
  assert.deepEqual([page.status.state, page.status.market], ["stale", "halted"], "the chart's badge says Stale, its foot «Trading halted»");
  const events = [];
  source.subscribe({ instrument: "xyz:XYZ100", resolution: { kind: "time", unit: "hour", span: 1 }, basis: {} }, (e) => events.push(e));
  await tick();
  clock.advance(ALIVE_EVERY_MS);
  assert.deepEqual(events.map((e) => [e.type, e.status.state, e.status.market]), [["status", "stale", "halted"]], "the socket up says nothing live of it");
  socket.push("candle:xyz:XYZ100:1h", candle(3_600_000, "28400.0", "xyz:XYZ100", "1h"));
  assert.ok(events.filter((e) => e.type === "bar").every((e) => e.status.state === "stale"));
  // A market that trades on the same socket: live as before; one delisted while the chart is open, at the next word.
  const live = [];
  source.subscribe({ instrument: "BTC", resolution: { kind: "time", unit: "hour", span: 1 }, basis: {} }, (e) => live.push(e));
  await tick();
  clock.advance(ALIVE_EVERY_MS);
  assert.equal(live.at(-1).status.state, "live");
  gone.add("BTC");
  clock.advance(ALIVE_EVERY_MS);
  assert.deepEqual([live.at(-1).status.state, live.at(-1).status.market], ["stale", "halted"]);
  assert.deepEqual([delistedStatus(5).state, delistedStatus(5).market, delistedStatus(5).at], ["stale", "halted", 5]);
  // Its perp now (the core's perps layers) says the same.
  const ctx = { markPx: 100, midPx: 100, prevDayPx: 99, dayNtlVlm: 1, openInterest: 1, funding: 0.00001, oraclePx: 100 };
  assert.deepEqual([perpContextOf("xyz:XYZ100", ctx, 7, true).status.state, perpContextOf("xyz:XYZ100", ctx, 7, true).status.market, perpContextOf("xyz:XYZ100", ctx, 7).status.state], ["stale", "halted", "live"]);
});

test("the live second bar comes from the trades, and an unknown market is never asked of the socket", async () => {
  const { source, socket } = make();
  const events = [];
  source.subscribe({ instrument: "BTC", resolution: { kind: "time", unit: "second", span: 5 }, basis: {} }, (e) => events.push(e));
  source.subscribe({ instrument: "NOPE", resolution: { kind: "time", unit: "minute", span: 1 }, basis: {} }, () => {});
  source.holdTrades("NOPE", () => {});
  await tick();
  assert.ok(socket.holds.has("trades:BTC"));
  assert.ok(![...socket.holds.keys()].some((k) => k.includes("NOPE")), "Hyperliquid closes the socket on trades of a coin it does not list");
  socket.push("trades:BTC", [trade(1, 990_100, "77574.0"), trade(2, 993_000, "77590.0")]);
  assert.equal(events.at(-1).type, "bar");
  assert.deepEqual([events.at(-1).bar.t, events.at(-1).bar.o, events.at(-1).bar.c, events.at(-1).bar.trades], [990_000, "77574.0", "77590.0", 2]);
});

test("one ask of a market's trades for every listener: a late one hears the newest at once; the ask lingers, then goes", async () => {
  const { source, socket, clock } = make();
  const first = [];
  const release = source.holdTrades("BTC", (t) => first.push(...t));
  await tick();
  socket.push("trades:BTC", [trade(1, 999_000, "77574.0"), trade(1, 999_000, "77574.0"), trade(2, 999_500, "77580.0", "0.2", "A")]);
  assert.deepEqual(first.map((t) => [t.id, t.side]), [[1, "buy"], [2, "sell"]], "a trade heard twice is passed once");
  const late = [];
  const releaseLate = source.holdTrades("BTC", (t) => late.push(...t));
  assert.equal(late.length, 2);
  release();
  releaseLate();
  assert.ok(socket.holds.has("trades:BTC"), "a chart switching interval keeps its trades");
  clock.advance(20_000);
  assert.ok(!socket.holds.has("trades:BTC"));
});

test("what the source does not serve says so plainly: no perp without the market data's context, marks through the props, no book without the page's book feed", async () => {
  const { source } = make({ books: false });
  assert.deepEqual(await source.series("BTC"), []);
  assert.equal(await source.perp("BTC"), null);
  assert.deepEqual((await source.marks()).marks, []);
  assert.equal(await source.book("BTC", "1"), null);
  assert.equal(source.contract, "ryntra.chart/2.6");
});

// ---------- The scalper's desk (contract 2.6) ----------

test("trades as the contract passes them: the recent past first, then each new one once, in the stream's order; B bought, A sold", async () => {
  const { source, socket, clock } = make();
  const updates = [];
  const stop = source.subscribeTrades("BTC", (u) => updates.push(u));
  await tick();
  assert.equal(updates.length, 0, "the first update waits for the socket's first message — the venue's newest trades");
  socket.push("trades:BTC", [trade(2, 999_100, "77575.0", "0.2", "A"), trade(1, 999_000, "77574.0", "0.10000")]);
  await tick();
  assert.equal(updates.length, 1);
  const [first] = updates;
  assert.equal(first.recent, true);
  assert.equal(first.instrument, "BTC");
  assert.deepEqual(
    first.trades.map((t) => [t.id, t.price, t.size, t.side, t.at, t.confirmation, t.flags.length]),
    [
      ["1", "77574.0", "0.10000", "buy", 999_000, "final", 0],
      ["2", "77575.0", "0.2", "sell", 999_100, "final", 0],
    ],
    "the venue's own price and size strings, oldest first",
  );
  assert.deepEqual(first.trades.map((t) => t.order), [[999_000, 0], [999_100, 1]]);
  assert.deepEqual([first.status.state, first.status.derived, first.status.source.id], ["live", false, "hyperliquid"]);
  // A repeat, a late one (before the newest passed) and a new one: only the new one comes.
  socket.push("trades:BTC", [trade(2, 999_100, "77575.0"), trade(7, 998_000, "77560.0"), trade(3, 999_400, "77580.0")]);
  assert.equal(updates.length, 2);
  assert.deepEqual(updates[1].trades.map((t) => t.id), ["3"], "each trade once; a late one never");
  assert.equal(updates[1].recent, false);
  // A quiet market: the state every few seconds, no trades in it, the newest trade's time kept.
  clock.advance(TRADES_ALIVE_MS);
  assert.deepEqual([updates[2].trades.length, updates[2].status.state], [0, "live"]);
  assert.ok(updates[2].status.gateway_at > updates[2].status.at, "the newest trade's time stays; the gateway's moves on");
  // A drop is a gap; after the return nothing already passed comes again.
  socket.state("down");
  assert.deepEqual([updates.at(-1).trades.length, updates.at(-1).status.state], [0, "gap"]);
  clock.advance(TRADES_ALIVE_MS);
  assert.equal(updates.at(-1).status.state, "stale", "while the socket is down the stream is stale");
  socket.state("open");
  socket.push("trades:BTC", [trade(3, 999_400, "77580.0"), trade(4, 1_000_500, "77590.0")]);
  assert.deepEqual(updates.at(-1).trades.map((t) => t.id), ["4"]);
  assert.equal(updates.at(-1).status.state, "live");
  stop();
  const before = updates.length;
  socket.push("trades:BTC", [trade(5, 1_000_900, "77591.0")]);
  clock.advance(TRADES_ALIVE_MS * 3);
  assert.equal(updates.length, before, "nothing after the unsubscribe, even seconds later");
});

test("trades: a late subscriber gets what the source holds — whole since the socket last came up — as the recent past; none, and it says so", async () => {
  const { source, socket, clock } = make();
  const release = source.holdTrades("BTC", () => {});
  await tick();
  socket.push("trades:BTC", [trade(1, 990_000, "77574.0")]);
  socket.state("down");
  socket.state("open");
  socket.push("trades:BTC", [trade(2, 995_000, "77575.0"), trade(3, 996_000, "77576.0")]);
  const updates = [];
  source.subscribeTrades("BTC", (u) => updates.push(u));
  await tick();
  assert.equal(updates[0].recent, true);
  assert.deepEqual(updates[0].trades.map((t) => t.id), ["2", "3"], "the trade before the drop is not part of a whole stretch");
  // A subscriber that comes after a drop, before the socket's next message: no past across the hole.
  socket.state("down");
  const after = [];
  source.subscribeTrades("BTC", (u) => after.push(u));
  await tick();
  assert.deepEqual([after[0].recent, after[0].trades.length, after[0].status.state], [false, 0, "stale"]);
  socket.state("open");
  socket.push("trades:BTC", [trade(3, 996_000, "77576.0"), trade(4, 997_000, "77577.0")]);
  assert.deepEqual(after.at(-1).trades.map((t) => t.id), ["4"], "it counts from what comes after the return");
  release();
  // A market that sends nothing within a few seconds: a first update with nothing, not the recent past.
  const quiet = [];
  source.subscribeTrades("xyz:XYZ100", (u) => quiet.push(u));
  await tick();
  clock.advance(4_000);
  await tick();
  assert.deepEqual([quiet[0].recent, quiet[0].trades.length], [false, 0]);
});

const lv = (price, size = 1) => ({ price, size, orders: 1 });
const view = (over = {}) => ({
  coin: "BTC",
  grouping: "4",
  szDecimals: 5,
  book: { coin: "BTC", time: 1, bids: [lv(77_570, 1.5), lv(77_560, 0.25)], asks: [lv(77_580, 2), lv(77_590, 0.1)] },
  top: null,
  depthAt: 1,
  cut: false,
  ...over,
});

test("the grouping a step asks for: its own, else the nearest finer, else the venue's own levels", () => {
  assert.equal(groupingFor(1, 77_574, 5), "full", "BTC's own step is the venue's own levels");
  assert.equal(groupingFor(10, 77_574, 5), "4");
  assert.equal(groupingFor(5, 77_574, 5), "5x5");
  assert.equal(groupingFor(3, 77_574, 5), "5x2", "no grouping gives 3: the nearest finer, 2");
  assert.equal(groupingFor(5_000, 77_574, 5), "2", "coarser than all: the coarsest");
  assert.equal(groupingFor(10, 100_005, 5), "5", "past a power of ten, ten is five figures' step");
  assert.equal(groupingFor(10, null, 5), "full", "no price: the venue's own levels");
});

test("a book as DomBook: decimal levels, the venue's steps at its middle finest first, its own step, the cut", () => {
  const status = { state: "live" };
  const book = domBookOf(view(), 4, status);
  assert.equal(book.instrument, "BTC");
  assert.equal(book.step, "10");
  assert.deepEqual(book.steps, ["1", "2", "5", "10", "100", "1000"]);
  assert.deepEqual(book.bids, [["77570", "1.5"], ["77560", "0.25"]]);
  assert.deepEqual(book.asks[0], ["77580", "2"]);
  assert.deepEqual([book.seq, book.status, book.max_levels], [4, status, 20], "sides shorter than the cut: the end of the book as published");
  // A side cut at twenty, then the top took a level off it: the cut is named as long as the longest side shows.
  const nineteen = Array.from({ length: 19 }, (_, i) => lv(77_570 - 10 * i));
  assert.equal(domBookOf(view({ cut: true, book: { coin: "BTC", time: 1, bids: nineteen, asks: [lv(77_580)] } }), 1, status).max_levels, 19);
  const twenty = Array.from({ length: 20 }, (_, i) => lv(77_570 - 10 * i));
  assert.equal(domBookOf(view({ cut: true, book: { coin: "BTC", time: 1, bids: twenty, asks: [lv(77_580)] } }), 1, status).max_levels, 20);
  // By a power of ten the venue's step changes: the book names the finest its levels lie on, among the steps.
  const across = domBookOf(view({ grouping: "5", book: { coin: "BTC", time: 1, bids: [lv(99_999)], asks: [lv(100_010)] } }), 1, status);
  assert.equal(across.step, "1");
  assert.ok(across.steps.includes("1") && across.steps[0] === "1");
  // An empty book counts its steps from the price the market data has; with none, there is no book to name.
  assert.equal(domBookOf(view({ book: { coin: "BTC", time: 1, bids: [], asks: [] } }), 1, status, 77_574).step, "10");
  assert.equal(domBookOf(view({ book: { coin: "BTC", time: 1, bids: [], asks: [] } }), 1, status), null);
  // Prices with decimals keep them; sizes keep the venue's.
  const small = domBookOf(view({ coin: "xyz:XYZ100", grouping: "full", szDecimals: 2, book: { coin: "xyz:XYZ100", time: 1, bids: [lv(28.459, 0.1234)], asks: [lv(28.461, 3)] } }), 1, status);
  assert.deepEqual([small.step, small.bids[0], small.steps[0]], ["0.001", ["28.459", "0.1234"], "0.001"]);
});

test("the live book: the grouping of the step asked, renewed while the venue's whole book keeps coming, stale when it stops or the socket drops", async () => {
  const { source, socket, clock, books } = make();
  const got = [];
  const stop = source.subscribeBook("BTC", "10", (b) => got.push(b));
  await tick();
  assert.deepEqual(books.live(), ["BTC|4"]);
  books.send(view());
  assert.deepEqual([got.length, got[0].step, got[0].seq, got[0].status.state], [1, "10", 1, "live"]);
  books.send(view({ grouping: "full" }));
  assert.equal(got.length, 1, "another grouping's book is not this one's");
  clock.advance(BOOK_RENEW_MS);
  assert.deepEqual([got.length, got[1].seq, got[1].status.state], [2, 1, "live"], "the same book, renewed: same seq, a newer time");
  assert.ok(got[1].status.gateway_at > got[0].status.gateway_at);
  // The venue's whole book stops coming: stale once, then left to age.
  clock.advance(BOOK_ALIVE_MS);
  const staleAt = got.findIndex((b) => b.status.state === "stale");
  assert.ok(staleAt > 0);
  const count = got.length;
  clock.advance(BOOK_RENEW_MS * 4);
  assert.equal(got.length, count, "a stale book is not sent again and again");
  // A new whole book: live again, a new seq.
  books.send(view({ depthAt: 2 }));
  assert.deepEqual([got.at(-1).seq, got.at(-1).status.state], [2, "live"]);
  clock.advance(1_000);
  socket.state("down");
  assert.equal(got.at(-1).status.state, "stale", "a drop of the socket makes it stale at once");
  assert.ok(got.at(-1).status.age_ms >= 1_000, "a stale book is as old as its last whole book");
  socket.state("open");
  clock.advance(BOOK_RENEW_MS * 2);
  books.send(view({ depthAt: 2, top: { coin: "BTC", time: 9, bid: lv(77_571), ask: lv(77_579) } }));
  assert.equal(got.at(-1).status.state, "stale", "back up, the book from before the drop is not live: only a whole book after it is");
  books.send(view({ depthAt: 3 }));
  assert.equal(got.at(-1).status.state, "live");
  // The price crosses a power of ten: ten is now five figures' step, and the book follows that grouping — once a few
  // books in a row ask for it, so a price on the boundary does not flap.
  const across = (n) => view({ depthAt: 10 + n, book: { coin: "BTC", time: 10 + n, bids: [lv(100_000)], asks: [lv(100_100)] } });
  for (let n = 1; n < FOLLOW_AFTER; n += 1) books.send(across(n));
  assert.deepEqual(books.live(), ["BTC|4"]);
  assert.equal(got.at(-1).step, "100", "meanwhile this grouping's book, its own step named");
  books.send(view({ depthAt: 9, book: { coin: "BTC", time: 9, bids: [lv(99_990)], asks: [lv(100_000)] } }));
  for (let n = 1; n < FOLLOW_AFTER; n += 1) books.send(across(n + 5));
  assert.deepEqual(books.live(), ["BTC|4"], "a book back under the boundary starts the count again");
  books.send(across(20));
  assert.deepEqual(books.live(), ["BTC|5"]);
  books.send(view({ grouping: "5", depthAt: 40, book: { coin: "BTC", time: 40, bids: [lv(100_000)], asks: [lv(100_010)] } }));
  assert.equal(got.at(-1).step, "10");
  stop();
  assert.deepEqual(books.live(), [], "let go");
  const before = got.length;
  clock.advance(BOOK_RENEW_MS * 4);
  assert.equal(got.length, before, "nothing after the unsubscribe");
});

test("a step no grouping gives comes on the nearest finer, named in the book; a snapshot is the live book's first", async () => {
  const { source, books } = make();
  const got = [];
  source.subscribeBook("BTC", "3", (b) => got.push(b));
  await tick();
  assert.deepEqual(books.live(), ["BTC|5x2"]);
  books.send(view({ grouping: "5x2", book: { coin: "BTC", time: 1, bids: [lv(77_570)], asks: [lv(77_572)] } }));
  assert.equal(got[0].step, "2", "the reader sums it onto the step it asked");
  const once = source.book("BTC", "1");
  await tick();
  books.send(view({ grouping: "full" }));
  const snap = await once;
  assert.equal(snap.instrument, "BTC");
  assert.ok(!books.live().includes("BTC|full"), "the snapshot lets the book go");
});

const CTX = { markPx: 100_000, midPx: 100_001, prevDayPx: 99_000, dayNtlVlm: 1e9, openInterest: 1234.5, funding: 0.0000125, oraclePx: 99_990 };

test("the perp now (contract 2.4): mark, oracle and middle, funding per hour with the next whole hour said as derived, open interest in coins", async () => {
  const clock = fakeClock(1_800_000_000_000 + 25 * 60_000);
  const listeners = [];
  const source = new HyperliquidChartSource({
    socket: fakeSocket(),
    market: async (coin) => MARKETS[coin] ?? null,
    perpCtx: (coin) => (coin === "BTC" ? CTX : null),
    watchCtx: (coin, listener) => (listeners.push(listener), () => listeners.splice(listeners.indexOf(listener), 1)),
    now: clock.now,
    setTimer: clock.set,
    clearTimer: clock.clear,
  });
  const context = await source.perp("BTC");
  assert.deepEqual(context.prices, { mark: "100000", oracle: "99990", mid: "100001" });
  assert.equal(context.reference, "external");
  assert.deepEqual(context.funding, { rate: "0.0000125", per_ms: HOUR_MS, interval_ms: HOUR_MS, next_at: 1_800_000_000_000 + HOUR_MS - (1_800_000_000_000 % HOUR_MS) });
  assert.equal(context.open_interest, "1234.5");
  assert.equal(context.status.derived, true);
  assert.equal(nextFundingAt(HOUR_MS * 10), HOUR_MS * 11, "on the hour, the next one");
  assert.equal(perpContextOf("xyz:TSLA", CTX, 0).reference, null, "HIP-3: the venue does not say where its oracle comes from");
  assert.deepEqual((await source.series("BTC")).map((s) => [s.kind, s.unit.kind, s.unit.per_ms, s.unit.asset]), [
    ["funding", "fraction", HOUR_MS, null],
    ["open_interest", "asset", null, "BTC"],
  ]);

  const heard = [];
  const stop = source.subscribePerp("BTC", (c) => heard.push(c));
  listeners.forEach((l) => l({ ...CTX, markPx: 100_100 }));
  listeners.forEach((l) => l({ ...CTX, markPx: 100_200 }));
  assert.deepEqual(heard.map((c) => c.prices.mark), ["100100"], "at most once a second");
  clock.advance(1_000);
  assert.deepEqual(heard.map((c) => c.prices.mark), ["100100", "100200"], "the newest goes out once the second is up");
  stop();
  assert.equal(listeners.length, 0);
});

test("series: funding payments from fundingHistory, oldest first; open interest as heard since the page opened", async () => {
  const clock = fakeClock(1_800_000_000_000);
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push(JSON.parse(init.body));
    return { ok: true, json: async () => [{ coin: "BTC", fundingRate: "0.0000125", premium: "0", time: clock.now() - 2 * HOUR_MS }, { coin: "BTC", fundingRate: "-0.00002", premium: "0", time: clock.now() - HOUR_MS }, { coin: "ETH", fundingRate: "1", time: clock.now() }] };
  };
  const listeners = [];
  let ctx = CTX;
  const source = new HyperliquidChartSource({ socket: fakeSocket(), market: async (coin) => MARKETS[coin] ?? null, perpCtx: () => ctx, watchCtx: (coin, l) => (listeners.push(l), () => {}), fetchImpl, now: clock.now, setTimer: clock.set, clearTimer: clock.clear });
  const funding = await source.seriesHistory({ series: "BTC|funding", load: "init", timestamp: null, limit: 24 });
  assert.deepEqual(asked[0], { type: "fundingHistory", coin: "BTC", startTime: clock.now() - 24 * HOUR_MS, endTime: clock.now() });
  assert.deepEqual(funding.points.map((p) => p.v), ["0.0000125", "-0.00002"]);
  assert.equal(funding.more.forward, false, "two payments of twenty-four asked: the history begins there");
  assert.deepEqual(parseFunding([{ coin: "BTC", fundingRate: "x", time: 1 }], "BTC"), []);

  await source.perp("BTC");
  const points = [];
  source.subscribeSeries("BTC|open_interest", (p) => points.push(p.v));
  clock.advance(500);
  ctx = { ...CTX, openInterest: 1300 };
  listeners.forEach((l) => l(ctx));
  listeners.forEach((l) => l(ctx));
  assert.deepEqual(points, ["1300"], "a change once; the same level again is no point");
  const oi = await source.seriesHistory({ series: "BTC|open_interest", load: "init", timestamp: null, limit: 10 });
  assert.deepEqual(oi.points.map((p) => p.v), ["1234.5", "1300"]);
  await assert.rejects(source.seriesHistory({ series: "BTC|nothing", load: "init", timestamp: null, limit: 1 }), /No series/);
});

test("the venue's list does not answer: the live candle says stale, the trades are asked again a little later — nothing is left unhandled", async () => {
  const clock = fakeClock();
  const socket = fakeSocket();
  let fail = true;
  const source = new HyperliquidChartSource({ socket, market: async (coin) => (fail ? Promise.reject(new Error("down")) : MARKETS[coin]), now: clock.now, setTimer: clock.set, clearTimer: clock.clear });
  const events = [];
  source.subscribe({ instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: {} }, (e) => events.push(e));
  source.holdTrades("xyz:XYZ100", () => {});
  await tick();
  assert.deepEqual(events.map((e) => [e.type, e.status.state]), [["status", "stale"]]);
  fail = false;
  clock.advance(5_000);
  await tick();
  assert.ok(socket.holds.has("trades:xyz:XYZ100"), "asked again once the list answers");
});

test("a message across a second's end: the bar before goes out in its last state, then the new one", async () => {
  const { source, socket } = make();
  const events = [];
  source.subscribe({ instrument: "BTC", resolution: { kind: "time", unit: "second", span: 1 }, basis: {} }, (e) => events.push(e));
  await tick();
  socket.push("trades:BTC", [trade(1, 990_100, "100.0")]);
  socket.push("trades:BTC", [trade(2, 990_900, "105.0"), trade(3, 991_100, "106.0")]);
  assert.deepEqual(events.filter((e) => e.type === "bar").map((e) => [e.bar.t, e.bar.c]), [[990_000, "100.0"], [990_000, "105.0"], [991_000, "106.0"]]);
});

test("one chart leaving never fails the shared read for the others; a return reloads up to a whole second", async () => {
  const clock = fakeClock(1_000_250);
  const socket = fakeSocket();
  let answer;
  const source = new HyperliquidChartSource({ socket, market: () => new Promise((r) => (answer = r)), now: clock.now, setTimer: clock.set, clearTimer: clock.clear });
  const gone = new AbortController();
  const first = source.instrument("BTC", { signal: gone.signal });
  const second = source.instrument("BTC");
  gone.abort();
  answer(MARKETS.BTC);
  await assert.rejects(first);
  assert.equal((await second).id, "BTC");
  const events = [];
  source.subscribe({ instrument: "BTC", resolution: { kind: "time", unit: "minute", span: 1 }, basis: {} }, (e) => events.push(e));
  await tick();
  socket.push("candle:BTC:1m", candle(960_000));
  socket.state("down");
  socket.state("open");
  assert.equal(events.at(-1).correction.to, 1_001_000);
});

test("a listener back at a market whose read failed and stopped asks again", async () => {
  const clock = fakeClock();
  const socket = fakeSocket();
  let fail = true;
  let calls = 0;
  const source = new HyperliquidChartSource({ socket, market: async (coin) => (calls++, fail ? Promise.reject(new Error("down")) : MARKETS[coin]), now: clock.now, setTimer: clock.set, clearTimer: clock.clear });
  const release = source.holdTrades("BTC", () => {});
  await tick();
  release();
  clock.advance(5_000);
  await tick();
  assert.equal(calls, 1, "nobody listened when the retry came: it stopped");
  fail = false;
  source.holdTrades("BTC", () => {});
  await tick();
  assert.equal(calls, 2);
  assert.ok(socket.holds.has("trades:BTC"));
});


test("a day with no oracle from the venue sends no oracle line: the mark it keeps in its place is no oracle price", () => {
  const prices = perpContextOf("BTC", { ...CTX, oraclePx: CTX.markPx, oracleMissing: true }, 0).prices;
  assert.equal(prices.oracle, undefined);
  assert.equal(prices.mark, String(CTX.markPx));
  assert.ok(perpContextOf("BTC", CTX, 0).prices.oracle, "with the venue's oracle, its line");
});
