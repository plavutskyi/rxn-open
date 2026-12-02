import assert from "node:assert/strict";
import test from "node:test";

import { parseAccount, parseOpenOrders } from "./info.ts";
import { parseDexFills } from "./dexes.ts";
import {
  bookMid,
  closedEntry,
  closedReturn,
  closes,
  ladderCoinOf,
  ladderOf,
  minuteOf,
  parseStreamBook,
  positionsOf,
  returnOfPnl,
  returnOnMargin,
  shortWallet,
  streamFrame,
} from "./stream.ts";

const USER = "0x00000000000000000000000000000000000000a1";
const T0 = Date.parse("2026-11-13T12:00:00Z");

/** A fill in Hyperliquid's own shape (`userFills`). */
const fill = (o) => ({
  coin: o.coin ?? "BTC",
  px: String(o.px),
  sz: String(o.sz),
  side: o.side,
  time: o.time ?? T0,
  startPosition: String(o.start),
  dir: o.dir,
  closedPnl: String(o.pnl ?? 0),
  hash: `0x${"1".repeat(64)}`,
  oid: o.oid ?? 1,
  crossed: true,
  fee: "0.5",
  builderFee: "0",
  tid: o.tid ?? o.oid ?? 1,
  feeToken: "USDC",
});

/** A dex's `clearinghouseState` with the positions given. */
const state = (positions) => ({
  marginSummary: { accountValue: "25000", totalNtlPos: "0", totalRawUsd: "0", totalMarginUsed: "0" },
  crossMarginSummary: { accountValue: "25000" },
  withdrawable: "20000",
  assetPositions: positions.map((p) => ({
    type: "oneWay",
    position: {
      coin: p.coin,
      szi: String(p.szi),
      entryPx: String(p.entry),
      positionValue: String(Math.abs(p.szi) * p.mark),
      unrealizedPnl: String((p.mark - p.entry) * p.szi),
      returnOnEquity: String(((p.mark - p.entry) * p.szi) / ((Math.abs(p.szi) * p.entry) / p.lev)),
      liquidationPx: null,
      marginUsed: String((Math.abs(p.szi) * p.mark) / p.lev),
      leverage: { type: "cross", value: p.lev },
      cumFunding: { allTime: "0", sinceOpen: "0", sinceChange: "0" },
    },
  })),
});

const book = (coin, bids, asks) => parseStreamBook({ coin, time: T0, levels: [bids.map(([px, sz]) => ({ px: String(px), sz: String(sz), n: 1 })), asks.map(([px, sz]) => ({ px: String(px), sz: String(sz), n: 1 }))] });

test("a position's percent is its return on the margin at the entry — long and short, with and without a leverage", () => {
  assert.equal(returnOnMargin(0.5, 100_000, 101_000, 10), 10, "+1 % at 10× is +10 %");
  assert.equal(returnOnMargin(-0.5, 100_000, 101_000, 10), -10, "a short loses on the same move");
  assert.equal(returnOnMargin(2, 50, 49, null), -2, "without a leverage: the move on the notional");
  assert.equal(returnOnMargin(0, 100, 101, 5), null, "no position, no percent");
  assert.equal(returnOnMargin(1, 0, 101, 5), null, "no entry, no percent");
  assert.equal(returnOfPnl(0.5, 100_000, 500, 10), 10, "Hyperliquid's own P/L on the same base");
});

test("a close's entry is read back from the fill, and its percent is the same return on the leverage it had", () => {
  const longClose = parseDexFills([fill({ px: 101_000, sz: 0.5, side: "A", start: 0.5, dir: "Close Long", pnl: 500 })])[0];
  assert.equal(closes(longClose), true);
  assert.equal(closedEntry(longClose), 100_000, "a sell closes a long: the price less the P/L per coin");
  assert.equal(closedReturn(longClose, 10), 10);
  assert.equal(closedReturn(longClose, null), null, "a close whose leverage the overlay never saw carries no percent");
  const shortClose = parseDexFills([fill({ px: 99_000, sz: 1, side: "B", start: -1, dir: "Close Short", pnl: 1_000 })])[0];
  assert.equal(closedEntry(shortClose), 100_000, "a buy closes a short: the price plus the P/L per coin");
  assert.equal(closedReturn(shortClose, 5), 5);
  // A flip closes 1 BTC and opens 0.5: the P/L and the percent are of the part it closed.
  const flip = parseDexFills([fill({ px: 98_000, sz: 1.5, side: "A", start: 1, dir: "Long > Short", pnl: -2_000 })])[0];
  assert.equal(closedEntry(flip), 100_000);
  assert.equal(closedReturn(flip, 2), -4);
  const open = parseDexFills([fill({ px: 100_000, sz: 1, side: "B", start: 0, dir: "Open Long" })])[0];
  assert.equal(closes(open), false);
  assert.equal(closedEntry(open), null);
});

