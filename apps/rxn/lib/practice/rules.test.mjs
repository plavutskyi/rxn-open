import { test } from "node:test";
import assert from "node:assert/strict";

import { amountOf, closeDraft, entryDraft, exitsDraft, lotSize, marketLimit } from "./drafts.ts";
import { marketSlippageBps, plain, practiceFees, practiceOpens, practiceRules, PRACTICE_SLIPPAGE_BPS, RXN_PRACTICE_POST_ONLY_RATE } from "./rules.ts";

test("practice pays what a live order pays: Hyperliquid's first tier and RXN's 2 bps", () => {
  const fees = practiceFees();
  assert.equal(fees.taker, 0.00065);
  assert.equal(fees.maker, 0.00035);
  const r = practiceRules({ coin: "BTC", marketMax: 40, onlyIsolated: false, leverage: 5, margin: "cross", funding: 0.0000125, start: 10_000 });
  assert.equal(r.fee_taker, "0.00065");
  assert.equal(r.fee_maker, "0.00035");
  assert.equal(r.maintenance_rate, "0.0125", "half the initial margin at the market's 40×");
  assert.equal(r.max_leverage, "40", "the market's own 40× on BTC");
  assert.equal(r.leverage, "5");
  assert.equal(r.margin, "cross");
  assert.equal(r.funding_per_hour, "0.0000125");
  assert.equal(r.liquidation_fee_rate, "0");
  assert.equal(r.limit_fill, "through");
  assert.equal(r.start, "10000");
});

test("the leverage stays under the market's own maximum; an isolated-only market trades isolated", () => {
  const r = practiceRules({ coin: "DOGE", marketMax: 10, onlyIsolated: true, leverage: 50, margin: "cross", funding: null, start: 1 });
  assert.equal(r.leverage, "10");
  assert.equal(r.max_leverage, "10");
  assert.equal(r.margin, "isolated");
  assert.equal(r.funding_per_hour, null);
});

test("practice opens on Hyperliquid's own perps; a HIP-3 market waits for its fees", () => {
  assert.equal(practiceOpens("BTC"), true);
  assert.equal(practiceOpens("xyz:TSLA"), false);
});

test("a market order's slippage is the book walked for its size, at least a step, at most the live bound", () => {
  const book = { bids: [[99.9, 1], [99.8, 5]], asks: [[100.1, 1], [100.2, 5]] };
  assert.equal(marketSlippageBps("buy", 0.5, book), 10, "inside the first level: half the spread, 10 bps");
  assert.ok(marketSlippageBps("buy", 3, book) > 10);
  assert.equal(marketSlippageBps("buy", 100, book), 200, "past the book: the live bound");
  assert.equal(marketSlippageBps("sell", 1, null), PRACTICE_SLIPPAGE_BPS);
});

test("the ticket's orders as the chart's drafts, stamped practice", () => {
  assert.deepEqual(amountOf("0.0120"), { units: "120", asset: "", decimals: 4 });
  assert.equal(amountOf("0"), null);
  assert.equal(amountOf("1e3"), null);
  assert.equal(lotSize(0.123456789, 5), "0.12345");
  assert.equal(marketLimit(77_600, "buy", 5), "79152");
  assert.equal(marketLimit(77_600, "sell", 5), "76048");
  const market = entryDraft("BTC", { kind: "market", side: "buy", size: "0.1", limit: "79152", tp: "80000", sl: "76000" }, "mark");
  assert.equal(market.practice, true);
  assert.equal(market.kind, "bracket");
  assert.deepEqual(market.legs.map((l) => [l.role, l.params.side, l.params.trigger]), [["take_profit", "sell", "80000"], ["stop_loss", "sell", "76000"]]);
  const stop = entryDraft("BTC", { kind: "stop", side: "sell", size: "0.1", trigger: "76000" }, "mark");
  assert.equal(stop.kind, "stop");
  assert.equal(stop.params.type, "market");
  assert.equal(entryDraft("BTC", { kind: "stop", side: "sell", size: "0.1", trigger: "76000", limit: "75900" }, "mark").kind, "stop_limit");
  const exits = exitsDraft("BTC", "sell", null, "75000", "mark");
  assert.equal(exits.purpose, "position_tpsl");
  assert.equal(exits.kind, "stop_loss");
  assert.deepEqual(exits.legs.map((l) => l.params.side), ["sell"]);
  assert.equal(closeDraft("BTC", "buy", "0.1").purpose, "close");
});

test("a practice TWAP's market takes at Hyperliquid's rate alone, a chase's rests at RXN's algorithm rate", () => {
  const terms = { coin: "BTC", marketMax: 40, onlyIsolated: false, leverage: 2, margin: "isolated", funding: null, start: 10_000 };
  const fees = practiceFees();
  assert.equal(practiceRules({ ...terms, twap: true }).fee_taker, String(fees.hyperliquidTaker), "a TWAP carries no RXN fee");
  assert.equal(practiceRules(terms).fee_taker, String(fees.taker));
  assert.equal(practiceRules({ ...terms, grid: true }).fee_maker, String(fees.grid), "what a chase rests pays RXN's algorithm rate");
});

test("the desk's post-only rate is Hyperliquid's maker alone: RXN takes none on a post-only order, as live", () => {
  /* Held to the live post-only order's own rate by `lib/trading/demo-live.test.mjs`: practice does not reach the ticket. */
  assert.equal(RXN_PRACTICE_POST_ONLY_RATE, 0);
  assert.equal(practiceFees().hyperliquidMaker, 0.00015, "Hyperliquid's first tier");
  assert.equal(practiceFees().postOnly, 0.00015);
  assert.equal(plain(practiceFees().postOnly), "0.00015", "as the paper book takes it");
  assert.equal(practiceFees().maker, 0.00035, "the ticket's limit: Hyperliquid's 1.5 bps and RXN's 2");
  assert.equal(practiceFees().taker, 0.00065, "at the market: 4.5 bps and RXN's 2");
});
