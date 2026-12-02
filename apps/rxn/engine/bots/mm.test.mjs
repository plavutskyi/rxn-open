import assert from "node:assert/strict";
import test from "node:test";

import { MIN_ORDER_USD, wirePrice } from "../market.ts";
import {
  MM,
  ceilPrice,
  floorPrice,
  mmBand,
  mmBandFits,
  mmCostPerMillion,
  mmFeePerMillion,
  mmFill,
  mmLineCoins,
  mmMaxCoins,
  mmNet,
  mmProblem,
  mmRisk,
  mmRoom,
  mmStart,
  mmStep,
  mmUnrealised,
  priceTick,
} from "./mm.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const mm = (over = {}) => ({ coin: "ETH", szDecimals: 4, quoteUsd: 20, maxInventoryUsd: 200, lower: 2910, upper: 3090, offsetBps: 0, bias: "neutral", pauseBps: 50, volumeUsd: 0, ...over });
const RISK = { net: 0, maxLossUsd: 50, exitRate: 0.00065, gapShare: 0.01 };
const at = (now, bid, ask, mark = (bid + ask) / 2) => ({ now, bid, ask, mark });
const valid = (price, sz) => Number(wirePrice(price, sz)) === price;

test("MM: what it refuses — under $10 an order, an inventory under one order, a band under 0.5 % or over 20 %, an offset, a pause or a target out of range", () => {
  assert.equal(mmProblem(mm(), 3000), null);
  assert.equal(mmProblem(mm({ quoteUsd: 9 }), 3000), "BELOW_MINIMUM");
  assert.equal(mmProblem(mm({ maxInventoryUsd: 15 }), 3000), "INVENTORY");
  assert.equal(mmProblem(mm({ lower: 2990 }), 3000), "BAND");
  assert.equal(mmProblem(mm({ upper: 3700 }), 3000), "BAND");
  assert.equal(mmProblem(mm({ lower: 3100 }), 3000), "BAND");
  assert.equal(mmProblem(mm({ offsetBps: 101 }), 3000), "OFFSET");
  assert.equal(mmProblem(mm({ pauseBps: 5 }), 3000), "PAUSE");
  assert.equal(mmProblem(mm({ bias: "up" }), 3000), "BIAS");
  assert.equal(mmProblem(mm({ volumeUsd: -1 }), 3000), "VOLUME");
  assert.equal(mmProblem(mm(), null), "NO_PRICE");
});

test("MM: Hyperliquid's price steps — five figures, the decimals a market allows, whole numbers always", () => {
  assert.equal(priceTick(91_234.5, 5), 1);
  assert.equal(priceTick(123_456, 5), 1);
  assert.equal(priceTick(3_012.34, 4), 0.1);
  assert.equal(priceTick(151.234, 2), 0.01);
  assert.equal(priceTick(31.2345, 2), 0.001);
  assert.equal(priceTick(0.123456, 0), 0.00001);
  assert.equal(priceTick(0.0123456, 0), 0.000001);
  for (const [x, sz] of [[91_234.56, 5], [3_012.37, 4], [151.2345, 2], [31.23456, 2], [0.0123456, 0], [9_999.95, 5]]) {
    const lo = floorPrice(x, sz);
    const hi = ceilPrice(x, sz);
    assert.ok(lo <= x && hi >= x, `${lo} ≤ ${x} ≤ ${hi}`);
    assert.ok(valid(lo, sz) && valid(hi, sz), `${lo}, ${hi} on the steps`);
  }
  const band = mmBand(3000, 0.03, 4);
  assert.deepEqual(band, { lower: 2910, upper: 3090 });
});

test("MM: its inventory and its largest order — dollars at the middle and at the bottom of its band", () => {
  close(mmMaxCoins(mm()), 0.0666);
  /* $20 at $2 910, raised to the lot: worth at least $20 there, and so no order of it is larger. */
  assert.equal(mmLineCoins(mm()), 0.0069);
  assert.ok(mmLineCoins(mm()) * 2910 >= 20);
});

