import { test } from "node:test";
import assert from "node:assert/strict";

import {
  CANDLE_INTERVALS,
  HISTORY_DEPTH,
  RESOLUTIONS,
  decimalOf,
  decimalsAt,
  hasOlder,
  historyWindow,
  instrumentOf,
  intervalOf,
  parseCandle,
  parseCandles,
  parseTrades,
  periodMs,
  priceRule,
  secondSpanOf,
  statusOf,
  stepAt,
  takers,
} from "./hyperliquid.ts";

// Shapes as the venue sent them on 31.10 (`candleSnapshot` for xyz:XYZ100 and the socket's `trades`).
const XYZ_CANDLE = { t: 1793437200000, T: 1793440799999, s: "xyz:XYZ100", i: "1h", o: "28455.0", c: "28494.0", h: "28499.0", l: "28455.0", v: "54.3427", n: 458 };
const HASH = "0x46e5045f7ebbf40f485e0447c281a401ad01024519bf12e1eaadafb23dbfcdf9";
const trade = (over) => ({ coin: "BTC", side: "B", px: "77574.0", sz: "0.5", time: 1_000, hash: HASH, tid: 1, users: ["0xa", "0xb"], ...over });

test("the intervals the venue serves fit the contract: seconds from trades, minutes to a day from candles, no week or month", () => {
  assert.deepEqual(CANDLE_INTERVALS.map(([i]) => i), ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "8h", "12h", "1d"]);
  assert.equal(RESOLUTIONS[0].unit, "second");
  assert.equal(intervalOf({ kind: "time", unit: "hour", span: 4 }), "4h");
  assert.equal(intervalOf({ kind: "time", unit: "day", span: 1 }), "1d");
  assert.equal(intervalOf({ kind: "time", unit: "week", span: 1 }), null);
  assert.equal(intervalOf({ kind: "time", unit: "second", span: 1 }), null, "seconds are built from trades");
  assert.equal(intervalOf({ kind: "tick", trades: 100 }), null);
  assert.equal(secondSpanOf({ kind: "time", unit: "second", span: 5 }), 5);
  assert.equal(secondSpanOf({ kind: "time", unit: "second", span: 30 }), null);
  assert.equal(periodMs({ kind: "time", unit: "minute", span: 15 }), 900_000);
  assert.equal(periodMs({ kind: "range", range: "1" }), null);
});

test("the price step follows Hyperliquid's rule: five significant figures, at most six decimals less the size decimals", () => {
  assert.deepEqual(priceRule(5), { significant: 5, max_decimals: 1, integers_always: true });
  assert.equal(stepAt(77_574, 5), "1", "BTC trades in whole dollars");
  assert.equal(stepAt(3_512.3, 4), "0.1");
  assert.equal(stepAt(28_459, 4), "1");
  assert.equal(stepAt(64.644, 2), "0.001");
  assert.equal(stepAt(0.005015, 0), "0.000001", "kPEPE: six decimals is the venue's limit");
  assert.equal(decimalsAt(0.000012345, 0), 6);
  assert.equal(decimalsAt(Number.NaN, 2), 2);
  assert.equal(decimalOf(12.3400, 6), "12.34");
  assert.equal(decimalOf(100, 2), "100");
  assert.equal(decimalOf(1e-7, 4), "0");
  assert.equal(decimalOf(-1, 2), "0");
});

test("a candle keeps the venue's decimal strings and its shape; anything else is no candle", () => {
  assert.deepEqual(parseCandle(XYZ_CANDLE), { t: 1793437200000, o: "28455.0", h: "28499.0", l: "28455.0", c: "28494.0", v: "54.3427", turnover: null, trades: 458 });
  // A high under the close is lifted to it: the bar keeps its shape.
  assert.equal(parseCandle({ ...XYZ_CANDLE, h: "28490.0" }).h, "28494.0");
  assert.equal(parseCandle({ ...XYZ_CANDLE, l: "28460.0" }).l, "28455.0");
  for (const bad of [null, {}, { ...XYZ_CANDLE, o: "1e5" }, { ...XYZ_CANDLE, c: "-1" }, { ...XYZ_CANDLE, o: "0" }, { ...XYZ_CANDLE, t: "x" }]) assert.equal(parseCandle(bad), null);
  assert.equal(parseCandle({ ...XYZ_CANDLE, v: null }).v, null, "no size is null, never zero");
  const bars = parseCandles([{ ...XYZ_CANDLE, t: 3 }, { ...XYZ_CANDLE, t: 1 }, { ...XYZ_CANDLE, t: 3, c: "28495.0" }, "junk"]);
  assert.deepEqual(bars.map((b) => [b.t, b.c]), [[1, "28494.0"], [3, "28495.0"]], "oldest first, each open once, the newest copy kept");
  assert.deepEqual(parseCandles({}), []);
});

