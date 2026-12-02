import assert from "node:assert/strict";
import test from "node:test";

import {
  REPLAY_COIN,
  REPLAY_MOST,
  REPLAY_ORDERS_KEPT,
  candleIndexOf,
  endOfTrade,
  fillKeyOf,
  fundingOfTrade,
  levelsOfTrade,
  ordersReach,
  parseReplayCandles,
  parseReplayFills,
  parseReplayFunding,
  parseReplayView,
  proofLinkOf,
  replayOf,
  replayOrder,
  replaySpan,
  replayTargets,
  replayTradeAt,
  replayTradesOf,
} from "./replay.ts";

const USER = "0x00000000000000000000000000000000000000a1";
const T0 = Date.parse("2026-11-10T09:00:00Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const hash = (n) => `0x${n.toString(16).padStart(64, "0")}`;

/** A fill in Hyperliquid's own shape (`userFillsByTime`). */
const fill = (o) => ({
  coin: "BTC",
  px: String(o.px),
  sz: String(o.sz),
  side: o.side,
  time: o.time,
  startPosition: String(o.start),
  dir: o.dir ?? "Open Long",
  closedPnl: "0.0",
  hash: hash(o.tid),
  oid: o.oid ?? o.tid + 1000,
  crossed: true,
  fee: String(o.fee),
  tid: o.tid,
  feeToken: "USDC",
  ...(o.builderFee !== undefined ? { builderFee: String(o.builderFee) } : {}),
  ...(o.liq ? { liquidation: { liquidatedUser: USER, markPx: String(o.px), method: "market" } } : {}),
  ...(o.coin ? { coin: o.coin } : {}),
});

/**
 * A long on BTC: 1 at 60 000, 1 more at 59 000 (entry 59 500), half closed at 61 000, the rest by its take-profit at
 * 62 000 three hours later — fees 106.85 in all (the builder's inside), funding −1.2, −0.8, +0.3.
 */
const BTC_FILLS = [
  fill({ px: 60_000, sz: 1, side: "B", time: T0, start: 0, fee: 26, tid: 1 }),
  fill({ px: 59_000, sz: 1, side: "B", time: T0 + 40 * MIN, start: 1, fee: 25.5, tid: 2, builderFee: 5.9 }),
  fill({ px: 61_000, sz: 1, side: "A", time: T0 + 2 * HOUR, start: 2, fee: 27.45, tid: 3, dir: "Close Long" }),
  fill({ px: 62_000, sz: 1, side: "A", time: T0 + 3 * HOUR + 5 * MIN, start: 1, fee: 27.9, tid: 4, oid: 9004, dir: "Close Long" }),
];
const BTC_FUNDING = [
  { time: T0 + HOUR, hash: hash(0), delta: { type: "funding", coin: "BTC", usdc: "-1.2", szi: "2.0", fundingRate: "0.00001", nSamples: null } },
  { time: T0 + 2 * HOUR, hash: hash(0), delta: { type: "funding", coin: "BTC", usdc: "-0.8", szi: "2.0", fundingRate: "0.00001", nSamples: null } },
  { time: T0 + 3 * HOUR, hash: hash(0), delta: { type: "funding", coin: "BTC", usdc: "0.3", szi: "1.0", fundingRate: "-0.00001", nSamples: null } },
  // Another market's, and one after the close: neither is this trade's.
  { time: T0 + 2 * HOUR, hash: hash(0), delta: { type: "funding", coin: "ETH", usdc: "-9", szi: "3.0", fundingRate: "0.00001", nSamples: null } },
  { time: T0 + 4 * HOUR, hash: hash(0), delta: { type: "funding", coin: "BTC", usdc: "-5", szi: "1.0", fundingRate: "0.00001", nSamples: null } },
];
/** The stop placed at 58 000, moved to 59 500 (a new order), and the take-profit that closed it. */
const BTC_ORDERS = [
  { order: { coin: "BTC", side: "A", limitPx: "57000", sz: "2.0", oid: 9001, timestamp: T0 + 5 * MIN, triggerCondition: "Price below 58000", isTrigger: true, triggerPx: "58000.0", orderType: "Stop Market", reduceOnly: true, isPositionTpsl: true }, status: "canceled", statusTimestamp: T0 + 2 * HOUR + 10 * MIN },
  { order: { coin: "BTC", side: "A", limitPx: "58500", sz: "1.0", oid: 9002, timestamp: T0 + 2 * HOUR + 10 * MIN, triggerCondition: "Price below 59500", isTrigger: true, triggerPx: "59500.0", orderType: "Stop Market", reduceOnly: true, isPositionTpsl: true }, status: "canceled", statusTimestamp: T0 + 3 * HOUR + 5 * MIN },
  { order: { coin: "BTC", side: "A", limitPx: "61000", sz: "1.0", oid: 9004, timestamp: T0 + 2 * HOUR + 10 * MIN, triggerCondition: "Price above 62000", isTrigger: true, triggerPx: "62000.0", orderType: "Take Profit Market", reduceOnly: true, isPositionTpsl: true }, status: "triggered", statusTimestamp: T0 + 3 * HOUR + 5 * MIN },
  { order: { coin: "BTC", side: "A", limitPx: "61000", sz: "1.0", oid: 9004, timestamp: T0 + 2 * HOUR + 10 * MIN, triggerCondition: "Price above 62000", isTrigger: true, triggerPx: "62000.0", orderType: "Take Profit Market", reduceOnly: true, isPositionTpsl: true }, status: "filled", statusTimestamp: T0 + 3 * HOUR + 5 * MIN },
  // A buy stop is not against a long; a plain limit is no level; another market's stop is not this one's.
  { order: { coin: "BTC", side: "B", limitPx: "63000", sz: "1.0", oid: 9005, timestamp: T0 + 10 * MIN, isTrigger: true, triggerPx: "63000", orderType: "Stop Market" }, status: "canceled", statusTimestamp: T0 + HOUR },
  { order: { coin: "BTC", side: "A", limitPx: "65000", sz: "1.0", oid: 9006, timestamp: T0 + 10 * MIN, isTrigger: false, triggerPx: "0.0", orderType: "Limit" }, status: "canceled", statusTimestamp: T0 + HOUR },
  { order: { coin: "ETH", side: "A", limitPx: "3000", sz: "1.0", oid: 9007, timestamp: T0 + 10 * MIN, isTrigger: true, triggerPx: "3000", orderType: "Stop Market" }, status: "canceled", statusTimestamp: T0 + HOUR },
];

/** Five-minute candles from two hours before the open to an hour after the close, rising slowly. */
const candles = (start, end, grain, at = (t) => 60_000 + ((t - T0) / HOUR) * 600) =>
  Array.from({ length: Math.floor((end - start) / grain) + 1 }, (_, i) => {
    const t = start + i * grain;
    const o = at(t);
    const c = at(t + grain - 1);
    return { t, T: t + grain - 1, s: "BTC", i: "5m", o: String(o), h: String(Math.max(o, c) + 40), l: String(Math.min(o, c) - 40), c: String(c), v: "12.5", n: 40 };
  });

test("fills: Hyperliquid's shape read, a spot fill and one paid in another token left out, oldest first, a liquidation only of this account", () => {
  const raw = [
    BTC_FILLS[1],
    BTC_FILLS[0],
    { ...BTC_FILLS[0], coin: "@107", tid: 77 },
    { ...BTC_FILLS[0], feeToken: "USDH", tid: 78 },
    { ...BTC_FILLS[0], px: "0", tid: 79 },
    fill({ px: 50_000, sz: 1, side: "A", time: T0 + 9 * HOUR, start: 1, fee: 1, tid: 80, liq: true }),
    { ...fill({ px: 50_000, sz: 1, side: "A", time: T0 + 10 * HOUR, start: 1, fee: 1, tid: 81 }), liquidation: { liquidatedUser: "0x00000000000000000000000000000000000000b2" } },
  ];
  const fills = parseReplayFills(raw, USER);
  assert.deepEqual(fills.map((f) => f.tid), [1, 2, 80, 81]);
  assert.equal(fills[1].fee, 25.5, "the builder's fee is inside Hyperliquid's own");
  assert.equal(fills[0].start, 0);
  assert.equal(fills[0].hash, hash(1));
  assert.equal(fills[2].liquidation, true);
  assert.equal(fills[3].liquidation, false, "another account liquidated against this one is not this one's liquidation");
  assert.deepEqual(parseReplayFills(null), []);
});

test("a trade from flat to flat: the average entry moves on an add and stays on a reduce; PnL, fees, peak as the venue counts them", () => {
  const fills = parseReplayFills(BTC_FILLS, USER);
  const [trade, ...rest] = replayTradesOf(fills, "BTC");
  assert.equal(rest.length, 0);
  assert.equal(trade.side, "long");
  assert.equal(trade.openedAt, T0);
  assert.equal(trade.closedAt, T0 + 3 * HOUR + 5 * MIN);
  assert.equal(trade.entry, 59_500);
  assert.equal(trade.exit, 61_500);
  assert.equal(trade.peak, 2);
  assert.equal(trade.peakValue, 119_000);
  assert.equal(trade.pnl, 4_000, "(61 000 − 59 500) + (62 000 − 59 500)");
  assert.ok(Math.abs(trade.fees - 106.85) < 1e-9);
  assert.deepEqual(trade.pieces.map((p) => p.kind), ["open", "add", "reduce", "close"]);
  assert.deepEqual(replayTradeAt(fills, "BTC", T0, T0 + 3 * HOUR + 5 * MIN), trade);
  assert.equal(replayTradeAt(fills, "BTC", T0 + 1, T0 + 3 * HOUR + 5 * MIN), null, "a trade that did not open then is none");
  assert.equal(replayTradeAt(fills, "BTC", T0, T0 + 2 * HOUR), null, "nor one that did not close then");
});

test("a flip through zero closes one trade and opens the next with the rest, its fee shared by size; a trade whose open is not read is none", () => {
  const eth = (o) => fill({ ...o, coin: "ETH" });
  const fills = parseReplayFills([
    // Held from before the fills read: followed, never counted.
    eth({ px: 3_000, sz: 1, side: "A", time: T0, start: 2, fee: 1, tid: 10 }),
    eth({ px: 3_010, sz: 1, side: "A", time: T0 + MIN, start: 1, fee: 1, tid: 11 }),
    // Flat, then a short of 2…
    eth({ px: 3_050, sz: 2, side: "A", time: T0 + 2 * MIN, start: 0, fee: 2, tid: 12 }),
    // …flipped to a long of 1 by a buy of 3.
    eth({ px: 3_000, sz: 3, side: "B", time: T0 + 3 * MIN, start: -2, fee: 3, tid: 13 }),
    eth({ px: 3_100, sz: 1, side: "A", time: T0 + 4 * MIN, start: 1, fee: 1, tid: 14 }),
  ]);
  const trades = replayTradesOf(fills, "ETH");
  assert.equal(trades.length, 2);
  const [short, long] = trades;
  assert.equal(short.side, "short");
  assert.equal(short.pnl, 100, "(3 050 − 3 000) × 2, short");
  assert.equal(short.fees, 2 + 2, "its open, and two thirds of the flip's");
  assert.equal(long.side, "long");
  assert.equal(long.openedAt, T0 + 3 * MIN);
  assert.equal(long.entry, 3_000);
  assert.equal(long.pnl, 100);
  assert.equal(long.fees, 1 + 1);
  assert.equal(long.pieces[0].kind, "open");
});

test("fills of one moment go in the chain of their positions, never by `tid` — a hash, not a count", () => {
  // A market buy of 1 BTC that took three makers in one millisecond, and a market sell of 1 that took two: Hyperliquid's
  // `tid`s of one moment (three trades of BTC in one ms, `recentTrades`, 12.11) say nothing of their order.
  const at = T0 + 7 * MIN;
  const out = T0 + 50 * MIN;
  const raw = [
    fill({ px: 60_010, sz: 0.5, side: "B", time: at, start: 0.5, fee: 1, tid: 307_398_918_574_800 }),
    fill({ px: 60_000, sz: 0.2, side: "B", time: at, start: 0, fee: 1, tid: 1_051_308_231_174_098 }),
    fill({ px: 60_005, sz: 0.3, side: "B", time: at, start: 0.2, fee: 1, tid: 696_514_816_075_474 }),
    fill({ px: 60_900, sz: 0.4, side: "A", time: out, start: 0.4, fee: 1, tid: 12_345_678_901, dir: "Close Long" }),
    fill({ px: 60_910, sz: 0.6, side: "A", time: out, start: 1, fee: 1, tid: 987_654_321_012_345, dir: "Close Long" }),
  ];
  for (const order of [raw, [...raw].reverse(), [...raw].sort((a, b) => a.tid - b.tid)]) {
    const fills = parseReplayFills(order, USER);
    assert.deepEqual(fills.map((f) => f.start), [0, 0.2, 0.5, 1, 0.4], "a buy's from the lowest start up, a sell's from the highest down");
    const trades = replayTradesOf(fills, "BTC");
    assert.equal(trades.length, 1);
    const [trade] = trades;
    assert.equal(trade.openedAt, at);
    assert.equal(trade.closedAt, out);
    assert.deepEqual(trade.pieces.map((p) => p.kind), ["open", "add", "add", "reduce", "close"]);
    assert.equal(trade.peak, 1);
    assert.ok(Math.abs(trade.entry - (60_000 * 0.2 + 60_005 * 0.3 + 60_010 * 0.5)) < 1e-6);
    // The pages of an answer come back merged in any order: the trade is the same.
    assert.deepEqual(replayTradesOf([...fills].reverse(), "BTC"), trades);
    assert.equal(replayTargets(order, USER).size, 1, "the portfolio offers it");
  }
});

test("a flip through zero inside one moment: the long closes on the maker that reached zero, the short opens with the rest", () => {
  const at = T0 + 9 * MIN;
  const raw = [
    fill({ px: 3_000, sz: 1, side: "B", time: T0, start: 0, fee: 1, tid: 5_550_001, coin: "ETH" }),
    // One market sell of 1.4 through three makers in one ms, its fills written in no order of theirs.
    fill({ px: 3_100, sz: 0.4, side: "A", time: at, start: 0, fee: 0.4, tid: 9_100_000_000_001, coin: "ETH" }),
    fill({ px: 3_102, sz: 0.3, side: "A", time: at, start: 1, fee: 0.3, tid: 4_200_000_000_002, coin: "ETH" }),
    fill({ px: 3_101, sz: 0.7, side: "A", time: at, start: 0.7, fee: 0.7, tid: 7_300_000_000_003, coin: "ETH" }),
  ];
  const [long, short, ...rest] = replayTradesOf(parseReplayFills(raw, USER), "ETH");
  assert.equal(rest.length, 0);
  assert.equal(long.side, "long");
  assert.equal(long.closedAt, at);
  assert.deepEqual(long.pieces.map((p) => [p.kind, p.qty]), [["open", 1], ["reduce", 0.3], ["close", 0.7]]);
  assert.equal(short.side, "short");
  assert.equal(short.closedAt, null, "still held");
  assert.equal(short.pieces[0].qty, 0.4);
});

test("fills of one moment that add up to nothing — a buy 5 → 6 and a sell 6 → 5 — go from where the position stood before that moment", () => {
  // Two orders of one market in one millisecond that undo each other: no fill of the moment is the one nothing leads to,
  // so only the position before the moment says which came first. `userFills` writes the newest first.
  const at = T0 + 20 * MIN;
  const shut = T0 + 45 * MIN;
  const newestFirst = (raw) => [...raw].sort((a, b) => b.time - a.time);
  // The position stood at 5: the buy 5 → 6 first, then the sell 6 → 5.
  const up = [
    fill({ px: 60_000, sz: 5, side: "B", time: T0, start: 0, fee: 1, tid: 900_000_000_000_001 }),
    fill({ px: 60_100, sz: 1, side: "B", time: at, start: 5, fee: 1, tid: 300_000_000_000_002 }),
    fill({ px: 60_090, sz: 1, side: "A", time: at, start: 6, fee: 1, tid: 700_000_000_000_003, dir: "Close Long" }),
    fill({ px: 60_500, sz: 5, side: "A", time: shut, start: 5, fee: 1, tid: 100_000_000_000_004, dir: "Close Long" }),
  ];
  // The position stood at 6: the sell 6 → 5 first, then the buy 5 → 6.
  const down = [
    fill({ px: 60_000, sz: 6, side: "B", time: T0, start: 0, fee: 1, tid: 900_000_000_000_011 }),
    fill({ px: 60_090, sz: 1, side: "A", time: at, start: 6, fee: 1, tid: 300_000_000_000_012, dir: "Close Long" }),
    fill({ px: 60_100, sz: 1, side: "B", time: at, start: 5, fee: 1, tid: 700_000_000_000_013 }),
    fill({ px: 60_500, sz: 6, side: "A", time: shut, start: 6, fee: 1, tid: 100_000_000_000_014, dir: "Close Long" }),
  ];
  for (const [raw, starts, kinds] of [
    [up, [0, 5, 6, 5], ["open", "add", "reduce", "close"]],
    [down, [0, 6, 5, 6], ["open", "reduce", "add", "close"]],
  ]) {
    // As `userFills` writes them (the newest first, the two of one moment in either order), and oldest first.
    for (const order of [newestFirst(raw), newestFirst([raw[0], raw[2], raw[1], raw[3]]), raw, [raw[0], raw[2], raw[1], raw[3]]]) {
      const fills = parseReplayFills(order, USER);
      assert.deepEqual(fills.map((f) => f.start), starts, "the chain from the position before the moment");
      const trades = replayTradesOf(fills, "BTC");
      assert.equal(trades.length, 1, "no gap: the trade is kept");
      assert.equal(trades[0].openedAt, T0);
      assert.equal(trades[0].closedAt, shut);
      assert.deepEqual(trades[0].pieces.map((p) => p.kind), kinds);
      assert.equal(replayTargets(order, USER).size, 1, "the portfolio offers it");
    }
  }
});

/** Every order of a list: n! of them. */
const permutations = (list) => (list.length <= 1 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));

