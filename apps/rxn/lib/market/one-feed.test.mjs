import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";

import { accountsIn, accountStreamUp, accountWant, followAccount, onAccountStream, onAccountWant, resetAccountStream, setAccountStream, streamedAccounts, streamedTwaps, twapsIn } from "./account-stream.ts";
import { PING, subscribeCtx, unsubscribeCtx } from "./hyperliquid.ts";
import { AGAIN_MS, DAYS_EVERY_MS, DAYS_SILENT_MS, FAST_SILENT_MS, FIRST_WAIT_MS, LOOK_EVERY_MS, METAS_AGAIN_MS, METAS_EVERY_MS, NEVER_OPEN_MS, runOneFeed, runWithSpare, spareState, WORKED_MS } from "./one-feed.ts";
import { SUBSCRIBE_DAYS, SUBSCRIBE_FAST, subscribeAccounts, subscribeTwaps, UNSUBSCRIBE_DAYS, unsubscribeAccounts, unsubscribeTwaps } from "./streams.ts";

/**
 * The one-feed path of the market's socket on a socket and a clock of the test's own: what it asks, what it
 * does with each answer, and when it hands the page back to the old path. The answers are Hyperliquid's own, recorded on
 * 13.11.2026 (`fixtures/streams-2026-11-13.json`).
 */

const RECORDED = JSON.parse(readFileSync(new URL("./fixtures/streams-2026-11-13.json", import.meta.url), "utf8"));
const USER = "0x00000000000000000000000000000000000000a1";
const OTHER = "0x00000000000000000000000000000000000000b2";
const pack = (value) => deflateRawSync(Buffer.from(JSON.stringify(value))).toString("base64");
const DAYS = RECORDED.allDexsAssetCtxs[0];
const fastOf = (value) => ({ channel: "fastAssetCtxs", data: pack(value) });
const FAST = fastOf({ BTC: { markPx: "68000", midPx: "68000.5" }, "xyz:NVDA": { markPx: "150", midPx: null }, "@142": { markPx: "1.5", midPx: "1.6" }, "#5": { markPx: "0.4" } });

/** A page of the test's own: sockets it opens by hand, a clock it moves, and everything the path did to the market. */
function page(over = {}) {
  let at = 1_000_000;
  let nextTimer = 1;
  const timers = new Map();
  const sockets = [];
  const did = { known: [], snapshots: [], days: [], fast: [], spot: [], status: [], gaveUp: [], metas: [], accounts: [], twaps: [], up: [] };
  let followed = over.followed ?? ["BTC"];
  let hidden = false;
  const followedListeners = new Set();
  const visibleListeners = new Set();
  const metas = over.metas ?? (async () => RECORDED.allPerpMetas);
  const stop = runOneFeed({
    ...(over.first ? { first: over.first } : {}),
    open: () => {
      const socket = { readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null, send: (text) => socket.sent.push(text), close: () => socket.drop() };
      socket.up = () => {
        socket.readyState = 1;
        socket.onopen?.();
      };
      socket.say = (message) => socket.onmessage?.({ data: typeof message === "string" ? message : JSON.stringify(message) });
      socket.drop = () => {
        if (socket.readyState === 3) return;
        socket.readyState = 3;
        socket.onclose?.();
      };
      sockets.push(socket);
      return socket;
    },
    metas: async (fresh) => {
      did.metas.push(fresh);
      return metas(fresh, did.metas.length);
    },
    market: {
      followed: () => followed,
      onFollowed: (listener) => (followedListeners.add(listener), () => followedListeners.delete(listener)),
      known: (assets) => did.known.push(assets.map((a) => a.coin)),
      snapshot: (dex, snapshot) => did.snapshots.push([dex, snapshot && snapshot.assets.map((a) => a.coin)]),
      day: (coin, ctx) => did.days.push([coin, ctx.markPx]),
      fast: (moves) => did.fast.push(moves),
      spot: (mids) => did.spot.push(mids),
      status: (status) => did.status.push(status),
    },
    account: { want: accountWant, onWant: onAccountWant, accounts: (user, states, when) => (did.accounts.push([user, states.map((s) => s.dex), when]), accountsIn(user, states, when)), twaps: (user, dex, states, when) => (did.twaps.push([user, dex, states.length]), twapsIn(user, dex, states, when)), up: (on) => (did.up.push(on), setAccountStream(on)) },
    hidden: () => hidden,
    onVisible: (listener) => (visibleListeners.add(listener), () => visibleListeners.delete(listener)),
    giveUp: (why) => did.gaveUp.push(why),
    now: () => at,
    timers: {
      set: (run, ms) => (timers.set(nextTimer, { run, due: at + ms, every: null }), nextTimer++),
      clear: (handle) => timers.delete(handle),
      every: (run, ms) => (timers.set(nextTimer, { run, due: at + ms, every: ms }), nextTimer++),
      stop: (handle) => timers.delete(handle),
    },
  });
  /** Moves the clock, running every timer that falls due on the way, in order. */
  const pass = async (ms) => {
    const end = at + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
      if (!due) break;
      const [handle, timer] = due;
      at = timer.due;
      if (timer.every === null) timers.delete(handle);
      else timer.due += timer.every;
      timer.run();
      await settle();
    }
    at = end;
  };
  return {
    did,
    sockets,
    stop,
    pass,
    timers,
    last: () => sockets.at(-1),
    follow: (coins) => {
      followed = coins;
      for (const listener of followedListeners) listener();
    },
    hide: (on) => {
      hidden = on;
      if (!on) for (const listener of visibleListeners) listener();
    },
  };
}

