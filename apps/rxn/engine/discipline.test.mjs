import { test } from "node:test";
import assert from "node:assert/strict";

import { addressOf, DISCIPLINE, disciplineOf, drawdownIn, GUARD_TAG, monthOf, monthStep, monthWindow, NOT_ENOUGH, ordersFromOf, parseTradeKey, receiptOf, stopOfTrade, stopSpansOf, tradeKeyOf, tradesOf, fillsOf } from "./discipline.ts";
import { parseHistory } from "./account-history.ts";

/**
 * A trader's discipline by address: the share of closed trades whose stop stood from the opening, the deepest
 * drawdown, liquidations, trades and period — numbers recounted from Hyperliquid's public answers, never one «score».
 */

const USER = "0x1111111111111111111111111111111111111111";
const MIN = 60_000;
const H = 3_600_000;
const DAY = 24 * H;
const T0 = Date.UTC(2026, 10, 2, 9);

let tid = 1;
/** A fill as `userFillsByTime` writes it. */
function fill({ coin = "BTC", time, side, px, sz, start, fee = 0.1, oid = 1, liq = false }) {
  tid += 1;
  return {
    coin,
    px: String(px),
    sz: String(sz),
    side,
    time,
    startPosition: String(start),
    dir: "",
    closedPnl: "0",
    hash: `0x${tid.toString(16).padStart(64, "0")}`,
    oid,
    crossed: true,
    fee: String(fee),
    tid,
    feeToken: "USDC",
    ...(liq ? { liquidation: { liquidatedUser: USER, markPx: String(px), method: "market" } } : {}),
  };
}

/** A long of `sz` opened at `at` and closed `hold` later: two fills. */
function long({ coin = "BTC", at, hold = H, px = 100, exit = 101, sz = 1, closeOid = 2, liq = false }) {
  return [fill({ coin, time: at, side: "B", px, sz, start: 0, oid: 1 }), fill({ coin, time: at + hold, side: "A", px: exit, sz, start: sz, oid: closeOid, liq })];
}

let oidN = 1000;
/** A row of `historicalOrders`: a stop over a long (a sell), from `from` to `to` with how it ended. */
function stop({ coin = "BTC", from, to, px = 95, sz = 1, status = "canceled", side = "A", type = "Stop Market", reduceOnly = true, tpsl = false, cloid = null, oid }) {
  const id = oid ?? (oidN += 1);
  return {
    order: { coin, side, limitPx: String(px), sz: "0", oid: id, timestamp: from, triggerCondition: "Price below", isTrigger: true, triggerPx: String(px), children: [], isPositionTpsl: tpsl, reduceOnly, orderType: type, origSz: tpsl && sz === null ? "0" : String(sz), tif: null, cloid },
    status,
    statusTimestamp: to,
  };
}

const parsed = (fills) => fillsOf([fills], USER);
const one = (fills) => tradesOf(parsed(fills))[0];

test("an address: 0x and 40 hex, lower case; anything else is null", () => {
  assert.equal(addressOf(" 0xABCDEFabcdef0123456789012345678901234567 "), "0xabcdefabcdef0123456789012345678901234567");
  assert.equal(addressOf("0x123"), null);
  assert.equal(addressOf("vitalik.eth"), null);
  assert.equal(addressOf(42), null);
});

test("a stop placed with the opening and kept to the close stood from the opening; its close was the stop's", () => {
  const fills = long({ at: T0, exit: 95, closeOid: 7001 });
  const orders = [stop({ from: T0, to: T0 + H, status: "filled", oid: 7001 })];
  const t = one(fills);
  const v = stopOfTrade(t, stopSpansOf(orders, T0 + DAY), ordersFromOf(orders));
  assert.equal(v.kind, "from-open");
  assert.equal(v.first, 95);
  const d = disciplineOf({ address: USER, fills: [fills], fillsWhole: true, orders, portfolio: null, window: { from: 0, to: T0 + DAY, month: null }, readAt: T0 + DAY });
  assert.equal(d.recent[0].end, "stop");
  assert.equal(d.recent[0].stop, "from-open");
  assert.equal(d.recent[0].stopPx, 95);
});

