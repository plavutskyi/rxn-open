import { test } from "node:test";
import assert from "node:assert/strict";

import { parseDexMarkets } from "../../engine/dexes.ts";
import { marketView } from "./market.ts";

const HYPERLIQUID = { index: 0, name: "", fullName: "Hyperliquid", deployer: null, oracleUpdater: null, feeRecipient: null, oiCaps: {} };
const day = (over = {}) => ({ markPx: "101.5", midPx: "101.4", prevDayPx: "99", dayNtlVlm: "1000000", openInterest: "50", funding: "0.0000125", ...over });
const body = (ctx) => [{ universe: [{ name: "BTC", szDecimals: 5, maxLeverage: 40 }] }, [ctx]];
const DATA = { classOf: () => "crypto", notes: {} };

test("the reads API and MCP: a market's oracle is the venue's, or null — never the mark in its place", () => {
  const read = parseDexMarkets(body(day({ oraclePx: "101.7" })), HYPERLIQUID);
  assert.equal(marketView(read[0], DATA).oracle, 101.7);
  const none = parseDexMarkets(body(day()), HYPERLIQUID);
  assert.equal(marketView(none[0], DATA).oracle, null, "no oracle from the venue: empty, not 101.5");
  assert.equal(marketView(none[0], DATA).mark, 101.5);
});