/** Answers the days the socket was asked for and has not been sent yet. */
const answerDays = (p) => {
  const socket = p.last();
  const count = (text) => socket.sent.filter((sent) => sent === text).length;
  if (socket.readyState === 1 && count(SUBSCRIBE_DAYS) > count(UNSUBSCRIBE_DAYS)) socket.say(DAYS);
};

/** A working venue for `ms`: a fast message every five seconds, and the days whenever they are asked for. */
const alive = async (p, ms) => {
  for (let t = 0; t < ms; t += 5_000) {
    if (p.last().readyState === 1) p.last().say(FAST);
    await p.pass(Math.min(5_000, ms - t));
    answerDays(p);
  }
};

/** Lets what is already resolved run: the lists' read is a promise. */
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

test("a socket that opens is asked three things — the fast stream, every dex's days, the chosen market's day — and nothing a dex", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  assert.deepEqual(p.did.metas, [false], "the dexes' lists: one read, an answer kept a moment will do");
  p.last().up();
  assert.deepEqual(p.last().sent, [subscribeCtx("BTC"), SUBSCRIBE_FAST, SUBSCRIBE_DAYS], "the chosen market's own day first: its price is on screen ahead of every market's");
  assert.equal(p.last().sent.some((text) => text.includes("allMids")), false, "no allMids, for no dex");
  /* The lists alone make every live market known — its lot, its leverage — before any day has come: delisted ones are not. */
  assert.deepEqual(p.did.known, [["BTC", "ETH", "ATOM", "DYDX", "SOL", "AVAX", "BNB", "xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:HOOD", "xyz:INTC"]]);
  assert.deepEqual(p.did.snapshots, [], "and nothing is in a list of markets until its day is");
  /* The chosen market's own day comes at once: the page has its price without the days of every dex. */
  p.last().say({ channel: "activeAssetCtx", data: { coin: "BTC", ctx: DAYS.data.ctxs[0][1][0] } });
  assert.deepEqual(p.did.days, [["BTC", Number(DAYS.data.ctxs[0][1][0].markPx)]]);
  p.stop();
});

