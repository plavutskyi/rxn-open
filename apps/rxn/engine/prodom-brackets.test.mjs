import assert from "node:assert/strict";
import test from "node:test";
import { autoBracketPlans, breakevenAgainst, breakevenFloorPct, breakevenPlan, holdBracketPlan, restingOidsToCancelOnClose, shouldAutoBreakeven, wallTierThresholds } from "./prodom-brackets.ts";

const LIVE = { state: "live", ageMs: 50 };
const BTC = { kind: "perp", szDecimals: 5 };

test("breakevenPlan computes fee-adjusted BE stop on profitable long & short, refuses when not in profit", () => {
  /* Long BTC entered at 68,000, now bid=68,250, roundTripRate=0.0013 (13 bps => 68,088.4 -> tick 68,089) */
  const okLong = breakevenPlan({
    position: { size: 0.1, entry: 68_000, funding: 0 },
    book: { bid: 68_250, ask: 68_251, fresh: LIVE },
    market: BTC,
    roundTripRate: 0.0013,
  });
  assert.equal(okLong.kind, "stop");
  assert.equal(okLong.role, "be");
  assert.equal(okLong.side, "sell");
  assert.equal(okLong.triggerPrice, 68_089);
  assert.equal(okLong.reduceOnly, true);

  /* Refuses when price hasn't cleared fee-adjusted breakeven yet */
  const tooClose = breakevenPlan({
    position: { size: 0.1, entry: 68_000, funding: 0 },
    book: { bid: 68_050, ask: 68_051, fresh: LIVE },
    market: BTC,
    roundTripRate: 0.0013,
  });
  assert.deepEqual(tooClose, { kind: "refuse", reason: "NOT_IN_PROFIT" });

  /* Short BTC entered at 68,000, now ask=67,700 */
  const okShort = breakevenPlan({
    position: { size: -0.1, entry: 68_000, funding: 0 },
    book: { bid: 67_699, ask: 67_700, fresh: LIVE },
    market: BTC,
    roundTripRate: 0.0013,
  });
  assert.equal(okShort.kind, "stop");
  assert.equal(okShort.side, "buy");
  assert.equal(okShort.triggerPrice, 67_911);

  /* Spot has no stops */
  assert.deepEqual(
    breakevenPlan({ position: { size: 0.1, entry: 68_000, funding: 0 }, book: { bid: 68_300, ask: 68_301, fresh: LIVE }, market: { kind: "spot", szDecimals: 5 }, roundTripRate: 0.001 }),
    { kind: "refuse", reason: "SPOT_STOP" },
  );
});

test("autoBracketPlans generates reduce-only SL stop and reduce-only TP limit", () => {
  const plans = autoBracketPlans({
    position: { size: 0.2, entry: 68_000, funding: 0 },
    book: { bid: 68_000, ask: 68_001, fresh: LIVE },
    market: BTC,
    slPct: 0.5,
    tpPct: 1.5,
  });
  assert.equal(plans.length, 2);
  assert.equal(plans[0].kind, "stop");
  assert.equal(plans[0].role, "sl");
  assert.equal(plans[0].triggerPrice, 67_660);
  assert.equal(plans[0].reduceOnly, true);

  assert.equal(plans[1].kind, "limit");
  assert.equal(plans[1].role, "tp");
  assert.equal(plans[1].priceNum, 69_020);
  assert.equal(plans[1].reduceOnly, true);

  assert.equal(shouldAutoBreakeven({ size: 0.2, entry: 68_000, funding: 0 }, { bid: 68_210, ask: 68_211, fresh: LIVE }, 0.3), true);
  assert.equal(shouldAutoBreakeven({ size: 0.2, entry: 68_000, funding: 0 }, { bid: 68_100, ask: 68_101, fresh: LIVE }, 0.3), false);
});

test("holdBracketPlan places TP limit in profit direction and SL stop against position, refuses spread/flat", () => {
  const book = { bid: 68_000, ask: 68_010, fresh: LIVE };
  const longPos = { size: 0.25, entry: 67_900, funding: 0 };
  const shortPos = { size: -0.25, entry: 68_100, funding: 0 };

  const longTp = holdBracketPlan({ price: 68_500, position: longPos, book, market: BTC });
  assert.equal(longTp.kind, "limit");
  assert.equal(longTp.role, "tp");
  assert.equal(longTp.side, "sell");
  assert.equal(longTp.reduceOnly, true);

  const longSl = holdBracketPlan({ price: 67_700, position: longPos, book, market: BTC });
  assert.equal(longSl.kind, "stop");
  assert.equal(longSl.role, "sl");
  assert.equal(longSl.side, "sell");
  assert.equal(longSl.reduceOnly, true);

  const shortTp = holdBracketPlan({ price: 67_500, position: shortPos, book, market: BTC });
  assert.equal(shortTp.kind, "limit");
  assert.equal(shortTp.role, "tp");
  assert.equal(shortTp.side, "buy");
  assert.equal(shortTp.reduceOnly, true);

  const shortSl = holdBracketPlan({ price: 68_400, position: shortPos, book, market: BTC });
  assert.equal(shortSl.kind, "stop");
  assert.equal(shortSl.role, "sl");
  assert.equal(shortSl.side, "buy");
  assert.equal(shortSl.reduceOnly, true);

  assert.deepEqual(holdBracketPlan({ price: 68_005, position: longPos, book, market: BTC }), { kind: "refuse", reason: "WRONG_SIDE" });
  assert.deepEqual(holdBracketPlan({ price: 68_500, position: null, book, market: BTC }), { kind: "refuse", reason: "NO_POSITION" });
});

