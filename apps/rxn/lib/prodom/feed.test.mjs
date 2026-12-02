import assert from "node:assert/strict";
import test from "node:test";
import { tradedRows } from "../../engine/prodom.ts";
import { TradeStream } from "../trades/stream.ts";
import { deskBus } from "../desklink/bus.ts";
import { DEEP_GONE_MS, OWN_READ_MS, ProFeeds, holdOver, ownBook } from "./feed.ts";
import { BookFeed } from "../book/feed.ts";
import { readFileSync } from "node:fs";

/**
 * The order book's feed on the desk's one pipeline of trades: its prints come from the same stream's buffer the tape and
 * the clusters read (one subscription of a coin's trades for every window), and its freshness is the book's own word —
 * a print never makes an old book fresh.
 */

const T0 = 1_793_661_000_000;
let tid = 1;
const trade = (t, price, size, side = "buy", coin = "ETH") => ({ id: tid++, coin, t, px: String(price), sz: String(size), price, size, side, hash: null });

function rig() {
  const r = { now: T0, books: new Map(), tradeHolds: 0, listeners: new Map() };
  /* The page's one socket as the book holds it: the book's subscription, its pulse and its life. */
  r.socket = {
    up: true,
    heardAt: T0,
    onState: () => () => undefined,
    pulse: () => () => undefined,
    hold: (sub, listener) => {
      r.books.set(sub.coin, listener);
      return () => r.books.delete(sub.coin);
    },
  };
  /* The desk's one trade stream of a coin: held once, whatever reads it. */
  r.streams = new Map();
  r.stream = (coin) => {
    let s = r.streams.get(coin);
    if (!s) {
      s = new TradeStream(coin, {
        hold: (c, listener) => {
          r.tradeHolds += 1;
          r.listeners.set(c, listener);
          return () => r.listeners.delete(c);
        },
        recent: async () => [],
        now: () => r.now,
        setTimer: () => 0,
        clearTimer: () => undefined,
      });
      r.streams.set(coin, s);
    }
    return s;
  };
  r.feeds = new ProFeeds({ socket: r.socket, now: () => r.now, prints: r.stream });
  r.trades = (coin, list) => r.listeners.get(coin)?.(list);
  r.book = (coin, bids, asks) => {
    r.socket.heardAt = r.now;
    r.books.get(coin)?.({ coin, time: r.now, levels: [bids.map(([px, sz]) => ({ px: String(px), sz: String(sz), n: 1 })), asks.map(([px, sz]) => ({ px: String(px), sz: String(sz), n: 1 }))] });
  };
  return r;
}

test("the book's prints are the desk's one stream: the tape reading the same buffer sees the same trades, the venue is asked once", () => {
  const r = rig();
  const release = r.feeds.hold("ETH", 2, 60_000, 60_000);
  /* The tape window of the same market: its own cursor on the same buffer. */
  const stream = r.stream("ETH");
  const tapeSaw = [];
  let cursor = 0;
  const stop = stream.listen(() => {
    cursor = stream.ring.forEachSince(cursor, (t) => tapeSaw.push(t.id));
  });
  r.trades("ETH", [trade(T0 + 1, 3012.3, 0.5, "buy"), trade(T0 + 2, 3012.1, 1.2, "sell"), trade(T0 + 3, 3012.3, 0.25, "buy")]);
  assert.equal(r.tradeHolds, 1, "one subscription of ETH's trades for the book and the tape");
  const view = r.feeds.read("ETH", 60_000);
  assert.equal(view.recent.length, 3);
  assert.deepEqual(view.recent.map((p) => p.side), ["buy", "sell", "buy"]);
  assert.equal(tapeSaw.length, 3, "the tape heard the same three");
  const rows = tradedRows(view.session, 2, { units: 1, decimals: 1 });
  assert.deepEqual(rows.get(30123), { buy: 0.75, sell: 0 });
  assert.deepEqual(rows.get(30121), { buy: 0, sell: 1.2 });
  /* The cluster columns: the frame's candle holds the same prints. */
  const [candle] = r.feeds.candles("ETH", 60_000, 1);
  assert.equal(candle.start, Math.floor(T0 / 60_000) * 60_000);
  assert.deepEqual(tradedRows(candle.rows, 2, { units: 1, decimals: 1 }).get(30123), { buy: 0.75, sell: 0 });
  /* A trade heard twice (the socket's first message repeats the latest) counts once. */
  r.trades("ETH", [trade(T0 + 4, 3012.5, 1, "buy")].map((x) => ({ ...x, id: 1 })));
  assert.equal(r.feeds.read("ETH", 60_000).recent.length, 3);
  stop();
  release();
});

