import assert from "node:assert/strict";
import test from "node:test";

import {
  FeedError,
  FeedHub,
  LINGER_MS,
  PING_EVERY_MS,
  RETRY_MAX_MS,
  SILENT_DEAD_MS,
  STABLE_MS,
  WATCH_MS,
  coalesceEvents,
  feedKey,
  feedKind,
  midOfContext,
  parseActionBudget,
  retryDelay,
  routeMessage,
  wireSubscription,
} from "./feed.ts";

const USER = "0xf1c70000000000000000000000000000664fef0e";
const OTHER = "0x2222222222222222222222222222222222222222";

/** Timers by hand: time moves only when the test says so. */
function clock(start = 1_000_000) {
  let now = start;
  let next = 1;
  const timers = new Map();
  return {
    now: () => now,
    random: () => 1,
    setTimeout(run, ms) {
      const id = next++;
      timers.set(id, { at: now + ms, run });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    pending: () => timers.size,
    advance(ms) {
      const until = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].run();
      }
      now = until;
    },
  };
}

/** Hyperliquid's socket, played by the test. */
function venue() {
  const sockets = [];
  const open = (url) => {
    const socket = {
      url,
      readyState: 0,
      sent: [],
      closed: false,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      send(data) {
        if (this.readyState !== 1) throw new Error("not open");
        this.sent.push(JSON.parse(data));
      },
      close() {
        if (this.closed) return;
        this.closed = true;
        this.readyState = 3;
        this.onclose?.({});
      },
      accept() {
        this.readyState = 1;
        this.onopen?.({});
      },
      push(channel, data) {
        this.onmessage?.({ data: JSON.stringify({ channel, data }) });
      },
      drop() {
        this.readyState = 3;
        this.closed = true;
        this.onclose?.({});
      },
    };
    sockets.push(socket);
    return socket;
  };
  return { sockets, open, last: () => sockets.at(-1) };
}

function hub() {
  const c = clock();
  const v = venue();
  const events = [];
  const statuses = [];
  const h = new FeedHub({ open: v.open, clock: c, emit: (event) => events.push(event), status: (s) => statuses.push(s.state) });
  return { c, v, events, statuses, h };
}

const subscribes = (socket) => socket.sent.filter((m) => m.method === "subscribe").map((m) => m.subscription);

test("keys: one per stream; addresses in lower case", () => {
  assert.equal(feedKey({ type: "candle", coin: "BTC", interval: "1m" }), "candle:BTC:1m");
  assert.equal(feedKey({ type: "userFills", user: USER.toUpperCase().replace("0X", "0x") }), `userFills:${USER}`);
  assert.equal(feedKey({ type: "l2Book", coin: "ETH", nSigFigs: 4 }), "l2Book:ETH");
  assert.equal(feedKind("l2Book"), "state");
  assert.equal(feedKind("trades"), "delta");
  assert.equal(feedKind("userFills"), "delta");
});

test("wire: exactly what Hyperliquid takes; the malformed never leaves", () => {
  assert.deepEqual(wireSubscription({ type: "clearinghouseState", user: USER }), { type: "clearinghouseState", user: USER, dex: "" });
  assert.deepEqual(wireSubscription({ type: "clearinghouseState", user: USER, dex: "xyz" }), { type: "clearinghouseState", user: USER, dex: "xyz" }, "a HIP-3 dex by its name");
  assert.equal(feedKey({ type: "clearinghouseState", user: USER, dex: "xyz" }), `clearinghouseState:${USER}:xyz`);
  assert.equal(feedKey({ type: "clearinghouseState", user: USER, dex: "" }), `clearinghouseState:${USER}`, "Hyperliquid's own keeps its key");
  assert.throws(() => wireSubscription({ type: "clearinghouseState", user: USER, dex: "x:y" }), (error) => error.code === "INVALID");
  assert.deepEqual(wireSubscription({ type: "l2Book", coin: "BTC" }), { type: "l2Book", coin: "BTC" });
  assert.deepEqual(wireSubscription({ type: "l2Book", coin: "BTC", nSigFigs: 5, mantissa: 2 }), { type: "l2Book", coin: "BTC", nSigFigs: 5, mantissa: 2 });
  for (const bad of [
    { type: "candle", coin: "BTC", interval: "1s" },
    { type: "trades", coin: "" },
    { type: "trades", coin: "BTC\"}" },
    { type: "userFills", user: "0x123" },
    { type: "l2Book", coin: "BTC", nSigFigs: 4, mantissa: 2 },
    { type: "l2Book", coin: "BTC", nSigFigs: 7 },
  ]) {
    assert.throws(() => wireSubscription(bad), (error) => error instanceof FeedError && error.code === "INVALID", JSON.stringify(bad));
  }
});

