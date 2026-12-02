import assert from "node:assert/strict";
import test from "node:test";
import { channel, clock, feed, locks, settle, venue } from "./fakes.mjs";
import { Hub, routeOfMessage, routeOfSub, SILENT_MS, subKey } from "./hub.ts";

/**
 * One socket to Hyperliquid for every window of the desk: two pages — the desk and a window out on another
 * monitor — on one channel and one lock, their feeds asking for the same books; the venue sees one socket and one ask.
 */

const URL_ = "wss://api.hyperliquid.xyz/ws";
const sub = (type, coin, extra = {}) => JSON.stringify({ method: "subscribe", subscription: { type, coin, ...extra } });
const unsub = (type, coin, extra = {}) => JSON.stringify({ method: "unsubscribe", subscription: { type, coin, ...extra } });

async function twoPages() {
  const bus = channel();
  const lock = locks();
  const time = clock();
  const v = venue();
  const make = (me) => new Hub({ bus: bus.open(), locks: lock.forPage(me), open: (url) => v.open(url), me, setTimer: time.setTimer, clearTimer: time.clearTimer, now: time.now });
  const desk = make("desk");
  await settle();
  const out = make("out");
  await settle();
  return { bus, lock, time, v, desk, out, make };
}

/** Opens a socket of the hub and waits for the venue's socket to be up. */
async function opened(hub, v) {
  const s = feed(hub.open(URL_));
  await settle();
  for (const ws of v.live()) if (ws.readyState === 0) ws.up();
  await settle();
  return s;
}

test("the first page holds the lock and keeps the one real socket; the second follows it", async () => {
  const { lock, desk, out } = await twoPages();
  assert.equal(lock.holder("rxn.desk.hub.v1"), "desk");
  assert.equal(desk.isLeader, true);
  assert.equal(out.isLeader, false);
  assert.equal(out.shared, true, "the follower heard its leader");
});

test("two pages, three books of one market: one socket, one ask; each book hears every message", async () => {
  const { v, desk, out } = await twoPages();
  const a = await opened(desk, v);
  const b = await opened(out, v);
  const c = await opened(out, v);
  assert.equal(v.live().length, 1, "one real socket for every page");
  assert.equal(a.opened + b.opened + c.opened, 3);
  a.socket.send(sub("l2Book", "BTC"));
  b.socket.send(sub("l2Book", "BTC"));
  c.socket.send(sub("l2Book", "BTC"));
  await settle();
  const [real] = v.live();
  assert.deepEqual(v.asks(real), ["subscribe l2Book BTC"], "one ask, however many books");
  real.say({ channel: "l2Book", data: { coin: "BTC", time: 1, levels: [[], []] } });
  await settle();
  for (const s of [a, b, c]) assert.equal(s.heard.filter((m) => m.channel === "l2Book").length, 1);
  // A market none of them asked for reaches none.
  real.say({ channel: "l2Book", data: { coin: "ETH", time: 1, levels: [[], []] } });
  await settle();
  for (const s of [a, b, c]) assert.equal(s.heard.filter((m) => m.channel === "l2Book").length, 1);
  // Let go one by one: the venue hears it back only with the last.
  b.socket.send(unsub("l2Book", "BTC"));
  a.socket.send(unsub("l2Book", "BTC"));
  await settle();
  assert.deepEqual(v.asks(real), ["subscribe l2Book BTC"]);
  c.socket.close();
  await settle();
  assert.deepEqual(v.asks(real), ["subscribe l2Book BTC", "unsubscribe l2Book BTC"]);
});

test("a socket opened on the leader's page while the line is up opens after its feed has set its handlers, as a WebSocket does", async () => {
  const { v, desk } = await twoPages();
  await opened(desk, v);
  // The line is up: a chart opening now sets its handlers right after `open`, then asks.
  const socket = desk.open(URL_);
  assert.equal(socket.readyState, 0, "not open in the turn that made it");
  const chart = feed(socket);
  await settle();
  assert.equal(chart.opened, 1);
  socket.send(sub("candle", "SOL", { interval: "1m" }));
  await settle();
  assert.deepEqual(v.asks(v.live()[0]), ["subscribe candle SOL"]);
});