test("freshness is the book's own word: prints never make a silent book fresh", () => {
  const r = rig();
  r.feeds.hold("ETH", 2);
  r.trades("ETH", [trade(T0 + 1, 3012.3, 0.5)]);
  assert.equal(r.feeds.fresh("ETH").state, "none", "trades alone: no book yet");
  r.book("ETH", [[3012.2, 1]], [[3012.3, 1]]);
  assert.equal(r.feeds.fresh("ETH").state, "live");
  /* The book falls silent while trades keep coming (and the socket keeps hearing them). */
  for (let i = 1; i <= 20; i += 1) {
    r.now = T0 + i * 1_000;
    r.socket.heardAt = r.now;
    r.trades("ETH", [trade(r.now, 3012.3, 0.1)]);
  }
  const fresh = r.feeds.fresh("ETH");
  assert.equal(fresh.state, "stale", "20 s without the book: stale, whatever the trades say");
  assert.ok(fresh.ageMs >= 19_000);
});

test("a wall come or gone in the book is said once on the desk's bus for the alerts", () => {
  const r = rig();
  const heard = [];
  const stop = deskBus.on("density", (e) => heard.push(`${e.side} ${e.price} ${e.state}`));
  r.feeds.hold("BTC", 0);
  r.feeds.hold("BTC", 0);
  r.book("BTC", [[100_000, 0.1], [99_990, 0.1], [99_980, 0.1]], [[100_010, 0.1], [100_020, 0.1]]);
  r.now += 2_500;
  r.book("BTC", [[100_000, 0.1], [99_990, 30], [99_980, 0.1]], [[100_010, 0.1], [100_020, 0.1]]);
  assert.deepEqual(heard, ["bid 99990 appear"], "two books of BTC, one word");
  stop();
});

test("a book's cluster frame switched: the new span is held before the old is let go — the book stays subscribed, the session keeps its volume", () => {
  const r = rig();
  let subscribed = 0;
  let dropped = 0;
  const hold = r.socket.hold;
  r.socket.hold = (sub, listener) => {
    subscribed += 1;
    const stop = hold(sub, listener);
    return () => {
      dropped += 1;
      stop();
    };
  };
  r.feeds = new ProFeeds({ socket: r.socket, now: () => r.now, prints: r.stream });
  /* The book on ETH at 5m: a book, and the session's prints. */
  let held = holdOver(null, () => r.feeds.hold("ETH", 2, 5 * 60_000, 5 * 60_000));
  r.book("ETH", [[3012.2, 1]], [[3012.3, 1]]);
  r.trades("ETH", [trade(T0 + 1, 3012.3, 0.5, "buy"), trade(T0 + 2, 3012.2, 1.2, "sell")]);
  const session = () => tradedRows(r.feeds.read("ETH", 15 * 60_000)?.session ?? new Map(), 2, { units: 1, decimals: 1 });
  assert.deepEqual(session().get(30123), { buy: 0.5, sell: 0 });
  /* 5m → 15m → 1m: one subscription of the book all along, the session's volume and the book kept. */
  held = holdOver(held, () => r.feeds.hold("ETH", 2, 15 * 60_000, 15 * 60_000));
  held = holdOver(held, () => r.feeds.hold("ETH", 2, 60_000, 60_000));
  assert.equal(subscribed, 1, "the book is asked for once");
  assert.equal(dropped, 0, "never let go between the frames");
  assert.equal(r.feeds.fresh("ETH").state, "live", "no moment without a book");
  assert.deepEqual(session().get(30123), { buy: 0.5, sell: 0 }, "the session's volume lives through the switch");
  assert.deepEqual(session().get(30122), { buy: 0, sell: 1.2 });
  assert.equal(r.feeds.candles("ETH", 5 * 60_000, 1).length, 0, "the old frame let go: its candles gone");
  /* The window closed: let go, and the book with it. */
  held();
  assert.equal(dropped, 1);
  assert.equal(r.feeds.read("ETH"), null);
  /* The way it was: let go first, then hold — the book dropped, the session counted from nothing. */
  const old = r.feeds.hold("ETH", 2, 5 * 60_000, 5 * 60_000);
  r.trades("ETH", [trade(T0 + 3, 3012.3, 0.25, "buy")]);
  old();
  const next = r.feeds.hold("ETH", 2, 15 * 60_000, 15 * 60_000);
  assert.equal(dropped, 2, "released before held: the book's subscription went");
  assert.equal(r.feeds.fresh("ETH").state, "none", "and a moment with no book");
  next();
});

