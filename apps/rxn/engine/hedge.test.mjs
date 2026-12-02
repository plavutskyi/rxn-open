import assert from "node:assert/strict";
import test from "node:test";

import { HEDGE, HEDGE_STAKES, betShares, hedgeFundingHour, hedgeLeastStake, hedgeOf, liquidationMove, winsUp } from "./hedge.ts";
import { perpChance } from "./radar.ts";

const DAY = 86_400_000;
const btc = { price: 100_000, vol: 0.5, szDecimals: 5, maxLeverage: 40 };
/* $50 on Yes at 50¢: 100 shares. */
const yesAbove = { kind: "above", side: "yes", shares: 100, price: 0.5 };

test("the full hedge is the bet's delta in the model; the perp is cut to the ceiling — a margin no more than the bet can win", () => {
  const r = hedgeOf({ bet: yesAbove, perp: btc, level: 100_000, msLeft: DAY });
  assert.equal(r.ok, true);
  const h = r.hedge;
  assert.equal(h.side, "short");
  /* φ(d₂)/(S·σ·√τ) per share, by hand: σ√τ = 0.5·√(1/365), d₂ = −σ√τ/2. */
  const sd = 0.5 * Math.sqrt(1 / 365);
  const full = (100 * Math.exp(-((sd / 2) ** 2) / 2)) / Math.sqrt(2 * Math.PI) / (100_000 * sd);
  assert.ok(Math.abs(h.full - full) < 1e-12);
  assert.ok(Math.abs(h.full * 100_000 - 1524.8) < 1, "the full hedge: about $1,525 of perp against a $50 bet");
  /* The bet can win 100 × (1 − 0.5) = $50: at 3×, at most $150 of perp. */
  assert.equal(h.win, 50);
  assert.equal(h.value, 50);
  assert.equal(h.capped, true);
  assert.equal(h.size, 0.0015);
  assert.equal(h.notional, 150);
  assert.equal(h.margin, 50);
  assert.equal(h.maxLoss, 50);
  assert.equal(h.worstBoth, 100);
  assert.ok(Math.abs(h.cover - 0.0015 / full) < 1e-12);
  assert.ok(h.cover > 0.098 && h.cover < 0.099, "the perp offsets under a tenth of the bet's move now — and says so");
  assert.ok(Math.abs(h.model - 0.4948) < 0.001, "just under a half: the walk has no drift, its median a hair under the price");
  assert.ok(h.perPercent > 15.2 && h.perPercent < 15.3, "the bet: about $15.2 for a 1 % move");
  assert.equal(h.perpPerPercent, -1.5, "the perp: $1.50 the other way — not the same");
});

test("$100 on Yes at 49¢, BTC at the level a day out: a 10 % rise no longer costs more than the bet wins", () => {
  /* The stand's BTC: $109,250, its realised volatility about 110 % a year. */
  const perp = { ...btc, price: 109_250, vol: 1.1 };
  const shares = betShares(100, 0.49);
  const r = hedgeOf({ bet: { kind: "above", side: "yes", shares, price: 0.49 }, perp, level: 109_000, msLeft: DAY });
  assert.equal(r.ok, true);
  const h = r.hedge;
  assert.ok(h.full * perp.price > 1_350 && h.full * perp.price < 1_450, `the full hedge, uncut: ≈ $1,400 (${h.full * perp.price})`);
  assert.ok(Math.abs(h.win - 104.08) < 0.01);
  assert.ok(h.notional <= 3 * h.win + 1e-9 && h.notional > 3 * h.win - perp.price / 1e5);
  assert.ok(h.margin <= h.win);
  const rise = 0.1;
  assert.ok(h.notional * rise < h.win, `BTC +10 %: the perp −$${(h.notional * rise).toFixed(2)}, the bet +$${h.win.toFixed(2)}`);
  assert.ok(h.full * perp.price * rise > h.win, "the full hedge would have lost more than the bet wins");
  assert.ok(h.cover > 0.2 && h.cover < 0.24);
});