test("route: every channel by what its message says (shapes of the live socket, 10.10)", () => {
  assert.equal(routeMessage("allMids", { mids: { BTC: "83000.5" } }), "allMids");
  assert.equal(routeMessage("l2Book", { coin: "BTC", time: 1, levels: [[], []] }), "l2Book:BTC");
  assert.equal(routeMessage("trades", [{ coin: "BTC", side: "A", px: "83000.0" }]), "trades:BTC");
  assert.equal(routeMessage("candle", { t: 1, T: 2, s: "BTC", i: "1m", o: "1", c: "1", h: "1", l: "1", v: "1", n: 1 }), "candle:BTC:1m");
  assert.equal(routeMessage("candle", [{ s: "ETH", i: "5m" }]), "candle:ETH:5m");
  assert.equal(routeMessage("activeAssetCtx", { coin: "BTC", ctx: { midPx: "83000.5" } }), "activeAssetCtx:BTC");
  assert.equal(routeMessage("userFills", { isSnapshot: true, user: USER, fills: [] }), `userFills:${USER}`);
  assert.equal(routeMessage("clearinghouseState", { dex: "", user: USER, clearinghouseState: {} }), `clearinghouseState:${USER}`);
  assert.equal(routeMessage("clearinghouseState", { dex: "xyz", user: USER, clearinghouseState: {} }), `clearinghouseState:${USER}:xyz`, "another dex is another stream");
  assert.equal(routeMessage("clearinghouseState", { dex: "XYZ!", user: USER, clearinghouseState: {} }), null, "a dex name the venue never writes is no stream");
  assert.equal(routeMessage("spotState", { user: USER, spotState: { balances: [] } }), `spotState:${USER}`);
  /* No address in these: the one stream of the kind. */
  assert.equal(routeMessage("orderUpdates", [{ order: {}, status: "open" }], { orderUpdates: `orderUpdates:${USER}` }), `orderUpdates:${USER}`);
  assert.equal(routeMessage("user", { fills: [] }, { userEvents: `userEvents:${USER}` }), `userEvents:${USER}`);
  assert.equal(routeMessage("orderUpdates", [{}]), null);
  for (const channel of ["subscriptionResponse", "pong", "error", "post", "notification"]) assert.equal(routeMessage(channel, {}), null);
  assert.equal(routeMessage("trades", []), null);
  assert.equal(routeMessage("l2Book", "nonsense"), null);
});

test("one socket, one subscription per stream, however many readers", () => {
  const { v, h, c } = hub();
  const key = h.add({ type: "candle", coin: "BTC", interval: "1m" });
  assert.equal(h.add({ type: "candle", coin: "BTC", interval: "1m" }), key);
  h.add({ type: "activeAssetCtx", coin: "BTC" });
  assert.equal(v.sockets.length, 1);
  v.last().accept();
  assert.deepEqual(subscribes(v.last()), [
    { type: "candle", coin: "BTC", interval: "1m" },
    { type: "activeAssetCtx", coin: "BTC" },
  ]);
  /* A stream added later goes out at once, on the same socket. */
  h.add({ type: "trades", coin: "BTC" });
  assert.equal(v.sockets.length, 1);
  assert.deepEqual(subscribes(v.last()).at(-1), { type: "trades", coin: "BTC" });
  /* The first of two readers leaving changes nothing; the second unsubscribes. */
  h.remove(key);
  assert.equal(v.last().sent.filter((m) => m.method === "unsubscribe").length, 0);
  h.remove(key);
  assert.deepEqual(v.last().sent.at(-1), { method: "unsubscribe", subscription: { type: "candle", coin: "BTC", interval: "1m" } });
  c.advance(1);
});

test("a book at another grouping, or a second address on an unnamed stream, is refused — never silently mixed", () => {
  const { h } = hub();
  h.add({ type: "l2Book", coin: "BTC" });
  assert.throws(() => h.add({ type: "l2Book", coin: "BTC", nSigFigs: 4 }), (error) => error.code === "CONFLICT");
  h.add({ type: "orderUpdates", user: USER });
  assert.throws(() => h.add({ type: "orderUpdates", user: OTHER }), (error) => error.code === "ONE_USER");
  /* Named streams of two addresses are fine. */
  h.add({ type: "userFills", user: USER });
  h.add({ type: "userFills", user: OTHER });
});

