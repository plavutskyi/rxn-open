/**
 * Whether the spot ticket may count and send from a pair's book: by the socket's last word of it, not by the page's
 * reads — against the page's real book feed and a made-up socket that speaks as Hyperliquid's does (a whole book every
 * twelve seconds even when nothing changed, the top whenever it moves), and a confirmation that stands open while the
 * socket goes down.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { ChartSocket } from "../chart/socket.ts";
import { BEHIND_READS_A_MINUTE, BookFeed, hearBook, PAGE_READS_A_MINUTE, showBook } from "../book/feed.ts";
import { BOOK_QUIET_MS, bookAtSend, bookFresh, bookOrRead } from "./fresh.ts";

const LEVELS = { bids: [{ price: 99, size: 1 }], asks: [{ price: 101, size: 1 }] };

test("a book the venue spoke of a moment ago is live; none, down, quiet past the limit or empty is held, and says why", () => {
  const now = 1_000_000;
  assert.deepEqual(bookFresh(null, now), { book: null, top: { bid: null, ask: null }, held: "NO_BOOK", ageMs: null, staleAt: null });
  const live = bookFresh({ book: LEVELS, down: false, heardAt: now - 7_000 }, now);
  assert.deepEqual([live.held, live.ageMs, live.top, live.staleAt], [null, 7_000, { bid: 99, ask: 101 }, now - 7_000 + BOOK_QUIET_MS + 1]);
  assert.equal(live.book, LEVELS);
  /* Twelve seconds — the socket's slowest whole book on spot, far past the two seconds the engine gives a click's price — is still live. */
  assert.equal(bookFresh({ book: LEVELS, down: false, heardAt: now - 12_000 }, now).held, null);
  assert.equal(bookFresh({ book: LEVELS, down: false, heardAt: now - BOOK_QUIET_MS }, now).held, null);
  assert.deepEqual([bookFresh({ book: LEVELS, down: false, heardAt: now - BOOK_QUIET_MS - 1 }, now).held, bookFresh({ book: LEVELS, down: false, heardAt: now - BOOK_QUIET_MS - 1 }, now).book], ["STALE", null]);
  assert.equal(bookFresh({ book: LEVELS, down: true, heardAt: now }, now).held, "STALE", "the socket down: stale at once, whatever was heard");
  assert.equal(bookFresh({ book: LEVELS, down: false, heardAt: null }, now).held, "STALE", "never heard: no ground");
  assert.equal(bookFresh({ book: { bids: [], asks: [{ price: 0, size: 1 }] }, down: false, heardAt: now }, now).held, "NO_BOOK", "an empty book is no book");
});

test("what goes with the order: the page's ticket sends nothing without a live book; the terminal's leaves the book to the trade tools' read", () => {
  const now = 2_000_000;
  const live = { book: LEVELS, down: false, heardAt: now - 3_000 };
  const down = { ...live, down: true };
  assert.deepEqual(bookAtSend(live, now), { book: LEVELS, priceAgeMs: 3_000, held: null });
  assert.deepEqual(bookAtSend(down, now), { book: null, priceAgeMs: 3_000, held: "STALE" });
  assert.deepEqual(bookAtSend(null, now), { book: null, priceAgeMs: null, held: "NO_BOOK" });
  assert.deepEqual(bookOrRead(live, now), { book: LEVELS, priceAgeMs: 3_000 });
  for (const held of [down, null, { ...live, heardAt: now - BOOK_QUIET_MS - 5 }]) {
    const out = bookOrRead(held, now);
    /* No `book` key at all: `placeSpot` reads the venue's book of now (`live.book !== undefined` is false). */
    assert.equal("book" in out, false, JSON.stringify(held));
    assert.equal(out.priceAgeMs, null);
  }
});

/* ------------------------------------------------------------------ the page's real feed */

const settle = () => new Promise((resolve) => setImmediate(resolve));
const level = (px, sz = 1) => ({ px: String(px), sz: String(sz), n: 1 });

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

/** Timers on a made-up clock, fired in their order as the clock is moved on. */
function clockTimers(clock) {
  const list = [];
  return {
    setTimer: (run, ms) => {
      const t = { run, at: clock.now + Math.max(0, ms), done: false };
      list.push(t);
      return t;
    },
    clearTimer: (t) => {
      if (t) t.done = true;
    },
    async to(at) {
      for (;;) {
        const due = list.filter((t) => !t.done && t.at <= at).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        clock.now = Math.max(clock.now, due.at);
        due.done = true;
        due.run();
        await settle();
      }
      clock.now = at;
    },
  };
}

