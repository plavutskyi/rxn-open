import assert from "node:assert/strict";
import test from "node:test";

import {
  CLUSTER_FRAMES,
  FRAME_MS,
  Footprint,
  GROUP_MULTIPLES,
  HISTORY_INTERVAL,
  JOIN_DEFAULT,
  RING_BYTES_PER_TRADE,
  RING_CAPACITY,
  TakerJoin,
  TradeRing,
  autoGroup,
  baseStep,
  deltaOf,
  frameStart,
  imbalancesOf,
  isClusterFrame,
  isGroupMultiple,
  joinTrades,
  levelKey,
  levelPrice,
  pocOf,
  profileOf,
  regroup,
  stacksOf,
  stepDecimals,
  valueAreaOf,
  volumeOf,
} from "./cluster.ts";

const T0 = 1_793_661_000_000; // a minute's start
let nextId = 1;
const trade = (time, price, size, side, order = null) => ({ id: nextId++, time, price, size, side, order });
const buy = (time, price, size, order) => trade(time, price, size, "buy", order);
const sell = (time, price, size, order) => trade(time, price, size, "sell", order);
const levels = (entries) => new Map(entries.map(([k, b, s]) => [k, { buy: b, sell: s }]));
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("frames: 15 s to an hour, the venue's own candle only from a minute up", () => {
  assert.deepEqual([...CLUSTER_FRAMES], ["15s", "30s", "1m", "5m", "15m", "1h"]);
  assert.deepEqual(CLUSTER_FRAMES.map((f) => FRAME_MS[f]), [15_000, 30_000, 60_000, 300_000, 900_000, 3_600_000]);
  assert.equal(HISTORY_INTERVAL["15s"], undefined);
  assert.equal(HISTORY_INTERVAL["30s"], undefined);
  assert.equal(HISTORY_INTERVAL["1m"], "1m");
  assert.equal(HISTORY_INTERVAL["1h"], "1h");
  assert.equal(frameStart(T0 + 14_999, 15_000), T0);
  assert.equal(frameStart(T0 + 15_000, 15_000), T0 + 15_000);
  assert.ok(isClusterFrame("5m") && !isClusterFrame("2m") && !isClusterFrame(60));
});

test("the market's step: five figures, never finer than the venue's decimals, never coarser than a whole unit", () => {
  assert.equal(baseStep(76_816, 1), 1);
  assert.equal(baseStep(121_510, 1), 1, "the venue takes any whole price");
  assert.equal(baseStep(3_012.4, 2), 0.1);
  assert.equal(baseStep(23.456, 4), 0.001);
  /* kPEPE-like: 0.0041 with no size decimals — five figures would be 1e-7, the venue allows six decimals. */
  assert.equal(baseStep(0.0041, 6), 0.000001);
  /* Spot allows eight less the size decimals: the same price goes finer. */
  assert.equal(baseStep(0.0041, 8), 0.0000001);
  assert.equal(baseStep(0, 4), 1);
  assert.equal(baseStep(Number.NaN, 4), 1);
  assert.deepEqual([0.1, 0.01, 1, 25, 0.000001].map(stepDecimals), [1, 2, 0, 0, 6]);
});

test("grouping the price: whole steps, the same price always on one level, ×1 … ×25", () => {
  assert.deepEqual([...GROUP_MULTIPLES], [1, 2, 5, 10, 25]);
  assert.ok(isGroupMultiple(25) && !isGroupMultiple(3));
  /* 0.3 / 0.1 is 2.9999999999999996 in floats: still the level of 0.3. */
  assert.equal(levelKey(0.3, 0.1), 3);
  assert.equal(levelPrice(levelKey(0.3, 0.1), 0.1), 0.3);
  assert.equal(levelKey(76_816, 1), 76_816);
  assert.equal(levelPrice(3_072, 25), 76_800);
  const fine = levels([
    [76_800, 1, 2],
    [76_801, 0.5, 0],
    [76_809, 0, 1],
    [76_810, 2, 2],
    [76_824, 1, 1],
    [76_825, 3, 0],
  ]);
  /* A level's buyers go to the coarse row at or over it, its sellers to the one at or under it — the book's rule. */
  const sorted = (m) => [...m.entries()].sort((a, b) => a[0] - b[0]);
  const by10 = regroup(fine, 10);
  assert.deepEqual(sorted(by10), [
    [7_680, { buy: 1, sell: 3 }],
    [7_681, { buy: 2.5, sell: 2 }],
    [7_682, { buy: 0, sell: 1 }],
    [7_683, { buy: 4, sell: 0 }],
  ]);
  const by25 = regroup(fine, 25);
  assert.deepEqual(sorted(by25), [
    [3_072, { buy: 1, sell: 6 }],
    [3_073, { buy: 6.5, sell: 0 }],
  ]);
  /* Regrouping never changes what was traded, and ×1 is a copy that does not share the levels. */
  const same = regroup(fine, 1);
  same.get(76_800).buy = 99;
  assert.equal(fine.get(76_800).buy, 1);
  const sum = (m) => [...m.values()].reduce((a, l) => a + l.buy + l.sell, 0);
  assert.equal(sum(by10), sum(fine));
  assert.equal(sum(by25), sum(fine));
});

