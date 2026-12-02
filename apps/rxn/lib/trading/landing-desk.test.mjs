import { test } from "node:test";
import assert from "node:assert/strict";

import { isolatedLiquidationPrice } from "../../engine/market.ts";
import { DESK } from "../landing.ts";
import { deskTicket } from "../landing-desk.ts";
import { guardPlace } from "./tools/guard.ts";
import { sizeForRisk } from "./tools/quote.ts";

/**
 * The front page's hero desk (the landing 3) works out its ticket without trading code (`lib/landing-desk.ts`). Here,
 * where trading code may be reached (`tests/door.test.mjs`), every figure of it is held to the engine's own: the
 * liquidation of the ticket, the Guard's place, the size the ticket gives for the risk at that stop, and its value.
 */

const BTC = { coin: "BTC", szDecimals: 5, maxLeverage: 40, tiers: null };
const RATES = { taker: null, maker: null, builderRides: true };

for (const entry of [18_250.5, 61_004, 77_255.5, 103_880, 149_999]) {
  test(`at BTC ${entry}, the hero desk's ticket is the engine's`, () => {
    const desk = deskTicket({ entry, market: BTC, leverage: DESK.leverage, risk: DESK.risk });
    assert.ok(desk, "a ticket");
    // Where an isolated long at this leverage is liquidated: the engine's formula on the ticket's own margin.
    const liq = isolatedLiquidationPrice({ side: "long", entry, size: desk.coins, margin: desk.notional / DESK.leverage, maxLeverage: BTC.maxLeverage });
    assert.ok(Math.abs(liq - desk.liquidation) < 1e-6 * entry, `liquidation ${liq} vs ${desk.liquidation}`);
    // The Guard's own place for that position.
    const guard = guardPlace({ side: "long", entry, liquidation: desk.liquidation, mark: entry, szDecimals: BTC.szDecimals });
    assert.equal(guard.problem, null);
    assert.equal(guard.trigger, desk.stop, "the Guard's trigger");
    // The ticket's own size for the risk at that stop, and its value.
    const sized = sizeForRisk({ market: BTC, side: "long", entry, stop: desk.stop, risk: DESK.risk, leverage: DESK.leverage, margin: "isolated", rates: RATES });
    assert.equal(sized.problem, null);
    assert.equal(sized.coins, desk.coins, "the size");
    assert.ok(Math.abs(sized.notional - desk.notional) < 0.01, "the value");
    assert.ok(desk.loss <= DESK.risk + 1e-9, "never more than the risk at the stop");
    assert.ok(sized.lossAtStop === null || Math.abs(sized.lossAtStop - desk.loss) < 0.01, `loss ${sized.lossAtStop} vs ${desk.loss}`);
  });
}

test("the hero desk says nothing it cannot stand behind", () => {
  assert.equal(deskTicket({ entry: 0, market: BTC, leverage: 20, risk: 25 }), null);
  assert.equal(deskTicket({ entry: 77_000, market: BTC, leverage: 41, risk: 25 }), null, "past the market's own maximum");
  assert.equal(deskTicket({ entry: 77_000, market: BTC, leverage: 20, risk: 0.0001 }), null, "too small for one step of size");
  assert.ok(DESK.leverage <= 20, "no extra consent asked");
});