test("messages reach their stream with their time; the age is counted in ms; state streams keep the latest", () => {
  const { v, h, c, events } = hub();
  h.add({ type: "activeAssetCtx", coin: "BTC" });
  h.add({ type: "userFills", user: USER });
  h.add({ type: "trades", coin: "BTC" });
  v.last().accept();
  assert.equal(h.ageOf("activeAssetCtx:BTC"), null);
  v.last().push("subscriptionResponse", { method: "subscribe" });
  v.last().push("activeAssetCtx", { coin: "BTC", ctx: { midPx: "83000.5", markPx: "83000.0" } });
  v.last().push("userFills", { isSnapshot: true, user: USER, fills: [{ coin: "BTC" }] });
  v.last().push("userFills", { user: USER, fills: [{ coin: "ETH" }] });
  v.last().push("trades", [{ coin: "BTC" }]);
  v.last().push("trades", [{ coin: "ETH" }]);
  v.last().onmessage({ data: "not json" });
  assert.deepEqual(
    events.map((e) => [e.kind, e.key, e.snapshot]),
    [
      ["data", "activeAssetCtx:BTC", true],
      ["data", `userFills:${USER}`, true],
      ["data", `userFills:${USER}`, false],
      ["data", "trades:BTC", false],
    ],
  );
  c.advance(1_234);
  assert.equal(h.ageOf("activeAssetCtx:BTC"), 1_234);
  assert.equal(midOfContext(h.latest("activeAssetCtx:BTC").data), 83000.5);
  assert.equal(h.latest("trades:BTC"), null, "a delta stream has no «latest»");
});

test("a dropped socket comes back with a growing, jittered wait; every stream is subscribed again and says «reset» first", () => {
  const { v, h, c, events, statuses } = hub();
  h.add({ type: "candle", coin: "BTC", interval: "1m" });
  h.add({ type: "activeAssetCtx", coin: "BTC" });
  v.last().accept();
  v.last().push("candle", { s: "BTC", i: "1m", t: 1 });
  v.last().drop();
  assert.equal(h.status().state, "retrying");
  assert.equal(h.status().nextRetryAt - c.now(), retryDelay(0, () => 1));
  c.advance(retryDelay(0, () => 1) - 1);
  assert.equal(v.sockets.length, 1, "not before the wait");
  c.advance(1);
  assert.equal(v.sockets.length, 2);
  /* It fails to open: the next wait is longer. */
  v.last().drop();
  assert.equal(h.status().nextRetryAt - c.now(), retryDelay(1, () => 1));
  c.advance(retryDelay(1, () => 1));
  v.last().accept();
  assert.deepEqual(subscribes(v.last()).map((s) => s.type), ["candle", "activeAssetCtx"]);
  assert.deepEqual(
    events.filter((e) => e.kind === "reset").map((e) => e.key),
    ["candle:BTC:1m", "activeAssetCtx:BTC"],
  );
  assert.deepEqual(statuses.slice(0, 3), ["connecting", "open", "retrying"]);
  assert.equal(h.status().state, "open");
});

test("the waits: doubling to 30 s, each between half and all of it", () => {
  assert.equal(retryDelay(0, () => 1), 1_000);
  assert.equal(retryDelay(0, () => 0), 500);
  assert.equal(retryDelay(3, () => 1), 8_000);
  assert.equal(retryDelay(20, () => 1), RETRY_MAX_MS);
  assert.equal(retryDelay(20, () => 0), RETRY_MAX_MS / 2);
});

test("a socket that held for a while starts the waits over; one that flaps keeps them growing", () => {
  const { v, h, c } = hub();
  h.add({ type: "allMids" });
  v.last().accept();
  v.last().drop();
  c.advance(retryDelay(0, () => 1));
  v.last().accept();
  v.last().drop();
  assert.equal(h.status().retries, 2, "flapping");
  c.advance(retryDelay(1, () => 1));
  v.last().accept();
  /* Messages keep it alive while it holds. */
  for (let at = 0; at < STABLE_MS; at += WATCH_MS) {
    v.last().push("allMids", { mids: {} });
    c.advance(WATCH_MS);
  }
  v.last().drop();
  assert.equal(h.status().retries, 1);
  assert.equal(h.status().nextRetryAt - c.now(), retryDelay(0, () => 1));
});