test("auto grouping: the smallest multiple that fits the typical candle into the rows", () => {
  assert.equal(autoGroup([], 24), 1);
  assert.equal(autoGroup([10, 12, 20], 24), 1);
  /* A median of 60 steps: ×2 gives 31 levels, ×5 gives 13. */
  assert.equal(autoGroup([40, 60, 400], 24), 5);
  assert.equal(autoGroup([5_000], 24), 25, "none fits: the largest");
  assert.equal(autoGroup([48], 24), 5, "×2 would need 25 levels");
  assert.equal(autoGroup([46], 24), 2);
});

test("trades fold into levels: buyers and sellers apart, the candle's delta and volume", () => {
  const fp = new Footprint({ frameMs: 15_000, step: 1 });
  fp.add(buy(T0 + 1_000, 76_810.4, 0.5));
  fp.add(buy(T0 + 2_000, 76_810, 0.25));
  fp.add(sell(T0 + 3_000, 76_810.9, 1));
  fp.add(sell(T0 + 4_000, 76_808, 2));
  fp.add(buy(T0 + 5_000, 76_812, 0.1));
  assert.equal(fp.size, 1);
  const c = fp.last();
  assert.equal(c.start, T0);
  assert.deepEqual([...c.levels.entries()].sort((a, b) => a[0] - b[0]), [
    [76_808, { buy: 0, sell: 2 }],
    /* Off the grid, a buy goes up a level and a sale down one: the book's rule (`tick.ts` `printRow`). */
    [76_810, { buy: 0.25, sell: 1 }],
    [76_811, { buy: 0.5, sell: 0 }],
    [76_812, { buy: 0.1, sell: 0 }],
  ]);
  close(c.buy, 0.85);
  close(c.sell, 3);
  close(deltaOf(c), -2.15);
  close(volumeOf(c), 3.85);
  assert.equal(c.trades, 5);
  assert.deepEqual([c.open, c.high, c.low, c.close], [76_810.4, 76_812, 76_808, 76_812]);
  /* The next 15 s is a new candle. */
  fp.add(buy(T0 + 15_000, 76_813, 1));
  assert.equal(fp.size, 2);
  assert.equal(fp.last().start, T0 + 15_000);
});

test("a trade heard late lands in its own candle and keeps open and close in time order", () => {
  const fp = new Footprint({ frameMs: 60_000, step: 1 });
  fp.add(buy(T0 + 30_000, 100, 1));
  fp.add(sell(T0 + 50_000, 102, 1));
  /* The venue's last trades, read after the socket's: older than both. */
  fp.add(buy(T0 + 10_000, 99, 1));
  fp.add(buy(T0 - 30_000, 98, 1));
  const [first, second] = fp.candles();
  assert.equal(first.start, T0 - 60_000);
  assert.equal(second.start, T0);
  assert.equal(second.open, 99, "the earliest trade opens the candle");
  assert.equal(second.close, 102, "the latest closes it");
  /* Two prints of one moment: the later one heard is the close. */
  fp.add(sell(T0 + 50_000, 101, 1));
  assert.equal(second.close, 101);
  assert.deepEqual(fp.between(T0, T0 + 60_000).map((c) => c.start), [T0]);
  assert.equal(fp.at(T0), second);
  assert.equal(fp.at(T0 + 60_000), null);
  assert.deepEqual(fp.between(T0 - 60_000, T0 + 120_000).map((c) => c.start), [T0 - 60_000, T0]);
  assert.equal(fp.add(buy(T0, 100, 0)), null, "no size, no trade");
});

