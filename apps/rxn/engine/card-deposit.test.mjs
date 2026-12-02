import assert from "node:assert/strict";
import test from "node:test";

import { CARD_AMOUNTS, CARD_FIRST, CARD_MAX, cardLanded, cardLandsUsd, cardLeastUsd, cardMoveUnits, cardProblem, cardUnits, hlUsdcUnits, moveCostUsd, NEW_ACCOUNT_MOVE_USD, unitsToUsd, usdcText } from "./card-deposit.ts";

const USDC = 10n ** 6n;

test("a typed figure is whole USDC units, six places at most — never a float on its way to a signature", () => {
  assert.equal(cardUnits("50"), 50n * USDC);
  assert.equal(cardUnits(" 49.986019 "), 49_986_019n);
  assert.equal(cardUnits("0.5"), 500_000n);
  assert.equal(cardUnits("12.3"), 12_300_000n);
  for (const bad of ["", "0", "0.0", "-5", "5,5", "1e3", "01", "1.2345678", "abc", null, 50, "1234567890"]) assert.equal(cardUnits(bad), null, String(bad));
  assert.equal(unitsToUsd(49_986_019n), 49.986019);
  assert.equal(unitsToUsd(250n * USDC), 250);
  assert.equal(usdcText(49_986_019n), "49.986019");
  assert.equal(usdcText(50n * USDC), "50");
  assert.equal(usdcText(500_000n), "0.5");
  assert.equal(cardUnits(usdcText(12_300_001n)), 12_300_001n, "the figure asked for is the units held, to the last one");
});

test("the amounts offered: the first is among them, and each can be bought", () => {
  assert.ok(CARD_AMOUNTS.includes(CARD_FIRST));
  for (const amount of CARD_AMOUNTS) assert.equal(cardProblem(BigInt(amount) * USDC, null), null, String(amount));
});

test("the least worth buying leaves a first order after the move is paid: $10, 1 % for its fees, and the move", () => {
  assert.equal(cardLeastUsd(null), Math.ceil(10 / 0.99 + NEW_ACCOUNT_MOVE_USD), "no quote yet: a new account's move is assumed");
  assert.equal(cardLeastUsd(null), 12);
  assert.equal(cardLeastUsd(1.214), 12, "a new account, as the route quoted it on 19.11");
  assert.equal(cardLeastUsd(0.014), 11, "an account that exists pays cents");
  assert.equal(cardLeastUsd(Number.NaN), 12);
  assert.equal(cardLeastUsd(-1), 12);
});

test("an amount is refused before the provider is opened: not a figure, under the least, over the most", () => {
  assert.equal(cardProblem(null, null), "amount");
  assert.equal(cardProblem(0n, null), "amount");
  assert.equal(cardProblem(11n * USDC, null), "least");
  assert.equal(cardProblem(12n * USDC, null), null);
  assert.equal(cardProblem(11n * USDC, 0.014), null, "cents to move: $11 is enough");
  assert.equal(cardProblem(BigInt(CARD_MAX) * USDC, null), null);
  assert.equal(cardProblem(BigInt(CARD_MAX) * USDC + 1n, null), "most");
});

test("what lands is what was bought less the move — never below nothing, and unpriced is unpriced", () => {
  assert.equal(cardLandsUsd(50, 1.214).toFixed(3), "48.786");
  assert.equal(cardLandsUsd(1, 1.214), 0);
  assert.equal(cardLandsUsd(50, null), null);
  assert.equal(cardLandsUsd(0, 1), null);
  assert.equal(moveCostUsd(50, 48.785786).toFixed(6), "1.214214");
  assert.equal(moveCostUsd(50, 50.2), 0, "a route never pays the person");
  assert.equal(moveCostUsd(0, 1), null);
});

test("a purchase arrived when the wallet's USDC grew by a dollar or more — dust is not a purchase", () => {
  assert.equal(cardLanded(0n, 49_500_000n), true);
  assert.equal(cardLanded(3n * USDC, 3n * USDC + 999_999n), false);
  assert.equal(cardLanded(3n * USDC, 4n * USDC), true);
  assert.equal(cardLanded(10n * USDC, 2n * USDC), false, "money that left is not money that came");
});

test("one press moves what was bought — the wallet's growth, never the rest of it, never more than one purchase may be", () => {
  const most = BigInt(CARD_MAX) * USDC;
  assert.equal(cardMoveUnits(null, null, true), null, "a wallet that could not be read moves nothing");
  // A purchase waited for: only what came since the person went to pay.
  assert.equal(cardMoveUnits(350n * USDC, 300n * USDC, true), 50n * USDC, "$300 that was there stays where it is");
  assert.equal(cardMoveUnits(350n * USDC, 300n * USDC, false), 50n * USDC);
  assert.equal(cardMoveUnits(300n * USDC + 999_999n, 300n * USDC, true), null, "dust is not a purchase");
  assert.equal(cardMoveUnits(2n * USDC, 10n * USDC, true), null, "money that left is not money that came");
  assert.equal(cardMoveUnits(most + 7_000n * USDC, 0n, true), most, "never more than one card purchase");
  // None waited for: an email account's own USDC is offered; any other wallet's is not the card way's to move.
  assert.equal(cardMoveUnits(48n * USDC, null, true), 48n * USDC);
  assert.equal(cardMoveUnits(48n * USDC, null, false), null);
  assert.equal(cardMoveUnits(999_999n, null, true), null);
  assert.equal(cardMoveUnits(most * 3n, null, true), most);
});

test("dollars as Hyperliquid's eight places: what a fresh quote is held to, rounded to the unit, never below nothing", () => {
  assert.equal(hlUsdcUnits(49.98), "4998000000");
  assert.equal(hlUsdcUnits(0.00000001), "1");
  assert.equal(hlUsdcUnits(1.234567891), "123456789");
  for (const none of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(hlUsdcUnits(none), "0", String(none));
});