test("a stop placed later than a minute after the first fill is late; none at all is none; the Guard is no stop of the trader's", () => {
  const fills = long({ at: T0 });
  const late = [stop({ from: T0 + 5 * MIN, to: T0 + H })];
  assert.equal(stopOfTrade(one(fills), stopSpansOf(late, T0 + DAY), null).kind, "late");
  assert.equal(stopOfTrade(one(fills), stopSpansOf([], T0 + DAY), null).kind, "none");
  const guard = [stop({ from: T0 + 1_000, to: T0 + H, cloid: `${GUARD_TAG}0000000000000001` })];
  assert.equal(stopSpansOf(guard, T0 + DAY)[0].guard, true);
  assert.equal(stopOfTrade(one(fills), stopSpansOf(guard, T0 + DAY), null).kind, "none");
  const within = [stop({ from: T0 + 30_000, to: T0 + H })];
  assert.equal(stopOfTrade(one(fills), stopSpansOf(within, T0 + DAY), null).kind, "from-open", "placed right after the fill, as a page does");
});

test("a take-profit is no stop; an order that does not reduce is no stop; a rejected one never stood", () => {
  const fills = long({ at: T0 });
  const tp = [stop({ from: T0, to: T0 + H, type: "Take Profit Market", px: 110 })];
  assert.equal(stopSpansOf(tp, T0 + DAY).length, 0);
  const open = [stop({ from: T0, to: T0 + H, reduceOnly: false })];
  assert.equal(stopSpansOf(open, T0 + DAY).length, 0);
  const rejected = [stop({ from: T0, to: T0, status: "reduceOnlyRejected" })];
  assert.equal(stopOfTrade(one(fills), stopSpansOf(rejected, T0 + DAY), null).kind, "none");
});

test("a stop for half the position is short; one cancelled midway is a gap; one moved within seconds stood", () => {
  const fills = long({ at: T0, sz: 2 });
  assert.equal(stopOfTrade(one(fills), stopSpansOf([stop({ from: T0, to: T0 + H, sz: 1 })], T0 + DAY), null).kind, "short");
  assert.equal(stopOfTrade(one(fills), stopSpansOf([stop({ from: T0, to: T0 + 10 * MIN, sz: 2 })], T0 + DAY), null).kind, "gap");
  const moved = [stop({ from: T0, to: T0 + 10 * MIN, sz: 2, px: 95 }), stop({ from: T0 + 10 * MIN + 2_000, to: T0 + H, sz: 2, px: 99 })];
  const v = stopOfTrade(one(fills), stopSpansOf(moved, T0 + DAY), null);
  assert.equal(v.kind, "from-open");
  assert.equal(v.first, 95);
  assert.equal(v.last, 99, "the stop moved nearer: the last trigger");
  const tooSlow = [stop({ from: T0, to: T0 + 10 * MIN, sz: 2 }), stop({ from: T0 + 11 * MIN, to: T0 + H, sz: 2 })];
  assert.equal(stopOfTrade(one(fills), stopSpansOf(tooSlow, T0 + DAY), null).kind, "gap");
});

test("the position's own TP/SL closes the whole position whatever its size", () => {
  const fills = long({ at: T0, sz: 3 });
  const tpsl = [stop({ from: T0, to: T0 + H, tpsl: true, sz: null, reduceOnly: true })];
  assert.equal(stopSpansOf(tpsl, T0 + DAY)[0].size, null);
  assert.equal(stopOfTrade(one(fills), stopSpansOf(tpsl, T0 + DAY), null).kind, "from-open");
});

test("an add after the opening must be covered too: a stop sized for the first fill only falls short", () => {
  const fills = [fill({ time: T0, side: "B", px: 100, sz: 1, start: 0 }), fill({ time: T0 + 10 * MIN, side: "B", px: 101, sz: 1, start: 1 }), fill({ time: T0 + H, side: "A", px: 102, sz: 2, start: 2 })];
  assert.equal(stopOfTrade(one(fills), stopSpansOf([stop({ from: T0, to: T0 + H, sz: 1 })], T0 + DAY), null).kind, "short");
  assert.equal(stopOfTrade(one(fills), stopSpansOf([stop({ from: T0, to: T0 + H, sz: 2 })], T0 + DAY), null).kind, "from-open");
});