test("the footprint keeps at most its candles: the oldest go, and a trade older than all is not taken back", () => {
  const fp = new Footprint({ frameMs: 15_000, step: 1, maxCandles: 3 });
  for (let i = 0; i < 5; i += 1) fp.add(buy(T0 + i * 15_000, 100 + i, 1));
  assert.deepEqual(fp.candles().map((c) => c.start), [T0 + 30_000, T0 + 45_000, T0 + 60_000]);
  assert.equal(fp.add(buy(T0, 100, 1)), null);
  assert.equal(fp.size, 3);
  /* A trade inside a candle still kept goes in. */
  assert.ok(fp.add(sell(T0 + 31_000, 102, 1)));
  /* A gap between candles takes its own candle and pushes the oldest out. */
  fp.add(buy(T0 + 52_000 - 7_000, 99, 1));
  assert.equal(fp.size, 3);
  assert.throws(() => new Footprint({ frameMs: 0, step: 1 }));
});

test("point of control: the level with the most volume, the lower of two equal", () => {
  assert.equal(pocOf(levels([[10, 1, 1], [11, 3, 0], [12, 0, 2.5]])), 11);
  assert.equal(pocOf(levels([[12, 1, 1], [10, 2, 0], [11, 0, 0.5]])), 10, "a tie goes to the lower price");
  assert.equal(pocOf(new Map()), null);
  const fp = new Footprint({ frameMs: 60_000, step: 1 });
  [buy(T0, 100, 1), sell(T0 + 1, 101, 4), buy(T0 + 2, 101, 1), buy(T0 + 3, 102, 2)].forEach((t) => fp.add(t));
  assert.equal(pocOf(fp.last().levels), 101);
  /* Grouped ×2: 100–101 and 102–103 — the lower pair holds 6. */
  assert.equal(pocOf(regroup(fp.last().levels, 2)), 50);
});

test("diagonal imbalance: buyers at a level against sellers a level lower, at the chosen ratio", () => {
  const book = levels([
    [100, 0, 4], // lowest level: no buyers under it to weigh against
    [101, 12, 1], // buy 12 vs sell at 100 → 4: 3×, an imbalance at 3, not at 4
    [102, 1, 9], // sell 9 vs buy at 103 → 2: 4.5×
    [103, 2, 0], // buy 2 vs sell at 102 → 9: none; highest level: no sellers over it
  ]);
  const at3 = imbalancesOf(book, 3);
  /* 100: sellers 4 against buyers 12 over them — none; 103: buyers 2 against sellers 9 under them — none. */
  assert.deepEqual([...at3.entries()].sort((a, b) => a[0] - b[0]), [
    [101, { buy: true, sell: false }],
    [102, { buy: false, sell: true }],
  ]);
  const at4 = imbalancesOf(book, 4);
  assert.equal(at4.get(101), undefined, "3× is not 4×");
  assert.deepEqual(at4.get(102), { buy: false, sell: true });
  /* An empty diagonal neighbour inside the candle is an imbalance — unless the side took less than the minimum. */
  const gap = levels([[100, 0, 1], [102, 3, 0], [103, 0, 5]]);
  assert.deepEqual(imbalancesOf(gap, 3).get(102), { buy: true, sell: false });
  assert.equal(imbalancesOf(gap, 3, 4).get(102), undefined);
  assert.deepEqual(imbalancesOf(gap, 3, 4).get(103), undefined, "the highest level has no buyers over it");
  /* A ratio under one makes no sense: it reads as one. */
  assert.deepEqual(imbalancesOf(levels([[1, 0, 1], [2, 1, 0]]), 0.2).get(2), { buy: true, sell: false });
  assert.equal(imbalancesOf(new Map(), 3).size, 0);
});

test("stacked imbalances: three levels or more in a row on one side", () => {
  const book = levels([
    [100, 0, 1],
    [101, 5, 0],
    [102, 5, 0],
    [103, 5, 1],
    [104, 0.5, 0], // 0.5 against the 1 sold under it: no imbalance, the run ends
    [105, 6, 0],
    [106, 0, 0.1],
  ]);
  const imb = imbalancesOf(book, 3);
  assert.deepEqual(stacksOf(imb, 3), [{ side: "buy", from: 101, to: 103 }]);
  assert.deepEqual(stacksOf(imb, 2), [{ side: "buy", from: 101, to: 103 }]);
  assert.deepEqual(stacksOf(imb, 5), []);
  const sells = new Map([[1, { buy: false, sell: true }], [2, { buy: false, sell: true }], [3, { buy: true, sell: true }], [5, { buy: true, sell: false }]]);
  assert.deepEqual(stacksOf(sells, 3), [{ side: "sell", from: 1, to: 3 }]);
});