test("the chosen market first: the lists of every dex wait for its own read — a moment, no longer", async () => {
  resetAccountStream();
  let done;
  const p = page({ first: () => new Promise((resolve) => (done = resolve)) });
  await settle();
  assert.deepEqual(p.did.metas, [], "the chosen market's own read has the link to itself");
  assert.equal(p.sockets.length, 1, "the socket opens meanwhile: a handshake is not a list");
  p.last().up();
  assert.deepEqual(p.last().sent, [subscribeCtx("BTC")], "and follows the chosen market's own day alone");
  done(true);
  await settle();
  assert.deepEqual(p.did.metas, [false], "read, and the lists follow at once");
  assert.deepEqual(p.last().sent, [subscribeCtx("BTC"), SUBSCRIBE_FAST, SUBSCRIBE_DAYS], "with the streams of every dex");
  /* A socket opened anew after that asks for everything at once. */
  p.last().drop();
  await p.pass(1_000);
  p.last().up();
  assert.deepEqual(p.last().sent, [subscribeCtx("BTC"), SUBSCRIBE_FAST, SUBSCRIBE_DAYS]);
  p.stop();

  /* A read that is slow, or fails, holds the lists a moment and no longer. */
  const slow = page({ first: () => new Promise(() => {}) });
  slow.last().up();
  await slow.pass(FIRST_WAIT_MS - 1);
  assert.deepEqual(slow.did.metas, []);
  assert.deepEqual(slow.last().sent, [subscribeCtx("BTC")]);
  await slow.pass(1);
  assert.deepEqual(slow.did.metas, [false]);
  assert.deepEqual(slow.last().sent, [subscribeCtx("BTC"), SUBSCRIBE_FAST, SUBSCRIBE_DAYS]);
  /* The fast stream's silence is counted from its asking, not from the socket's opening. */
  await slow.pass(FAST_SILENT_MS - FIRST_WAIT_MS);
  assert.equal(slow.last().readyState, 1);
  slow.stop();
  const failed = page({ first: () => Promise.reject(new Error("429")) });
  await settle();
  assert.deepEqual(failed.did.metas, [false]);
  await failed.pass(FIRST_WAIT_MS);
  assert.deepEqual(failed.did.metas, [false], "once");
  failed.stop();
});

test("a socket that never opens at all is one this network has not: the old path, which at least reads its lists — a socket that worked and dropped is no such thing", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  await p.pass(NEVER_OPEN_MS);
  assert.deepEqual(p.did.gaveUp, []);
  await p.pass(LOOK_EVERY_MS);
  assert.deepEqual(p.did.gaveUp, ["silent"]);
  assert.equal(p.timers.size, 0);

  /* One that opened and then dropped — for as long as it takes — comes back by itself, as on the old path. */
  const dropped = page();
  await settle();
  dropped.last().up();
  dropped.last().say(FAST);
  dropped.last().say(DAYS);
  dropped.last().drop();
  for (let i = 0; i < 12; i += 1) {
    await dropped.pass(31_000);
    dropped.last().drop();
  }
  assert.deepEqual(dropped.did.gaveUp, []);
  assert.ok(dropped.sockets.length > 5);
  dropped.stop();
});

test("the days come at once, are read by the lists, and the subscription is let go: every dex's markets from one message", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  p.last().say(DAYS);
  assert.deepEqual(p.did.snapshots, [
    ["", ["BTC", "ETH", "ATOM", "DYDX", "SOL", "AVAX", "BNB"]],
    // Every market of these dexes is delisted: each answers a list of none, so a page drops what it showed of them.
    ["abcd", []],
    ["flx", []],
    ["xyz", ["xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:HOOD", "xyz:INTC"]],
  ]);
  assert.equal(p.last().sent.at(-1), UNSUBSCRIBE_DAYS, "held, the stream would send its 125 kB again every 15–30 s");
  /* One more message before the venue lets go is read too, and nothing more is sent for it. */
  const sent = p.last().sent.length;
  p.last().say(RECORDED.allDexsAssetCtxs[1]);
  assert.equal(p.did.snapshots.length, 8);
  assert.equal(p.last().sent.length, sent);
  p.stop();
});

test("days that come before the lists wait for them; nothing is shown under a guess", async () => {
  resetAccountStream();
  let answer;
  const p = page({ metas: () => new Promise((resolve) => (answer = resolve)) });
  p.last().up();
  p.last().say(DAYS);
  assert.deepEqual(p.did.snapshots, []);
  answer(RECORDED.allPerpMetas);
  await settle();
  assert.equal(p.did.snapshots.length, 4);
  p.stop();
});