test("fills of one moment whose chain forks — two fills start where the position stands — are followed to the end, in every order", () => {
  // A market buy and a market sell of one market in one millisecond, each through makers of its own: two fills of the
  // moment start at 5.5, and only one of them leads on to every other fill. Taken first, the other ends the chain short.
  const at = T0 + 20 * MIN;
  const shut = T0 + 45 * MIN;
  const cases = [
    {
      name: "a buy 5 → 5.5 → 6 and a sell 6 → 5.5 → 5",
      open: fill({ px: 60_000, sz: 5, side: "B", time: T0, start: 0, fee: 1, tid: 900_000_000_000_001 }),
      moment: [
        fill({ px: 60_100, sz: 0.5, side: "B", time: at, start: 5, fee: 1, tid: 300_000_000_000_002 }),
        fill({ px: 60_110, sz: 0.5, side: "B", time: at, start: 5.5, fee: 1, tid: 800_000_000_000_003 }),
        fill({ px: 60_090, sz: 0.5, side: "A", time: at, start: 6, fee: 1, tid: 100_000_000_000_004, dir: "Close Long" }),
        fill({ px: 60_080, sz: 0.5, side: "A", time: at, start: 5.5, fee: 1, tid: 600_000_000_000_005, dir: "Close Long" }),
      ],
      close: fill({ px: 60_500, sz: 5, side: "A", time: shut, start: 5, fee: 1, tid: 200_000_000_000_006, dir: "Close Long" }),
      starts: [0, 5, 5.5, 6, 5.5, 5],
      kinds: ["open", "add", "add", "reduce", "reduce", "close"],
    },
    {
      name: "from 5.5, a buy 5.5 → 6 and a sell 6 → 5.5 → 5",
      open: fill({ px: 60_000, sz: 5.5, side: "B", time: T0, start: 0, fee: 1, tid: 900_000_000_000_011 }),
      moment: [
        fill({ px: 60_110, sz: 0.5, side: "B", time: at, start: 5.5, fee: 1, tid: 300_000_000_000_012 }),
        fill({ px: 60_090, sz: 0.5, side: "A", time: at, start: 6, fee: 1, tid: 800_000_000_000_013, dir: "Close Long" }),
        fill({ px: 60_080, sz: 0.5, side: "A", time: at, start: 5.5, fee: 1, tid: 100_000_000_000_014, dir: "Close Long" }),
      ],
      close: fill({ px: 60_500, sz: 5, side: "A", time: shut, start: 5, fee: 1, tid: 200_000_000_000_015, dir: "Close Long" }),
      starts: [0, 5.5, 6, 5.5, 5],
      kinds: ["open", "add", "reduce", "reduce", "close"],
    },
    {
      name: "from 5, a buy 5 → 5.5, a sell 5.5 → 5 and a buy 5 → 6",
      open: fill({ px: 60_000, sz: 5, side: "B", time: T0, start: 0, fee: 1, tid: 900_000_000_000_021 }),
      moment: [
        fill({ px: 60_100, sz: 0.5, side: "B", time: at, start: 5, fee: 1, tid: 300_000_000_000_022 }),
        fill({ px: 60_080, sz: 0.5, side: "A", time: at, start: 5.5, fee: 1, tid: 800_000_000_000_023, dir: "Close Long" }),
        fill({ px: 60_110, sz: 1, side: "B", time: at, start: 5, fee: 1, tid: 100_000_000_000_024 }),
      ],
      close: fill({ px: 60_500, sz: 6, side: "A", time: shut, start: 6, fee: 1, tid: 200_000_000_000_025, dir: "Close Long" }),
      starts: [0, 5, 5.5, 5, 6],
      kinds: ["open", "add", "reduce", "add", "close"],
    },
  ];
  for (const c of cases) {
    const lost = [];
    for (const moment of permutations(c.moment)) {
      const raw = [c.open, ...moment, c.close];
      // Oldest first, and as `userFills` writes them: the newest first.
      for (const order of [raw, [...raw].reverse()]) {
        const fills = parseReplayFills(order, USER);
        const trades = replayTradesOf(fills, "BTC");
        const ok = trades.length === 1 && trades[0].openedAt === T0 && trades[0].closedAt === shut && replayTargets(order, USER).size === 1;
        if (!ok) {
          lost.push(moment.map((f) => f.startPosition).join(" "));
          continue;
        }
        assert.deepEqual(fills.map((f) => f.start), c.starts, c.name);
        assert.deepEqual(trades[0].pieces.map((p) => p.kind), c.kinds, c.name);
        assert.equal(trades[0].peak, 6, `${c.name}: the most held`);
      }
    }
    assert.deepEqual(lost, [], `${c.name}: every order of the moment keeps the trade`);
  }
});

