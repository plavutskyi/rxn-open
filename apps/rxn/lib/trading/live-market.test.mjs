import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { liveMarket } = await import("./store.ts");

const MARKET = { asset: 0, coin: "BTC", szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: 100, mid: 100, oracle: 100, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0 };
const DAY = { markPx: 101.5, midPx: 101.4, oraclePx: 101.7, funding: 0.0000125 };

test("the ticket's market kept live: the venue's oracle, or none where the venue gives none — never the mark in its place", () => {
  assert.equal(liveMarket(MARKET, DAY).oracle, 101.7);
  const none = liveMarket(MARKET, { ...DAY, oraclePx: DAY.markPx, oracleMissing: true });
  assert.equal(none.oracle, null, "the venues compared count from the middle where there is no oracle (engine/best-venue.ts)");
  assert.equal(none.mark, 101.5);
  assert.equal(liveMarket(MARKET, undefined), MARKET, "no day yet: the market as read");
});