test("the fast stream: every dex's perps to the market, the spot pairs' middles apart, outcome markets nowhere", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  p.last().say(FAST);
  assert.deepEqual(p.did.fast, [{ BTC: { mark: 68000, mid: 68000.5 }, "xyz:NVDA": { mark: 150, mid: null } }]);
  assert.deepEqual(p.did.spot, [{ "@142": 1.6 }]);
  assert.deepEqual(p.did.status, ["live"]);
  p.last().say(fastOf({ ETH: { markPx: "1900" } }));
  assert.equal(p.did.spot.length, 1, "no spot pair moved: the spot store is not touched");
  /* The chosen market's own day still comes as before. */
  p.last().say({ channel: "activeAssetCtx", data: { coin: "BTC", ctx: DAYS.data.ctxs[0][1][0] } });
  assert.deepEqual(p.did.days, [["BTC", Number(DAYS.data.ctxs[0][1][0].markPx)]]);
  p.stop();
});

test("every market's day is asked again once a minute — not while the page is out of sight, and at once when it is seen again", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  p.last().say(DAYS);
  p.last().say(FAST);
  const asks = () => p.last().sent.filter((text) => text === SUBSCRIBE_DAYS).length;
  await alive(p, DAYS_EVERY_MS - LOOK_EVERY_MS);
  assert.equal(asks(), 1, "not before the minute is out");
  await alive(p, LOOK_EVERY_MS);
  assert.equal(asks(), 2);
  assert.equal(p.last().sent.filter((text) => text === UNSUBSCRIBE_DAYS).length, 2, "and let go again once they came");
  p.hide(true);
  await alive(p, 3 * DAYS_EVERY_MS);
  assert.equal(asks(), 2, "a hidden page asks for no days");
  p.hide(false);
  assert.equal(asks(), 3, "seen again: asked at once");
  p.stop();
});

test("lists that do not match a message are read again, the venue's own word — once a minute at most", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  const grown = { channel: DAYS.channel, data: { ctxs: DAYS.data.ctxs.map(([dex, ctxs]) => (dex === "xyz" ? [dex, [...ctxs, ctxs[0]]] : [dex, ctxs])) } };
  p.last().say(grown);
  await settle();
  assert.deepEqual(p.did.metas, [false, true], "a market the lists do not have: read again, fresh");
  p.last().say(grown);
  await settle();
  assert.equal(p.did.metas.length, 2, "not again within the minute");
  await p.pass(METAS_AGAIN_MS);
  p.last().say(grown);
  await settle();
  assert.equal(p.did.metas.length, 3);
  p.stop();
});

test("the lists are read again every ten minutes while the page is in sight", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  p.last().say(DAYS);
  await alive(p, METAS_EVERY_MS - LOOK_EVERY_MS);
  assert.deepEqual(p.did.metas, [false]);
  await alive(p, LOOK_EVERY_MS);
  assert.deepEqual(p.did.metas, [false, false], "an answer kept a moment will do: the lists change with a listing, not by the second");
  assert.equal(p.sockets.length, 1);
  p.stop();
});

test("the markets followed live change with the chosen one and the ones held, as on the old path", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  p.follow(["xyz:NVDA", "ETH"]);
  assert.deepEqual(p.last().sent.slice(3), [unsubscribeCtx("BTC"), subscribeCtx("xyz:NVDA"), subscribeCtx("ETH")]);
  p.stop();
});