test("a moment whose fills make no chain through all of them keeps the order a step at a time, in one pass", () => {
  // Two buys that both start at 1 and a sell from 3: no order of them runs whole — the first that starts where the
  // position stood, then whatever is left.
  const at = T0 + 5 * MIN;
  const f = (start, side, sz, tid) => ({ coin: "BTC", time: at, side, px: 1, sz, start, fee: 0, oid: tid, tid, hash: null, liquidation: false });
  const broken = [f(3, "A", 1, 1), f(1, "B", 1, 2), f(1, "B", 1, 3)];
  const before = [{ ...f(0, "B", 1, 0), time: T0 }];
  for (const order of permutations(broken)) {
    const out = replayOrder([...before, ...order]);
    assert.equal(out.length, 4);
    assert.equal(out[1].start, 1, "from where the position stood");
  }
  // A long moment of fills that run in one chain: followed in one pass, every fill once.
  const many = Array.from({ length: 400 }, (_, i) => f(i * 0.5, "B", 0.5, 10 + i)).reverse();
  assert.deepEqual(replayOrder(many).map((x) => x.start), Array.from({ length: 400 }, (_, i) => i * 0.5));
  // Eight buys 0 → 1 and eight sells 1 → 0 with a sell from 9 no fill leads to: no chain runs whole (8! × 8! ways to
  // try, were they tried one by one). Told in one pass, and the moment goes a step at a time.
  const loops = [...Array.from({ length: 8 }, (_, i) => f(0, "B", 1, 100 + i)), ...Array.from({ length: 8 }, (_, i) => f(1, "A", 1, 200 + i)), f(9, "A", 1, 300)];
  const started = performance.now();
  const out = replayOrder([{ ...f(0, "A", 1, 99), start: 1, time: T0 }, ...loops]);
  assert.ok(performance.now() - started < 500, "one pass, not a search");
  assert.deepEqual(out.slice(1, 17).map((x) => x.start), Array.from({ length: 16 }, (_, i) => i % 2), "a step at a time, from where the position stood");
  assert.equal(out[17].start, 9);
});

