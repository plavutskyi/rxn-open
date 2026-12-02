import assert from "node:assert/strict";
import test from "node:test";

import { createTradeTools } from "./tools.ts";
import { spotRest } from "../../prodom/live.ts";
import { ProFeeds } from "../../prodom/feed.ts";
import { BOOK_QUIET_MS } from "../../spot/fresh.ts";

/**
 * What the pro desk's order books ask of the trade tools on spot (`components/trading/ProDomHand.tsx`): an order
 * read again by Hyperliquid's own id after a cancel — what was left of it is all a move places again — and a spot order
 * that carries the age of the book it was clicked on, refused past `BOOK_QUIET_MS` before anything is signed.
 */

test("the trade tools read an order by its id after the cancel: Hyperliquid's «sz» is what was left", async () => {
  const asked = [];
  const statuses = {
    101: { status: "order", order: { order: { coin: "@107", side: "A", limitPx: "40.1", sz: "3.0", oid: 101, timestamp: 1, origSz: "5.0", reduceOnly: false, cloid: null }, status: "canceled", statusTimestamp: 2 } },
    102: { status: "order", order: { order: { coin: "@107", side: "A", limitPx: "40.1", sz: "0.0", oid: 102, timestamp: 1, origSz: "5.0", reduceOnly: false, cloid: null }, status: "filled", statusTimestamp: 2 } },
  };
  const io = {
    user: "0x00000000000000000000000000000000000000a1",
    sign: async () => ({ nonce: 1, signature: { r: "0x1", s: "0x2", v: 27 } }),
    post: async () => ({ status: "err", response: "nothing is sent here" }),
    info: async (body) => {
      asked.push(body);
      if (body.type !== "orderStatus") return null;
      if (body.oid === 103) throw new Error("silent");
      return statuses[body.oid] ?? { status: "unknownOid" };
    },
    now: () => 1_800_000_000_000,
    sleep: async () => undefined,
  };
  const t = createTradeTools({ io, builder: () => null });
  const left = await t.orderByOid(101);
  assert.deepEqual([left.size, left.originalSize, left.status], [3, 5, "canceled"]);
  assert.deepEqual(asked.at(-1), { type: "orderStatus", user: io.user, oid: 101 }, "by Hyperliquid's own id");
  assert.deepEqual(spotRest(left, 5), { place: 3 });
  assert.deepEqual(spotRest(await t.orderByOid(102), 5), { refuse: "MOVE_FILLED" });
  assert.equal(await t.orderByOid(104), null);
  assert.equal(await t.orderByOid(103), undefined);
  assert.equal(await t.orderByOid(0), null, "no id, no read");
});

test("a spot order carries the age of the book it was clicked on: a book silent past BOOK_QUIET_MS sends nothing", async () => {
  /* The age the feed gives: the book's own last word. */
  let now = 1_800_000_000_000;
  const books = new Map();
  const socket = { up: true, heardAt: now, onState: () => () => undefined, pulse: () => () => undefined, hold: (sub, listener) => (books.set(sub.coin, listener), () => books.delete(sub.coin)) };
  const stream = { ring: { forEachSince: (cursor) => cursor }, listen: () => () => undefined };
  const feeds = new ProFeeds({ socket, now: () => now, prints: () => stream });
  feeds.hold("@107", 6);
  books.get("@107")({ coin: "@107", time: now, levels: [[{ px: "39.9", sz: "10", n: 1 }], [{ px: "40.1", sz: "10", n: 1 }]] });
  now += BOOK_QUIET_MS + 5_000;
  socket.heardAt = now;
  const age = feeds.fresh("@107").ageMs;
  assert.equal(age, BOOK_QUIET_MS + 5_000);
  /* The spot ticket's own path with that age: refused before anything is signed. */
  const sent = [];
  const io = {
    user: "0x00000000000000000000000000000000000000a1",
    sign: async () => ({ nonce: 1, signature: { r: "0x1", s: "0x2", v: 27 } }),
    post: async (body) => (sent.push(body.action), { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } } }),
    info: async (body) => (body.type === "spotClearinghouseState" ? { balances: [{ coin: "USDC", token: 0, total: "1000", hold: "0", entryNtl: "0" }, { coin: "HYPE", token: 150, total: "5", hold: "0", entryNtl: "0" }] } : null),
    now: () => now,
    sleep: async () => undefined,
  };
  const t = createTradeTools({ io, builder: () => ({ address: "0x00000000000000000000000000000000000000b1", approvedTenths: 50 }), rates: () => ({ taker: null, maker: null }), spot: true });
  const pair = { asset: 10_107, coin: "@107", base: "HYPE", quote: "USDC", szDecimals: 2 };
  const book = { bids: [{ price: 39.9, size: 10 }], asks: [{ price: 40.1, size: 10 }] };
  const old = await t.placeSpot({ side: "sell", type: "market", amount: { coins: 5 } }, { pair, mid: 40, book, priceAgeMs: age });
  assert.equal(old.ok, false);
  assert.ok(old.problems.includes("STALE"), JSON.stringify(old.problems));
  assert.equal(sent.length, 0, "nothing signed");
  const fresh = await t.placeSpot({ side: "sell", type: "market", amount: { coins: 5 } }, { pair, mid: 40, book, priceAgeMs: 300 });
  assert.deepEqual(fresh.problems, [], "a live book's order goes");
  assert.equal(sent.length, 1);
});