test("the account the page follows: one stream for every dex, its TWAPs on the dexes that have one, and only its own messages", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  assert.deepEqual(p.did.up, [false], "nobody's account yet");
  followAccount(USER, ["xyz", ""]);
  assert.deepEqual(p.last().sent.slice(3), [subscribeAccounts(USER), subscribeTwaps(USER, ""), subscribeTwaps(USER, "xyz")]);
  assert.equal(accountStreamUp(), true);
  p.last().say(RECORDED.allDexsClearinghouseState);
  assert.deepEqual(p.did.accounts.map(([user, dexes]) => [user, dexes]), [[USER, ["", "flx", "xyz"]]]);
  assert.deepEqual([...streamedAccounts().states.keys()], ["", "flx", "xyz"]);
  p.last().say(RECORDED.twapStates);
  assert.deepEqual(p.did.twaps, [[USER, "", 0]]);
  assert.deepEqual(streamedTwaps("").states, []);
  /* Another account's word — a stream let go a moment ago — is nobody's. */
  p.last().say({ channel: "allDexsClearinghouseState", data: { user: OTHER, clearinghouseStates: [["", {}]] } });
  assert.equal(p.did.accounts.length, 1);
  /* A TWAP ended on xyz: only that stream is let go. */
  followAccount(USER, [""]);
  assert.equal(p.last().sent.at(-1), unsubscribeTwaps(USER, "xyz"));
  /* Another wallet: the first one's streams are let go, and its word with them. */
  followAccount(OTHER);
  assert.deepEqual(p.last().sent.slice(-3), [unsubscribeAccounts(USER), unsubscribeTwaps(USER, ""), subscribeAccounts(OTHER)]);
  assert.equal(streamedAccounts(), null);
  /* The socket drops: the account's word goes with it; back, it is asked again. */
  const ups = [];
  const off = onAccountStream((on) => ups.push(on));
  p.last().drop();
  assert.equal(accountStreamUp(), false);
  await p.pass(1_000);
  p.last().up();
  assert.ok(p.last().sent.includes(subscribeAccounts(OTHER)));
  assert.deepEqual(ups, [false, true]);
  off();
  followAccount(null);
  assert.equal(p.last().sent.at(-1), unsubscribeAccounts(OTHER));
  assert.equal(accountStreamUp(), false);
  p.stop();
});

test("a socket that drops comes back by itself, a little later each time, and asks for everything again", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  p.last().say(FAST);
  p.last().drop();
  assert.deepEqual(p.did.status, ["live", "offline"]);
  await p.pass(999);
  assert.equal(p.sockets.length, 1);
  await p.pass(1);
  assert.equal(p.sockets.length, 2);
  p.last().drop();
  await p.pass(1_999);
  assert.equal(p.sockets.length, 2, "the second wait is twice the first");
  await p.pass(1);
  p.last().up();
  assert.deepEqual(p.last().sent, [subscribeCtx("BTC"), SUBSCRIBE_FAST, SUBSCRIBE_DAYS]);
  assert.deepEqual(p.did.gaveUp, [], "a drop is not the path failing");
  /* A ping keeps an idle socket: Hyperliquid closes one it has sent nothing to for a minute. */
  p.last().say(DAYS);
  await alive(p, 50_000);
  assert.ok(p.last().sent.includes(PING));
  assert.equal(p.sockets.length, 3);
  p.stop();
});

test("the old path is the spare: a market stream the venue refuses ends the path at once — «already subscribed» and the account's streams do not", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  followAccount(USER);
  p.last().say({ channel: "error", data: 'Already subscribed: {"type":"fastAssetCtxs"}' });
  p.last().say({ channel: "error", data: `Error parsing JSON into valid websocket request: {"method":"subscribe","subscription":{"type":"allDexsClearinghouseState","user":"${USER}"}}` });
  assert.deepEqual(p.did.gaveUp, []);
  assert.equal(accountStreamUp(), false, "the account's stream is off; the market's go on");
  p.last().say({ channel: "error", data: 'Error parsing JSON into valid websocket request: {"method":"subscribe","subscription":{"type":"fastAssetCtxs"}}' });
  assert.deepEqual(p.did.gaveUp, ["refused"]);
  assert.equal(p.last().readyState, 3, "its socket is closed");
  /* Nothing of the path runs after it gave up: no socket again, no word to the market. */
  const fast = p.did.fast.length;
  p.last().say(FAST);
  await p.pass(120_000);
  assert.equal(p.sockets.length, 1);
  assert.equal(p.did.fast.length, fast);
  assert.equal(p.timers.size, 0, "and no timer is left behind");
});

test("a fast stream that stays silent: the socket is opened anew once; silent again, the path gives up", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  p.last().say(DAYS);
  await p.pass(FAST_SILENT_MS + LOOK_EVERY_MS);
  assert.equal(p.last().readyState, 3, "fifteen seconds open and not a word of the fast stream");
  assert.deepEqual(p.did.gaveUp, []);
  await p.pass(1_000);
  p.last().up();
  p.last().say(DAYS);
  await p.pass(FAST_SILENT_MS + LOOK_EVERY_MS);
  assert.deepEqual(p.did.gaveUp, ["silent"]);
});

