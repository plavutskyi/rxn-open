import { test } from "node:test";
import assert from "node:assert/strict";

import { ChartSocket } from "../chart/socket.ts";
import { BEHIND_EVERY_MS, BEHIND_READS_A_MINUTE, BookFeed, bookShown, drawnLadder, IN_FLIGHT_MS, PAGE_READS_A_MINUTE, READ_BACKOFF_MOST_MS, READ_EVERY_MS, READ_WEIGHT, showBook } from "./feed.ts";
import { GONE_AFTER_MS, isShort, OLD_AFTER_MS } from "./book.ts";

/** A socket that records what is sent and speaks when told. */
function fakeWs() {
  const opened = [];
  const open = (url) => {
    const ws = { url, readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null };
    ws.send = (text) => ws.sent.push(JSON.parse(text));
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

const settle = () => new Promise((resolve) => setImmediate(resolve));
const level = (px, sz) => ({ px: String(px), sz: String(sz), n: 1 });
const book = (coin, time, bids, asks) => ({ channel: "l2Book", data: { coin, time, levels: [bids.map(([p, s]) => level(p, s)), asks.map(([p, s]) => level(p, s))] } });

function setup(listed = { BTC: 5, "xyz:TSLA": 2 }, snapshot = undefined, reads = undefined, shown = undefined, more = {}) {
  const ws = fakeWs();
  const t = timers();
  const clock = { now: 1_000_000 };
  const socket = new ChartSocket({ open: ws.open, setTimer: t.setTimer, clearTimer: t.clearTimer });
  const asked = [];
  const feed = new BookFeed({
    socket,
    market: async (coin) => {
      asked.push(coin);
      return coin in listed ? { szDecimals: listed[coin] } : null;
    },
    snapshot,
    reads,
    shown,
    now: () => clock.now,
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
    ...more,
  });
  return { ws, t, feed, asked, clock };
}

const subs = (ws) => ws.sent.filter((m) => m.method === "subscribe").map((m) => m.subscription);

test("a book is asked for only once the venue has named the market — never a coin it does not list, which would close the socket", async () => {
  const { ws, feed, asked } = setup();
  feed.hold("NOPE", "full", () => {});
  feed.hold("BTC", "full", () => {});
  await settle();
  ws.opened[0].up();
  assert.deepEqual(asked, ["NOPE", "BTC"]);
  assert.deepEqual(subs(ws.opened[0]), [{ type: "l2Book", coin: "BTC" }, { type: "bbo", coin: "BTC" }]);
});

test("the book comes at its grouping with the newest top laid over it; a message of another grouping is not this one's", async () => {
  const { ws, feed } = setup();
  const views = [];
  feed.hold("BTC", "4", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  assert.deepEqual(subs(w)[0], { type: "l2Book", coin: "BTC", nSigFigs: 4 });
  w.say(book("BTC", 1_000, [[77_481, 1]], [[77_483, 1]]));
  assert.equal(views.length, 0, "prices off the grouping's step of 10: another grouping's message");
  w.say(book("BTC", 1_000, [[77_470, 3]], [[77_480, 2]]));
  assert.equal(views.length, 1);
  assert.deepEqual([views[0].grouping, views[0].szDecimals, views[0].book.bids[0].price], ["4", 5, 77_470]);
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(77_476, 0.4), level(77_477, 0.2)] } });
  assert.equal(views.length, 2);
  assert.equal(views[1].top.bid.price, 77_476);
  assert.equal(views[1].book.time, 2_000, "the top is newer than the depth");
  w.say(book("ETH", 1_000, [[2_250, 1]], [[2_251, 1]]));
  assert.equal(views.length, 2, "another market's book is not heard");
});

test("a late holder hears the last book at once; a book let go stays heard a while, then its asks are let go", async () => {
  const { ws, t, feed } = setup();
  const release = feed.hold("xyz:TSLA", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("xyz:TSLA", 1, [[399.07, 1.89]], [[399.1, 2]]));
  const late = [];
  const releaseLate = feed.hold("xyz:TSLA", "full", (v) => late.push(v));
  assert.equal(late.length, 1, "at once");
  release();
  releaseLate();
  assert.equal(w.sent.filter((m) => m.method === "unsubscribe").length, 0, "still heard for a moment");
  const back = feed.hold("xyz:TSLA", "full", () => {});
  t.fire(8_000);
  assert.equal(w.sent.filter((m) => m.method === "unsubscribe").length, 0, "held again before the moment passed");
  back();
  t.fire(8_000);
  assert.deepEqual(
    w.sent.filter((m) => m.method === "unsubscribe").map((m) => m.subscription.type),
    ["l2Book", "bbo"],
  );
});