test("the worst case, over a grid — the perp never loses more than the bet can win, at any move to its liquidation or past it", () => {
  let seen = 0;
  for (const price of [0.03, 0.1, 0.25, 0.49, 0.7, 0.9, 0.97])
    for (const stake of [5, 20, 100, 2_500])
      for (const level of [80_000, 97_000, 100_000, 103_000, 130_000])
        for (const msLeft of [2 * 3_600_000, DAY, 7 * DAY])
          for (const side of ["yes", "no"])
            for (const kind of ["above", "below"])
              for (const maxLeverage of [3, 10, 40]) {
                const perp = { ...btc, maxLeverage };
                const r = hedgeOf({ bet: { kind, side, shares: betShares(stake, price), price }, perp, level, msLeft });
                if (!r.ok) {
                  assert.ok(r.why === "small", `${price} ${stake} ${level}: ${r.why}`);
                  continue;
                }
                seen += 1;
                const h = r.hedge;
                const where = `${kind} ${side} ${price} $${stake} @${level} ${msLeft / 3_600_000}h ${maxLeverage}×`;
                assert.ok(h.margin <= h.win + 1e-9, `${where}: margin ${h.margin} over the win ${h.win}`);
                assert.equal(h.maxLoss, h.margin);
                assert.ok(h.margin * h.leverage >= h.notional - 1e-9, `${where}: the margin carries the position`);
                assert.ok(h.size <= h.full + 1e-12 && h.cover <= 1 && h.cover > 0);
                /* The perp's loss for every move against it up to its liquidation: within its margin, so within the win. */
                for (let i = 1; i <= 20; i += 1) {
                  const move = (h.liqMove * i) / 20;
                  assert.ok(h.notional * move <= h.margin + 1e-9, `${where}: −${(move * 100).toFixed(1)}% costs ${h.notional * move}`);
                }
                /* If the bet wins, the pair never ends below zero — at any move, liquidated or not (fees and funding aside). */
                for (const move of [0.01, 0.05, 0.1, 0.2, h.liqMove, 0.5, 2]) assert.ok(h.win - Math.min(h.notional * move, h.margin) >= -1e-9, `${where}: +${move}`);
                assert.ok(Math.abs(h.worstBoth - (stake + h.margin)) < 1e-6, "the worst of the pair: the stake and the margin");
                assert.ok(Math.abs(h.perpPerPercent) <= Math.abs(h.perPercent) + 1e-9, "the perp moves no more than the bet");
                assert.equal(Math.sign(h.perpPerPercent), -Math.sign(h.perPercent));
              }
  assert.ok(seen > 500, `${seen} hedges checked`);
});

test("under the ceiling the full hedge stands — cover 100 %, the ceiling not used", () => {
  /* 15 % under the level a week out the bet moves little with the price; at 10¢ a share can win 90¢: the full hedge fits. */
  const r = hedgeOf({ bet: { kind: "above", side: "yes", shares: betShares(100, 0.1), price: 0.1 }, perp: btc, level: 115_000, msLeft: 7 * DAY });
  assert.equal(r.ok, true);
  assert.equal(r.hedge.capped, false);
  assert.ok(r.hedge.cover > 0.999);
  assert.ok(r.hedge.margin < r.hedge.win / 3, "well inside the ceiling");
});

test("the size is the model's own slope — the radar's chance, read a hair either side of the price", () => {
  for (const [level, msLeft] of [[95_000, 3 * DAY], [104_000, DAY / 2], [100_500, 2 * 3_600_000]]) {
    const r = hedgeOf({ bet: { ...yesAbove, shares: 2_000 }, perp: { ...btc, szDecimals: 8 }, level, msLeft });
    assert.equal(r.ok, true, `${level}`);
    const eps = 0.01;
    const slope = (perpChance({ price: btc.price + eps, level, msLeft, vol: btc.vol }) - perpChance({ price: btc.price - eps, level, msLeft, vol: btc.vol })) / (2 * eps);
    const coins = 2_000 * slope;
    assert.ok(Math.abs(r.hedge.full - coins) / coins < 1e-3, `${level}: ${r.hedge.full} against ${coins}`);
    assert.ok(Math.abs(r.hedge.model - perpChance({ price: btc.price, level, msLeft, vol: btc.vol })) < 1e-12, "the same model as the radar's");
  }
});