test("MM: flat and long-side — one buy at the best bid, worth at least $10, nothing that reduces", () => {
  const p = mm();
  const s = mmStart(p, 0);
  const out = mmStep(p, s, at(0, 3000, 3000.1), [], RISK, true);
  assert.equal(out.end, null);
  assert.equal(out.place.length, 1);
  const [buy] = out.place;
  assert.equal(buy.side, "buy");
  assert.equal(buy.reduceOnly, false);
  assert.equal(buy.price, 3000);
  assert.ok(buy.size * buy.price >= MIN_ORDER_USD && buy.size * buy.price < 21);
});

test("MM: a step away from the middle, never across the book — post-only on its own steps", () => {
  const p = mm({ offsetBps: 5 });
  const out = mmStep(p, mmStart(p, 0), at(0, 2999, 3001), [], RISK, true);
  assert.equal(out.place[0].price, floorPrice(3000 * (1 - 0.0005), 4));
  /* A book one step wide with a wide offset inside it would cross: the buy stays under the ask. */
  const wide = mm({ offsetBps: 0 });
  const tight = mmStep(wide, { ...mmStart(wide, 0), side: "long" }, at(0, 3000, 3000.1), [], RISK, true);
  assert.ok(tight.place[0].price < 3000.1);
});

test("MM: holding — a buy that opens and a sell that only reduces, both leaning to shed what it holds", () => {
  const p = mm();
  let s = mmStart(p, 0);
  s = mmFill(p, s, { side: "buy", price: 3000, size: 0.0333, fee: 0.015, builderFee: 0.01 });
  assert.equal(s.side, "long");
  const out = mmStep(p, s, at(60_000, 3000, 3002), [], RISK, true);
  const buy = out.place.find((o) => o.side === "buy");
  const sell = out.place.find((o) => o.side === "sell");
  assert.ok(buy && !buy.reduceOnly);
  assert.ok(sell && sell.reduceOnly);
  assert.ok(sell.size <= 0.0333 + 1e-12);
  /* Half its inventory held: both prices lean down by half a half-spread (the book is 2 wide: 0.5). */
  assert.equal(buy.price, 2999.5);
  assert.equal(sell.price, 3001.5);
});

test("MM: back to flat it opens on the other side (neutral), or the same one (a bias)", () => {
  const p = mm();
  let s = mmStart(p, 0);
  s = mmFill(p, s, { side: "buy", price: 3000, size: 0.01, fee: 0, builderFee: 0 });
  s = mmFill(p, s, { side: "sell", price: 3001, size: 0.01, fee: 0, builderFee: 0 });
  assert.equal(s.pos, 0);
  assert.deepEqual([s.side, s.turn], ["long", true], "set to turn, not turned yet");
  close(s.realised, 0.01);
  const out = mmStep(p, s, at(0, 3000, 3000.1), [], RISK, true);
  assert.deepEqual([out.state.side, out.state.turn], ["short", false]);
  assert.deepEqual(out.place.map((o) => [o.side, o.reduceOnly]), [["sell", false]]);
  const biased = mm({ bias: "long" });
  let b = mmStart(biased, 0);
  b = mmFill(biased, b, { side: "buy", price: 3000, size: 0.01, fee: 0, builderFee: 0 });
  b = mmFill(biased, b, { side: "sell", price: 3001, size: 0.01, fee: 0, builderFee: 0 });
  assert.deepEqual([b.side, b.turn], ["long", false]);
});