test("two groupings of one market held at once: each hears only its own book from the one socket, the top is asked once", async () => {
  const { ws, feed } = setup();
  const fine = [];
  const coarse = [];
  feed.hold("BTC", "full", (v) => fine.push(v));
  feed.hold("BTC", "3", (v) => coarse.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  assert.equal(subs(w).filter((s) => s.type === "bbo").length, 1);
  w.say(book("BTC", 1, [[77_400, 9]], [[77_500, 9]]));
  assert.deepEqual([fine.length, coarse.length], [0, 1], "a coarse book fits the finer step too, but it is the coarse one's");
  w.say(book("BTC", 1, [[77_480, 1]], [[77_481, 1]]));
  assert.deepEqual([fine.length, coarse.length], [1, 1]);
});

test("a new grouping starts with the market's newest top: the socket sends it only when it moves", async () => {
  const { ws, feed } = setup();
  const releaseFine = feed.hold("BTC", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say({ channel: "bbo", data: { coin: "BTC", time: 5, bbo: [level(77_476, 0.4), level(77_477, 0.2)] } });
  releaseFine();
  const coarse = [];
  feed.hold("BTC", "4", (v) => coarse.push(v));
  await settle();
  w.say(book("BTC", 9, [[77_470, 3]], [[77_480, 2]]));
  assert.equal(coarse.length, 1);
  assert.equal(coarse[0].top.bid.price, 77_476);
});

test("from a coarse step to a finer one: the coarse one goes at once, and what it still sends is not taken for the finer book", async () => {
  const { ws, feed, clock } = setup();
  const releaseCoarse = feed.hold("BTC", "4", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  releaseCoarse();
  const fine = [];
  feed.hold("BTC", "full", (v) => fine.push(v));
  await settle();
  assert.deepEqual(
    w.sent.filter((m) => m.method === "unsubscribe").map((m) => m.subscription),
    [{ type: "l2Book", coin: "BTC", nSigFigs: 4 }],
    "the step left is let go without its linger, once the new one is asked; the top stays asked",
  );
  w.say(book("BTC", 2, [[77_470, 3]], [[77_480, 2]]));
  assert.equal(fine.length, 0, "the coarse book still on its way");
  w.say(book("BTC", 3, [[77_471, 1]], [[77_472, 1]]));
  assert.equal(fine.length, 1, "the fine book's own");
  clock.now += IN_FLIGHT_MS + 1;
  w.say(book("BTC", 4, [[77_470, 3]], [[77_480, 2]]));
  assert.equal(fine.length, 2, "past the moment, a book on round prices is the fine one's");
});

test("a coarse grouping let go beside a finer one held can go at once — its linger cut short, its last messages kept from the finer book a moment — and one still held is left as it is", async () => {
  const { ws, feed, clock } = setup();
  const fine = [];
  feed.hold("BTC", "full", (v) => fine.push(v));
  const releaseCoarse = feed.hold("BTC", "3", () => {});
  const desk = feed.hold("BTC", "3", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  releaseCoarse();
  feed.dropIdle("BTC", "3");
  assert.equal(w.sent.filter((m) => m.method === "unsubscribe").length, 0, "a grouping someone still holds is not let go");
  desk();
  assert.equal(w.sent.filter((m) => m.method === "unsubscribe").length, 0, "let go, the coarse book lingers");
  feed.dropIdle("BTC", "3");
  assert.deepEqual(
    w.sent.filter((m) => m.method === "unsubscribe").map((m) => m.subscription),
    [{ type: "l2Book", coin: "BTC", nSigFigs: 3 }],
    "cut short: the coarse grouping goes now; the top stays asked",
  );
  assert.equal(feed.peek("BTC", "3"), null, "nothing of it is held");
  feed.dropIdle("BTC", "3");
  feed.dropIdle("ETH", "3");
  w.say(book("BTC", 2, [[77_400, 3]], [[77_600, 2]]));
  assert.equal(fine.length, 0, "a book on the coarse step still on its way is not the fine one's");
  clock.now += IN_FLIGHT_MS + 1;
  w.say(book("BTC", 3, [[77_400, 3]], [[77_600, 2]]));
  assert.equal(fine.length, 1, "past the moment, a book on round prices is the fine one's");
});

test("a top that runs past the socket's whole book leaves the sides short; the whole book is read over the info API — a book behind the ladder once in its turn, three seconds apart — and taken when newer", async () => {
  const reads = [];
  let answer = null;
  const { ws, feed, clock } = setup(undefined, (coin, grouping) => {
    reads.push([coin, grouping]);
    return new Promise((resolve) => (answer = resolve));
  });
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  const deep = (from, dir) => Array.from({ length: 20 }, (_, i) => [from + dir * i, 1]);
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  assert.equal(views.at(-1).book.partial, undefined);
  assert.equal(reads.length, 0, "a whole book asks for nothing");
  // Five seconds of a fast fall in one top: 27 under the depth.
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(76_831, 5.959), level(76_832, 4.374)] } });
  const short = views.at(-1).book;
  assert.deepEqual([short.bids.length, short.asks.length, short.partial], [1, 1, { bids: true, asks: true }]);
  assert.deepEqual(reads, [["BTC", "full"]]);
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_100, bbo: [level(76_830, 1), level(76_831, 1)] } });
  assert.equal(reads.length, 1, "one read at a time");
  answer({ coin: "BTC", time: 2_050, levels: [deep(76_831, -1).map(([p, s]) => level(p, s)), deep(76_832, 1).map(([p, s]) => level(p, s))] });
  await settle();
  const whole = views.at(-1).book;
  assert.equal(whole.bids.length >= 19 && whole.asks.length >= 19, true, "the read book fills both sides under the newer top");
  assert.equal(whole.asks[0].price, 76_831);
  clock.now += BEHIND_EVERY_MS - 1;
  w.say({ channel: "bbo", data: { coin: "BTC", time: 3_000, bbo: [level(76_700, 1), level(76_701, 1)] } });
  assert.equal(reads.length, 1, "a book behind the ladder: not again before its turn");
  clock.now += 1;
  w.say({ channel: "bbo", data: { coin: "BTC", time: 3_100, bbo: [level(76_700, 1), level(76_701, 1)] } });
  assert.equal(reads.length, 2);
  answer({ coin: "BTC", time: 1_500, levels: [[level(76_900, 1)], [level(76_901, 1)]] });
  await settle();
  assert.equal(views.at(-1).book.bids[0].price, 76_700, "an older read is not taken over the socket's newer book");
});