test("the side against the bet — short a bet that wins up, long one that wins down; the same size either way", () => {
  assert.equal(winsUp({ kind: "above", side: "yes" }), true);
  assert.equal(winsUp({ kind: "above", side: "no" }), false);
  assert.equal(winsUp({ kind: "below", side: "yes" }), false);
  assert.equal(winsUp({ kind: "below", side: "no" }), true);
  const at = { perp: btc, level: 101_000, msLeft: DAY };
  const yes = hedgeOf({ ...at, bet: yesAbove });
  const no = hedgeOf({ ...at, bet: { ...yesAbove, side: "no" } });
  const below = hedgeOf({ ...at, bet: { ...yesAbove, kind: "below" } });
  assert.equal(yes.hedge.side, "short");
  assert.equal(no.hedge.side, "long");
  assert.equal(below.hedge.side, "long");
  assert.equal(no.hedge.size, yes.hedge.size, "the same shares, the same price: the same ceiling");
  assert.ok(Math.abs(no.hedge.perPercent + yes.hedge.perPercent) < 1e-9, "a loss said as plainly as a gain: the other sign");
  assert.ok(Math.abs(no.hedge.model + yes.hedge.model - 1) < 1e-12);
});

test("the liquidation move — Hyperliquid's isolated formula; 3× on a 40× market is about 31.7 % up for a short, 32.5 % down for a long", () => {
  assert.ok(Math.abs(liquidationMove("short", 3, 40) - (1 / 3 - 1 / 80) / (1 + 1 / 80)) < 1e-12);
  assert.ok(Math.abs(liquidationMove("short", 3, 40) - 0.3169) < 1e-4);
  assert.ok(Math.abs(liquidationMove("long", 3, 40) - 0.3249) < 1e-4);
  assert.ok(liquidationMove("short", 3, 3) < liquidationMove("short", 3, 40), "a market of less leverage keeps more maintenance margin");
  const r = hedgeOf({ bet: yesAbove, perp: btc, level: 100_000, msLeft: DAY });
  assert.equal(r.hedge.liqMove, liquidationMove("short", 3, 40));
});

test("no hedge in the last hour, for a level not of this perp, under the least order, or on a figure that is not one", () => {
  assert.deepEqual(hedgeOf({ bet: yesAbove, perp: btc, level: 100_000, msLeft: HEDGE.minLeftMs - 1 }), { ok: false, why: "time" });
  assert.equal(hedgeOf({ bet: yesAbove, perp: btc, level: 100_000, msLeft: HEDGE.minLeftMs }).ok, true);
  assert.deepEqual(hedgeOf({ bet: yesAbove, perp: btc, level: 600_000, msLeft: DAY }), { ok: false, why: "level" });
  assert.deepEqual(hedgeOf({ bet: yesAbove, perp: btc, level: 19_000, msLeft: DAY }), { ok: false, why: "level" });
  /* At 97¢ a $20 bet can win 62¢: three times that is under the least order. */
  assert.deepEqual(hedgeOf({ bet: { ...yesAbove, shares: betShares(20, 0.97), price: 0.97 }, perp: btc, level: 100_000, msLeft: DAY }), { ok: false, why: "small" });
  /* Far past the level a day out, the bet barely moves with the price: under $10 of perp. */
  assert.deepEqual(hedgeOf({ bet: { ...yesAbove, shares: 5, price: 0.99 }, perp: btc, level: 80_000, msLeft: DAY }), { ok: false, why: "small" });
  for (const bad of [{ shares: 0 }, { shares: -5 }, { price: 1 }, { price: 0 }, { shares: Number.NaN }]) assert.deepEqual(hedgeOf({ bet: { ...yesAbove, ...bad }, perp: btc, level: 100_000, msLeft: DAY }), { ok: false, why: "input" });
  for (const bad of [{ price: 0 }, { vol: 0 }, { szDecimals: 1.5 }, { maxLeverage: 0 }]) assert.deepEqual(hedgeOf({ bet: yesAbove, perp: { ...btc, ...bad }, level: 100_000, msLeft: DAY }), { ok: false, why: "input" });
  assert.equal(betShares(0, 0.5), 0);
  assert.equal(betShares(10, 1), 0);
  assert.equal(betShares(10, 0.25), 40);
});