test("every socket hears its own answer to an ask; a ping is answered by the venue's own «pong», never by the hub", async () => {
  const { v, desk, out, time } = await twoPages();
  const a = await opened(desk, v);
  const b = await opened(out, v);
  b.socket.send(JSON.stringify({ method: "ping" }));
  b.socket.send(sub("trades", "ETH"));
  a.socket.send(sub("trades", "ETH"));
  await settle();
  const [real] = v.live();
  assert.equal(b.heard.filter((m) => m.channel === "pong").length, 0, "no pong the venue did not send");
  assert.equal(real.sent.filter((m) => m.method === "ping").length, 1, "the ping goes to the venue");
  assert.equal(b.heard.filter((m) => m.channel === "subscriptionResponse").length, 1);
  assert.equal(a.heard.filter((m) => m.channel === "subscriptionResponse").length, 1);
  /* A second ping while the first is out: one ping on the wire, both askers hear the one answer. */
  a.socket.send(JSON.stringify({ method: "ping" }));
  await settle();
  assert.equal(real.sent.filter((m) => m.method === "ping").length, 1);
  real.say({ channel: "pong" });
  await settle();
  assert.equal(b.heard.filter((m) => m.channel === "pong").length, 1, "the venue's pong reaches the page that pinged");
  assert.equal(a.heard.filter((m) => m.channel === "pong").length, 1);
  real.say({ channel: "pong" });
  await settle();
  assert.equal(b.heard.filter((m) => m.channel === "pong").length, 1, "a pong nobody waits for reaches nobody");
  await time.advance(50_000);
  assert.equal(real.sent.filter((m) => m.method === "ping").length, 2, "the leader keeps the line alive");
});

test("a silent venue leaves a ping unanswered: the socket's life is never taken from the hub", async () => {
  const { v, desk } = await twoPages();
  const a = await opened(desk, v);
  a.socket.send(JSON.stringify({ method: "ping" }));
  await settle();
  const [real] = v.live();
  assert.equal(real.sent.filter((m) => m.method === "ping").length, 1);
  assert.equal(a.heard.filter((m) => m.channel === "pong").length, 0, "nothing heard while the venue says nothing");
});

test("a late book hears the market's last context at once; a stream of trades is never played again", async () => {
  const { v, desk, out } = await twoPages();
  const a = await opened(desk, v);
  a.socket.send(sub("activeAssetCtx", "BTC"));
  a.socket.send(sub("trades", "BTC"));
  await settle();
  const [real] = v.live();
  real.say({ channel: "activeAssetCtx", data: { coin: "BTC", ctx: { markPx: "100" } } });
  real.say({ channel: "trades", data: [{ coin: "BTC", px: "100", sz: "1", tid: 1 }] });
  await settle();
  const b = await opened(out, v);
  b.socket.send(sub("activeAssetCtx", "BTC"));
  b.socket.send(sub("trades", "BTC"));
  await settle();
  assert.equal(b.heard.filter((m) => m.channel === "activeAssetCtx").length, 1);
  assert.equal(b.heard.filter((m) => m.channel === "trades").length, 0);
});

test("an ask that names an account is never shared: that socket takes a real socket of its own", async () => {
  const { v, desk, out } = await twoPages();
  const a = await opened(out, v);
  a.socket.send(sub("l2Book", "BTC"));
  await settle();
  a.socket.send(JSON.stringify({ method: "subscribe", subscription: { type: "webData2", user: "0x0000000000000000000000000000000000000001" } }));
  await settle();
  assert.equal(v.live().length, 2, "the hub's socket and the account's own");
  const own = v.live().find((ws) => ws.readyState === 0);
  own.up();
  await settle();
  assert.deepEqual(v.asks(own), ["subscribe l2Book BTC", "subscribe webData2"], "its asks follow it");
  const hub = v.live().find((ws) => ws !== own);
  await settle();
  assert.deepEqual(v.asks(hub), ["subscribe l2Book BTC", "unsubscribe l2Book BTC"], "and leave the shared socket");
  own.say({ channel: "webData2", data: { user: "0x0000000000000000000000000000000000000001" } });
  await settle();
  assert.equal(a.heard.filter((m) => m.channel === "webData2").length, 1);
  assert.equal(a.closed, 0);
  void desk;
});