test("a market's book the page only shows (pinned to the Scalp desk) follows the socket alone — no read over the info API", async () => {
  const reads = [];
  const quiet = new Set(["BTC"]);
  const { ws, feed, clock } = setup(undefined, (coin, grouping) => {
    reads.push([coin, grouping]);
    return new Promise(() => {});
  }, (coin) => !quiet.has(coin));
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  const deep = (from, dir) => Array.from({ length: 20 }, (_, i) => [from + dir * i, 1]);
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(76_831, 5.959), level(76_832, 4.374)] } });
  assert.deepEqual(views.at(-1).book.partial, { bids: true, asks: true }, "the book is short, and says so");
  assert.equal(reads.length, 0, "a quiet market's book reads nothing over the info API");
  // On the chart again (no longer quiet): its next short book is read, as any.
  quiet.delete("BTC");
  clock.now += READ_EVERY_MS;
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_100, bbo: [level(76_830, 1), level(76_831, 1)] } });
  assert.deepEqual(reads, [["BTC", "full"]]);
});

test("a whole book from the socket older than the one held changes nothing: a read over the info API came first", async () => {
  const { ws, feed } = setup();
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 2_000, [[76_900, 1]], [[76_901, 1]]));
  w.say(book("BTC", 1_500, [[76_800, 1]], [[76_801, 1]]));
  assert.equal(views.at(-1).book.bids[0].price, 76_900);
});

test("a look at a book the page holds asks for nothing; a book no one holds is none, and no subscription starts", async () => {
  const { ws, feed } = setup();
  assert.equal(feed.peek("BTC", "full"), null, "never held: none");
  await settle();
  assert.equal(ws.opened.length, 0, "a look opened no socket");
  const release = feed.hold("BTC", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, [[77_470, 3]], [[77_480, 2]]));
  const before = w.sent.length;
  assert.equal(feed.peek("BTC", "full")?.book.bids[0].price, 77_470, "the held book");
  assert.equal(w.sent.length, before, "a look sends nothing");
  release();
  assert.equal(feed.peek("BTC", "full")?.book.asks[0].price, 77_480, "still the page's while it lingers");
  assert.equal(feed.peek("ETH", "full"), null);
});

test("the view carries the ladder's book — a fast fall keeps the levels it did not pass — beside the book an order is priced on", async () => {
  const { ws, feed } = setup(undefined, () => new Promise(() => {}));
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  const deep = (from, dir) => Array.from({ length: 20 }, (_, i) => [from + dir * i, 1]);
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  assert.equal(views.at(-1).shown, views.at(-1).book, "a whole book is the ladder's as it is");
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(76_850, 2), level(76_851, 3)] } });
  const { book: known, shown } = views.at(-1);
  assert.deepEqual([known.asks.length, known.partial.asks], [1, true], "what is known: the asks are the top alone");
  assert.equal(shown.asks.length, 20, "what is drawn: the top and every ask it did not reach");
  assert.deepEqual(shown.asks.slice(0, 2).map((l) => l.price), [76_851, 76_859]);
  assert.deepEqual(shown.bids.map((l) => l.price), [76_850, ...deep(76_849, -1).slice(0, 11).map(([p]) => p)], "the bids the fall went through are gone");
  assert.equal(shown.partial, undefined);
});

test("a ladder's book on screen whose top took a few levels reads the whole book again, though an order would not call the side short", async () => {
  const reads = [];
  const { ws, feed } = setup(undefined, (coin, grouping) => {
    reads.push([coin, grouping]);
    return new Promise(() => {});
  }, undefined, () => true);
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  const deep = (from, dir) => Array.from({ length: 20 }, (_, i) => [from + dir * i, 1]);
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say({ channel: "bbo", data: { coin: "BTC", time: 1_100, bbo: [level(76_858, 2), level(76_859, 3)] } });
  assert.equal(reads.length, 0, "a top on the whole book's own best asks for nothing");
  // A sale took five bids, the asks still: fifteen bids left, more than an order needs — but the ladder's far rows stand on a
  // book the top has left.
  w.say({ channel: "bbo", data: { coin: "BTC", time: 1_200, bbo: [level(76_853, 2), level(76_859, 3)] } });
  const { isShort } = await import("./book.ts");
  assert.equal(isShort(views.at(-1).book), false);
  assert.equal(views.at(-1).book.partial.bids, true);
  assert.deepEqual(reads, [["BTC", "full"]]);
});

test("the next read waits a second from the last answer, not from the ask — the page's reader keeps a book's answer a second", async () => {
  const reads = [];
  const answers = [];
  const { ws, feed, clock } = setup(undefined, (coin, grouping) => {
    reads.push([coin, grouping]);
    return new Promise((resolve) => answers.push(resolve));
  }, undefined, () => true);
  feed.hold("BTC", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  const deep = (from, dir) => Array.from({ length: 20 }, (_, i) => [from + dir * i, 1]);
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(76_840, 1), level(76_841, 1)] } });
  assert.equal(reads.length, 1);
  clock.now += 300;
  answers[0]({ coin: "BTC", time: 2_100, levels: [deep(76_840, -1).map(([p, s]) => level(p, s)), deep(76_841, 1).map(([p, s]) => level(p, s))] });
  await settle();
  clock.now += READ_EVERY_MS - 1;
  w.say({ channel: "bbo", data: { coin: "BTC", time: 3_000, bbo: [level(76_830, 1), level(76_831, 1)] } });
  assert.equal(reads.length, 1, "a second after the ask, but not after the answer: the reader would give that answer back");
  clock.now += 1;
  w.say({ channel: "bbo", data: { coin: "BTC", time: 3_100, bbo: [level(76_830, 1), level(76_831, 1)] } });
  assert.equal(reads.length, 2);
});