/** The feed as the page builds it, with the ladders' registry the page's own (`showBook`, `hearBook`). */
function page(listed, snapshot) {
  const clock = { now: 5_000_000 };
  const timers = clockTimers(clock);
  const ws = fakeWs();
  const socket = new ChartSocket({ open: ws.open, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  const feed = new BookFeed({ socket, market: async (coin) => (coin in listed ? { szDecimals: listed[coin] } : null), snapshot, now: () => clock.now, setTimer: timers.setTimer, clearTimer: timers.clearTimer, hidden: () => false, onVisible: () => () => {} });
  return { clock, timers, ws, feed };
}

/** Twenty levels a side from `px` at `step`, every price off any coarser step when `off` (the venue's own step). */
const side = (px, dir, step, off = 0) => Array.from({ length: 20 }, (_, i) => level(px + dir * (i * step + (dir > 0 ? step : 0)) + off));

test("three ladders on the page and the ticket's book behind one — Hyperliquid's socket as it is, reads that bring nothing new: the ticket never goes dark, the page stays under its ceiling", async () => {
  const reads = [];
  /* Every read answers a book no newer than the socket's: the top stays off it — the worst case for the ladders' pace. */
  const { clock, timers, ws, feed } = page({ "@142": 5, "@151": 4, "@107": 2 }, (coin, grouping) => {
    reads.push({ coin, grouping, at: clock.now });
    return Promise.resolve({ coin, time: 1, levels: [[], []] });
  });
  const releases = [];
  /* The spot page's ladder at a step of 10, the terminal's books of two more pairs, and the ticket's own at the venue's step. */
  releases.push(showBook("@142", "5"), showBook("@151", "full"), showBook("@107", "full"));
  const ticket = [];
  releases.push(hearBook("@142", "full", () => ticket.push(feed.peek("@142", "full"))));
  for (const [coin, grouping] of [["@142", "5"], ["@142", "full"], ["@151", "full"], ["@107", "full"]]) releases.push(feed.hold(coin, grouping, grouping === "full" && coin === "@142" ? (v) => ticket.push(v) : () => {}));
  await settle();
  const w = ws.opened[0];
  w.up();
  const start = clock.now;
  const px = { "@142": 100_000, "@151": 3_000, "@107": 30 };
  const step = { "@142": 1, "@151": 0.1, "@107": 0.001 };
  const wholeBooks = (t) => {
    for (const coin of Object.keys(px)) {
      const p = px[coin];
      const s = step[coin];
      /* The venue's own step: prices off the coarse step, so the grouped entry never takes them for its own. */
      w.say({ channel: "l2Book", data: { coin, time: t, levels: [side(Number((p - s * 3).toFixed(4)), -1, s), side(Number((p + s * 3).toFixed(4)), 1, s)].map((l) => l.map((x) => ({ ...x, px: String(Number(Number(x.px).toFixed(4))) }))) } });
    }
    w.say({ channel: "l2Book", data: { coin: "@142", time: t, levels: [side(99_990, -1, 10), side(100_010, 1, 10)] } });
  };
  wholeBooks(start);
  await settle();
  let dark = 0;
  let notLive = 0;
  /* Three minutes: a whole book every twelve seconds, the top every second, walking away from the whole book and back. */
  for (let ms = 1_000; ms <= 180_000; ms += 1_000) {
    await timers.to(start + ms);
    const n = ms / 1_000;
    if (ms % 12_000 === 0) wholeBooks(start + ms);
    for (const coin of Object.keys(px)) {
      const drift = ((n % 9) - 4) * 4 * step[coin];
      const bid = Number((px[coin] - step[coin] + drift).toFixed(4));
      w.say({ channel: "bbo", data: { coin, time: start + ms, bbo: [level(bid), level(Number((bid + step[coin]).toFixed(4)))] } });
    }
    await settle();
    const view = feed.peek("@142", "full");
    if (bookFresh(view, clock.now).held !== null) dark += 1;
    if (view.age !== "live") notLive += 1;
  }
  assert.equal(dark, 0, "the ticket's button never goes dark by itself on live data");
  assert.ok(notLive > 30, `the ladder's own age turns old as the reads fall behind (${notLive} s of 180): a ticket that waited on it would go dark`);
  for (const from of [start, start + 60_000, start + 119_000]) {
    const minute = reads.filter((r) => r.at > from && r.at <= from + 60_000);
    assert.ok(minute.length <= PAGE_READS_A_MINUTE, `the page's ceiling: ${minute.length} reads a minute`);
    const behind = minute.filter((r) => r.coin === "@142" && r.grouping === "full");
    assert.ok(behind.length <= BEHIND_READS_A_MINUTE, `the ticket's book reads as a book behind a ladder, not as one: ${behind.length}`);
  }
  /* A socket that stops speaking without closing: the ticket goes dark once the venue has been quiet past the limit. */
  const last = clock.now;
  await timers.to(last + BOOK_QUIET_MS - 1_000);
  assert.equal(bookFresh(feed.peek("@142", "full"), clock.now).held, null);
  await timers.to(last + BOOK_QUIET_MS + 1_000);
  const quiet = bookFresh(feed.peek("@142", "full"), clock.now);
  assert.deepEqual([quiet.held, quiet.book], ["STALE", null]);
  for (const release of releases) release();
});

test("a quiet pair — no top moves at all, only the socket's whole book every twelve seconds — stays live", async () => {
  const { clock, timers, ws, feed } = page({ "@230": 0 }, undefined);
  const release = feed.hold("@230", "full", () => {});
  const unheard = hearBook("@230", "full", () => {});
  await settle();
  const w = ws.opened[0];
  w.up();
  const start = clock.now;
  const book = (t) => w.say({ channel: "l2Book", data: { coin: "@230", time: t, levels: [[level(0.00057612, 900_000)], [level(0.00057923, 700_000)]] } });
  book(start);
  let dark = 0;
  for (let ms = 1_000; ms <= 120_000; ms += 1_000) {
    await timers.to(start + ms);
    if (ms % 12_000 === 0) book(start + ms);
    if (bookFresh(feed.peek("@230", "full"), clock.now).held !== null) dark += 1;
  }
  assert.equal(dark, 0);
  release();
  unheard();
});

test("a confirmation open while the socket goes down — the book of the press says live, the book at the confirm is held, and the order takes the confirm's", async () => {
  const { clock, timers, ws, feed } = page({ "@142": 5 }, () => new Promise(() => {}));
  const redrawn = [];
  const release = feed.hold("@142", "full", () => {});
  const unheard = hearBook("@142", "full", () => redrawn.push(feed.peek("@142", "full")));
  await settle();
  const w = ws.opened[0];
  w.up();
  w.say({ channel: "l2Book", data: { coin: "@142", time: clock.now, levels: [side(99_999, -1, 1), side(100_001, 1, 1)] } });
  /* The press: the ticket's book of this moment, as the button's handler closed over it. */
  const pressed = feed.peek("@142", "full");
  assert.equal(bookFresh(pressed, clock.now).held, null);
  /* The confirmation stands open five seconds; the socket goes down in them. */
  await timers.to(clock.now + 2_000);
  w.close();
  assert.equal(redrawn.at(-1)?.down, true, "the ticket hears the socket go down, though nothing new came");
  await timers.to(clock.now + 3_000);
  /* The bug: the press's book, judged at the confirm, still says live — its levels would go with age 3 s. */
  assert.equal(bookFresh(pressed, clock.now).held, null);
  /* The fix: the book read at the confirm (the ticket's ref, the feed's own book now) — nothing goes. */
  const sent = bookAtSend(feed.peek("@142", "full"), clock.now);
  assert.deepEqual([sent.book, sent.held], [null, "STALE"]);
  assert.equal("book" in bookOrRead(feed.peek("@142", "full"), clock.now), false, "the terminal's ticket reads the venue's book instead");
  /* Thirty seconds with the socket up but silent: even the press's book is no longer live, and the engine would stop it. */
  const quiet = page({ "@142": 5 }, () => new Promise(() => {}));
  const r2 = quiet.feed.hold("@142", "full", () => {});
  await settle();
  quiet.ws.opened[0].up();
  quiet.ws.opened[0].say({ channel: "l2Book", data: { coin: "@142", time: quiet.clock.now, levels: [side(99_999, -1, 1), side(100_001, 1, 1)] } });
  const then = quiet.feed.peek("@142", "full");
  await quiet.timers.to(quiet.clock.now + 30_000);
  const late = bookAtSend(quiet.feed.peek("@142", "full"), quiet.clock.now);
  assert.deepEqual([late.held, late.book], ["STALE", null]);
  assert.ok(late.priceAgeMs > BOOK_QUIET_MS);
  assert.equal(bookFresh(then, quiet.clock.now).held, "STALE");
  release();
  unheard();
  r2();
});