test("MM: it turns only once nothing of the old side's opening rests — its buy off first, the turn at the step after", () => {
  const p = mm();
  let s = mmStart(p, 0);
  s = mmFill(p, s, { side: "buy", price: 3000, size: 0.0067, fee: 0, builderFee: 0 });
  s = mmFill(p, s, { side: "sell", price: 3001, size: 0.0067, fee: 0, builderFee: 0 });
  /* Its buy that opened the long still rests: it comes off, nothing opens, it stays long — its stop on the long side. */
  const bid = { key: "b", slot: 0, side: "buy", price: 2999.9, size: 0.0067 };
  const first = mmStep(p, s, at(0, 3000, 3000.1), [bid], RISK, true);
  assert.deepEqual([first.state.side, first.state.turn], ["long", true]);
  assert.deepEqual(first.cancel, ["b"]);
  assert.deepEqual(first.place, []);
  /* Asked off, not gone yet: still nothing, never asked off twice. */
  const second = mmStep(p, first.state, at(60_000, 3000, 3000.1), [{ ...bid, leaving: true }], RISK, true);
  assert.deepEqual([second.state.side, second.cancel, second.place], ["long", [], []]);
  /* Gone: it turns and opens on the short side. */
  const third = mmStep(p, second.state, at(120_000, 3000, 3000.1), [], RISK, true);
  assert.equal(third.state.side, "short");
  assert.deepEqual(third.place.map((o) => [o.side, o.reduceOnly]), [["sell", false]]);
  /* The old buy filled late instead: it holds long again and never turned. */
  const late = mmFill(p, second.state, { side: "buy", price: 2999.9, size: 0.0067, fee: 0, builderFee: 0 });
  assert.deepEqual([late.side, late.turn, late.pos], ["long", false, 0.0067]);
});

test("MM: an order that opens still coming off holds its place and its room — no second one beside it", () => {
  const p = mm();
  const s = mmStart(p, 0);
  const leaving = { key: "b", slot: 0, side: "buy", price: 2999, size: 0.0067, leaving: true };
  const out = mmStep(p, s, at(0, 3000, 3000.1), [leaving], RISK, true);
  assert.deepEqual(out.place, []);
  assert.deepEqual(out.cancel, []);
  /* An opening sell resting while it is on the long side: off, and nothing opens until it is gone. */
  const wrong = mmStep(p, s, at(0, 3000, 3000.1), [{ key: "a", slot: 1, side: "sell", price: 3001, size: 0.0067 }], RISK, true);
  assert.deepEqual(wrong.cancel, ["a"]);
  assert.deepEqual(wrong.place, []);
});

test("MM: a fill read late past flat opens the other side at its price", () => {
  const p = mm();
  let s = mmStart(p, 0);
  s = mmFill(p, s, { side: "buy", price: 3000, size: 0.01, fee: 0, builderFee: 0 });
  s = mmFill(p, s, { side: "sell", price: 3010, size: 0.03, fee: 0, builderFee: 0 });
  close(s.pos, -0.02);
  assert.equal(s.side, "short");
  close(s.cost, 3010 * 0.02);
  close(s.realised, 0.1);
});

test("MM: its inventory full — nothing opens, what reduces still rests", () => {
  const p = mm();
  let s = mmStart(p, 0);
  s = mmFill(p, s, { side: "buy", price: 3000, size: mmMaxCoins(p), fee: 0, builderFee: 0 });
  const out = mmStep(p, s, at(0, 3000, 3000.1), [], RISK, true);
  assert.deepEqual(out.place.map((o) => [o.side, o.reduceOnly]), [["sell", true]]);
});

