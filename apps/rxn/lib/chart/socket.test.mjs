import { test } from "node:test";
import assert from "node:assert/strict";

import { CHART_SOCKET_URL, ChartSocket, keyOf, routeKeyOf, routeOf, wireOf } from "./socket.ts";

/** A socket that records what is sent and opens, speaks and closes when told. */
function fakeWs() {
  const opened = [];
  const open = (url) => {
    const ws = { url, readyState: 0, sent: [], closed: false, onopen: null, onmessage: null, onclose: null, onerror: null };
    ws.send = (text) => ws.sent.push(JSON.parse(text));
    ws.close = () => {
      ws.closed = true;
      ws.readyState = 3;
      ws.onclose?.({});
    };
    ws.up = () => {
      ws.readyState = 1;
      ws.onopen?.({});
    };
    ws.say = (message) => ws.onmessage?.({ data: JSON.stringify(message) });
    ws.drop = () => {
      ws.readyState = 3;
      ws.onclose?.({});
    };
    opened.push(ws);
    return ws;
  };
  return { opened, open };
}

function timers() {
  const list = [];
  return {
    list,
    setTimer: (run, ms) => {
      const t = { run, ms, done: false };
      list.push(t);
      return t;
    },
    clearTimer: (t) => {
      if (t) t.done = true;
    },
    fire: (ms) => {
      for (const t of list.filter((x) => !x.done && x.ms === ms)) {
        t.done = true;
        t.run();
      }
    },
  };
}

test("a message is routed by its channel and market; anything else is no market data", () => {
  assert.deepEqual(routeOf({ channel: "trades", data: [{ coin: "xyz:XYZ100", px: "1" }] }).key, "trades:xyz:XYZ100");
  assert.deepEqual(routeOf({ channel: "candle", data: { s: "BTC", i: "1h", t: 1 } }).key, "candle:BTC:1h");
  for (const other of [{ channel: "pong" }, { channel: "subscriptionResponse", data: {} }, { channel: "trades", data: [] }, { channel: "error", data: "bad" }, null, "x"]) assert.equal(routeOf(other), null);
  assert.equal(keyOf({ type: "candle", coin: "ETH", interval: "15m" }), "candle:ETH:15m");
});

test("the socket asks once per ask, for every holder; a released ask is unsubscribed; only data asks are sent", () => {
  const ws = fakeWs();
  const t = timers();
  const socket = new ChartSocket({ open: ws.open, setTimer: t.setTimer, clearTimer: t.clearTimer });
  const heardA = [];
  const heardB = [];
  const releaseA = socket.hold({ type: "trades", coin: "BTC" }, (d) => heardA.push(d));
  const releaseB = socket.hold({ type: "trades", coin: "BTC" }, (d) => heardB.push(d));
  assert.equal(ws.opened.length, 1);
  assert.equal(ws.opened[0].url, CHART_SOCKET_URL);
  const live = ws.opened[0];
  live.up();
  assert.deepEqual(live.sent, [{ method: "subscribe", subscription: { type: "trades", coin: "BTC" } }]);
  live.say({ channel: "trades", data: [{ coin: "BTC", px: "1" }] });
  live.say({ channel: "trades", data: [{ coin: "ETH", px: "1" }] });
  assert.equal(heardA.length, 1);
  assert.equal(heardB.length, 1);
  releaseA();
  assert.equal(live.sent.length, 1, "another holder still listens");
  releaseB();
  assert.deepEqual(live.sent.at(-1), { method: "unsubscribe", subscription: { type: "trades", coin: "BTC" } });
  for (const message of live.sent) assert.ok(["subscribe", "unsubscribe", "ping"].includes(message.method));
});