test("trades: the taker's side (B bought), the venue's price string, the taker's transaction; junk left out", () => {
  const [a, b] = parseTrades([trade({ tid: 2, time: 2_000, side: "A" }), trade({}), trade({ px: "1e3" }), trade({ sz: "0" }), { coin: 1 }, null]);
  assert.deepEqual(a, { id: 1, coin: "BTC", t: 1_000, px: "77574.0", sz: "0.5", price: 77_574, size: 0.5, side: "buy", hash: HASH });
  assert.equal(b.side, "sell");
  assert.deepEqual(parseTrades([trade({ side: "X" }), trade({ side: undefined })]), [], "a side that says neither B nor A is no side to count on");
  assert.equal(parseTrades([trade({ sz: 0.25 })])[0].sz, "0.25", "a size the venue wrote as a number still reads as a decimal");
  assert.equal(parseTrades([trade({ hash: "0x" + "0".repeat(64) })])[0].hash, null, "all zeros is no transaction");
  assert.deepEqual(parseTrades("x"), []);
});

test("one taker's sweep is one order: its size summed, its price the last level it reached", () => {
  const [t1, t2, t3, t4] = parseTrades([
    trade({ tid: 1, px: "100.0", sz: "1" }),
    trade({ tid: 2, px: "101.0", sz: "2" }),
    trade({ tid: 3, px: "101.0", sz: "1", side: "A" }),
    trade({ tid: 4, px: "99.0", sz: "1", hash: "0x" + "1".repeat(64) }),
  ]);
  const orders = takers([t1, t2, t3, t4]);
  assert.equal(orders.length, 3);
  assert.deepEqual([orders[0].id, orders[0].size, orders[0].px], [1, 3, "101.0"]);
  assert.equal(orders[1].side, "sell", "the other side of the same transaction is another order");
  assert.equal(takers([{ ...t1, hash: null }, { ...t2, hash: null }]).length, 2, "no transaction, no joining");
});

test("a page asks the venue for the span its limit covers, older pages before the oldest bar, newer after the newest", () => {
  const hour = 3_600_000;
  const now = 10_000 * hour;
  assert.deepEqual(historyWindow({ load: "init", timestamp: null, limit: 1500 }, hour, now), { start: now - 1500 * hour, end: now });
  assert.deepEqual(historyWindow({ load: "forward", timestamp: 5_000 * hour, limit: 100 }, hour, now), { start: 4_900 * hour, end: 5_000 * hour - 1 });
  assert.deepEqual(historyWindow({ load: "backward", timestamp: now - hour, limit: 100 }, hour, now), { start: now - hour + 1, end: now });
  assert.equal(historyWindow({ load: "backward", timestamp: now + 1, limit: 100 }, hour, now), null);
  assert.deepEqual(historyWindow({ load: "init", timestamp: null, limit: 99_999 }, hour, now), { start: now - HISTORY_DEPTH * hour, end: now }, "never past what the venue keeps");
});

test("older bars stand before a page only while the page reaches its start and the venue still keeps them", () => {
  const hour = 3_600_000;
  const now = 10_000 * hour;
  const start = now - 1500 * hour;
  assert.equal(hasOlder([{ t: start }], start, hour, now), true);
  assert.equal(hasOlder([{ t: start + 400 * hour }], start, hour, now), false, "a market listed inside the span");
  assert.equal(hasOlder([{ t: now - 5_000 * hour }], now - 5_000 * hour, hour, now), false, "the venue keeps 5000");
  assert.equal(hasOlder([], start, hour, now), false);
});

test("the instrument: a perp of Hyperliquid in dollars, its step and lot from the size decimals, seconds to a day", () => {
  const ins = instrumentOf({ coin: "xyz:XYZ100", szDecimals: 4, symbol: "xyz:XYZ100-USD" }, 28_459);
  assert.equal(ins.id, "xyz:XYZ100");
  assert.equal(ins.base, "XYZ100", "a HIP-3 market's sizes are said in its coin, without the dex");
  assert.equal(ins.kind, "perp");
  assert.equal(ins.venue, "hyperliquid");
  assert.equal(ins.tick, "1");
  assert.equal(ins.lot, "0.0001");
  assert.deepEqual(ins.price_rule, { significant: 5, max_decimals: 2, integers_always: true });
  assert.equal(ins.min_resolution.unit, "second");
  assert.deepEqual(ins.bases, [ins.trading_basis]);
  assert.equal(ins.trading_basis.kind, "last");
  assert.equal(instrumentOf({ coin: "kPEPE", szDecimals: 0, symbol: "kPEPE-USD" }, null).lot, "1");
  const st = statusOf("stale", 5);
  assert.equal(st.state, "stale");
  assert.equal(st.source.label, "Hyperliquid");
  assert.equal(st.source.rights, "display");
});