// ---------- reads by who looks, one ceiling a page, how old the kept levels are ----------

const deep = (from, dir, n = 20) => Array.from({ length: n }, (_, i) => [from + dir * i, 1]);
const levels = (from, dir, n = 20) => deep(from, dir, n).map(([p, s]) => level(p, s));

test("a book held only behind the ladder (a ticket, a grid) reads as before — once a side is short for an order — not at every level a top takes", async () => {
  const reads = [];
  const { ws, feed, clock } = setup(undefined, (coin) => {
    reads.push(coin);
    return new Promise(() => {});
  }, undefined, () => false);
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say({ channel: "bbo", data: { coin: "BTC", time: 1_200, bbo: [level(76_853, 2), level(76_859, 3)] } });
  assert.equal(views.at(-1).book.partial.bids, true);
  assert.equal(isShort(views.at(-1).book), false);
  assert.equal(reads.length, 0, "a few levels taken: the order is still priced on what is known — no read");
  clock.now += READ_EVERY_MS;
  w.say({ channel: "bbo", data: { coin: "BTC", time: 1_300, bbo: [level(76_830, 2), level(76_831, 3)] } });
  assert.equal(isShort(views.at(-1).book), true);
  assert.deepEqual(reads, ["BTC"], "short for an order: read, as it always was");
});

test("a ladder registers the book it draws; the registry counts ladders, and the last one gone lets it go", () => {
  assert.equal(bookShown("SOL", "5"), false);
  const one = showBook("SOL", "5");
  const two = showBook("SOL", "5");
  assert.equal(bookShown("SOL", "5"), true);
  assert.equal(bookShown("SOL", "full"), false, "another grouping is another book");
  one();
  one();
  assert.equal(bookShown("SOL", "5"), true, "a release counts once");
  two();
  assert.equal(bookShown("SOL", "5"), false);
});