test("a socket that spoke and then fell silent is only opened anew — and one that works clears an earlier failure", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  /* One failure: the first socket never says a word of the fast stream. */
  await p.pass(FAST_SILENT_MS + LOOK_EVERY_MS);
  await p.pass(1_000);
  p.last().up();
  p.last().say(FAST);
  p.last().say(DAYS);
  /* It worked, then fell silent — a tab frozen, a venue's hiccup: opened anew, as many times as it takes. */
  for (let i = 0; i < 3; i += 1) {
    const socket = p.last();
    await p.pass(FAST_SILENT_MS + LOOK_EVERY_MS);
    assert.equal(socket.readyState, 3);
    await p.pass(40_000);
    assert.notEqual(p.last(), socket);
    p.last().up();
    p.last().say(FAST);
    p.last().say(DAYS);
  }
  assert.deepEqual(p.did.gaveUp, []);
  p.stop();
});

test("days asked for and never sent, or a fast message that cannot be read: the same — anew once, then the old path", async () => {
  resetAccountStream();
  const silent = page();
  await settle();
  for (let i = 0; i < 2; i += 1) {
    silent.last().up();
    for (let t = 0; t < DAYS_SILENT_MS + LOOK_EVERY_MS; t += 5_000) {
      silent.last().say(FAST);
      await silent.pass(5_000);
    }
    await silent.pass(2_000);
  }
  assert.deepEqual(silent.did.gaveUp, ["silent"]);

  const broken = page();
  await settle();
  broken.last().up();
  broken.last().say({ channel: "fastAssetCtxs", data: "AAAA" });
  assert.deepEqual(broken.did.gaveUp, []);
  await broken.pass(1_000);
  broken.last().up();
  broken.last().say({ channel: "fastAssetCtxs", data: RECORDED.fastAssetCtxs.snapshot.slice(0, 300) });
  assert.deepEqual(broken.did.gaveUp, ["unreadable"]);
  assert.deepEqual(broken.did.fast, [], "nothing of a message that cannot be read reaches the market");
});

test("lists that cannot be read at all end the path; lists read before stand while a later read fails", async () => {
  resetAccountStream();
  const never = page({ metas: async () => { throw new Error("429"); } });
  await settle();
  await never.pass(2_000);
  await never.pass(6_000);
  assert.deepEqual(never.did.metas, [false, false, false]);
  assert.deepEqual(never.did.gaveUp, ["lists"]);

  const notLists = page({ metas: async () => ({ status: "err" }) });
  await settle();
  await notLists.pass(8_000);
  assert.deepEqual(notLists.did.gaveUp, ["lists"], "an answer that is not the lists is no answer");

  const later = page({ metas: async (_fresh, n) => { if (n === 1) return RECORDED.allPerpMetas; throw new Error("429"); } });
  await settle();
  later.last().up();
  later.last().say(DAYS);
  await alive(later, METAS_EVERY_MS + 60_000);
  assert.ok(later.did.metas.length >= 4, "read again, and again after each failure");
  assert.equal(later.sockets.length, 1);
  assert.deepEqual(later.did.gaveUp, []);
  assert.deepEqual(later.did.snapshots.at(-1), ["xyz", ["xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:HOOD", "xyz:INTC"]]);
  later.stop();
});

test("stopped, the path closes its socket and leaves no timer and no listener behind", async () => {
  resetAccountStream();
  const p = page();
  await settle();
  p.last().up();
  followAccount(USER);
  p.stop();
  assert.equal(p.last().readyState, 3);
  assert.equal(p.timers.size, 0);
  assert.equal(accountStreamUp(), false);
  const sent = p.last().sent.length;
  followAccount(OTHER);
  p.follow(["ETH"]);
  assert.equal(p.last().sent.length, sent);
  await p.pass(120_000);
  assert.equal(p.sockets.length, 1);
  assert.deepEqual(p.did.gaveUp, [], "a stop is not a failure");
});