test("MM: its loss limit holds at every step — what is left of it shrinks its room, and gone it ends", () => {
  const p = mm();
  const s = { ...mmStart(p, 0), side: "long" };
  const room = mmRoom(p, s, 3000, RISK);
  close(room, 50 / (90 + 2910 * 0.01065));
  /* 0.03 held: $40 down leaves room for a whole order; $46 down leaves under $10 of room — nothing opens, what reduces stays. */
  let held = mmFill(p, s, { side: "buy", price: 3000, size: 0.03, fee: 0, builderFee: 0 });
  const roomy = mmStep(p, held, at(0, 3000, 3000.1), [], { ...RISK, net: -40 }, true);
  assert.equal(roomy.place.find((o) => !o.reduceOnly)?.size, 0.0067);
  const cut = mmStep(p, held, at(0, 3000, 3000.1), [], { ...RISK, net: -46 }, true);
  assert.equal(cut.end, null);
  assert.deepEqual(cut.place.map((o) => [o.side, o.reduceOnly]), [["sell", true]], "room left under $10: nothing opens");
  /* Its result so low that what it holds could pass the limit before its stop: it ends. */
  held = mmFill(p, held, { side: "buy", price: 3000, size: 0.03, fee: 0, builderFee: 0 });
  const over = mmStep(p, held, at(0, 3000, 3000.1), [{ key: "a", slot: 3, side: "sell", price: 3001, size: 0.006 }], { ...RISK, net: -45 }, true);
  assert.equal(over.end, "LOSS");
  assert.deepEqual(over.cancel, ["a"]);
  assert.equal(mmStep(p, mmStart(p, 0), at(0, 3000, 3000.1), [], { ...RISK, net: -50 }, true).end, "LOSS");
});

test("MM: the price out of its band ends it, every order off; its target of volume too", () => {
  const p = mm({ volumeUsd: 1_000 });
  const s = mmStart(p, 0);
  const rest = [{ key: "b", slot: 0, side: "buy", price: 2999, size: 0.0067 }];
  assert.equal(mmStep(p, s, at(0, 2909, 2910), rest, RISK, true).end, "BELOW");
  assert.equal(mmStep(p, s, at(0, 3089, 3091), rest, RISK, true).end, "ABOVE");
  const done = mmStep(p, { ...s, volume: 1_000 }, at(0, 3000, 3000.1), rest, RISK, true);
  assert.equal(done.end, "DONE");
  assert.deepEqual(done.cancel, ["b"]);
});

test("MM: a fast market pauses what opens for ten minutes; what reduces stays", () => {
  const p = mm();
  let s = mmFill(p, mmStart(p, 0), { side: "buy", price: 3000, size: 0.01, fee: 0, builderFee: 0 });
  s = mmStep(p, s, at(0, 3000, 3000.1), [], RISK, true).state;
  const fast = mmStep(p, s, at(60_000, 3020, 3020.1), [{ key: "b", slot: 0, side: "buy", price: 3000, size: 0.0067 }], RISK, true);
  assert.equal(fast.paused, true);
  assert.deepEqual(fast.cancel, ["b"]);
  assert.deepEqual(fast.place.map((o) => [o.side, o.reduceOnly]), [["sell", true]]);
  const still = mmStep(p, fast.state, at(60_000 + MM.pauseMs - 1, 3020, 3020.1), [], RISK, true);
  assert.equal(still.paused, true);
  const again = mmStep(p, fast.state, at(60_000 + MM.windowMs + MM.pauseMs, 3020, 3020.1), [], RISK, true);
  assert.equal(again.paused, false);
  assert.ok(again.place.some((o) => !o.reduceOnly));
});

test("MM: what rests at its price stays — part-filled too; a price moved is taken off and placed again", () => {
  const p = mm();
  const s = mmStart(p, 0);
  const keep = mmStep(p, s, at(0, 3000, 3000.1), [{ key: "b", slot: 0, side: "buy", price: 3000, size: 0.003 }], RISK, true);
  assert.deepEqual(keep.cancel, []);
  assert.deepEqual(keep.place, []);
  const moved = mmStep(p, s, at(0, 3001, 3001.1), [{ key: "b", slot: 0, side: "buy", price: 3000, size: 0.0067 }], RISK, true);
  assert.deepEqual(moved.cancel, ["b"]);
  assert.equal(moved.place[0].price, 3001);
  /* Its server opening nothing this minute: a buy that rests stays as it is, nothing new goes. */
  const shut = mmStep(p, s, at(0, 3001, 3001.1), [{ key: "b", slot: 0, side: "buy", price: 3000, size: 0.0067 }], RISK, false);
  assert.deepEqual(shut.cancel, []);
  assert.deepEqual(shut.place, []);
});