test("a drop: stale for the holders, back by itself a little later each time, every ask sent again", () => {
  const ws = fakeWs();
  const t = timers();
  const socket = new ChartSocket({ open: ws.open, setTimer: t.setTimer, clearTimer: t.clearTimer });
  const states = [];
  socket.onState((s) => states.push(s));
  socket.hold({ type: "candle", coin: "BTC", interval: "1m" }, () => {});
  ws.opened[0].up();
  ws.opened[0].drop();
  assert.deepEqual(states, ["open", "down"]);
  assert.equal(socket.up, false);
  t.fire(1_000);
  assert.equal(ws.opened.length, 2);
  ws.opened[1].drop();
  t.fire(2_000);
  assert.equal(ws.opened.length, 3, "the second try waits twice as long");
  ws.opened[2].up();
  assert.deepEqual(ws.opened[2].sent, [{ method: "subscribe", subscription: { type: "candle", coin: "BTC", interval: "1m" } }]);
  assert.deepEqual(states.at(-1), "open");
});

test("nothing held for a while: the socket closes, and opens again when asked", () => {
  const ws = fakeWs();
  const t = timers();
  const socket = new ChartSocket({ open: ws.open, setTimer: t.setTimer, clearTimer: t.clearTimer });
  const release = socket.hold({ type: "trades", coin: "BTC" }, () => {});
  ws.opened[0].up();
  release();
  t.fire(15_000);
  assert.equal(ws.opened[0].closed, true);
  socket.hold({ type: "trades", coin: "ETH" }, () => {});
  assert.equal(ws.opened.length, 2);
});

test("a book is routed by its market alone — its message does not say the grouping — and asked without the groupings it does not set", () => {
  assert.equal(routeOf({ channel: "l2Book", data: { coin: "xyz:TSLA", time: 1, levels: [[], []] } }).key, "l2Book:xyz:TSLA");
  assert.equal(routeOf({ channel: "bbo", data: { coin: "io:OAI", time: 1, bbo: [null, null] } }).key, "bbo:io:OAI");
  assert.equal(routeOf({ channel: "l2Book", data: "x" }), null);
  const coarse = { type: "l2Book", coin: "BTC", nSigFigs: 5, mantissa: 2 };
  const fine = { type: "l2Book", coin: "BTC", nSigFigs: null, mantissa: null };
  assert.notEqual(keyOf(coarse), keyOf(fine), "two groupings are two asks");
  assert.equal(routeKeyOf(coarse), routeKeyOf(fine), "and one route");
  assert.deepEqual(wireOf(fine), { type: "l2Book", coin: "BTC" });
  assert.deepEqual(wireOf(coarse), coarse);
  assert.deepEqual(wireOf({ type: "bbo", coin: "BTC" }), { type: "bbo", coin: "BTC" });
});

test("the socket hands a book message to every grouping of its market, subscribes and lets go each as the venue reads it", () => {
  const ws = fakeWs();
  const t = timers();
  const socket = new ChartSocket({ open: ws.open, setTimer: t.setTimer, clearTimer: t.clearTimer });
  const heard = { fine: 0, coarse: 0 };
  const releaseFine = socket.hold({ type: "l2Book", coin: "BTC", nSigFigs: null, mantissa: null }, () => (heard.fine += 1));
  socket.hold({ type: "l2Book", coin: "BTC", nSigFigs: 3, mantissa: null }, () => (heard.coarse += 1));
  const w = ws.opened[0];
  w.up();
  assert.deepEqual(w.sent.map((m) => m.subscription), [{ type: "l2Book", coin: "BTC" }, { type: "l2Book", coin: "BTC", nSigFigs: 3 }]);
  w.say({ channel: "l2Book", data: { coin: "BTC", time: 1, levels: [[], []] } });
  w.say({ channel: "l2Book", data: { coin: "ETH", time: 1, levels: [[], []] } });
  assert.deepEqual(heard, { fine: 1, coarse: 1 });
  releaseFine();
  assert.deepEqual(w.sent.at(-1), { method: "unsubscribe", subscription: { type: "l2Book", coin: "BTC" } });
});