test("one moment whose chain cannot be followed — a fill that does not say its start — keeps the answer's order", () => {
  const at = T0 + 5 * MIN;
  const a = { coin: "BTC", time: at, side: "B", px: 1, sz: 1, start: 0, fee: 0, oid: 1, tid: 9, hash: null, liquidation: false };
  const b = { ...a, start: null, tid: 3 };
  assert.deepEqual(replayOrder([a, b]).map((f) => f.tid), [9, 3]);
  assert.deepEqual(replayOrder([b, a]).map((f) => f.tid), [3, 9]);
});

/** A fill as the engine reads it, from `<ms after T0>:<start><side><size>` — `1000:-1B0.5`: a buy of 0.5 from −1 at T0 + 1 s. */
const word = (text, i, px = 100) => {
  const [, ms, start, side, sz] = /^(\d+):(-?[\d.]+)([AB])([\d.]+)$/.exec(text);
  return { coin: "BTC", time: T0 + Number(ms), side, px, sz: Number(sz), start: Number(start), fee: 0, oid: 1_000 + i, tid: 7_000_000_000_000 - i * 7_919, hash: null, liquidation: false };
};
const words = (line) => line.split(" ").map((text, i) => word(text, i));

/** Seeded: the same draws every run. */
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
};
const shuffle = (list, rand) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** Each consecutive pair of one market's fills: the next starts where the last left the position. */
const whole = (fills) => fills.every((f, i) => i === 0 || Math.abs(f.start - (fills[i - 1].start + (fills[i - 1].side === "B" ? fills[i - 1].sz : -fills[i - 1].sz))) < 1e-9);

/**
 * The closed trades of fills in the order they ran, counted apart from the engine: a trade opens off zero and closes on
 * it or across it — `<opened>:<closed>:<side>`, sorted. Within one moment the same fills may run in more than one chain,
 * and every chain passes zero as often: these never change with it.
 */
function closedByHand(fills) {
  const out = [];
  let pos = 0;
  let open = null;
  for (const f of fills) {
    const after = f.start + (f.side === "B" ? f.sz : -f.sz);
    if (pos === 0) open = { at: f.time, side: after > 0 ? "long" : "short" };
    else if (after === 0 || Math.sign(after) !== Math.sign(pos)) {
      out.push(`${open.at}:${f.time}:${open.side}`);
      open = after === 0 ? null : { at: f.time, side: after > 0 ? "long" : "short" };
    }
    pos = after;
  }
  return out.sort();
}
const closedOf = (fills) => replayTradesOf(fills, "BTC").filter((t) => t.closedAt !== null).map((t) => `${t.openedAt}:${t.closedAt}:${t.side}`).sort();

test("a moment of sixteen fills that comes back to the same positions again and again: its chain runs through every one, in every order", () => {
  // One millisecond after a long of 1: two buys and two sells through makers of 0.5 and 1, back and forth through zero,
  // the position left at −1 — four trades closed in all, three of them at that millisecond.
  const line = "0:0B1 1000:-1B0.5 1000:-1A0.5 1000:-0.5A0.5 1000:0A1 1000:1.5A0.5 1000:0.5A0.5 1000:1B0.5 1000:-0.5A0.5 1000:-0.5B1 1000:-1B0.5 1000:1A1 1000:-1B0.5 1000:-1.5B0.5 1000:-1A0.5 1000:0A1 1000:-1.5B0.5 2000:-1B1";
  const want = [`${T0}:${T0 + 1_000}:long`, `${T0 + 1_000}:${T0 + 1_000}:long`, `${T0 + 1_000}:${T0 + 1_000}:short`, `${T0 + 1_000}:${T0 + 2_000}:short`].sort();
  const fills = words(line);
  const rand = seeded(16);
  for (let round = 0; round < 300; round += 1) {
    const order = round === 0 ? fills : round === 1 ? [...fills].reverse() : shuffle(fills, rand);
    const out = replayOrder(order);
    assert.equal(out.length, fills.length);
    assert.ok(whole(out), `round ${round}: the chain is whole — ${out.map((f) => f.start).join(" ")}`);
    assert.deepEqual(closedOf(order), want, `round ${round}: four closed trades`);
  }
});

