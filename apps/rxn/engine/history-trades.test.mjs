import assert from "node:assert/strict";
import test from "node:test";

import { MINUTE_MS, memoryHistoryStore } from "./history-store.ts";
import { TradeRecorder, parseTrades } from "./history-trades.ts";

const T0 = 1_792_051_200_000;

/* Timers run by hand: `run(ms)` moves the clock and fires what is due. */
function manualTime(start) {
  const clock = { now: start };
  let jobs = [];
  const add = (ms, run, every) => {
    const job = { at: clock.now + ms, ms, run, every, gone: false };
    jobs.push(job);
    return () => {
      job.gone = true;
    };
  };
  return {
    clock,
    timers: { every: (ms, run) => add(ms, run, true), after: (ms, run) => add(ms, run, false) },
    async run(ms) {
      const end = clock.now + ms;
      for (;;) {
        const next = jobs.filter((job) => !job.gone && job.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        clock.now = next.at;
        if (next.every) next.at += next.ms;
        else next.gone = true;
        next.run();
        await new Promise((resolve) => setImmediate(resolve));
      }
      clock.now = end;
      jobs = jobs.filter((job) => !job.gone);
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

/* A socket that Hyperliquid would answer: subscriptions confirmed, trades pushed by the test. */
function fakeHyperliquid() {
  const sockets = [];
  const open = () => {
    const socket = {
      sent: [],
      closed: false,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      send(data) {
        this.sent.push(JSON.parse(data));
      },
      close() {
        this.closed = true;
      },
    };
    sockets.push(socket);
    return socket;
  };
  const say = (socket, body) => socket.onmessage?.({ data: JSON.stringify(body) });
  const confirmAll = (socket) => {
    for (const message of socket.sent) if (message.method === "subscribe") say(socket, { channel: "subscriptionResponse", data: { method: "subscribe", subscription: message.subscription } });
  };
  return { sockets, open, say, confirmAll };
}

const trade = (coin, time, tid, side = "B", px = 100, sz = 1) => ({ coin, side, px: String(px), sz: String(sz), time, hash: `0x${tid.toString(16)}`, tid, users: ["0xaaa", "0xbbb"] });

test("trades are read without addresses; a malformed one is dropped", () => {
  assert.deepEqual(parseTrades([trade("BTC", T0, 7), { coin: "BTC", side: "X", px: "1", sz: "1", time: T0, tid: 8, hash: "0x" }, { coin: "BTC", side: "A", px: "0", sz: "1", time: T0, tid: 9, hash: "0x" }]), [
    { coin: "BTC", time: T0, tid: 7, px: 100, sz: 1, side: "B", hash: "0x7" },
  ]);
});

test("recorded from the confirmation; a lost connection is a gap until each market is confirmed again; repeats kept once", async () => {
  const time = manualTime(T0);
  const store = memoryHistoryStore();
  const hl = fakeHyperliquid();
  const recorder = new TradeRecorder({ store, coins: () => ["BTC", "ETH"], open: hl.open, now: () => time.clock.now, timers: time.timers });
  await recorder.start();
  const [first] = hl.sockets;
  first.onopen({});
  assert.deepEqual(first.sent.map((message) => message.subscription?.coin), ["BTC", "ETH"]);
  hl.confirmAll(first);
  hl.say(first, { channel: "trades", data: [trade("BTC", T0 + 1_000, 1, "B", 100, 2), trade("BTC", T0 + 2_000, 2, "A", 101, 1)] });
  await time.run(31_000);
  const checkpoint = await store.readCheckpoint("trades", "hyperliquid", "BTC");
  assert.equal(checkpoint.coveredFrom, T0);
  assert.equal(checkpoint.lastTime, T0 + 2_000);

  /* The socket drops at T0 + 40 s; the recorder opens another one second later. */
  await time.run(9_000);
  first.onclose({});
  await time.run(1_000);
  const second = hl.sockets[1];
  assert.ok(second);
  time.clock.now += 4_000;
  second.onopen({});
  /* On subscribing Hyperliquid repeats recent trades: the same trade is kept once. */
  hl.say(second, { channel: "trades", data: [trade("BTC", T0 + 2_000, 2, "A", 101, 1)] });
  hl.confirmAll(second);
  await time.run(2_000);
  const gaps = await store.readGaps("trades", "hyperliquid", "BTC", 0);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].reason, "disconnected");
  assert.equal(gaps[0].from, T0 + 40_000);
  assert.equal(gaps[0].to, T0 + 45_000);

  /* The minute is counted from the trades kept — the repeat did not count twice. */
  await time.run(60_000);
  const [minute] = await store.readMinutes("BTC", T0, T0 + MINUTE_MS);
  assert.deepEqual({ open: minute.open, close: minute.close, buySize: minute.buySize, sellSize: minute.sellSize, trades: minute.trades }, { open: 100, close: 101, buySize: 2, sellSize: 1, trades: 2 });
  await recorder.stop();
});

test("a stop — redeploy, crash — is a gap from the last heartbeat to the next confirmation", async () => {
  const time = manualTime(T0);
  const store = memoryHistoryStore();
  const hl = fakeHyperliquid();
  const one = new TradeRecorder({ store, coins: () => ["BTC"], open: hl.open, now: () => time.clock.now, timers: time.timers });
  await one.start();
  hl.sockets[0].onopen({});
  hl.confirmAll(hl.sockets[0]);
  await time.run(30_000);
  /* The process dies without a word at T0 + 50 s; the last heartbeat was at T0 + 30 s. */
  await time.run(20_000);

  const later = manualTime(T0 + 10 * MINUTE_MS);
  const two = new TradeRecorder({ store, coins: () => ["BTC"], open: hl.open, now: () => later.clock.now, timers: later.timers });
  await two.start();
  const socket = hl.sockets.at(-1);
  socket.onopen({});
  hl.confirmAll(socket);
  const gaps = await store.readGaps("trades", "hyperliquid", "BTC", 0);
  assert.deepEqual(gaps.map((gap) => [gap.from, gap.to, gap.reason]), [[T0 + 30_000, T0 + 10 * MINUTE_MS, "stopped"]]);
  /* Covered since the first start still — with the gap inside it. */
  await later.run(30_000);
  assert.equal((await store.readCheckpoint("trades", "hyperliquid", "BTC")).coveredFrom, T0);
  await two.stop();
  await one.stop();
});

test("a socket silent for a minute is taken as lost and opened again; a ping keeps a quiet one alive", async () => {
  const time = manualTime(T0);
  const store = memoryHistoryStore();
  const hl = fakeHyperliquid();
  const recorder = new TradeRecorder({ store, coins: () => ["BTC"], open: hl.open, now: () => time.clock.now, timers: time.timers });
  await recorder.start();
  hl.sockets[0].onopen({});
  hl.confirmAll(hl.sockets[0]);
  await time.run(30_000);
  assert.ok(hl.sockets[0].sent.some((message) => message.method === "ping"));
  await time.run(31_000);
  assert.equal(hl.sockets[0].closed, true);
  await time.run(2_000);
  assert.equal(hl.sockets.length, 2);
  await recorder.stop();
});

test("trades are removed only when a keeping time is set", async () => {
  const store = memoryHistoryStore();
  await store.writeTrades([{ coin: "BTC", time: T0, tid: 1, px: 1, sz: 1, side: "B", hash: "0x1" }]);
  const time = manualTime(T0 + 3 * 24 * 60 * MINUTE_MS);
  const keepAll = new TradeRecorder({ store, coins: () => [], open: fakeHyperliquid().open, now: () => time.clock.now, timers: time.timers });
  await keepAll.start();
  await time.run(61 * MINUTE_MS);
  await keepAll.stop();
  await store.aggregateMinutes(T0, T0 + MINUTE_MS);
  assert.equal((await store.readMinutes("BTC", T0, T0 + MINUTE_MS)).length, 1);
  assert.equal(await store.pruneTrades(T0), 0);

  const keepDay = new TradeRecorder({ store, coins: () => [], open: fakeHyperliquid().open, now: () => time.clock.now, timers: time.timers, keepDays: 1 });
  await keepDay.start();
  await time.run(61 * MINUTE_MS);
  await keepDay.stop();
  assert.equal(await store.pruneTrades(T0 + 1), 0);
});

test("the database away: a heartbeat claims only what was written, dropped trades are a gap, a gap waits for the database", async () => {
  const time = manualTime(T0);
  const base = memoryHistoryStore();
  let down = false;
  const store = {
    ...base,
    writeTrades: (rows) => (down ? Promise.reject(new Error("db down")) : base.writeTrades(rows)),
    writeGap: (gap) => (down ? Promise.reject(new Error("db down")) : base.writeGap(gap)),
    writeCheckpoint: (row) => (down ? Promise.reject(new Error("db down")) : base.writeCheckpoint(row)),
  };
  const hl = fakeHyperliquid();
  const recorder = new TradeRecorder({ store, coins: () => ["BTC"], open: hl.open, now: () => time.clock.now, timers: time.timers });
  await recorder.start();
  hl.sockets[0].onopen({});
  hl.confirmAll(hl.sockets[0]);
  await time.run(30_000);
  const written = (await base.readCheckpoint("trades", "hyperliquid", "BTC")).heartbeatAt;

  down = true;
  /* Far more trades than are kept in memory, while nothing can be written. */
  const burst = Array.from({ length: 200_050 }, (_, i) => trade("BTC", T0 + 40_000 + i, 1_000 + i));
  hl.say(hl.sockets[0], { channel: "trades", data: burst });
  /* A socket drop meanwhile: its gap cannot be written yet. */
  await time.run(5_000);
  hl.sockets[0].onclose({});
  await time.run(1_000);
  hl.sockets[1].onopen({});
  hl.confirmAll(hl.sockets[1]);
  await time.run(30_000);
  assert.equal((await base.readCheckpoint("trades", "hyperliquid", "BTC")).heartbeatAt, written);

  down = false;
  await time.run(31_000);
  const gaps = await base.readGaps("trades", "hyperliquid", "BTC", 0);
  assert.deepEqual(gaps.map((gap) => gap.reason).sort(), ["disconnected", "unwritten"]);
  const unwritten = gaps.find((gap) => gap.reason === "unwritten");
  assert.equal(unwritten.from, T0 + 40_000);
  assert.ok(unwritten.to > T0 + 40_000);
  assert.ok((await base.readCheckpoint("trades", "hyperliquid", "BTC")).heartbeatAt > written);
  await recorder.stop();
});