test("five grids and a grouped ladder held at once, every top off its whole book for two minutes: the page's book reads stay under one ceiling", async () => {
  const listed = { BTC: 5, ETH: 4, SOL: 2, HYPE: 2, DOGE: 0, XRP: 0 };
  const coins = Object.keys(listed);
  const asked = [];
  // Every read answers at once with a whole book no newer than the socket's: the top stays off it, the worst case.
  const { ws, feed, clock } = setup(listed, (coin, grouping) => {
    asked.push({ coin, grouping, at: clock.now });
    return Promise.resolve({ coin, time: 1, levels: [[], []] });
  }, undefined, (coin, grouping) => coin === "BTC" && grouping === "5");
  // The ladder draws BTC at a step of 10; the grids hold every market at the venue's own step.
  feed.hold("BTC", "5", () => {});
  for (const coin of coins) feed.hold(coin, "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, [[76_850, 1], [76_840, 1], [76_830, 1]], [[76_860, 1], [76_870, 1], [76_880, 1]]));
  for (const coin of coins) {
    const px = coin === "BTC" ? 76_858 : 100;
    const tick = coin === "BTC" ? 1 : 0.01;
    const side = (dir) => Array.from({ length: 20 }, (_, i) => level(Number((px + dir * (i + (dir > 0 ? 1 : 0)) * tick).toFixed(2)), 1));
    w.say({ channel: "l2Book", data: { coin, time: 1_000, levels: [side(-1), side(1)] } });
  }
  const start = clock.now;
  let n = 0;
  // A top every 100 ms on every market, a fall of a hundred steps away from the whole book: every side short.
  for (let ms = 100; ms <= 120_000; ms += 100) {
    clock.now = start + ms;
    n += 1;
    for (const coin of coins) {
      const px = coin === "BTC" ? 76_700 - (n % 7) : 99 - (n % 7) * 0.01;
      const tick = coin === "BTC" ? 1 : 0.01;
      w.say({ channel: "bbo", data: { coin, time: 1_000 + ms, bbo: [level(Number(px.toFixed(2)), 1), level(Number((px + tick).toFixed(2)), 1)] } });
    }
    if (ms % 1_000 === 0) await settle();
  }
  const minute = (from) => asked.filter((r) => r.at > from && r.at <= from + 60_000);
  for (const from of [start, start + 30_000, start + 60_000]) {
    const reads = minute(from);
    const onScreen = reads.filter((r) => r.coin === "BTC" && r.grouping === "5").length;
    assert.ok(reads.length <= PAGE_READS_A_MINUTE, `a minute from ${from - start}: ${reads.length} reads`);
    assert.ok(reads.length - onScreen <= BEHIND_READS_A_MINUTE, `the books behind: ${reads.length - onScreen}`);
    assert.ok(onScreen >= 55, `the ladder on screen keeps its pace: ${onScreen}`);
    assert.ok(reads.length * READ_WEIGHT <= 160, `weight ${reads.length * READ_WEIGHT} a minute`);
  }
  // Before: each of the six books read once a second — 360 reads, 720 of weight a minute.
  assert.ok(asked.length <= 2 * PAGE_READS_A_MINUTE, `two minutes: ${asked.length}`);
  const counted = feed.readsThisMinute();
  assert.ok(counted.shown + counted.behind <= PAGE_READS_A_MINUTE && counted.behind <= BEHIND_READS_A_MINUTE);
});

test("a read that fails waits twice as long before the next — two, four, eight seconds — and one that answers brings back the second", async () => {
  const asked = [];
  let fail = true;
  const { ws, feed, clock } = setup(undefined, () => {
    asked.push(clock.now);
    return fail ? Promise.reject(new Error("l2Book 429")) : Promise.resolve({ coin: "BTC", time: 1, levels: [[], []] });
  }, undefined, () => true);
  feed.hold("BTC", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  const start = clock.now;
  let t = 2_000;
  const tops = async (ms) => {
    for (let at = 0; at < ms; at += 100) {
      clock.now += 100;
      w.say({ channel: "bbo", data: { coin: "BTC", time: (t += 100), bbo: [level(76_840, 1), level(76_841, 1)] } });
      await settle();
    }
  };
  w.say({ channel: "bbo", data: { coin: "BTC", time: t, bbo: [level(76_840, 1), level(76_841, 1)] } });
  await settle();
  await tops(16_000);
  const gaps = asked.slice(1).map((at, i) => at - asked[i]);
  assert.deepEqual(gaps.slice(0, 3), [2_000, 4_000, 8_000], "not a second after a failure: the venue is pausing");
  assert.ok(gaps.every((g) => g <= READ_BACKOFF_MOST_MS + 100));
  fail = false;
  const before = asked.length;
  await tops(30_000);
  const after = asked.slice(before);
  const back = after.slice(1).map((at, i) => at - after[i]);
  assert.ok(back.length > 10 && back.every((g) => g === READ_EVERY_MS + 100 || g === READ_EVERY_MS), `once one answers, a second again: ${back.slice(0, 5)}`);
  assert.ok(asked[0] - start === 0);
});

test("levels kept past a moved top with no newer whole book are drawn as they are, then quieter after three seconds, then as they always were after ten; a whole book makes them fresh", async () => {
  // The ladder is drawn again from the book as the feed holds it (`peek`) — its holders hear nothing: nothing new came.
  let feedRef = null;
  const views = [];
  const heard = [];
  const { ws, feed, clock, t } = setup(undefined, () => new Promise(() => {}), undefined, () => true, { redraw: (coin, grouping) => views.push(feedRef.peek(coin, grouping)) });
  feedRef = feed;
  feed.hold("BTC", "full", (v) => {
    views.push(v);
    heard.push(v);
  });
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  assert.equal(views.at(-1).age, "live");
  // A fall past the reach: the asks known are the top alone; the ladder keeps nineteen more.
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(76_850, 2), level(76_851, 3)] } });
  assert.equal(views.at(-1).age, "live");
  let drawn = drawnLadder(views.at(-1), 10);
  assert.deepEqual([drawn.ladder.asks.length, drawn.ladder.bids.length, drawn.busy], [10, 10, false]);
  assert.ok([...drawn.ladder.asks, ...drawn.ladder.bids].every((r) => !r.old));
  // The read never answers: three seconds on, the ladder is drawn again with no message.
  clock.now += OLD_AFTER_MS;
  const count = views.length;
  const told = heard.length;
  t.fire(OLD_AFTER_MS);
  assert.equal(views.length, count + 1, "drawn again when the levels turn old");
  assert.equal(heard.length, told, "no holder hears it: a ticket would take the moment for its top's");
  assert.equal(views.at(-1).age, "old");
  drawn = drawnLadder(views.at(-1), 10);
  assert.equal(drawn.busy, true);
  const oldAsks = drawn.ladder.asks.filter((r) => r.old).map((r) => r.price);
  assert.equal(oldAsks.length, 9, "the asks kept past the top are old");
  assert.ok(!drawn.ladder.asks.at(-1).old, "the top itself is not: it is the socket's, now");
  assert.ok(drawn.ladder.bids.every((r) => !r.old), "the bids the top took from are known");
  clock.now += GONE_AFTER_MS - OLD_AFTER_MS;
  t.fire(GONE_AFTER_MS);
  assert.equal(views.at(-1).age, "gone");
  drawn = drawnLadder(views.at(-1), 10);
  assert.deepEqual([drawn.ladder.asks.length, drawn.waitAsks, drawn.busy], [1, 9, true], "the asks as before: the top, and nine waiting");
  // The socket's next whole book: fresh at once.
  w.say(book("BTC", 2_500, deep(76_850, -1), deep(76_851, 1)));
  assert.deepEqual([views.at(-1).age, drawnLadder(views.at(-1), 10).busy], ["live", false]);
});