test("the volume profile of the visible candles, and its value area", () => {
  const fp = new Footprint({ frameMs: 15_000, step: 1 });
  const sizes = { 98: 1, 99: 2, 100: 6, 101: 3, 102: 2, 103: 1 };
  let t = T0;
  for (const [price, size] of Object.entries(sizes)) {
    fp.add(buy(t, Number(price), size / 2));
    fp.add(sell(t + 15_000, Number(price), size / 2));
    t += 1;
  }
  assert.equal(fp.size, 2);
  const profile = profileOf(fp.candles());
  assert.deepEqual([...profile.keys()].sort((a, b) => a - b), [98, 99, 100, 101, 102, 103]);
  assert.deepEqual(profile.get(100), { buy: 3, sell: 3 });
  /* Only what is on screen: the first candle alone holds the buyers. */
  assert.deepEqual(profileOf(fp.between(T0, T0 + 15_000)).get(100), { buy: 3, sell: 0 });
  /* Total 15, 70% → 10.5: from 100 (6), 101 (3) over 99 (2), then 99 and 102 tie at 2 — the upper first. */
  const va = valueAreaOf(profile, 0.7);
  assert.deepEqual(va, { poc: 100, low: 100, high: 102, volume: 11, total: 15 });
  assert.deepEqual(valueAreaOf(profile, 1), { poc: 100, low: 98, high: 103, volume: 15, total: 15 });
  assert.equal(valueAreaOf(new Map()), null);
  /* Grouped ×2 the profile holds the same volume. */
  const by2 = profileOf(fp.candles(), 2);
  assert.equal([...by2.values()].reduce((a, l) => a + l.buy + l.sell, 0), 15);
});

test("joins: every print, one taker order, or a burst of one side", () => {
  const h1 = "0x" + "a".repeat(64);
  const h2 = "0x" + "b".repeat(64);
  const prints = [
    buy(T0, 100, 1, h1),
    buy(T0, 101, 2, h1),
    buy(T0, 102, 1, h1), // one order swept three levels
    buy(T0 + 40, 102, 0.5, h2), // another order, 40 ms later
    sell(T0 + 60, 101, 1, null), // no order known: stands alone
    sell(T0 + 400, 100, 1, null),
  ];
  assert.equal(joinTrades(prints, { by: "none", ms: 100 }).length, 6);
  const orders = joinTrades(prints, JOIN_DEFAULT);
  assert.equal(orders.length, 4);
  const [first] = orders;
  assert.equal(first.id, prints[0].id);
  assert.equal(first.prints, 3);
  close(first.size, 4);
  close(first.usd, 100 + 202 + 102);
  close(first.price, 404 / 4);
  assert.deepEqual([first.first, first.last, first.low, first.high], [100, 102, 100, 102]);
  /* A burst: the second order joins the first (40 ms), the sells stay apart (sides differ, then 340 ms). */
  const bursts = joinTrades(prints, { by: "burst", ms: 50 });
  assert.equal(bursts.length, 3);
  close(bursts[0].size, 4.5);
  assert.equal(bursts[0].until, T0 + 40);
  assert.equal(joinTrades(prints, { by: "burst", ms: 500 }).length, 2, "both sells within 500 ms");
  /* The same side of the same hash on two sides is two orders. */
  assert.equal(joinTrades([buy(T0, 1, 1, h1), sell(T0, 1, 1, h1)]).length, 2);
});

test("joining as prints come gives the trades of joining them all at once", () => {
  const prints = [];
  let t = T0;
  for (let i = 0; i < 400; i += 1) {
    t += i % 7 === 0 ? 0 : 1 + (i % 13) * 9;
    const order = i % 5 === 0 ? null : `0x${String(Math.floor(i / 3)).padStart(64, "0")}`;
    prints.push(trade(t, 100 + (i % 11), 0.1 + (i % 4) * 0.05, i % 3 === 0 ? "sell" : "buy", order));
  }
  for (const rule of [{ by: "none", ms: 0 }, { by: "order", ms: 0 }, { by: "burst", ms: 50 }, { by: "burst", ms: 250 }]) {
    const all = joinTrades(prints, rule);
    const live = new TakerJoin(rule);
    const rows = [];
    for (const p of prints) {
      const { taker, fresh } = live.push(p);
      if (fresh) rows.push(taker);
    }
    assert.deepEqual(rows, all, rule.by);
    close(rows.reduce((a, r) => a + r.size, 0), prints.reduce((a, p) => a + p.size, 0));
  }
});