/**
 * A random walk of one market: orders of a random size from a position within ±2, each through one to four makers —
 * the first from flat in a millisecond of its own, then `perMs()` orders a millisecond — and after them all, the close
 * back to flat. In the order they ran.
 */
function walk(rand, orders, perMs) {
  const unit = 0.125;
  const out = [];
  let pos = 0;
  let time = T0;
  let left = 1;
  let tid = 1;
  for (let k = 0; k < orders; k += 1) {
    if (left === 0) {
      time += 1_000;
      left = perMs();
    }
    left -= 1;
    // Of ±4 units, never zero, within ±16 units of flat.
    let step = 0;
    while (step === 0 || Math.abs(pos / unit + step) > 16) step = Math.floor(rand() * 9) - 4;
    const makers = Math.min(Math.abs(step), 1 + Math.floor(rand() * 4));
    const cuts = [0, ...shuffle(Array.from({ length: Math.abs(step) - 1 }, (_, i) => i + 1), rand).slice(0, makers - 1).sort((a, b) => a - b), Math.abs(step)];
    for (let m = 1; m < cuts.length; m += 1) {
      const sz = (cuts[m] - cuts[m - 1]) * unit;
      out.push({ coin: "BTC", time, side: step > 0 ? "B" : "A", px: 100 + Math.floor(rand() * 20), sz, start: pos, fee: 0, oid: k, tid: (tid += 7_919) * 104_729, hash: null, liquidation: false });
      pos += step > 0 ? sz : -sz;
    }
  }
  if (pos !== 0) out.push({ coin: "BTC", time: time + 1_000, side: pos > 0 ? "A" : "B", px: 100, sz: Math.abs(pos), start: pos, fee: 0, oid: orders, tid: (tid += 7_919) * 104_729, hash: null, liquidation: false });
  return out;
}

/** The fills of each millisecond shuffled among themselves, and the whole list too. */
const mixed = (fills, rand) => {
  const byTime = new Map();
  for (const f of fills) byTime.set(f.time, [...(byTime.get(f.time) ?? []), f]);
  return shuffle([...byTime.values()].flatMap((m) => shuffle(m, rand)), rand);
};

test("a random walk, its orders split among makers and shuffled within each millisecond: the chain is always whole, and its closed trades are the walk's", () => {
  const rand = seeded(157);
  for (let series = 0; series < 400; series += 1) {
    const most = 1 + Math.floor(rand() * 8);
    const fills = walk(rand, 4 + Math.floor(rand() * 40), () => 1 + Math.floor(rand() * most));
    const order = mixed(fills, rand);
    const out = replayOrder(order);
    assert.equal(out.length, fills.length);
    assert.ok(whole(out), `series ${series}: the chain is whole`);
    assert.deepEqual(closedOf(order), closedByHand(fills), `series ${series}: the walk's closed trades`);
  }
  // Six hundred fills in one millisecond, coming back to the same positions all the time: milliseconds, not seconds.
  const one = walk(rand, 360, () => Infinity);
  const at = one.filter((f) => f.time === T0 + 1_000);
  assert.ok(at.length >= 600, `${at.length} fills in one millisecond`);
  const order = mixed(one, rand);
  const started = performance.now();
  const out = replayOrder(order);
  const took = performance.now() - started;
  assert.ok(whole(out), "the chain is whole");
  assert.deepEqual(closedOf(order), closedByHand(one));
  assert.ok(took < 100, `${took.toFixed(1)} ms`);
});

test("a moment that forks: Hyperliquid's own order of the fills — the order they ran — decides which way, and the PnL is the venue's", () => {
  // A long of 1 at 100; one millisecond later an add and a reduce, and a close to flat and a buy back — two chains run
  // through all four from 1, and each makes other money. The answer's order says which one ran.
  const at = T0 + 20 * MIN;
  const shut = T0 + 45 * MIN;
  const open = fill({ px: 100, sz: 1, side: "B", time: T0, start: 0, fee: 0, tid: 900_000_000_000_001 });
  const add = fill({ px: 110, sz: 1, side: "B", time: at, start: 1, fee: 0, tid: 300_000_000_000_002 });
  const reduce = fill({ px: 120, sz: 1, side: "A", time: at, start: 2, fee: 0, tid: 800_000_000_000_003, dir: "Close Long" });
  const flat = fill({ px: 130, sz: 1, side: "A", time: at, start: 1, fee: 0, tid: 100_000_000_000_004, dir: "Close Long" });
  const back = fill({ px: 140, sz: 1, side: "B", time: at, start: 0, fee: 0, tid: 600_000_000_000_005 });
  const close = fill({ px: 150, sz: 1, side: "A", time: shut, start: 1, fee: 0, tid: 200_000_000_000_006, dir: "Close Long" });
  for (const { ran, pnl } of [
    // Added at 110 (entry 105), reduced at 120 (+15), closed at 130 (+25); bought back at 140, closed at 150 (+10).
    { ran: [add, reduce, flat, back], pnl: [40, 10] },
    // Closed at 130 (+30); bought back at 140, added at 110 (entry 125), reduced at 120 (−5), closed at 150 (+25).
    { ran: [flat, back, add, reduce], pnl: [30, 20] },
  ]) {
    const raw = [open, ...ran, close];
    // `userFillsByTime` oldest first, and `userFills` newest first — each moment's fills in the order they ran.
    for (const order of [raw, [...raw].sort((a, b) => b.time - a.time)]) {
      const trades = replayTradesOf(parseReplayFills(order, USER), "BTC");
      assert.deepEqual(trades.map((t) => [t.openedAt, t.closedAt]), [[T0, at], [at, shut]]);
      assert.deepEqual(trades.map((t) => t.pnl), pnl, ran.map((f) => f.startPosition).join(" "));
    }
  }
  // The first moment read — where the position stood before it is not known, and nothing after it says where it ended.
  // A long of 1 held from before: added to 3, closed, bought back, closed at 150 (+10), bought back at 160. Two chains
  // run through it whole, from 1 and from 0; the answer's first fill says it began at 1, and its order which way at 0
  // and at 1.
  const first = [
    fill({ px: 110, sz: 1, side: "B", time: at, start: 1, fee: 0, tid: 400_000_000_000_011 }),
    fill({ px: 120, sz: 1, side: "B", time: at, start: 2, fee: 0, tid: 200_000_000_000_012 }),
    fill({ px: 130, sz: 3, side: "A", time: at, start: 3, fee: 0, tid: 900_000_000_000_013, dir: "Close Long" }),
    fill({ px: 140, sz: 1, side: "B", time: at, start: 0, fee: 0, tid: 100_000_000_000_014 }),
    fill({ px: 150, sz: 1, side: "A", time: at, start: 1, fee: 0, tid: 700_000_000_000_015, dir: "Close Long" }),
    fill({ px: 160, sz: 1, side: "B", time: at, start: 0, fee: 0, tid: 300_000_000_000_016 }),
  ];
  const fills = parseReplayFills(first, USER);
  assert.deepEqual(fills.map((f) => f.px), [110, 120, 130, 140, 150, 160], "the order they ran");
  const trades = replayTradesOf(fills, "BTC");
  assert.deepEqual(trades.map((t) => [t.side, t.openedAt, t.closedAt, t.pnl]), [["long", at, at, 10], ["long", at, null, 0]]);
});