test("the order book holds its market through holdOver: the frame's effect never releases before it holds", () => {
  const pro = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");
  assert.match(pro, /marketHold\.current = holdOver\(marketHold\.current, \(\) => feeds\.hold\(market\.coin, market\.decimals, clusterMs, clusterMs\)\);\n  \}, \[feeds, market\.coin, market\.decimals, clusterMs\]\);/);
  assert.match(pro, /useEffect\(\n    \(\) => \(\) => \{\n      marketHold\.current\?\.\(\);\n      marketHold\.current = null;\n    \},\n    \[\],\n  \);/, "let go once, when the window closes");
  assert.doesNotMatch(pro, /useEffect\(\(\) => feeds\.hold\(/, "no effect that lets go of the market before the next frame holds it");
});

test("a deeper book: one coarse book a grouping beside the own, laid past where the own book ends, and never taken for the own", () => {
  const r = rig();
  const deeps = new Map();
  let asked = 0;
  r.feeds = new ProFeeds({
    socket: r.socket,
    now: () => r.now,
    prints: r.stream,
    deep: (coin, grouping, listener) => {
      asked += 1;
      deeps.set(`${coin}|${grouping}`, listener);
      return () => deeps.delete(`${coin}|${grouping}`);
    },
  });
  const release = r.feeds.hold("BTC", 0);
  /* Nothing for a market no window holds. */
  r.feeds.holdDeep("ETH", "4", "perp", 5)();
  assert.equal(asked, 0);
  const a = r.feeds.holdDeep("BTC", "4", "perp", 5);
  const b = r.feeds.holdDeep("BTC", "4", "perp", 5);
  assert.equal(asked, 1, "two windows, one coarse book");
  /* The own book: 97,123 down to 97,104 and 97,124 up — twenty bids, a full side. */
  const bids = Array.from({ length: 20 }, (_, i) => [97_123 - i, 1]);
  r.book("BTC", bids, [[97_124, 1]]);
  deeps.get("BTC|4")({ bids: [{ price: 97_120, size: 4 }, { price: 97_100, size: 8 }, { price: 97_090, size: 5 }], asks: [{ price: 97_130, size: 1 }] });
  let view = r.feeds.read("BTC", undefined, "4");
  assert.deepEqual(view.deepBids, [{ price: 97_100, size: 2 }, { price: 97_090, size: 5 }]);
  assert.deepEqual(view.deepAsks, [], "a short side of the own book is the whole side");
  /* Without the grouping asked, no deep levels. */
  assert.deepEqual(r.feeds.read("BTC").deepBids, []);
  /* The coarse book's own message on the socket (named by its market alone) is not the own book. */
  const before = r.feeds.read("BTC").bids[0].price;
  r.book("BTC", [[97_120, 4], [97_110, 10]], [[97_130, 7]]);
  assert.equal(r.feeds.read("BTC").bids[0].price, before);
  /* An own book of the moment still is. */
  r.book("BTC", [[97_125, 1]], [[97_126, 1]]);
  assert.equal(r.feeds.read("BTC").bids[0].price, 97_125);
  /* An old coarse book is not laid. */
  r.book("BTC", bids, [[97_124, 1]]);
  r.now += 31_000;
  r.book("BTC", bids, [[97_124, 1]]);
  view = r.feeds.read("BTC", undefined, "4");
  assert.deepEqual(view.deepBids, []);
  a();
  assert.equal(deeps.size, 1, "held while one window holds it");
  b();
  assert.equal(deeps.size, 0, "let go by the last");
  release();
});