test("the leverage never above the market's own; the margin covers the position to the cent", () => {
  const r = hedgeOf({ bet: yesAbove, perp: { ...btc, maxLeverage: 2 }, level: 100_000, msLeft: DAY });
  assert.equal(r.hedge.leverage, 2);
  assert.equal(r.hedge.notional, 100, "at 2×: at most twice the win");
  assert.equal(r.hedge.margin, 50);
  const odd = hedgeOf({ bet: { ...yesAbove, shares: betShares(37, 0.5) }, perp: { ...btc, price: 3_123.37, szDecimals: 4 }, level: 3_100, msLeft: 2 * DAY });
  assert.equal(odd.ok, true);
  assert.ok(odd.hedge.margin * odd.hedge.leverage >= odd.hedge.notional - 1e-9);
  assert.ok(odd.hedge.margin * odd.hedge.leverage - odd.hedge.notional < 0.03 + 1e-9);
  assert.ok(odd.hedge.margin <= odd.hedge.win);
  assert.equal(Math.round(odd.hedge.size * 1e4) / 1e4, odd.hedge.size, "down to the size step");
});

test("hedge funding: a short gets paid while the rate is above zero and pays below it; a long the other way, on the position's value", () => {
  assert.ok(Math.abs(hedgeFundingHour({ side: "short", notional: 311 }, 0.0000125) - -0.0038875) < 1e-12, "short, rate above zero: received");
  assert.ok(Math.abs(hedgeFundingHour({ side: "long", notional: 311 }, 0.0000125) - 0.0038875) < 1e-12, "long, rate above zero: paid");
  assert.ok(hedgeFundingHour({ side: "short", notional: 311 }, -0.0001) > 0, "short, rate below zero: paid");
  assert.equal(hedgeFundingHour({ side: "long", notional: 311 }, Number.NaN), null);
  assert.equal(hedgeFundingHour({ side: "long", notional: 311 }, undefined), null);
});

test("the least stake a hedge works for — the first of the quick sums whose perp is a working order; none where none is", () => {
  const perp = { price: 90_000, vol: 0.5, szDecimals: 5, maxLeverage: 40 };
  const day = 24 * 3_600_000;
  /* Yes at 90¢ at the level: what a $10 or $25 bet can still win makes a perp under $10 of position; $50 is the least. */
  const at = { bet: { kind: "above", side: "yes", price: 0.9 }, perp, level: 90_000, msLeft: day };
  const least = hedgeLeastStake(at);
  assert.equal(least, 50);
  assert.equal(hedgeLeastStake({ ...at, bet: { ...at.bet, price: 0.49 } }), 10, "at 49¢ the smallest stake already works");
  const ok = hedgeOf({ bet: { ...at.bet, shares: betShares(least, 0.9) }, perp, level: 90_000, msLeft: day });
  assert.equal(ok.ok, true);
  assert.ok(ok.hedge.notional >= HEDGE.minNotional);
  const before = HEDGE_STAKES[HEDGE_STAKES.indexOf(least) - 1];
  assert.equal(hedgeOf({ bet: { ...at.bet, shares: betShares(before, 0.9) }, perp, level: 90_000, msLeft: day }).ok, false, "a stake less does not");
  /* Yes at 99.9¢: what the bet can still win is tiny, and so is the perp — no quick sum hedges it. */
  assert.equal(hedgeLeastStake({ ...at, bet: { ...at.bet, price: 0.999 } }), null);
  assert.equal(hedgeLeastStake({ ...at, msLeft: 30 * 60_000 }), null, "the last hour: none");
  assert.equal(hedgeLeastStake({ ...at, level: 900_000 }), null, "not this perp's level");
});
