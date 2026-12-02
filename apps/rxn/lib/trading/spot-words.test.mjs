/** What a spot order says after it: what filled and at what price, or why nothing did — the spot ticket's own words. */

import { test } from "node:test";
import assert from "node:assert/strict";

import { spotProblemWords, spotTradeWords } from "./spot-words.ts";

const UBTC = { base: "UBTC", quote: "USDC", pair: "UBTC/USDC" };

test("what a spot order says after it: what filled and at what price, or why nothing did", () => {
  const filled = { ok: true, state: "confirmed", id: "0x1", problems: [], legs: [{ kind: "filled", oid: 1, cloid: null, size: 0.001, averagePrice: 100_001 }], detail: null };
  assert.equal(spotTradeWords(filled, "buy", UBTC, (v) => String(v)), "Bought 0.001 UBTC at 100001");
  assert.equal(spotTradeWords({ ...filled, legs: [{ kind: "resting", oid: 2, cloid: null }], quote: { price: "99000" } }, "sell", UBTC, (v) => String(v)), "Your order rests at 99000");
  assert.equal(spotTradeWords({ ok: false, state: "refused", id: null, problems: ["NO_TOKEN"], legs: [], detail: null }, "sell", UBTC), "You hold no UBTC to sell");
  assert.equal(spotTradeWords({ ok: false, state: "confirmed", id: "0x1", problems: [], legs: [{ kind: "error", detail: "Order could not immediately match against any resting orders." }], detail: null }, "buy", UBTC), "Nothing filled: the book had no match within the price");
  assert.equal(spotTradeWords({ ok: false, state: "confirmed", id: "0x1", problems: [], legs: [{ kind: "error", detail: "Insufficient spot balance asset=10142" }], detail: null }, "sell", UBTC), "You hold less UBTC than this sale");
  assert.equal(spotTradeWords({ ok: false, state: "unknown", id: "0x1", problems: [], legs: [], detail: "unknown" }, "buy", UBTC), "No answer from Hyperliquid yet. Check your spot balance before trying again");
  assert.equal(spotProblemWords("NOT_ENOUGH", UBTC), "Not enough USDC in spot for this buy");
  /* The account's day limit is the terminal's own line. */
  assert.match(spotProblemWords("DAY_LOSS", UBTC), /Daily limit reached/);
});