test("restingOidsToCancelOnClose deduplicates and sorts valid OIDs", () => {
  assert.deepEqual(restingOidsToCancelOnClose([{ oid: 42 }, { oid: 7 }, { oid: 42 }, { oid: 0 }, { oid: -3 }]), [7, 42]);
  assert.deepEqual(restingOidsToCancelOnClose([]), []);
});

test("wallTierThresholds honors custom Tier-2 USD threshold and falls back to 2.5x default", () => {
  assert.deepEqual(wallTierThresholds({ baseThresholdUsd: 500_000, densityTwoUsd: 800_000, unit: "usd", refPrice: 60_000 }), { bigOne: 500_000, bigTwo: 800_000 });
  assert.deepEqual(wallTierThresholds({ baseThresholdUsd: 500_000, densityTwoUsd: null, unit: "usd", refPrice: 60_000 }), { bigOne: 500_000, bigTwo: 1_250_000 });
  /* If Tier-2 is <= Tier-1, fall back cleanly to 2.5x so Tier-2 never eclipses Tier-1 */
  assert.deepEqual(wallTierThresholds({ baseThresholdUsd: 500_000, densityTwoUsd: 300_000, unit: "usd", refPrice: 60_000 }), { bigOne: 500_000, bigTwo: 1_250_000 });
  const coin = wallTierThresholds({ baseThresholdUsd: 500_000, densityTwoUsd: 1_000_000, unit: "coin", refPrice: 50_000 });
  assert.equal(coin.bigOne, 10);
  assert.equal(coin.bigTwo, 20);
});

test("a breakeven takes back the stop-losses behind it, never a take-profit — and nothing when a stop already stands at it or better", () => {
  const long = { size: 0.5, entry: 100, liquidation: null };
  const stops = [
    { oid: 1, kind: "sl", side: "sell", trigger: 98, reduceOnly: true },
    { oid: 2, kind: "tp", side: "sell", trigger: 103, reduceOnly: true },
    { oid: 3, kind: "stop", side: "buy", trigger: 105, reduceOnly: false },
  ];
  // The stop-loss behind the breakeven goes once the new stop stands; the take-profit and the opening stop stay.
  assert.deepEqual(breakevenAgainst({ position: long, stops, triggerPrice: 100.13 }), { covered: false, replace: [1] });
  // A stop-loss the person pulled up past the breakeven: covered — nothing placed, nothing taken back.
  const pulled = [{ oid: 4, kind: "sl", side: "sell", trigger: 101, reduceOnly: true }, stops[1]];
  assert.deepEqual(breakevenAgainst({ position: long, stops: pulled, triggerPrice: 100.13 }), { covered: true, replace: [] });
  // The breakeven of a moment ago, after a reload: covered.
  assert.equal(breakevenAgainst({ position: long, stops: [{ oid: 5, kind: "stop", side: "sell", trigger: 100.13, reduceOnly: true }], triggerPrice: 100.13 }).covered, true);
  // A short mirrors it.
  const short = { size: -0.5, entry: 100, liquidation: null };
  assert.deepEqual(breakevenAgainst({ position: short, stops: [{ oid: 6, kind: "sl", side: "buy", trigger: 102, reduceOnly: true }, { oid: 7, kind: "tp", side: "buy", trigger: 97, reduceOnly: true }], triggerPrice: 99.87 }), { covered: false, replace: [6] });
  assert.equal(breakevenAgainst({ position: short, stops: [{ oid: 8, kind: "sl", side: "buy", trigger: 99.5, reduceOnly: true }], triggerPrice: 99.87 }).covered, true);
  assert.deepEqual(breakevenAgainst({ position: null, stops, triggerPrice: 100 }), { covered: false, replace: [] });
});

test("auto-breakeven waits for the round trip of fees, whatever lower trigger the settings hold", () => {
  const long = { size: 1, entry: 100, liquidation: null };
  const book = { bid: 100.12, ask: 100.13, fresh: { state: "live", ageMs: 0 } };
  // 0.1 % set, 0.13 % of fees: at +0.12 % the breakeven could not stand yet — the watch waits.
  assert.equal(shouldAutoBreakeven(long, book, 0.1, 0.0013), false);
  assert.equal(shouldAutoBreakeven(long, { ...book, bid: 100.14 }, 0.1, 0.0013), true);
  // Without the fees named, the settings' trigger alone, as before.
  assert.equal(shouldAutoBreakeven(long, book, 0.1), true);
  assert.equal(breakevenFloorPct(0.0013), 0.13);
  assert.equal(breakevenFloorPct(NaN), 0);
});