test("a short is protected by a buy stop", () => {
  const fills = [fill({ time: T0, side: "A", px: 100, sz: 1, start: 0 }), fill({ time: T0 + H, side: "B", px: 98, sz: 1, start: -1 })];
  const t = one(fills);
  assert.equal(t.side, "short");
  assert.equal(stopOfTrade(t, stopSpansOf([stop({ from: T0, to: T0 + H, side: "A", px: 105 })], T0 + DAY), null).kind, "none", "a sell is no stop over a short");
  assert.equal(stopOfTrade(t, stopSpansOf([stop({ from: T0, to: T0 + H, side: "B", px: 105 })], T0 + DAY), null).kind, "from-open");
});

/** An order as Hyperliquid tells it: an `open` row at the moment it was placed, then the row of how it ended. */
const told = (row) => [{ ...row, status: "open", statusTimestamp: row.order.timestamp }, row];

test("an order told twice, as Hyperliquid does: its `open` row is the placing, its last word the end — a stop cancelled long ago covers no later trade", () => {
  // A stop at 110 placed and cancelled two months before the trade (a real account, 08.09 → 11.09, the trade 11.11).
  const old = told(stop({ from: T0 - 64 * DAY, to: T0 - 61 * DAY, px: 110, tpsl: true, sz: null }));
  const fills = long({ at: T0 });
  const spans = stopSpansOf(old, T0 + DAY);
  assert.equal(spans.length, 1);
  assert.equal(spans[0].to, T0 - 61 * DAY, "it ended when it was cancelled, not when the orders were read");
  assert.equal(stopOfTrade(one(fills), spans, null).kind, "none");
  const d = disciplineOf({ address: USER, fills: [fills], fillsWhole: true, orders: old, portfolio: null, window: { from: 0, to: T0 + DAY, month: null }, readAt: T0 + DAY });
  assert.equal(d.recent[0].stop, "none");
  assert.equal(d.recent[0].stopPx, null);
  // Placed with the trade and cancelled midway: a gap, not a stop to the close.
  assert.equal(stopOfTrade(one(fills), stopSpansOf(told(stop({ from: T0, to: T0 + 10 * MIN })), T0 + DAY), null).kind, "gap");
  // Placed with the trade and fired: from the opening, closed by it.
  const fired = told(stop({ from: T0, to: T0 + H, status: "triggered", oid: 7101 }));
  const stopped = long({ at: T0, exit: 95, closeOid: 7101 });
  assert.equal(stopOfTrade(one(stopped), stopSpansOf(fired, T0 + DAY), null).kind, "from-open");
  // Its `open` row alone: it still stands.
  const standing = [{ ...stop({ from: T0, to: T0 }), status: "open" }];
  assert.equal(stopSpansOf(standing, T0 + DAY)[0].to, T0 + DAY);
  assert.equal(stopOfTrade(one(fills), stopSpansOf(standing, T0 + DAY), null).kind, "from-open");
  // A rejected one never stood, whatever its `open` row says.
  assert.equal(stopSpansOf(told(stop({ from: T0, to: T0, status: "reduceOnlyRejected" })), T0 + DAY).length, 0);
});

test("orders older than Hyperliquid keeps: the stop is unknown, said apart and never in the share", () => {
  const orders = Array.from({ length: DISCIPLINE.ordersKept }, (_, i) => stop({ coin: "ETH", from: T0 + 5 * DAY + i, to: T0 + 5 * DAY + i }));
  assert.equal(ordersFromOf(orders), T0 + 5 * DAY);
  assert.equal(ordersFromOf(orders.slice(1)), null, "fewer than kept: every order the account has");
  const fills = long({ at: T0 });
  assert.equal(stopOfTrade(one(fills), stopSpansOf(orders, T0 + 9 * DAY), ordersFromOf(orders)).kind, "unknown");
  const d = disciplineOf({ address: USER, fills: [fills], fillsWhole: true, orders, portfolio: null, window: { from: 0, to: T0 + 9 * DAY, month: null }, readAt: T0 + 9 * DAY });
  assert.equal(d.stops.unknown, 1);
  assert.equal(d.stops.known, 0);
  assert.equal(d.history.whole, false);
  assert.equal(stopOfTrade(one(fills), null, null).kind, "unknown", "orders not read");
});