test("a coarse grouping let go still speaks a while on the socket: its messages are never the own book's till it is quiet", () => {
  const r = rig();
  r.feeds = new ProFeeds({ socket: r.socket, now: () => r.now, prints: r.stream, deep: () => () => undefined });
  const release = r.feeds.hold("BTC", 0);
  const bids = Array.from({ length: 20 }, (_, i) => [97_123 - i, 1]);
  r.book("BTC", bids, [[97_124, 1]]);
  /* «Deeper book» on, then off (or the book closed while a chart of BTC stays): the page's book feed keeps the grouped
     subscription heard for a while, and the socket names a book by its market alone. */
  r.feeds.holdDeep("BTC", "4", "perp", 5)();
  r.now += 5_000;
  r.book("BTC", [[97_120, 4], [97_110, 10]], [[97_130, 7]]);
  assert.equal(r.feeds.read("BTC").bids[0].price, 97_123, "the old rule: the coarse levels at once became the own book — a jumping ladder, made-up walls");
  assert.equal(r.feeds.read("BTC").bids.length, 20);
  /* Its own book still speaks meanwhile. */
  r.book("BTC", [[97_125, 1]], [[97_126, 1]]);
  assert.equal(r.feeds.read("BTC").bids[0].price, 97_125);
  /* Quiet at last: a message on the step of «4» is the own book's again (a thin market's own book may be). */
  r.now += DEEP_GONE_MS;
  r.book("BTC", [[97_120, 4]], [[97_130, 7]]);
  assert.equal(r.feeds.read("BTC").bids[0].price, 97_120);
  assert.equal(DEEP_GONE_MS, 11_000, "the book feed's eight seconds, and three for its last messages");
  release();
});

/* ------------------------------------------------ the own book from the page's book feed -- */

const wire = (rows) => rows.map(([px, sz]) => ({ px: String(px), sz: String(sz), n: 1 }));

/** The page's book feed on a socket of its own: the whole book and the top as the venue sends them. */
function pageRig(r) {
  const holds = new Map();
  const socket = {
    up: true,
    heardAt: T0,
    onState: () => () => undefined,
    pulse: () => () => undefined,
    hold: (sub, listener) => {
      holds.set(`${sub.type}|${sub.coin}`, listener);
      return () => holds.delete(`${sub.type}|${sub.coin}`);
    },
  };
  const page = new BookFeed({ socket, market: async () => ({ szDecimals: 5 }), now: () => r.now, setTimer: () => 0, clearTimer: () => undefined, hidden: () => false, onVisible: () => () => undefined });
  let released = 0;
  const source = (coin, listener) => {
    const stop = page.hold(coin, "full", (view) => listener(ownBook(view)));
    return () => {
      released += 1;
      stop();
    };
  };
  return {
    holds,
    source,
    released: () => released,
    whole: (coin, bids, asks) => holds.get(`l2Book|${coin}`)?.({ coin, time: r.now, levels: [wire(bids), wire(asks)] }),
    top: (coin, bid, ask) => holds.get(`bbo|${coin}`)?.({ coin, time: r.now, bbo: [wire([bid])[0], wire([ask])[0]] }),
  };
}

