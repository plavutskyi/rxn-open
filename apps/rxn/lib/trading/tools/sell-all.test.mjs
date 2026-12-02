import { test } from "node:test";
import assert from "node:assert/strict";
import { sellAllPlan } from "../../../engine/outcome-position.ts";
import { quoteOutcome, sellAllRequest, sellAllStands } from "./outcome.ts";
import { readFileSync } from "node:fs";

/*
 * «Sell all» on the ticket's own path: the engine's plan, the order the ticket sends for it (`sellAllRequest`,
 * the one the ticket quotes and signs), and the trade tools' quote of that order on the book as it stands.
 */
const LAL = { outcome: 35893, side: 0, coin: "#358930", asset: 100_358_930, quote: "USDC", feeScale: 1 };
const ticket = (free, bids) => {
  const plan = sellAllPlan({ free, bids });
  const request = sellAllRequest(plan, 35893, 0);
  return { plan, request, quote: request && quoteOutcome({ request, side: LAL, book: { bids, asks: [] }, available: 0, held: free, builderRides: true }) };
};

test("14 bid 72¢ and 12 bid 84¢ — refused at the market — go whole, as a limit that takes what is there", () => {
  for (const [shares, bid] of [[14, 0.72], [12, 0.84]]) {
    const bids = [{ price: bid, size: 100 }];
    const market = quoteOutcome({ request: { outcome: 35893, side: 0, action: "sell", type: "market", amount: { shares } }, side: LAL, book: { bids, asks: [] }, available: 0, held: shares, builderRides: true });
    assert.equal(market.problem, "BELOW_MINIMUM", "the old «Sell all»");
    const { request, quote } = ticket(shares, bids);
    assert.deepEqual([request.type, request.tif], ["limit", "Ioc"], "never post-only, never left resting");
    assert.equal(quote.problem, null, `${shares} @ ${bid}`);
    assert.equal(quote.sharesNumber, shares);
    assert.equal(quote.orders[0].kind.limit.tif, "Ioc");
    assert.ok(Number(quote.price) <= bid);
    /* It fills at the bid: what it brings is the worth the line shows, not the worst price it names. */
    assert.ok(Math.abs(quote.average - bid) < 1e-9);
  }
});

test("a book of two levels: the plan's own price goes, never the market's again past the deepest level", () => {
  const bids = [{ price: 0.506, size: 10 }, { price: 0.5045, size: 100 }];
  const { plan, request, quote } = ticket(20, bids);
  assert.equal(plan.kind, "all");
  assert.equal(request.price, plan.price);
  assert.equal(quote.problem, null, "no BELOW_MINIMUM");
  assert.equal(quote.price, String(plan.price));
  assert.ok(20 * plan.price >= 10);
});

test("a book that takes only part: what it takes goes, the rest stay held; none past what is held; a hold sends nothing", () => {
  const bids = [{ price: 0.5, size: 40 }, { price: 0.3, size: 500 }];
  const { plan, quote } = ticket(100, bids);
  assert.equal(plan.kind, "part");
  assert.equal(quote.problem, null);
  assert.equal(quote.sharesNumber, 40);
  assert.equal(sellAllRequest(sellAllPlan({ free: 13, bids: [{ price: 0.72, size: 100 }] }), 35893, 0), null);
  assert.equal(quoteOutcome({ request: { outcome: 35893, side: 0, action: "sell", type: "market", amount: { shares: 101 } }, side: LAL, book: { bids, asks: [] }, available: 0, held: 100, builderRides: true }).problem, "NO_SHARES");
});

test("«Sell all» reviewed, then the book moves: sent only while the plan made now is the one reviewed — else «the bid moved», nothing sent", () => {
  const pressed = [{ price: 0.6, size: 300 }];
  const plan = sellAllPlan({ free: 100, bids: pressed });
  const request = sellAllRequest(plan, 35893, 0);
  const reviewed = { kind: plan.kind, price: plan.price, at: 0 };
  const now = (bids, at = 5_000) => ({ plan: sellAllPlan({ free: 100, bids }), problem: quoteOutcome({ request, side: LAL, book: { bids, asks: [] }, available: 0, held: 100, builderRides: true }).problem, at });
  assert.equal(sellAllStands(reviewed, now(pressed)), true, "the same book: it goes");
  assert.equal(sellAllStands(reviewed, now([{ price: 0.60002, size: 300 }])), true, "a tick up, a size grown: still the plan reviewed");
  assert.equal(sellAllStands(reviewed, now([{ price: 0.55, size: 300 }])), false, "the bid fell: never a resting order above it");
  assert.equal(sellAllStands(reviewed, now([{ price: 0.6, size: 41 }, { price: 0.5, size: 400 }])), false, "the book takes only part now: another kind of plan");
  assert.equal(sellAllStands(reviewed, now(pressed, 31_000)), false, "a review left half a minute: pressed again");
  /* Pressed again: a new plan on the book as it is, reviewed afresh. */
  const again = sellAllPlan({ free: 100, bids: [{ price: 0.55, size: 300 }] });
  assert.equal(again.kind, "all");
  assert.ok(again.price < plan.price);
});

test("the ticket: «Sell all» writes nothing into the fields, has its own review, and another outcome or side lets it go", () => {
  const src = readFileSync(new URL("../../../components/trading/PredictionTicket.tsx", import.meta.url), "utf8");
  const action = src.slice(src.indexOf("const sellAll = () => {"), src.indexOf("const sendAll = async () => {"));
  assert.doesNotMatch(action, /set(Amount|Type|Limit|Action|PostOnly)\(/, "no field, segment or time in force touched");
  assert.match(src, /<Confirm open=\{allReview !== null\}/, "its own review");
  assert.match(src, /setAllReview\(null\);\s*setAllMoved\(false\);\s*\}, \[market\.outcome, side\]\);/, "LAL → UTA: gone");
  assert.match(src, /if \(!sellAllStands\(r, /, "Confirm checks the book first");
});