test("the leader's page closes: the other page takes the lock, its books open again through one new socket", async () => {
  const { v, desk, out } = await twoPages();
  await opened(desk, v);
  const b = await opened(out, v);
  b.socket.send(sub("l2Book", "SOL"));
  await settle();
  desk.dispose();
  await settle();
  assert.equal(out.isLeader, true);
  assert.equal(b.closed, 1, "the book's socket closed: its feed opens it again");
  // The feed opens again, as a feed does after any drop.
  const again = await opened(out, v);
  again.socket.send(sub("l2Book", "SOL"));
  await settle();
  assert.equal(v.live().length, 1);
  assert.deepEqual(v.asks(v.live()[0]), ["subscribe l2Book SOL"]);
});

test("the venue drops the line: every socket closes, the next one opens a new line", async () => {
  const { v, desk, out, time } = await twoPages();
  const a = await opened(desk, v);
  const b = await opened(out, v);
  v.live()[0].drop();
  await settle();
  assert.equal(a.closed, 1);
  assert.equal(b.closed, 1);
  const c = feed(out.open(URL_));
  await settle();
  await time.advance(1_000);
  assert.equal(v.live().length, 1);
  v.live()[0].up();
  await settle();
  assert.equal(c.opened, 1);
});

test("a leader gone silent: the sockets go straight to the venue", async () => {
  const bus = channel();
  const lock = locks();
  const time = clock();
  const v = venue();
  // A leader that holds the lock and says nothing.
  lock.forPage("ghost").hold("rxn.desk.hub.v1", () => undefined);
  await settle();
  const out = new Hub({ bus: bus.open(), locks: lock.forPage("out"), open: (url) => v.open(url), me: "out", setTimer: time.setTimer, clearTimer: time.clearTimer, now: time.now });
  const s = feed(out.open(URL_));
  await time.advance(SILENT_MS + 2_000);
  assert.equal(v.live().length, 1);
  v.live()[0].up();
  await settle();
  assert.equal(s.opened, 1);
});

test("a browser with no channel or no lock: every socket goes straight to the venue", async () => {
  const v = venue();
  const hub = new Hub({ bus: null, locks: null, open: (url) => v.open(url), me: "solo" });
  const s = feed(hub.open(URL_));
  assert.equal(v.live().length, 1);
  v.live()[0].up();
  s.socket.send(sub("bbo", "BTC"));
  assert.deepEqual(v.asks(v.live()[0]), ["subscribe bbo BTC"]);
});

test("routes: an ask and the venue's messages of it carry one key", () => {
  assert.equal(routeOfSub({ type: "l2Book", coin: "BTC", nSigFigs: 5 }), routeOfMessage({ channel: "l2Book", data: { coin: "BTC" } }));
  assert.equal(routeOfSub({ type: "candle", coin: "ETH", interval: "1m" }), routeOfMessage({ channel: "candle", data: { s: "ETH", i: "1m" } }));
  assert.equal(routeOfSub({ type: "activeAssetCtx", coin: "@107" }), routeOfMessage({ channel: "activeSpotAssetCtx", data: { coin: "@107" } }));
  assert.equal(routeOfSub({ type: "trades", coin: "xyz:TSLA" }), routeOfMessage({ channel: "trades", data: [{ coin: "xyz:TSLA" }] }));
  assert.equal(routeOfMessage({ channel: "pong" }), null);
  assert.equal(subKey({ b: 1, a: 2 }), subKey({ a: 2, b: 1 }));
});