test("the own book is the page's book feed's: its best prices move with every top, between two whole books", async () => {
  const r = rig();
  const page = pageRig(r);
  const feeds = new ProFeeds({ socket: r.socket, now: () => r.now, prints: r.stream, book: page.source });
  const release = feeds.hold("BTC", 0, 60_000, 60_000);
  /* The venue names the market, then the book is asked — on the page's feed, never a second time on the feed's own socket. */
  await new Promise((done) => setImmediate(done));
  assert.equal(r.books.has("BTC"), false, "no whole book of its own beside the page's");
  assert.equal(page.holds.has("l2Book|BTC") && page.holds.has("bbo|BTC"), true, "the whole book and the top, once, on the page's feed");
  assert.equal(feeds.fresh("BTC").state, "none", "no word yet");

  page.whole("BTC", [[60_200, 1], [60_199, 2], [60_198, 3]], [[60_201, 1], [60_202, 2], [60_203, 3], [60_204, 4]]);
  let view = feeds.read("BTC", 60_000);
  assert.deepEqual(view.bids.map((l) => l.price), [60_200, 60_199, 60_198]);
  assert.deepEqual(view.asks.map((l) => l.price), [60_201, 60_202, 60_203, 60_204]);
  assert.equal(view.lastAt, T0);
  const version = view.version;

  /* Four hundred milliseconds on the price is two dollars up: the old rule waited twelve seconds for the next whole book. */
  r.now += 400;
  page.top("BTC", [60_202, 0.5], [60_203, 0.7]);
  view = feeds.read("BTC", 60_000);
  assert.deepEqual(view.bids.map((l) => [l.price, l.size]), [[60_202, 0.5], [60_200, 1], [60_199, 2], [60_198, 3]], "the best bid is the top's; the bids under it stand");
  assert.deepEqual(view.asks.map((l) => [l.price, l.size]), [[60_203, 0.7], [60_204, 4]], "the asks the price went through are gone, the best is the top's with its size");
  assert.equal(view.bookTime, T0 + 400);
  assert.equal(view.lastAt, T0 + 400, "the venue spoke of the book: its top");
  assert.ok(view.version > version, "a window draws again");
  assert.equal(feeds.fresh("BTC").state, "live");

  /* The next whole book stands as it comes. */
  r.now += 600;
  page.whole("BTC", [[60_202, 1.5], [60_201, 2]], [[60_203, 0.2], [60_204, 4]]);
  view = feeds.read("BTC", 60_000);
  assert.deepEqual(view.bids.map((l) => [l.price, l.size]), [[60_202, 1.5], [60_201, 2]]);
  assert.equal(view.asks[0].size, 0.2);

  release();
  assert.equal(page.released(), 1, "let go with the market's last window");
  assert.equal(feeds.read("BTC"), null);
});

test("the page's book as the ladder draws it: the kept levels while they are fresh, only what is known once they stood too long", () => {
  const level = (price, size) => ({ price, size, orders: 1 });
  const shown = { coin: "BTC", time: T0 + 5, bids: [level(60_202, 0.5), level(60_200, 1)], asks: [level(60_203, 0.7), level(60_204, 4)] };
  const known = { coin: "BTC", time: T0 + 5, bids: [level(60_202, 0.5)], asks: [level(60_203, 0.7)], partial: { bids: true, asks: true } };
  const view = (age) => ({ coin: "BTC", grouping: "full", szDecimals: 5, book: known, shown, top: null, depthAt: T0, cut: false, age, down: false, heardAt: T0 + 7 });
  assert.deepEqual(ownBook(view("live")), { bids: [{ price: 60_202, size: 0.5 }, { price: 60_200, size: 1 }], asks: [{ price: 60_203, size: 0.7 }, { price: 60_204, size: 4 }], time: T0 + 5, heardAt: T0 + 7 });
  assert.equal(ownBook(view("old")).bids.length, 2, "a few seconds old: still drawn");
  assert.deepEqual(ownBook(view("gone")).bids, [{ price: 60_202, size: 0.5 }], "ten seconds with no whole book: the top alone is known");
  assert.equal(ownBook({ ...view("live"), shown: { ...shown, time: 0 } }).time, null);
});