test("MM: fees apart from its inventory — the cost of $1 million from its fills, a rebate lowering it", () => {
  const p = mm();
  let s = mmStart(p, 0);
  s = mmFill(p, s, { side: "buy", price: 3000, size: 1, fee: 0.45, builderFee: 0.3 });
  s = mmFill(p, s, { side: "sell", price: 3001, size: 1, fee: -0.06, builderFee: 0.3 });
  const cost = mmCostPerMillion(s);
  close(s.volume, 6001);
  close(cost.exchange, (0.39 / 6001) * 1e6);
  close(cost.builder, (0.6 / 6001) * 1e6);
  close(cost.total, cost.exchange + cost.builder);
  close(mmNet(s, 3001, 0), 1 - 0.99);
  assert.equal(mmCostPerMillion(mmStart(p, 0)), null);
  close(mmFeePerMillion(0.00015, 0.0001), 250);
  close(mmUnrealised({ pos: -2, cost: 6000 }, 2990), 20);
});

test("MM: its worst case — the inventory at the top of its band, the price at the bottom, or the other way, every fee, a gap, the funding", () => {
  const p = mm();
  const r = mmRisk(p, { entryRate: 0.00025, exitRate: 0.00065, fundingPerHour: -0.0000125, hours: 168 });
  const coins = mmMaxCoins(p);
  close(r.toStop, coins * 180, 1e-6);
  close(r.notional, coins * 3090, 1e-6);
  assert.ok(r.funding > 0, "a funding rate against it either way");
  assert.ok(r.usd > r.toStop + r.gap);
});

/** A seeded walk of prices, one a minute. */
function walk(seed, n, start, vol) {
  let x = seed >>> 0;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const out = [];
  let p = start;
  for (let i = 0; i < n; i += 1) {
    const path = [];
    for (let k = 0; k < 6; k += 1) {
      p *= 1 + (rnd() - 0.5) * 2 * vol;
      path.push(p);
    }
    out.push(path);
  }
  return out;
}