test("the moment a trade opened, read without the fill before it: where its chain starts never hangs on the order the fills come in", () => {
  // A long of 1 held from before the fills read; in one millisecond it is closed, and a long of 1 is opened again through
  // two makers; an hour later it is closed. The fills are read from that millisecond on, as a replay reads them.
  const at = T0 + 20 * MIN;
  const shut = at + HOUR;
  const moment = [
    fill({ px: 60_000, sz: 1, side: "A", time: at, start: 1, fee: 1, tid: 500_000_000_000_001, dir: "Close Long" }),
    fill({ px: 60_010, sz: 0.4, side: "B", time: at, start: 0, fee: 0.4, tid: 900_000_000_000_002 }),
    fill({ px: 60_020, sz: 0.6, side: "B", time: at, start: 0.4, fee: 0.6, tid: 100_000_000_000_003 }),
  ];
  const close = fill({ px: 61_000, sz: 1, side: "A", time: shut, start: 1, fee: 1, tid: 700_000_000_000_004, dir: "Close Long" });
  for (const ran of permutations(moment)) {
    for (const order of [[...ran, close], [close, ...ran]]) {
      const trades = replayTradesOf(parseReplayFills(order, USER), "BTC");
      assert.equal(trades.length, 1, ran.map((f) => f.startPosition).join(" "));
      const [t] = trades;
      assert.deepEqual([t.side, t.openedAt, t.closedAt], ["long", at, shut]);
      assert.ok(Math.abs(t.entry - (60_010 * 0.4 + 60_020 * 0.6)) < 1e-6);
      assert.ok(Math.abs(t.pnl - (61_000 - 60_016)) < 1e-6);
      assert.equal(replayTradeAt(parseReplayFills(order, USER), "BTC", at, shut)?.side, "long");
    }
  }
  // With no later fill to say where that millisecond left the position, its first fill in the answer's order — the order
  // the venue ran them — is where it began: closed, then opened again; or opened and closed at once.
  const [shutOld, ...openNew] = moment;
  const closedThenOpened = replayTradesOf(parseReplayFills([shutOld, ...openNew], USER), "BTC");
  assert.deepEqual(closedThenOpened.map((t) => [t.side, t.openedAt, t.closedAt]), [["long", at, null]]);
  const openedThenClosed = replayTradesOf(parseReplayFills([...openNew, shutOld], USER), "BTC");
  assert.deepEqual(openedThenClosed.map((t) => [t.side, t.openedAt, t.closedAt]), [["long", at, at]]);
});

test("a gap in the chain drops the trade being built; one still held at the end is open", () => {
  const fills = parseReplayFills([
    fill({ px: 100, sz: 1, side: "B", time: T0, start: 0, fee: 0, tid: 1, coin: "SOL" }),
    // The fill between them is missing: the position before this one is not what the last left.
    fill({ px: 101, sz: 3, side: "A", time: T0 + MIN, start: 3, fee: 0, tid: 3, coin: "SOL" }),
    fill({ px: 102, sz: 2, side: "B", time: T0 + 2 * MIN, start: 0, fee: 0, tid: 4, coin: "SOL" }),
  ]);
  const trades = replayTradesOf(fills, "SOL");
  assert.equal(trades.length, 1);
  assert.equal(trades[0].closedAt, null);
  assert.equal(trades[0].openedAt, T0 + 2 * MIN);
});

test("targets: each closed trade whose open is read, keyed by its closing fill as the portfolio's row names it", () => {
  const targets = replayTargets([...BTC_FILLS].reverse(), USER);
  const close = BTC_FILLS[3];
  const key = `${close.oid}:${close.tid}:${close.time}`;
  assert.equal(fillKeyOf({ oid: close.oid, tid: close.tid, time: close.time }), key);
  assert.deepEqual([...targets.keys()], [key]);
  assert.deepEqual(targets.get(key), { coin: "BTC", side: "long", openedAt: T0, closedAt: close.time, key });
  // An open trade is no target.
  assert.equal(replayTargets(BTC_FILLS.slice(0, 2)).size, 0);
});

test("funding: the market's payments after the open and up to the close, on a position of the trade's side", () => {
  const rows = parseReplayFunding(BTC_FUNDING);
  assert.equal(rows.length, 5);
  const trade = replayTradesOf(parseReplayFills(BTC_FILLS), "BTC")[0];
  const own = fundingOfTrade(rows, trade);
  assert.deepEqual(own.map((r) => r.usdc), [-1.2, -0.8, 0.3]);
  assert.deepEqual(parseReplayFunding([{ time: 1, delta: { type: "deposit", usdc: "5" } }, null]), []);
});

test("levels: the stops and the take-profit against the position, each from placed to its last word, clipped to the trade", () => {
  const trade = replayTradesOf(parseReplayFills(BTC_FILLS), "BTC")[0];
  const levels = levelsOfTrade(BTC_ORDERS, trade);
  assert.deepEqual(
    levels.map((l) => [l.kind, l.px, l.from - T0, l.to - T0]),
    [
      ["stop", 58_000, 5 * MIN, 2 * HOUR + 10 * MIN],
      ["stop", 59_500, 2 * HOUR + 10 * MIN, 3 * HOUR + 5 * MIN],
      ["take-profit", 62_000, 2 * HOUR + 10 * MIN, 3 * HOUR + 5 * MIN],
    ],
  );
  assert.equal(endOfTrade(trade, levels), "take-profit", "the closing fill is the take-profit's order");
  // Closed by the stop's order instead.
  const stopped = replayTradesOf(parseReplayFills([...BTC_FILLS.slice(0, 3), { ...BTC_FILLS[3], oid: 9002, px: "59500" }]), "BTC")[0];
  assert.equal(endOfTrade(stopped, levels), "stop");
  // A liquidation says so whatever stood; a close by hand is a close.
  const liquidated = replayTradesOf(parseReplayFills([...BTC_FILLS.slice(0, 3), fill({ px: 50_000, sz: 1, side: "A", time: BTC_FILLS[3].time, start: 1, fee: 1, tid: 4, oid: 9004, liq: true })], USER), "BTC")[0];
  assert.equal(endOfTrade(liquidated, levels), "liquidation");
  const hand = replayTradesOf(parseReplayFills([...BTC_FILLS.slice(0, 3), { ...BTC_FILLS[3], oid: 1 }]), "BTC")[0];
  assert.equal(endOfTrade(hand, levels), "close");
  // An order still open stands to the close.
  const open = levelsOfTrade([{ ...BTC_ORDERS[0], status: "open", statusTimestamp: T0 + 5 * MIN }], trade);
  assert.equal(open[0].to, trade.closedAt);
  // Told as Hyperliquid tells it — its `open` row at the placing, then its last word: it ends at the last word.
  const told = levelsOfTrade([{ ...BTC_ORDERS[0], status: "open", statusTimestamp: BTC_ORDERS[0].order.timestamp }, BTC_ORDERS[0]], trade);
  assert.deepEqual(told.map((l) => [l.from - T0, l.to - T0]), [[5 * MIN, 2 * HOUR + 10 * MIN]]);
  // Placed and cancelled before the trade: no level over it, whatever its `open` row says.
  const before = { ...BTC_ORDERS[0], order: { ...BTC_ORDERS[0].order, oid: 9100, timestamp: T0 - 9 * 24 * HOUR }, statusTimestamp: T0 - 8 * 24 * HOUR };
  assert.deepEqual(levelsOfTrade([{ ...before, status: "open", statusTimestamp: T0 - 9 * 24 * HOUR }, before], trade), []);
});