test("the share needs ten closed trades with a known stop: fewer — not enough fills", () => {
  const fills = [];
  const orders = [];
  for (let i = 0; i < 9; i += 1) {
    fills.push(...long({ at: T0 + i * DAY }));
    if (i % 3 === 0) orders.push(stop({ from: T0 + i * DAY, to: T0 + i * DAY + H }));
  }
  const base = { address: USER, fillsWhole: true, portfolio: null, window: { from: 0, to: T0 + 30 * DAY, month: null }, readAt: T0 + 30 * DAY };
  const nine = disciplineOf({ ...base, fills: [fills], orders });
  assert.equal(nine.trades, 9);
  assert.equal(nine.stops.share, NOT_ENOUGH);
  assert.equal(nine.stops.fromOpen, 3);
  fills.push(...long({ at: T0 + 9 * DAY }));
  orders.push(stop({ from: T0 + 9 * DAY, to: T0 + 9 * DAY + H }));
  const ten = disciplineOf({ ...base, fills: [fills], orders });
  assert.equal(ten.stops.share, 4 / 10);
  assert.deepEqual(ten.stops.without, { late: 0, none: 6, short: 0, gap: 0 });
  assert.equal(ten.period.first, T0);
  assert.equal(ten.period.last, T0 + 9 * DAY + H);
  assert.equal(ten.period.days, 10);
  assert.equal(ten.fills, 20);
  assert.equal(ten.recent.length, DISCIPLINE.recent < 10 ? DISCIPLINE.recent : 10);
  assert.equal(ten.recent[0].openedAt, T0 + 9 * DAY, "newest first");
});

test("a liquidation is counted, and the trade it closed ends as one", () => {
  const fills = [...long({ at: T0, exit: 80, liq: true }), ...long({ at: T0 + DAY })];
  const d = disciplineOf({ address: USER, fills: [fills], fillsWhole: true, orders: [], portfolio: null, window: { from: 0, to: T0 + 9 * DAY, month: null }, readAt: T0 + 9 * DAY });
  assert.equal(d.liquidations, 1);
  const liq = d.recent.find((r) => r.liquidated);
  assert.equal(liq.end, "liquidation");
  assert.ok(liq.net < 0, "the loss is shown as large as any gain");
});

test("open trades are not counted as closed; a trade opened before the fills read is not counted", () => {
  const fills = [fill({ time: T0, side: "A", px: 100, sz: 1, start: 1 }), ...long({ at: T0 + DAY }), fill({ time: T0 + 2 * DAY, side: "B", px: 100, sz: 1, start: 0 })];
  const d = disciplineOf({ address: USER, fills: [fills], fillsWhole: true, orders: [], portfolio: null, window: { from: 0, to: T0 + 9 * DAY, month: null }, readAt: T0 + 9 * DAY });
  assert.equal(d.trades, 1);
  assert.equal(d.open, 1);
});

test("fills that stop short of the window: seen from the oldest read, and only trades opened after it", () => {
  const fills = [...long({ at: T0 }), ...long({ at: T0 + DAY })];
  const d = disciplineOf({ address: USER, fills: [fills], fillsWhole: false, orders: [], portfolio: null, window: { from: 0, to: T0 + 9 * DAY, month: null }, readAt: T0 + 9 * DAY });
  assert.equal(d.history.seenFrom, T0);
  assert.equal(d.history.whole, false);
  assert.equal(d.trades, 2);
});

test("the same fill in two pages is one fill", () => {
  const fills = long({ at: T0 });
  const d = disciplineOf({ address: USER, fills: [fills, fills], fillsWhole: true, orders: [], portfolio: null, window: { from: 0, to: T0 + DAY, month: null }, readAt: T0 + DAY });
  assert.equal(d.trades, 1);
  assert.equal(d.fills, 2);
});