test("MM on a walk: what it holds never crosses to the other side between its steps, never passes its inventory, and its loss never passes its limit", () => {
  for (const [seed, vol] of [[1, 0.0004], [7, 0.0008], [42, 0.0015], [99, 0.003]]) {
    const p = mm({ maxInventoryUsd: 300, quoteUsd: 30 });
    const maxLoss = 25;
    const risk = (s, mark) => ({ net: mmNet(s, mark, 0), maxLossUsd: maxLoss, exitRate: 0.00045, gapShare: 0.01 });
    let s = mmStart(p, 0);
    let rest = [];
    let n = 0;
    let worst = 0;
    for (const [i, path] of walk(seed, 3_000, 3000, vol).entries()) {
      const mark = path[0];
      const tick = priceTick(mark, 4);
      const bid = floorPrice(mark - tick, 4);
      const ask = ceilPrice(mark + tick, 4);
      const out = mmStep(p, s, at(i * 60_000, bid, ask, mark), rest, risk(s, mark), true);
      s = out.state;
      if (out.end) {
        /* Ended: what it holds closed at the mark less the gap. */
        if (s.pos !== 0) s = mmFill(p, s, { side: s.pos > 0 ? "sell" : "buy", price: mark * (s.pos > 0 ? 0.99 : 1.01), size: Math.abs(s.pos), fee: Math.abs(s.pos) * mark * 0.00045, builderFee: 0 });
        worst = Math.min(worst, mmNet(s, mark, 0));
        break;
      }
      rest = rest.filter((r) => !out.cancel.includes(r.key)).concat(out.place.map((o) => ({ ...o, key: `k${(n += 1)}` })));
      const side = s.pos > 0 ? 1 : s.pos < 0 ? -1 : 0;
      /* The minute's path: each order fills whole when the price reaches it; the stop at the band's edge closes what is held. */
      for (const price of path) {
        for (const r of [...rest]) {
          const hit = r.side === "buy" ? price <= r.price : price >= r.price;
          if (!hit) continue;
          const size = r.reduceOnly ? Math.min(r.size, Math.abs(s.pos)) : r.size;
          rest = rest.filter((x) => x !== r);
          if (size <= 0) continue;
          s = mmFill(p, s, { side: r.side, price: r.price, size, fee: size * r.price * 0.00015, builderFee: size * r.price * 0.0001 });
        }
        const now = s.pos > 0 ? 1 : s.pos < 0 ? -1 : 0;
        assert.ok(side === 0 || now === 0 || now === side, `seed ${seed}: crossed from ${side} to ${now} within a minute`);
        assert.ok(Math.abs(s.pos) <= mmMaxCoins(p) + 1e-9, `seed ${seed}: past its inventory`);
        if ((s.pos > 0 && price <= p.lower) || (s.pos < 0 && price >= p.upper)) {
          const line = s.pos > 0 ? p.lower : p.upper;
          s = mmFill(p, s, { side: s.pos > 0 ? "sell" : "buy", price: line * (s.pos > 0 ? 0.99 : 1.01), size: Math.abs(s.pos), fee: Math.abs(s.pos) * line * 0.00045, builderFee: 0 });
        }
        worst = Math.min(worst, mmNet(s, price, 0));
      }
    }
    assert.ok(worst >= -maxLoss - 1e-6, `seed ${seed}: lost ${-worst} past its $${maxLoss}`);
    assert.ok(s.fills > 0, `seed ${seed}: it traded`);
  }
});

test("MM: sparing the account's requests, what rests stays within a few steps of its price — never outside its band", () => {
  const p = mm();
  const s = mmStart(p, 0);
  const rest = [{ key: "b", slot: 0, side: "buy", price: 2999.7, size: 0.0067 }];
  assert.deepEqual(mmStep(p, s, at(0, 3000, 3000.1), rest, RISK, true).cancel, ["b"], "at its price only: moved");
  const kept = mmStep(p, s, at(0, 3000, 3000.1), rest, RISK, true, 5);
  assert.deepEqual([kept.cancel, kept.place], [[], []], "three steps off, five allowed: it stays");
  const far = mmStep(p, s, at(0, 3001, 3001.1), rest, RISK, true, 5);
  assert.deepEqual(far.cancel, ["b"], "thirteen steps off: moved");
});

test("MM: the fee of the fill that opens it is reserved in its room — a fill up to its room never pays past its limit", () => {
  const p = mm();
  const s = { ...mmStart(p, 0), side: "long" };
  const without = mmRoom(p, s, 3000, RISK);
  const withFee = mmRoom(p, s, 3000, { ...RISK, entryRate: 0.00025 });
  close(withFee, 50 / (90 + 3000 * 0.00025 + 2910 * 0.01065));
  assert.ok(withFee < without);
});

test("MM: at 2× each side of its band at most 15 % — a short opened at the bottom is never liquidated before its stop at the top", () => {
  assert.equal(mmBandFits({ lower: 2550, upper: 3450 }, 3000, 2), true, "±15 %");
  assert.equal(mmBandFits({ lower: 2460, upper: 3540 }, 3000, 2), false, "±18 %");
  assert.equal(mmBandFits({ lower: 2400, upper: 3600 }, 3000, 1), true, "±20 % at 1×");
  /* A short at 2× isolated entered at 2 460 is liquidated about 47 % higher (≈ 3 620): its stop at 3 540 comes first only
     barely, and with a gap not at all — so ±18 % is refused, and ±15 % leaves its stop at +35 % from entry. */
  assert.ok(3450 / 2550 - 1 < 0.4);
});