test("the buffer: a fixed block of memory, the oldest overwritten, a cursor reads what came after it", () => {
  const ring = new TradeRing(4);
  assert.equal(ring.bytes, 4 * RING_BYTES_PER_TRADE, "a capacity under the starting room is the room");
  assert.equal(TradeRing.capacityFor(8_200_000), 200_000);
  const ts = Array.from({ length: 6 }, (_, i) => buy(T0 + i, 100 + i, 1));
  assert.ok(ring.push(ts[0]));
  assert.ok(ring.push(ts[1]));
  const seen = [];
  let cursor = ring.forEachSince(0, (t, seq) => seen.push([seq, t.price]));
  assert.deepEqual(seen, [[0, 100], [1, 101]]);
  assert.equal(cursor, 2);
  for (const t of ts.slice(2)) ring.push(t);
  assert.equal(ring.size, 4);
  assert.equal(ring.firstSeq, 2);
  assert.equal(ring.nextSeq, 6);
  assert.equal(ring.bytes, 4 * RING_BYTES_PER_TRADE, "the memory does not grow");
  /* A cursor older than the oldest kept reads from the oldest. */
  const after = [];
  cursor = ring.forEachSince(cursor - 1, (t, seq) => after.push([seq, t.price]));
  assert.deepEqual(after, [[2, 102], [3, 103], [4, 104], [5, 105]]);
  assert.equal(ring.at(1), null);
  assert.equal(ring.at(5).price, 105);
  assert.equal(ring.at(6), null);
  assert.equal(ring.firstTime, T0);
  assert.equal(ring.lastTime, T0 + 5);
});

test("the buffer starts small and doubles as trades come, never past its capacity", () => {
  const ring = new TradeRing(10, 2);
  assert.equal(ring.bytes, 2 * RING_BYTES_PER_TRADE);
  for (let i = 0; i < 3; i += 1) ring.push(buy(T0 + i, 100 + i, 1));
  assert.equal(ring.bytes, 4 * RING_BYTES_PER_TRADE);
  for (let i = 3; i < 25; i += 1) ring.push(buy(T0 + i, 100 + i, 1));
  assert.equal(ring.bytes, 10 * RING_BYTES_PER_TRADE, "8, then the capacity — not 16");
  assert.equal(ring.size, 10);
  const prices = [];
  ring.forEachSince(0, (t) => prices.push(t.price));
  assert.deepEqual(prices, Array.from({ length: 10 }, (_, i) => 115 + i), "the newest ten, oldest first, through every growth");
  /* A ring that wrapped before it grew keeps its order too. */
  const wrapped = new TradeRing(8, 4);
  for (let i = 0; i < 4; i += 1) wrapped.push(sell(T0 + i, 1 + i, 1));
  wrapped.push(sell(T0 + 4, 5, 1));
  const order = [];
  wrapped.forEachSince(0, (t) => order.push(t.price));
  assert.deepEqual(order, [1, 2, 3, 4, 5]);
  /* By default: about 8 MB at most for a market. */
  assert.ok(RING_CAPACITY * RING_BYTES_PER_TRADE <= 8_200_000);
  assert.ok(new TradeRing().bytes < 200_000, "a quiet market's buffer stays small");
});

test("the buffer takes a trade once, keeps its side, and gives the prints of one order one number", () => {
  const ring = new TradeRing(16);
  const h = "0x" + "c".repeat(64);
  const a = buy(T0, 100, 1, h);
  const b = buy(T0, 101, 1, h);
  const c = sell(T0, 101, 1, h);
  const d = sell(T0 + 1, 100, 2, null);
  assert.ok(ring.push(a) && ring.push(b) && ring.push(c) && ring.push(d));
  assert.equal(ring.push(a), false, "heard twice, taken once");
  assert.equal(ring.push({ ...d, id: 999_999, size: 0 }), false, "no size, no trade");
  assert.equal(ring.size, 4);
  const back = [];
  ring.forEachSince(0, (t) => back.push(t));
  assert.equal(back[0].order, back[1].order);
  assert.notEqual(back[0].order, back[2].order, "the other side of the hash is another order");
  assert.equal(back[3].order, null);
  assert.deepEqual(back.map((t) => t.side), ["buy", "buy", "sell", "sell"]);
  /* The order numbers join as the hashes did. */
  assert.equal(joinTrades(back).length, 3);
  /* Ids as large as the venue's (around 10^15) come back exact. */
  const big = { id: 1_065_286_347_232_596, time: T0 + 2, price: 1, size: 1, side: "buy" };
  ring.push(big);
  assert.equal(ring.at(ring.nextSeq - 1).id, big.id);
});