test("the book — bids highest first, asks lowest first, its middle", () => {
  const b = parseStreamBook({ coin: "BTC", time: 1, levels: [[{ px: "99", sz: "1" }, { px: "100", sz: "2" }], [{ px: "102", sz: "1" }, { px: "101", sz: "3" }]] });
  assert.deepEqual(b.bids.map((l) => l.price), [100, 99]);
  assert.deepEqual(b.asks.map((l) => l.price), [101, 102]);
  assert.equal(bookMid(b), 100.5);
  assert.equal(parseStreamBook({ coin: "BTC", levels: [[]] }), null);
  assert.equal(parseStreamBook(null), null);
});

test("the ladder — levels nearest the price, depth as a share, own orders on their rows or counted past them, the entry", () => {
  const b = book("BTC", [[100, 4], [99, 2], [98, 1]], [[101, 8], [102, 2], [103, 1]]);
  const orders = parseOpenOrders([
    { coin: "BTC", side: "B", limitPx: "99", sz: "0.3", oid: 1, timestamp: T0 + 1 },
    { coin: "BTC", side: "B", limitPx: "99.5", sz: "0.2", oid: 2, timestamp: T0 + 2 },
    { coin: "BTC", side: "A", limitPx: "110", sz: "0.1", oid: 3, timestamp: T0 + 3 },
    { coin: "BTC", side: "B", limitPx: "90", sz: "0.1", oid: 4, timestamp: T0 + 4 },
    { coin: "ETH", side: "B", limitPx: "99", sz: "1", oid: 5, timestamp: T0 + 5 },
  ]);
  const ladder = ladderOf(b, orders, 101.2, false, 3);
  assert.deepEqual(ladder.rows.map((r) => r.price), [103, 102, 101, 100, 99.5, 99, 98], "highest first; an own order between levels gets its own row");
  assert.equal(ladder.rows.find((r) => r.price === 101).depth, 1, "the deepest level shown is 1");
  assert.equal(ladder.rows.find((r) => r.price === 99).depth, 0.25);
  assert.deepEqual(ladder.rows.find((r) => r.price === 99).mine, { side: "buy", count: 1, size: 0.3 });
  assert.equal(ladder.rows.find((r) => r.price === 99.5).book, "bid", "below the middle: the bid side");
  assert.equal(ladder.rows.find((r) => r.price === 99.5).depth, 0, "off the book: no depth");
  assert.equal(ladder.above, 1);
  assert.equal(ladder.below, 1);
  assert.equal(ladder.entry, "in");
  assert.equal(ladder.rows.find((r) => r.entry).price, 101, "the entry marks the nearest row");
  assert.equal(ladderOf(b, [], 120, false, 3).entry, "above");
  const hidden = ladderOf(b, orders, 101.2, true, 3);
  assert.equal(hidden.entry, null, "hidden: no entry, in the rows or past them");
  assert.equal(hidden.rows.some((r) => r.entry), false);
  assert.equal(ladderOf(b, [], 120, true, 3).entry, null);
  assert.equal(ladderOf(b, orders, null, true, 3).rows.find((r) => r.price === 99).mine.size, null, "hidden: how many, never the coins");
  assert.equal(ladderOf(null, orders, null, false), null);
});

test("the ladder's market — the open position traded last, else the largest; flat, the last trade's", () => {
  const positions = positionsOf([parseAccount(state([{ coin: "BTC", szi: 0.1, entry: 100_000, mark: 100_000, lev: 10 }, { coin: "ETH", szi: 1, entry: 3_000, mark: 3_000, lev: 5 }]))]);
  assert.deepEqual(positions.map((p) => p.coin), ["BTC", "ETH"], "the largest value first");
  const fills = parseDexFills([fill({ coin: "SOL", px: 150, sz: 1, side: "B", start: 0, dir: "Open Long", time: T0 + 3 }), fill({ coin: "ETH", px: 3000, sz: 1, side: "B", start: 0, dir: "Open Long", time: T0 + 2 })]);
  assert.equal(ladderCoinOf(positions, fills), "ETH", "SOL is no longer held; ETH was traded last of the open ones");
  assert.equal(ladderCoinOf(positions, []), "BTC");
  assert.equal(ladderCoinOf([], fills), "SOL");
  assert.equal(ladderCoinOf([], []), null);
});

/** One account with a long and a short, trades on both, orders and a book: the frame either way. */
function input(hidden) {
  return {
    hidden,
    address: USER,
    accounts: [
      parseAccount(state([{ coin: "BTC", szi: 0.25, entry: 100_000, mark: 100_400, lev: 10 }])),
      parseAccount(state([{ coin: "xyz:NVDA", szi: -12, entry: 180, mark: 178.2, lev: 4 }])),
    ],
    mids: { BTC: 100_400 },
    fills: parseDexFills([
      fill({ coin: "BTC", px: 100_000, sz: 0.25, side: "B", start: 0, dir: "Open Long", time: T0 + 5_000, oid: 7, tid: 70 }),
      fill({ coin: "ETH", px: 3_030, sz: 2, side: "A", start: 2, dir: "Close Long", pnl: 60, time: T0 + 4_000, oid: 6, tid: 60 }),
      fill({ coin: "ETH", px: 3_000, sz: 2, side: "B", start: 0, dir: "Open Long", time: T0 + 1_000, oid: 5, tid: 50 }),
    ]),
    orders: parseOpenOrders([{ coin: "BTC", side: "A", limitPx: "100500", sz: "0.125", oid: 9, timestamp: T0 }]),
    book: book("BTC", [[100_390, 3], [100_380, 1]], [[100_410, 2], [100_500, 1]]),
    leverages: { ETH: 3 },
  };
}