test("the socket down — every level held, the top too, ages from that moment: quieter, then waiting; the book that comes back is fresh", async () => {
  let feedRef = null;
  const views = [];
  const heard = [];
  const { ws, feed, clock, t } = setup(undefined, () => new Promise(() => {}), undefined, () => true, { redraw: (coin, grouping) => views.push(feedRef.peek(coin, grouping)) });
  feedRef = feed;
  feed.hold("BTC", "full", (v) => {
    views.push(v);
    heard.push(v);
  });
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  const told = heard.length;
  w.close();
  assert.deepEqual([views.at(-1).down, views.at(-1).age], [true, "live"], "said at once, aged from now");
  assert.equal(heard.length, told, "the ladder is drawn again; no holder hears a top as if it were new");
  clock.now += OLD_AFTER_MS;
  t.fire(OLD_AFTER_MS);
  let drawn = drawnLadder(views.at(-1), 10);
  assert.equal(views.at(-1).age, "old");
  assert.ok([...drawn.ladder.asks, ...drawn.ladder.bids].every((r) => r.old), "every row: nothing of the book is known now");
  assert.equal(drawn.busy, true);
  clock.now += GONE_AFTER_MS - OLD_AFTER_MS;
  t.fire(GONE_AFTER_MS);
  drawn = drawnLadder(views.at(-1), 10);
  assert.deepEqual([drawn.ladder, drawn.waitAsks, drawn.waitBids, drawn.busy], [null, 10, 10, true], "every row waits, as before the first book");
  // The socket opens again and sends the book.
  t.fire(1_000);
  const again = ws.opened.at(-1);
  assert.notEqual(again, w);
  again.up();
  again.say(book("BTC", 9_000, deep(76_858, -1), deep(76_859, 1)));
  assert.deepEqual([views.at(-1).down, views.at(-1).age, drawnLadder(views.at(-1), 10).busy], [false, "live", false]);
});

test("up, then back: the asks the price went through do not come back with their old sizes; the next whole book brings them", async () => {
  const { ws, feed } = setup(undefined, () => new Promise(() => {}), undefined, () => true);
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say({ channel: "bbo", data: { coin: "BTC", time: 1_100, bbo: [level(76_862, 1), level(76_863, 1)] } });
  assert.equal(views.at(-1).shown.asks[0].price, 76_863);
  w.say({ channel: "bbo", data: { coin: "BTC", time: 1_200, bbo: [level(76_858, 1), level(76_859, 7)] } });
  const { shown } = views.at(-1);
  assert.deepEqual(shown.asks.slice(0, 3).map((l) => [l.price, l.size]), [[76_859, 7], [76_863, 1], [76_864, 1]], "76,860–76,862 were gone through: not drawn again as the old book had them; 76,863, where the best ask stood, was not");
  assert.ok(shown.bids.every((l) => l.price <= 76_858), "the bids stand as they were: the price only came back to them");
  w.say(book("BTC", 1_300, deep(76_858, -1), deep(76_859, 1)));
  assert.deepEqual(views.at(-1).shown.asks.slice(0, 5).map((l) => l.price), [76_859, 76_860, 76_861, 76_862, 76_863]);
});

test("twenty rows — the side the price runs into is short only till the next read; the side it leaves stays full", async () => {
  const answers = [];
  const { ws, feed, clock } = setup(undefined, () => new Promise((resolve) => answers.push(resolve)), undefined, () => true);
  const views = [];
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  for (const rows of [20, 19, 10]) {
    const ladder = drawnLadder(views.at(-1), rows).ladder;
    assert.deepEqual([ladder.bids.length, ladder.asks.length], [rows, rows]);
  }
  // Fifteen steps down — more than twenty less a ten-row ladder: five bids left of the whole book's twenty.
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(76_843, 1), level(76_844, 1)] } });
  const fell = drawnLadder(views.at(-1), 10).ladder;
  assert.deepEqual([fell.bids.length, fell.asks.length], [5, 10], "the bids the price ran through are gone; no row is made up");
  assert.equal(drawnLadder(views.at(-1), 20).ladder.asks.length, 20, "the asks it left: the top and nineteen kept");
  assert.equal(answers.length, 1, "read at once");
  clock.now += 200;
  answers[0]({ coin: "BTC", time: 2_100, levels: [levels(76_843, -1), levels(76_844, 1)] });
  await settle();
  for (const rows of [20, 10]) {
    const ladder = drawnLadder(views.at(-1), rows).ladder;
    assert.deepEqual([ladder.bids.length, ladder.asks.length], [rows, rows], `${rows} rows full again`);
  }
});

// ---------- a hidden tab, reads in their time, the socket down mid-read ----------