/** `portfolio` as Hyperliquid writes it: each window's account value, PnL line and volume. */
function portfolio(points) {
  const w = (from) => ({ accountValueHistory: points.filter(([t]) => t >= from).map(([t, v]) => [t, String(v)]), pnlHistory: points.filter(([t]) => t >= from).map(([t, , p]) => [t, String(p)]), vlm: "1000" });
  const last = points.at(-1)[0];
  return [["day", w(last - DAY)], ["week", w(last - 7 * DAY)], ["month", w(last - 30 * DAY)], ["allTime", w(0)]];
}

test("the deepest drawdown: the PnL line's deepest fall from a high, in dollars and of the account's value at that high", () => {
  const body = portfolio([
    [T0, 1000, 0],
    [T0 + DAY, 1200, 200],
    [T0 + 2 * DAY, 900, -100],
    [T0 + 3 * DAY, 1100, 100],
  ]);
  const dd = drawdownIn(parseHistory(body), 0, T0 + 3 * DAY);
  assert.equal(dd.usd, 300);
  assert.equal(dd.pct, 300 / 1200);
  assert.equal(dd.peakAt, T0 + DAY);
  assert.equal(dd.lowAt, T0 + 2 * DAY);
  const after = drawdownIn(parseHistory(body), T0 + 2 * DAY, T0 + 3 * DAY);
  assert.equal(after.usd, 0, "from the low on, it only rose");
  assert.equal(after.pct, 0);
  assert.equal(drawdownIn(null, 0, 1), null);
  const flat = drawdownIn(parseHistory(portfolio([[T0, 0, 0], [T0 + DAY, 0, -50]])), 0, T0 + DAY);
  assert.equal(flat.usd, 50);
  assert.equal(flat.pct, 1, "nothing at the high, 50 added and lost: all of it");
  // A new account: empty at its first point, 1 000 in, 300 lost — 30 % of what it had, not «no share».
  const fresh = drawdownIn(parseHistory(portfolio([[T0, 0, 0], [T0 + H, 1000, 0], [T0 + DAY, 700, -300]])), 0, T0 + DAY);
  assert.equal(fresh.pct, 300 / 1000);
  const blank = drawdownIn(parseHistory([["allTime", { accountValueHistory: [], pnlHistory: [[T0, "0"], [T0 + DAY, "-50"]], vlm: "0" }]]), 0, T0 + DAY);
  assert.equal(blank?.pct ?? null, null, "no value read at all: no share of it");
});

test("the drawdown's share counts money added after the high: a top-up lost is no fall of 270 %", () => {
  // 1 100 at the high, 5 000 added, 3 000 lost: of the 6 100 at stake, not of the 1 100 at the high.
  const body = portfolio([
    [T0, 1000, 0],
    [T0 + DAY, 1100, 100],
    [T0 + DAY + H, 6100, 100],
    [T0 + 2 * DAY, 3100, -2900],
  ]);
  const dd = drawdownIn(parseHistory(body), 0, T0 + 2 * DAY);
  assert.equal(dd.usd, 3000);
  assert.equal(dd.pct, 3000 / 6100);
  // A withdrawal after the high adds nothing: the share stays of the value at the high.
  const out = drawdownIn(parseHistory(portfolio([[T0, 1000, 0], [T0 + DAY, 1200, 200], [T0 + DAY + H, 700, 200], [T0 + 2 * DAY, 400, -100]])), 0, T0 + 2 * DAY);
  assert.equal(out.usd, 300);
  assert.equal(out.pct, 300 / 1200);
});

test("months: a calendar month in UTC, its neighbours; a trade's key goes there and back", () => {
  assert.deepEqual(monthWindow("2026-11"), { month: "2026-11", from: Date.UTC(2026, 10, 1), to: Date.UTC(2026, 11, 1) - 1 });
  assert.equal(monthWindow("2026-13"), null);
  assert.equal(monthWindow("1999-01"), null);
  assert.equal(monthStep("2026-01", -1), "2025-12");
  assert.equal(monthStep("2026-12", 1), "2027-01");
  assert.equal(monthOf(T0), "2026-11");
  const key = tradeKeyOf({ coin: "xyz:TSLA", openedAt: T0, closedAt: T0 + H });
  assert.equal(key, `${T0}-${T0 + H}-xyz.TSLA`);
  assert.deepEqual(parseTradeKey(key), { coin: "xyz:TSLA", openedAt: T0, closedAt: T0 + H });
  assert.equal(parseTradeKey(`${T0 + H}-${T0}-BTC`), null, "closed before it opened");
  assert.equal(parseTradeKey("1-2-BTC"), null);
  assert.equal(parseTradeKey(`${T0}-${T0}-../x`), null);
});