test("the page's feeds read the own book from the page's book feed, two seconds apart", () => {
  const src = readFileSync(new URL("./feed.ts", import.meta.url), "utf8");
  assert.match(src, /shared \?\?= new ProFeeds\(\{ book: pageBook, candles: pageCandles \}\);/);
  assert.match(src, /const unshow = showBook\(coin, 'full', /, "a ladder on screen: said again when its kept levels turn old");
  assert.match(src, /const paced = paceBook\(coin, OWN_READ_MS\);/, "read whatever its top: a wall behind a still top is seen too");
  assert.equal(OWN_READ_MS, 2_000, "the coarse book beside it is read at the same pace: a second apart the two met the venue's 429");
});

test("bbo-trimmed 20-level side preserves cutBids so deep bids never disappear into a blank void", async () => {
  const r = rig();
  const page = pageRig(r);
  const deeps = new Map();
  const feeds = new ProFeeds({
    socket: r.socket,
    now: () => r.now,
    prints: r.stream,
    book: page.source,
    deep: (coin, grouping, listener) => {
      deeps.set(`${coin}|${grouping}`, listener);
      return () => deeps.delete(`${coin}|${grouping}`);
    },
  });
  const release = feeds.hold("BTC", 0, 60_000, 60_000);
  await new Promise((done) => setImmediate(done));
  const stopDeep = feeds.holdDeep("BTC", "4", "perp", 5);
  /* 20 full bids on BTC: 68147 down to 68128 */
  const bids = Array.from({ length: 20 }, (_, i) => [68_147 - i, 1]);
  const asks = Array.from({ length: 20 }, (_, i) => [68_148 + i, 1]);
  page.whole("BTC", bids, asks);
  deeps.get("BTC|4")({
    bids: [{ price: 68_140, size: 10 }, { price: 68_130, size: 10 }, { price: 68_120, size: 15 }, { price: 68_110, size: 25 }, { price: 68_100, size: 30 }],
    asks: [{ price: 68_150, size: 10 }, { price: 68_170, size: 20 }],
  });
  /* Fast drop: bbo moves down $3, trimming own.bids from 20 down to 17 levels! */
  r.now += 200;
  page.top("BTC", [68_144, 0.5], [68_145, 0.5]);
  const view = feeds.read("BTC", 60_000, "4");
  assert.ok(view.bids.length < 20, "bbo trimmed top bids below 20");
  assert.equal(view.cutBids, true, "raw depth remembered per side");
  assert.ok(view.deepBids.some((l) => l.price === 68_110 && l.size === 25), "deep bids stay intact below own edge");
  assert.ok(view.deepBids.some((l) => l.price === 68_100 && l.size === 30));
  stopDeep();
  release();
});

test("historical candle backfill populates past cluster columns immediately while live ticks take priority", async () => {
  const r = rig();
  const frameMs = 300_000;
  const nowSlot = Math.floor(T0 / frameMs) * frameMs;
  const feeds = new ProFeeds({
    socket: r.socket,
    now: () => r.now,
    prints: r.stream,
    candles: async () => [
      { start: nowSlot - 2 * frameMs, open: 68_100, high: 68_130, low: 68_090, close: 68_125, volume: 120 },
      { start: nowSlot - frameMs, open: 68_125, high: 68_150, low: 68_120, close: 68_145, volume: 80 },
      { start: nowSlot, open: 68_145, high: 68_160, low: 68_140, close: 68_155, volume: 40 },
    ],
  });
  const release = feeds.hold("BTC", 0, frameMs, frameMs);
  await new Promise((done) => setImmediate(done));
  const cols = feeds.candles("BTC", frameMs, 3);
  assert.equal(cols.length, 3);
  assert.ok(cols[0].rows.size > 0 && cols[0].estimated === true, "older candle backfilled immediately");
  assert.ok(cols[1].rows.size > 0 && cols[1].estimated === true);
  /* Live trade in current candle overrides backfill with exact tick data */
  r.trades("BTC", [trade(T0 + 5, 68_150, 2.5, "buy", "BTC")]);
  const colsAfter = feeds.candles("BTC", frameMs, 3);
  assert.equal(colsAfter[2].estimated, false, "live tick data supersedes estimate");
  assert.equal(colsAfter[2].rows.get(68_150)?.buy, 2.5);
  release();
});