/** Two readings of the test's own, the one-feed path and the old one, on a clock the test moves. */
function spared(state = spareState()) {
  const log = [];
  const clock = { at: 5_000_000, timers: [] };
  let giveUp = null;
  const stop = runWithSpare({
    one: (gave) => {
      giveUp = gave;
      log.push("one");
      return () => log.push("one stopped");
    },
    old: () => {
      log.push("old");
      return () => log.push("old stopped");
    },
    state,
    now: () => clock.at,
    timers: { set: (run, ms) => (clock.timers.push({ run, ms, at: clock.at + ms }), clock.timers.length), clear: (handle) => (clock.timers[handle - 1] = null) },
  });
  const pass = (ms) => {
    clock.at += ms;
    for (const timer of [...clock.timers]) if (timer && timer.at <= clock.at) (clock.timers[clock.timers.indexOf(timer)] = null), timer.run();
  };
  return { log, clock, state, stop, pass, giveUp: (why) => giveUp(why) };
}

test("the path that gave up is tried again after a pause — 5, 15, then 30 minutes — with the old path reading meanwhile; a refusal is not for good", () => {
  const p = spared();
  assert.deepEqual(p.log, ["one"]);
  p.giveUp("refused");
  assert.deepEqual(p.log, ["one", "old"], "the old path at once");
  assert.equal(p.state.gaveUp, "refused");
  p.pass(AGAIN_MS[0] - 1);
  assert.deepEqual(p.log, ["one", "old"]);
  p.pass(1);
  assert.deepEqual(p.log, ["one", "old", "old stopped", "one"], "five minutes later: the old path stops and the new one runs again");
  assert.equal(p.state.gaveUp, null);
  /* It gives up again at once: a longer pause, then the longest, and no longer than that. */
  p.giveUp("refused");
  assert.equal(p.clock.timers.at(-1).ms, AGAIN_MS[1]);
  p.pass(AGAIN_MS[1]);
  p.giveUp("silent");
  assert.equal(p.clock.timers.at(-1).ms, AGAIN_MS[2]);
  p.pass(AGAIN_MS[2]);
  p.giveUp("silent");
  assert.equal(p.clock.timers.at(-1).ms, AGAIN_MS[2]);
  assert.deepEqual(AGAIN_MS, [5 * 60_000, 15 * 60_000, 30 * 60_000]);
  /* Stopped while the old path reads: it stops, and the pause's timer goes with it. */
  const before = p.log.length;
  p.stop();
  assert.deepEqual(p.log.slice(before), ["old stopped"]);
  p.pass(AGAIN_MS[2]);
  assert.equal(p.log.length, before + 1, "nothing runs after the stop");
});

test("a path that worked for half an hour before it gave up starts its pauses over; a reading started during a pause waits out the rest of it on the old path", () => {
  const p = spared();
  p.giveUp("refused");
  p.pass(AGAIN_MS[0]);
  p.pass(WORKED_MS);
  p.giveUp("silent");
  assert.equal(p.clock.timers.at(-1).ms, AGAIN_MS[0], "worked a while: the first pause again");
  /* The page steps to another and back while the pause runs: the reading starts again on the old path, for the rest of the pause. */
  p.stop();
  const later = { ...p.state };
  const log = [];
  let waited = null;
  let run = null;
  const stop = runWithSpare({ one: () => (log.push("one"), () => log.push("one stopped")), old: () => (log.push("old"), () => log.push("old stopped")), state: later, now: () => p.clock.at + 60_000, timers: { set: (go, ms) => ((waited = ms), (run = go), 1), clear: () => {} } });
  assert.deepEqual(log, ["old"]);
  assert.equal(waited, AGAIN_MS[0] - 60_000, "the rest of the pause, no more");
  run();
  assert.deepEqual(log, ["old", "old stopped", "one"]);
  stop();
});

test("the page's reading runs the path with its spare — and a build without the flag only the old one", () => {
  const feed = readFileSync(new URL("./feed.ts", import.meta.url), "utf8");
  assert.match(feed, /if \(!ONE_FEED \|\| !HL\.allDexes\) return runOldFeed\(\);\n\s+return runWithSpare\(\{ one: runOne, old: runOldFeed, state: spare \}\);/);
});