test("hidden by default — the frame holds the market, the side and the percent, and no size, dollar, price of the account or wallet", () => {
  const frame = streamFrame(input(true));
  assert.equal(frame.hidden, true);
  assert.equal(frame.address, null);
  assert.deepEqual(
    frame.positions.map((p) => [p.coin, p.side, Number(p.pct.toFixed(4))]),
    [["BTC", "long", 4], ["xyz:NVDA", "short", 4]],
    "BTC at the book's middle 100,400: +0.4 % at 10×; NVDA from Hyperliquid's own P/L: +1 % at 4×",
  );
  for (const p of frame.positions) for (const key of ["size", "value", "pnl", "entry", "leverage"]) assert.equal(p[key], null, `${p.coin} ${key}`);
  assert.deepEqual(
    frame.trades.map((t) => [t.coin, t.kind, t.side, t.pct === null ? null : Number(t.pct.toFixed(4))]),
    [["BTC", "open", "long", null], ["ETH", "close", "long", 3], ["ETH", "open", "long", null]],
    "ETH closed +1 % at the 3× it was seen at: +3 %",
  );
  for (const t of frame.trades) for (const key of ["price", "size", "pnl"]) assert.equal(t[key], null, `${t.coin} ${key}`);
  // A trade's moment only to the minute, and its key names no order: neither matches one trade of the public tape.
  assert.deepEqual(frame.trades.map((t) => t.time), [T0, T0, T0], "12:00:05, 12:00:04 and 12:00:01 are all 12:00");
  assert.deepEqual(frame.trades.map((t) => t.key), [`BTC:${T0}:0`, `ETH:${T0}:1`, `ETH:${T0}:0`]);
  assert.equal(minuteOf(T0 + 59_999), T0);
  assert.equal(frame.ladder.coin, "BTC");
  assert.equal(frame.ladder.rows.find((r) => r.mine).mine.size, null);
  assert.equal(frame.ladder.entry, null, "no entry on the ladder");
  assert.equal(frame.ladder.rows.some((r) => r.entry), false);
  // Whatever the frame becomes on its way to the screen, nothing hidden is in it to leak.
  const text = JSON.stringify(frame);
  for (const secret of [USER, USER.slice(2), shortWallet(USER), "0.25", "0.125", "25100", "100000", "180", "3030", "60", String(T0 + 5_000), String(T0 + 4_000), String(T0 + 1_000), ":7:", ":6:", ":5:"]) assert.equal(text.includes(secret), false, `«${secret}» is not in the frame`);
});

test("with the switch off, the frame adds the sizes, the dollars, the prices and the short wallet", () => {
  const frame = streamFrame(input(false));
  assert.equal(frame.address, "0x0000…00a1");
  const btc = frame.positions.find((p) => p.coin === "BTC");
  assert.deepEqual([btc.size, btc.value, btc.pnl, btc.entry, btc.leverage], [0.25, 25_100, 100, 100_000, 10]);
  const close = frame.trades.find((t) => t.kind === "close");
  assert.deepEqual([close.price, close.size, close.pnl], [3_030, 2, 60]);
  assert.deepEqual(frame.trades.map((t) => t.time), [T0 + 5_000, T0 + 4_000, T0 + 1_000], "with the switch off, the exact moment");
  assert.equal(frame.ladder.rows.find((r) => r.mine).mine.size, 0.125);
  assert.equal(frame.ladder.entry, "below", "the entry 100,000 lies under the rows shown");
});

test("one order filled in parts is one trade; the layout says how many", () => {
  const parts = parseDexFills([
    fill({ coin: "BTC", px: 100_000, sz: 0.1, side: "B", start: 0.1, dir: "Open Long", time: T0 + 2, oid: 3, tid: 31 }),
    fill({ coin: "BTC", px: 100_010, sz: 0.1, side: "B", start: 0, dir: "Open Long", time: T0 + 1, oid: 3, tid: 30 }),
    fill({ coin: "ETH", px: 3_000, sz: 1, side: "B", start: 0, dir: "Open Long", time: T0, oid: 2, tid: 20 }),
  ]);
  const frame = streamFrame({ ...input(false), fills: parts, trades: 1 });
  assert.equal(frame.trades.length, 1);
  assert.equal(frame.trades[0].size, 0.2);
});