test("a month counts the trades that closed in it", () => {
  const fills = [...long({ at: Date.UTC(2026, 9, 31, 22), hold: 4 * H }), ...long({ at: Date.UTC(2026, 9, 20) }), ...long({ at: Date.UTC(2026, 10, 5) })];
  const nov = monthWindow("2026-11");
  const d = disciplineOf({ address: USER, fills: [fills], fillsWhole: true, orders: [], portfolio: null, window: nov, readAt: Date.UTC(2026, 10, 17) });
  assert.equal(d.trades, 2, "the one that closed on 1 Nov counts in November");
  assert.equal(d.window.month, "2026-11");
});

test("a receipt: the trade's fills, fees and funding, its stop and its deepest point against the entry", () => {
  const fills = long({ at: T0, px: 100, exit: 104, sz: 2, closeOid: 9 });
  const orders = [stop({ from: T0, to: T0 + H, px: 95, sz: 2 })];
  const funding = [{ time: T0 + 30 * MIN, delta: { type: "funding", coin: "BTC", usdc: "-0.5", szi: "2", fundingRate: "0.0001" } }];
  const candles = [
    { t: T0, T: T0 + 15 * MIN - 1, s: "BTC", i: "15m", o: "100", c: "99", h: "100.5", l: "97", v: "1", n: 1 },
    { t: T0 + 15 * MIN, T: T0 + 30 * MIN - 1, s: "BTC", i: "15m", o: "99", c: "103", h: "103", l: "98.5", v: "1", n: 1 },
    { t: T0 + 2 * H, T: T0 + 2 * H + 15 * MIN - 1, s: "BTC", i: "15m", o: "104", c: "80", h: "104", l: "80", v: "1", n: 1 },
  ];
  const r = receiptOf({ address: USER, key: { coin: "BTC", openedAt: T0, closedAt: T0 + H }, fills: [fills], orders, funding, candles, interval: "15m", readAt: T0 + DAY });
  assert.equal(r.side, "long");
  assert.equal(r.pnl, 8);
  assert.ok(Math.abs(r.fees - 0.2) < 1e-12);
  assert.equal(r.funding, -0.5);
  assert.ok(Math.abs(r.net - 7.3) < 1e-9);
  assert.ok(Math.abs(r.netPct - 7.3 / 200) < 1e-12);
  assert.equal(r.stop.kind, "from-open");
  assert.equal(r.drawdown.px, 97, "the candle after the close is not the trade's");
  assert.ok(Math.abs(r.drawdown.pct - 0.03) < 1e-12);
  assert.ok(Math.abs(r.drawdown.usd - 6) < 1e-9);
  assert.equal(r.fills.length, 2);
  assert.equal(r.key, `${T0}-${T0 + H}-BTC`);
  assert.equal(receiptOf({ address: USER, key: { coin: "BTC", openedAt: T0 + 1, closedAt: T0 + H }, fills: [fills], orders, funding, candles, interval: "15m", readAt: T0 + DAY }), null, "no such trade");
  const blind = receiptOf({ address: USER, key: { coin: "BTC", openedAt: T0, closedAt: T0 + H }, fills: [fills], orders: null, funding: null, candles: [], interval: "15m", readAt: T0 + DAY });
  assert.equal(blind.drawdown, null, "no candles: no depth, never a guess");
  assert.equal(blind.funding, null);
  assert.equal(blind.stop.kind, "unknown");
});

test("the rule's numbers are the ones the pages say", () => {
  assert.equal(DISCIPLINE.minTrades, 10);
  assert.equal(DISCIPLINE.stopWithinMs, 60_000);
  assert.equal(DISCIPLINE.stopGapMs, 5_000);
  assert.equal(NOT_ENOUGH, "not enough fills");
});