test("span: the finest interval that shows the trade with room in at most REPLAY_MOST candles, and that the venue still keeps", () => {
  const now = T0 + 6 * HOUR;
  const s = replaySpan(T0, T0 + 3 * HOUR + 5 * MIN, now);
  assert.equal(s.interval, "3m");
  assert.ok((s.end - s.start) / s.grain <= REPLAY_MOST);
  assert.ok(s.start < T0 && s.end > T0 + 3 * HOUR + 5 * MIN);
  // A scalp of a minute: one-minute candles, a dozen before.
  const scalp = replaySpan(T0, T0 + MIN, now);
  assert.equal(scalp.interval, "1m");
  assert.equal(scalp.start, T0 - 12 * MIN);
  // Ten months ago the venue keeps no hour's candles (5 000 of them, some 208 days): two hours'.
  const old = replaySpan(T0 - 300 * 24 * HOUR, T0 - 299 * 24 * HOUR, now);
  assert.equal(old.interval, "2h");
  // Years ago: a day's, whatever fits.
  assert.equal(replaySpan(T0 - 3_000 * 24 * HOUR, T0 - 2_999 * 24 * HOUR, now).interval, "1d");
  // Never past now.
  assert.ok(replaySpan(T0, now - MIN, now).end <= now);
});

test("candles: the venue's answer read, sorted, one a moment; the candle of a moment", () => {
  const raw = candles(T0, T0 + 20 * MIN, 5 * MIN);
  const read = parseReplayCandles([raw[2], raw[0], raw[1], raw[0], { t: 5, o: "x" }]);
  assert.deepEqual(read.map((c) => c[0]), [T0, T0 + 5 * MIN, T0 + 10 * MIN]);
  assert.equal(candleIndexOf(read, T0 + 7 * MIN), 1);
  assert.equal(candleIndexOf(read, T0 - 1), 0);
  assert.equal(candleIndexOf(read, T0 + 99 * MIN), 2);
});

test("the replay: marks on their candles, levels, the money in percent of the most held — dollars and the address only when shown", () => {
  const fills = parseReplayFills(BTC_FILLS, USER);
  const trade = replayTradeAt(fills, "BTC", T0, T0 + 3 * HOUR + 5 * MIN);
  const grain = 5 * MIN;
  const cs = parseReplayCandles(candles(T0 - 2 * HOUR, T0 + 4 * HOUR, grain));
  const input = { network: "mainnet", trade, funding: parseReplayFunding(BTC_FUNDING), levels: levelsOfTrade(BTC_ORDERS, trade), candles: cs, span: { interval: "5m", grain } };
  const hidden = replayOf(input, { address: null, usd: false });
  assert.equal(hidden.coin, "BTC");
  assert.equal(hidden.side, "long");
  assert.equal(hidden.end, "take-profit");
  assert.equal(hidden.entry, 59_500);
  assert.equal(hidden.exit, 61_500);
  assert.equal(hidden.stop, 59_500, "the stop that stood last");
  assert.equal(hidden.target, 62_000);
  const net = 4_000 - 106.85 - 1.7;
  assert.equal(hidden.pct.net, Number(((net / 119_000) * 100).toFixed(4)));
  assert.equal(hidden.pct.price, Number(((4_000 / 119_000) * 100).toFixed(4)));
  assert.equal(hidden.pct.fees, Number(((-106.85 / 119_000) * 100).toFixed(4)));
  assert.equal(hidden.pct.funding, Number(((-1.7 / 119_000) * 100).toFixed(4)));
  assert.equal(hidden.usd, null);
  assert.equal(hidden.framesUsd, null);
  assert.equal(hidden.address, null);
  assert.equal(hidden.proof, null);
  // Nothing finer than a minute, no size in coins, no id of a fill.
  assert.equal(hidden.openedAt % MIN, 0);
  const text = JSON.stringify(hidden);
  for (const secret of [USER, hash(1), "9004", '"sz"', '"tid"', '"oid"']) assert.ok(!text.includes(secret), secret);
  // The marks: the open, the add, the reduce, the close — each on its candle, its size a part of the most held.
  assert.deepEqual(hidden.marks.map((m) => [m.kind, m.i, m.px, m.part]), [
    ["open", 24, 60_000, 0.5],
    ["add", 32, 59_000, 0.5],
    ["reduce", 48, 61_000, 0.5],
    ["close", 61, 62_000, 0.5],
  ]);
  assert.equal(hidden.open, 24);
  assert.equal(hidden.close, 61);
  assert.deepEqual(hidden.levels.map((l) => [l.kind, l.px, l.from, l.to]), [
    ["stop", 58_000, 25, 50],
    ["stop", 59_500, 50, 61],
    ["take-profit", 62_000, 50, 61],
  ]);
  // The frames: nothing before the open; the trade's own net from the close on.
  assert.equal(hidden.frames.length, cs.length);
  assert.ok(hidden.frames.slice(0, 24).every((f) => f === 0));
  assert.ok(hidden.frames.slice(61).every((f) => f === hidden.pct.net));
  // In between, the net at a candle's close: after the open, 1 BTC held from 60 000, its fee paid.
  const c24 = cs[24][4];
  assert.equal(hidden.frames[24], Number((((c24 - 60_000) - 26) / 119_000 * 100).toFixed(4)));

  const shown = replayOf(input, { address: USER.toUpperCase().replace("0X", "0x"), usd: true });
  assert.equal(shown.address, USER);
  assert.deepEqual(shown.usd, { net: Number(net.toFixed(4)), price: 4_000, fees: -106.85, funding: -1.7 });
  assert.equal(shown.framesUsd.at(-1), Number(net.toFixed(2)));
  assert.deepEqual(shown.proof.map((p) => p.hash), [hash(1), hash(2), hash(3), hash(4)]);
  assert.equal(proofLinkOf("mainnet", hash(1)), `https://app.hyperliquid.xyz/explorer/tx/${hash(1)}`);
  assert.equal(proofLinkOf("testnet", hash(1)), `https://app.hyperliquid-testnet.xyz/explorer/tx/${hash(1)}`);
});