test("a ping when nothing went out for 30 s; a socket silent for 50 s is closed and replaced", () => {
  const { v, h, c } = hub();
  h.add({ type: "orderUpdates", user: USER });
  v.last().accept();
  const first = v.last();
  for (let t = 0; t < PING_EVERY_MS; t += WATCH_MS) {
    first.push("pong", {});
    c.advance(WATCH_MS);
  }
  assert.ok(first.sent.some((m) => m.method === "ping"), "pinged");
  /* Now nothing comes back at all. */
  c.advance(SILENT_DEAD_MS + WATCH_MS);
  assert.equal(first.closed, true);
  assert.notEqual(v.last(), first);
  v.last().accept();
  assert.deepEqual(subscribes(v.last()), [{ type: "orderUpdates", user: USER }]);
});

test("rest: the socket closes and nothing retries; back, it opens at once and every stream resets", () => {
  const { v, h, c, events } = hub();
  h.add({ type: "clearinghouseState", user: USER });
  v.last().accept();
  h.setActive(false);
  assert.equal(v.last().closed, true);
  assert.equal(h.status().state, "paused");
  c.advance(10 * RETRY_MAX_MS);
  assert.equal(v.sockets.length, 1);
  h.setActive(true);
  assert.equal(v.sockets.length, 2);
  v.last().accept();
  assert.deepEqual(events.filter((e) => e.kind === "reset").map((e) => e.key), [`clearinghouseState:${USER}`]);
});

test("a market switched keeps the socket: it closes only when nothing is wanted for a while", () => {
  const { v, h, c } = hub();
  const a = h.add({ type: "candle", coin: "BTC", interval: "1m" });
  v.last().accept();
  h.remove(a);
  c.advance(LINGER_MS - 1);
  h.add({ type: "candle", coin: "ETH", interval: "1m" });
  c.advance(LINGER_MS * 2);
  assert.equal(v.sockets.length, 1);
  assert.equal(v.last().closed, false);
  h.remove("candle:ETH:1m");
  c.advance(LINGER_MS);
  assert.equal(v.last().closed, true);
  assert.equal(h.status().state, "idle");
});

test("try now: a device back online does not wait out the backoff", () => {
  const { v, h } = hub();
  h.add({ type: "allMids" });
  v.last().drop();
  assert.equal(h.status().state, "retrying");
  h.retryNow();
  assert.equal(v.sockets.length, 2);
});

test("a socket that cannot even be made is a failure like any other", () => {
  const c = clock();
  let tries = 0;
  const h = new FeedHub({
    open: () => {
      tries += 1;
      throw new Error("SecurityError");
    },
    clock: c,
    emit: () => {},
  });
  h.add({ type: "allMids" });
  assert.equal(h.status().state, "retrying");
  c.advance(retryDelay(0, () => 1));
  assert.equal(tries, 2);
});

test("coalesce: a state stream's newest message wins, deltas keep every message, a reset keeps its place", () => {
  const ev = (key, data) => ({ kind: "data", key, data, at: 1, snapshot: false });
  const out = coalesceEvents([
    ev("l2Book:BTC", 1),
    ev("trades:BTC", "a"),
    ev("l2Book:BTC", 2),
    ev("trades:BTC", "b"),
    { kind: "reset", key: "l2Book:BTC" },
    ev("l2Book:BTC", 3),
    ev("activeAssetCtx:BTC", 1),
    ev("activeAssetCtx:BTC", 2),
  ]);
  assert.deepEqual(
    out.map((e) => (e.kind === "reset" ? `reset:${e.key}` : `${e.key}=${e.data}`)),
    ["trades:BTC=a", "l2Book:BTC=2", "trades:BTC=b", "reset:l2Book:BTC", "l2Book:BTC=3", "activeAssetCtx:BTC=2"],
  );
});