/** A clock whose timers run when it passes their moment, in order — the feed's own waits, as a browser keeps them. */
function virtualTime(start = 1_000_000) {
  const clock = { now: start };
  let timers = [];
  let seq = 0;
  return {
    clock,
    setTimer: (run, ms) => {
      const t = { run, at: clock.now + ms, seq: seq++, done: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      if (t) t.done = true;
    },
    /** Moves the clock on by `ms`, running each timer due on the way at its own moment, the answers between them settled. */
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

function live(listed, snapshot, more = {}) {
  const ws = fakeWs();
  const vt = virtualTime();
  const socket = new ChartSocket({ open: ws.open, setTimer: vt.setTimer, clearTimer: vt.clearTimer, now: () => vt.clock.now });
  const feed = new BookFeed({ socket, market: async (coin) => (coin in listed ? { szDecimals: listed[coin] } : null), snapshot, now: () => vt.clock.now, setTimer: vt.setTimer, clearTimer: vt.clearTimer, ...more });
  return { ws, vt, feed };
}

const top = (coin, time, bid, ask) => ({ channel: "bbo", data: { coin, time, bbo: [level(bid, 1), level(ask, 1)] } });

test("a hidden tab reads no ladder — its book only as a book behind, when a side is short for an order; back in sight, one read at once, then the usual pace", async () => {
  let hidden = false;
  let back = null;
  const asked = [];
  const { ws, vt, feed } = live({ BTC: 5 }, () => {
    asked.push(vt.clock.now);
    // An answer no newer than the socket's: the top stays off it, the ladder keeps reading — the worst case.
    return Promise.resolve({ coin: "BTC", time: 1, levels: [[], []] });
  }, { shown: () => true, hidden: () => hidden, onVisible: (run) => ((back = run), () => {}) });
  feed.hold("BTC", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  let t = 2_000;
  const minute = async () => {
    for (let ms = 0; ms < 60_000; ms += 250) {
      w.say(top("BTC", (t += 250), 76_850 - (ms / 250) % 5, 76_851 - (ms / 250) % 5));
      await vt.advance(250);
    }
  };
  // In sight: the ladder reads about once a second.
  await minute();
  const seen = asked.length;
  assert.ok(seen >= 45 && seen <= 61, `in sight: ${seen} reads, weight ${seen * READ_WEIGHT} a minute`);
  // Hidden: the same tops, the top far past the whole book — a side short for an order. No ladder is read; the book is
  // read as a book behind, at that pace (a bot in the background keeps its depth), never at the ladder's.
  hidden = true;
  await vt.advance(2_000);
  const before = asked.length;
  await minute();
  w.say(book("BTC", (t += 1), deep(76_858, -1), deep(76_859, 1)));
  await minute();
  const hiddenReads = asked.length - before;
  assert.ok(hiddenReads <= 2 * 20, `hidden: ${hiddenReads} reads in two minutes — the pace of a book behind, weight ${(hiddenReads / 2) * READ_WEIGHT} a minute at the most`);
  assert.ok(hiddenReads < seen, "hidden: fewer than the ladder in sight");
  // Back in sight: one read at once, with no message to start it.
  hidden = false;
  const at = vt.clock.now;
  back();
  await settle();
  assert.equal(asked[before + hiddenReads], at, "one read the moment the tab comes back");
  await minute();
  const again = asked.length - before - hiddenReads;
  assert.ok(again >= 45 && again <= 61, `then the usual pace: ${again}`);
});

test("in a hidden tab a book short for an order is still read — a bot in the background signs by its depth — and the ladder's, whose top stands on its whole book, only on coming back", async () => {
  let hidden = true;
  let back = null;
  const asked = [];
  const { ws, vt, feed } = live({ BTC: 5, ETH: 4 }, (coin) => {
    asked.push(coin);
    return new Promise(() => {});
  }, { shown: (coin) => coin === "BTC", hidden: () => hidden, onVisible: (run) => ((back = run), () => {}) });
  feed.hold("BTC", "full", () => {});
  feed.hold("ETH", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say(book("ETH", 1_000, deep(2_000, -1), deep(2_001, 1)));
  // ETH falls far: short for an order. Hidden: it is read, as it always was; the ladder's book, not short, is not.
  w.say(top("ETH", 2_000, 1_900, 1_901));
  await vt.advance(30_000);
  assert.deepEqual(asked, ["ETH"]);
  hidden = false;
  back();
  await vt.advance(100);
  assert.deepEqual(asked.sort(), ["BTC", "ETH"], "the ladder's book though its top stands on it; the short book behind it");
});

test("the socket goes down while a read is on its way: its answer is drawn, but the book stays down and ages from it — never fresh under a dead top", async () => {
  const answers = [];
  const views = [];
  let feedRef = null;
  const { ws, vt, feed } = live({ BTC: 5 }, () => new Promise((resolve) => answers.push(resolve)), { shown: () => true, redraw: (coin, grouping) => views.push(feedRef.peek(coin, grouping)) });
  feedRef = feed;
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say(top("BTC", 2_000, 76_840, 76_841));
  assert.equal(answers.length, 1, "read on its way");
  w.close();
  assert.equal(views.at(-1).down, true);
  await vt.advance(400);
  answers[0]({ coin: "BTC", time: 2_100, levels: [levels(76_840, -1), levels(76_841, 1)] });
  await settle();
  const drawn = views.at(-1);
  assert.equal(drawn.book.bids[0].price, 76_840, "the answer is the book of now: drawn");
  assert.deepEqual([drawn.down, drawn.age], [true, "live"], "still down: the read did not bring the socket back");
  await vt.advance(OLD_AFTER_MS);
  assert.deepEqual([views.at(-1).down, views.at(-1).age], [true, "old"], "it ages from the answer");
  assert.ok(drawnLadder(views.at(-1), 10).ladder.bids.every((r) => r.old), "every row quieter: no top follows it");
  await vt.advance(GONE_AFTER_MS - OLD_AFTER_MS);
  assert.deepEqual([views.at(-1).age, drawnLadder(views.at(-1), 10).ladder], ["gone", null], "then every row waits");
  assert.equal(answers.length, 1, "no read while the socket is down");
});

test("429 with the socket up — reads back off by timer with no top to start them, the kept levels go quieter then waiting, the socket's whole book makes them fresh", async () => {
  const asked = [];
  const views = [];
  const heard = [];
  let feedRef = null;
  const { ws, vt, feed } = live({ BTC: 5 }, () => {
    asked.push(vt.clock.now);
    return Promise.reject(new Error("l2Book 429"));
  }, { shown: () => true, redraw: (coin, grouping) => views.push(feedRef.peek(coin, grouping)) });
  feedRef = feed;
  feed.hold("BTC", "full", (v) => {
    views.push(v);
    heard.push(v);
  });
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  const start = vt.clock.now;
  // One top, then the market stands still: every read after the first comes from the feed's own timer.
  w.say(top("BTC", 2_000, 76_850, 76_851));
  const told = heard.length;
  await vt.advance(OLD_AFTER_MS);
  assert.deepEqual([views.at(-1).down, views.at(-1).age], [false, "old"], "the socket is up; the kept levels are old");
  await vt.advance(GONE_AFTER_MS - OLD_AFTER_MS);
  assert.equal(views.at(-1).age, "gone");
  await vt.advance(30_000);
  assert.deepEqual(asked.map((at) => at - start), [0, 2_000, 6_000, 14_000, 30_000], "two, four, eight, sixteen seconds apart");
  assert.equal(heard.length, told, "the ladder drawn again; no holder told of a top that did not move");
  // The socket's own whole book: fresh, and the reads stop — nothing to read for.
  w.say(book("BTC", 3_000, deep(76_850, -1), deep(76_851, 1)));
  assert.deepEqual([views.at(-1).age, drawnLadder(views.at(-1), 10).busy], ["live", false]);
  const n = asked.length;
  await vt.advance(60_000);
  assert.equal(asked.length, n);
});

test("a thin market — one top off the whole book, then nothing: an answer no newer is tried again by timer, before the kept levels turn old", async () => {
  const answers = [];
  const views = [];
  let feedRef = null;
  const { ws, vt, feed } = live({ BTC: 5 }, () => new Promise((resolve) => answers.push(resolve)), { shown: () => true, redraw: (coin, grouping) => views.push(feedRef.peek(coin, grouping)) });
  feedRef = feed;
  feed.hold("BTC", "full", (v) => views.push(v));
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say(top("BTC", 2_000, 76_853, 76_859));
  assert.equal(answers.length, 1);
  await vt.advance(300);
  // The reader's answer is the socket's same book: no newer.
  answers[0]({ coin: "BTC", time: 1_000, levels: [levels(76_858, -1), levels(76_859, 1)] });
  await settle();
  await vt.advance(READ_EVERY_MS);
  assert.equal(answers.length, 2, "read again a second after the answer, with no message");
  await vt.advance(300);
  answers[1]({ coin: "BTC", time: 2_500, levels: [levels(76_853, -1), levels(76_859, 1)] });
  await settle();
  assert.equal(views.at(-1).age, "live");
  assert.ok(vt.clock.now - 1_000_000 < OLD_AFTER_MS, "fresh before three seconds: no flash of old rows");
  await vt.advance(OLD_AFTER_MS * 2);
  assert.equal(views.at(-1).age, "live");
  assert.equal(answers.length, 2, "nothing left to read for");
});

test("six books behind the ladder, all short — read in turn, three seconds apart, never more than twenty a minute", async () => {
  const listed = { BTC: 5, ETH: 4, SOL: 2, HYPE: 2, DOGE: 0, XRP: 0 };
  const coins = Object.keys(listed);
  const asked = [];
  const { ws, vt, feed } = live(listed, (coin) => {
    asked.push({ coin, at: vt.clock.now });
    return Promise.resolve({ coin, time: 1, levels: [[], []] });
  }, { shown: () => false });
  for (const coin of coins) feed.hold(coin, "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  const start = vt.clock.now;
  for (const coin of coins) w.say({ channel: "l2Book", data: { coin, time: 1_000, levels: [levels(1_000, -1), levels(1_001, 1)] } });
  // Every market falls far at once and stays there: every side short, every book wanting a read.
  for (const coin of coins) w.say(top(coin, 2_000, 900, 901));
  await vt.advance(120_000);
  const gaps = asked.slice(1).map((r, i) => r.at - asked[i].at);
  assert.ok(gaps.every((g) => g >= BEHIND_EVERY_MS), `three seconds apart: ${gaps.slice(0, 8)}`);
  assert.deepEqual(asked.slice(0, 6).map((r) => r.coin).sort(), [...coins].sort(), "each book read once before any is read twice");
  assert.deepEqual(asked.slice(6, 12).map((r) => r.coin), asked.slice(0, 6).map((r) => r.coin), "then in the same turn");
  assert.equal(asked[5].at - start, 5 * BEHIND_EVERY_MS, "the sixth book read fifteen seconds in, not four");
  for (const from of [start, start + 30_000, start + 60_000]) {
    const n = asked.filter((r) => r.at >= from && r.at < from + 60_000).length;
    assert.ok(n <= BEHIND_READS_A_MINUTE, `a minute from ${from - start}: ${n}`);
  }
});

test("a feed with no `redraw` of its own draws again the ladders that registered one (`showBook`); a ladder let go is not drawn", async () => {
  const drawn = [];
  const unshow = showBook("BTC", "full", () => drawn.push("BTC"));
  const other = showBook("BTC", "5", () => drawn.push("BTC 5"));
  const { ws, feed, clock, t } = setup(undefined, () => new Promise(() => {}), undefined, () => true);
  feed.hold("BTC", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say(book("BTC", 1_000, deep(76_858, -1), deep(76_859, 1)));
  w.say({ channel: "bbo", data: { coin: "BTC", time: 2_000, bbo: [level(76_850, 2), level(76_851, 3)] } });
  clock.now += OLD_AFTER_MS;
  t.fire(OLD_AFTER_MS);
  assert.deepEqual(drawn, ["BTC"], "the ladder of that book, at that grouping");
  assert.equal(feed.peek("BTC", "full").age, "old");
  unshow();
  other();
  clock.now += GONE_AFTER_MS;
  t.fire(GONE_AFTER_MS);
  assert.deepEqual(drawn, ["BTC"]);
  assert.equal(bookShown("BTC", "full"), false);
});