test("no replay of a trade still open, or of one the candles do not reach", () => {
  const fills = parseReplayFills(BTC_FILLS, USER);
  const open = replayTradesOf(parseReplayFills(BTC_FILLS.slice(0, 3)), "BTC")[0];
  const grain = 5 * MIN;
  const cs = parseReplayCandles(candles(T0 - 2 * HOUR, T0 + 4 * HOUR, grain));
  const base = { network: "mainnet", funding: [], levels: [], span: { interval: "5m", grain } };
  assert.equal(replayOf({ ...base, trade: open, candles: cs }, { address: null, usd: false }), null);
  const trade = replayTradeAt(fills, "BTC", T0, T0 + 3 * HOUR + 5 * MIN);
  assert.equal(replayOf({ ...base, trade, candles: cs.filter((c) => c[0] > T0) }, { address: null, usd: false }), null, "candles start after the open");
  assert.equal(replayOf({ ...base, trade, candles: cs.filter((c) => c[0] < T0 + 2 * HOUR) }, { address: null, usd: false }), null, "candles end before the close");
});

test("a fill too small to write as a part of the most held: its mark says 0, and the replay still reads back whole", () => {
  // A position of 10 BTC, an add of 0.0001 — 0.001% of the most held — and the close.
  const tiny = [
    fill({ px: 60_000, sz: 10, side: "B", time: T0, start: 0, fee: 270, tid: 21 }),
    fill({ px: 60_100, sz: 0.0001, side: "B", time: T0 + 40 * MIN, start: 10, fee: 0.0027, tid: 22 }),
    fill({ px: 61_000, sz: 10.0001, side: "A", time: T0 + 2 * HOUR, start: 10.0001, fee: 275, tid: 23, dir: "Close Long" }),
  ];
  const trade = replayTradeAt(parseReplayFills(tiny, USER), "BTC", T0, T0 + 2 * HOUR);
  assert.ok(trade);
  const grain = 5 * MIN;
  const view = replayOf({ network: "mainnet", trade, funding: [], levels: [], candles: parseReplayCandles(candles(T0 - 2 * HOUR, T0 + 4 * HOUR, grain)), span: { interval: "5m", grain } }, { address: null, usd: false });
  const add = view.marks.find((m) => m.kind === "add");
  assert.equal(add.part, 0, "0.0001 of 10.0001, to four digits");
  assert.deepEqual(parseReplayView(JSON.parse(JSON.stringify(view))), view, "a link that opens");
  assert.equal(parseReplayView({ ...JSON.parse(JSON.stringify(view)), marks: [{ ...add, part: -0.0001 }] }), null, "below zero is none");
});

test("the orders Hyperliquid keeps: its last 2 000 — a trade older than them has its stop and take-profit unknown, and says so", () => {
  const trade = { openedAt: T0 };
  const row = (at) => ({ order: { coin: "BTC", side: "A", oid: at, timestamp: at, isTrigger: false, orderType: "Limit" }, status: "filled", statusTimestamp: at });
  assert.equal(REPLAY_ORDERS_KEPT, 2_000);
  assert.equal(ordersReach(BTC_ORDERS, trade), true, "fewer than the venue keeps: every order there is");
  assert.equal(ordersReach(Array.from({ length: 2_000 }, (_, i) => row(T0 + HOUR + i)), trade), false, "full, and all after the open");
  assert.equal(ordersReach(Array.from({ length: 2_000 }, (_, i) => row(T0 - HOUR + i)), trade), true, "full, and reaching back past the open");
  assert.equal(ordersReach(null, trade), false, "no answer reaches nothing");
  const fills = parseReplayFills(BTC_FILLS, USER);
  const t = replayTradeAt(fills, "BTC", T0, T0 + 3 * HOUR + 5 * MIN);
  const grain = 5 * MIN;
  const input = { network: "mainnet", trade: t, funding: [], levels: [], candles: parseReplayCandles(candles(T0 - 2 * HOUR, T0 + 4 * HOUR, grain)), span: { interval: "5m", grain } };
  assert.equal(replayOf(input, { address: null, usd: false }).levelsKnown, true, "unsaid — known");
  const unknown = replayOf({ ...input, levelsKnown: false }, { address: null, usd: false });
  assert.equal(unknown.levelsKnown, false);
  assert.equal(unknown.stop, null);
  assert.deepEqual(parseReplayView(JSON.parse(JSON.stringify(unknown))), unknown);
});

test("one filter of a market's name: a perp of Hyperliquid's dex or of a HIP-3 dex; a spot pair, an index or markup none", () => {
  for (const coin of ["BTC", "kPEPE", "xyz:TSLA", "flx:GOLD"]) assert.ok(REPLAY_COIN.test(coin), coin);
  for (const coin of ["@107", "PURR/USDC", "BTC<b>", "XYZ:TSLA", "", "A".repeat(17)]) assert.ok(!REPLAY_COIN.test(coin), coin);
  const odd = { ...BTC_FILLS[0], coin: "BTC-PERP", tid: 90 };
  assert.deepEqual(parseReplayFills([odd], USER), [], "a fill the server would refuse is never offered");
});

test("a stored replay is read back field by field; anything else, or anything more, is none", () => {
  const fills = parseReplayFills(BTC_FILLS, USER);
  const trade = replayTradeAt(fills, "BTC", T0, T0 + 3 * HOUR + 5 * MIN);
  const grain = 5 * MIN;
  const cs = parseReplayCandles(candles(T0 - 2 * HOUR, T0 + 4 * HOUR, grain));
  const input = { network: "mainnet", trade, funding: parseReplayFunding(BTC_FUNDING), levels: levelsOfTrade(BTC_ORDERS, trade), candles: cs, span: { interval: "5m", grain } };
  for (const show of [{ address: null, usd: false }, { address: USER, usd: true }]) {
    const view = replayOf(input, show);
    assert.deepEqual(parseReplayView(JSON.parse(JSON.stringify(view))), view);
  }
  const view = JSON.parse(JSON.stringify(replayOf(input, { address: null, usd: false })));
  const bad = [
    { ...view, extra: 1 },
    { ...view, v: 2 },
    { ...view, coin: "BTC<script>" },
    { ...view, interval: "7m" },
    { ...view, grain: 1 },
    { ...view, close: 10_000 },
    { ...view, frames: view.frames.slice(1) },
    { ...view, usd: { net: 1, price: 1, fees: 0, funding: 0 } },
    { ...view, proof: [{ hash: hash(1), time: 1 }] },
    { ...view, address: "0xnot" },
    { ...view, marks: [{ ...view.marks[0], part: 2 }] },
    { ...view, levelsKnown: "yes" },
    (({ levelsKnown, ...rest }) => rest)(view),
    { ...view, levels: [{ kind: "trail", px: 1, from: 0, to: 1 }] },
  ];
  for (const b of bad) assert.equal(parseReplayView(b), null, JSON.stringify(b).slice(0, 80));
  assert.equal(parseReplayView(null), null);
  assert.equal(parseReplayView([]), null);
});