test("the action budget: what is left, never below zero; a malformed answer is unknown, not zero", () => {
  assert.deepEqual(parseActionBudget({ cumVlm: "1370512935.21", nRequestsUsed: 535920613, nRequestsCap: 1370522935, nRequestsSurplus: 0 }), {
    used: 535920613,
    cap: 1370522935,
    left: 834602322,
    tradedUsd: 1370512935.21,
  });
  assert.equal(parseActionBudget({ cumVlm: "0.0", nRequestsUsed: 0, nRequestsCap: 10000, nRequestsSurplus: 0 }).left, 10_000);
  assert.equal(parseActionBudget({ cumVlm: "5", nRequestsUsed: 12000, nRequestsCap: 10005 }).left, 0);
  assert.equal(parseActionBudget({ cumVlm: "5", nRequestsUsed: 12000 }), null);
  assert.equal(parseActionBudget(null), null);
  assert.equal(midOfContext({ coin: "X", ctx: { markPx: "2.5" } }), 2.5);
  assert.equal(midOfContext({ coin: "X", ctx: {} }), null);
});

test("the boundary: events leave in coalesced batches with the status; a refused stream is said; a forbidden socket is fatal once", async () => {
  const { feedEndpoint, FEED_FLUSH_MS } = await import("./feed.ts");
  const c = clock();
  const v = venue();
  const posted = [];
  const endpoint = feedEndpoint({ open: v.open, clock: c, post: (m) => posted.push(m) });
  endpoint.receive({ op: "add", sub: { type: "activeAssetCtx", coin: "BTC" } });
  endpoint.receive({ op: "add", sub: { type: "candle", coin: "BTC", interval: "1s" } });
  v.last().accept();
  v.last().push("activeAssetCtx", { coin: "BTC", ctx: { midPx: "1" } });
  v.last().push("activeAssetCtx", { coin: "BTC", ctx: { midPx: "2" } });
  assert.deepEqual(posted, [{ kind: "refused", key: "candle:BTC:1s", code: "INVALID" }]);
  c.advance(FEED_FLUSH_MS);
  const batch = posted.at(-1);
  assert.equal(batch.kind, "batch");
  assert.deepEqual(batch.events.map((e) => e.data.ctx.midPx), ["2"]);
  assert.equal(batch.status.state, "open");

  const blocked = [];
  const forbidden = feedEndpoint({
    open: () => {
      throw Object.assign(new Error("blocked by the policy"), { name: "SecurityError" });
    },
    clock: clock(),
    post: (m) => blocked.push(m),
  });
  forbidden.receive({ op: "add", sub: { type: "allMids" } });
  forbidden.receive({ op: "add", sub: { type: "trades", coin: "BTC" } });
  assert.deepEqual(blocked, [{ kind: "fatal", reason: "socket" }]);
});

test("a worker whose socket never once opens gives up after its tries; one that opened once never does", async () => {
  const { feedEndpoint } = await import("./feed.ts");
  const c = clock();
  const v = venue();
  const posted = [];
  const endpoint = feedEndpoint({ open: v.open, clock: c, post: (m) => posted.push(m), giveUpAfter: 3 });
  endpoint.receive({ op: "add", sub: { type: "allMids" } });
  for (let i = 0; i < 3; i++) {
    v.last().drop();
    if (i < 2) c.advance(endpoint.hub.status().nextRetryAt - c.now());
  }
  assert.deepEqual(posted.filter((m) => m.kind === "fatal"), [{ kind: "fatal", reason: "socket" }]);
  const count = v.sockets.length;
  c.advance(10 * RETRY_MAX_MS);
  assert.equal(v.sockets.length, count, "nothing retries after the fatal word");

  const c2 = clock();
  const v2 = venue();
  const posted2 = [];
  const kept = feedEndpoint({ open: v2.open, clock: c2, post: (m) => posted2.push(m), giveUpAfter: 3 });
  kept.receive({ op: "add", sub: { type: "allMids" } });
  v2.last().accept();
  for (let i = 0; i < 5; i++) {
    v2.last().drop();
    c2.advance(RETRY_MAX_MS);
  }
  assert.equal(posted2.some((m) => m.kind === "fatal"), false, "a network down is not a forbidden socket");

  /* Never opened, but each try took seconds to fail: the network, not a policy — waited out, never given up on. */
  const c3 = clock();
  const v3 = venue();
  const posted3 = [];
  const slow = feedEndpoint({ open: v3.open, clock: c3, post: (m) => posted3.push(m), giveUpAfter: 3 });
  slow.receive({ op: "add", sub: { type: "allMids" } });
  for (let i = 0; i < 5; i++) {
    c3.advance(5_000);
    v3.last().drop();
    c3.advance(RETRY_MAX_MS);
  }
  assert.equal(posted3.some((m) => m.kind === "fatal"), false);
});
