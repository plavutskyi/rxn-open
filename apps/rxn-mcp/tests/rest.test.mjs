/**
 * The public REST at rxn.gg/v1 and this server answer alike (every REST answer that has an MCP tool
 * equals its answer on the same fixtures): the same recorded Hyperliquid, every REST route against its tool — the body
 * of one is the `structuredContent` of the other. Both run RXN's one set of reads (`apps/rxn/lib/reads/read.ts`).
 */

import { test } from "node:test";
import assert from "node:assert/strict";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { recordedVenue, NOW } = await import("./venue.mjs");
const { createHlReader } = await import("../../rxn/lib/reads/hl.ts");
const { createMarketData } = await import("../../rxn/lib/reads/market.ts");
const { serveV1 } = await import("../../rxn/lib/v1/serve.ts");
const { memoryCache } = await import("../../rxn/lib/v1/cache.ts");
const { memoryWindow } = await import("../../rxn/lib/v1/window.ts");
const { V1_ROUTES } = await import("../../rxn/lib/v1/routes.ts");
const { sharedReader } = await import("../../rxn/lib/v1/fixed.ts");
const { reserve } = await import("../../rxn/lib/v1/serve.ts");

const CALLS = [
  ["/v1/markets?limit=100", "list_markets", { limit: 100 }],
  ["/v1/markets?class=stocks", "list_markets", { class: "stocks" }],
  ["/v1/markets?search=tesla", "list_markets", { search: "tesla" }],
  ["/v1/screener?view=movers&limit=50", "screen_markets", { view: "movers", limit: 50 }],
  ["/v1/screener?view=funding&direction=up", "screen_markets", { view: "funding", direction: "up" }],
  ["/v1/markets/BTC", "get_market", { coin: "BTC" }],
  ["/v1/markets/xyz:TSLA", "get_market", { coin: "xyz:TSLA" }],
  ["/v1/markets/ETH/book?levels=20", "get_order_book", { coin: "ETH", levels: 20 }],
  ["/v1/markets/BTC/candles?interval=1d&count=30", "get_candles", { coin: "BTC", interval: "1d", count: 30 }],
  ["/v1/markets/BTC/funding?hours=72", "get_funding", { coin: "BTC", hours: 72 }],
  ["/v1/markets/xyz:TSLA/funding", "get_funding", { coin: "xyz:TSLA" }],
  ["/v1/markets/BTC/size?side=short&stop=115000&riskUsd=25&leverage=4", "size_for_risk", { coin: "BTC", side: "short", stop: 115000, riskUsd: 25, leverage: 4 }],
  ["/v1/markets/BTC/trades?limit=10", "get_recent_trades", { coin: "BTC", limit: 10 }],
  ["/v1/markets/BTC/basis", "get_spot_basis", { coin: "BTC" }],
  ["/v1/markets/HYPE/basis", "get_spot_basis", { coin: "HYPE" }],
  ["/v1/events?coin=xyz:TSLA&days=14", "get_events", { coin: "xyz:TSLA", days: 14 }],
  ["/v1/events", "get_events", {}],
];

test("every REST route answers with its MCP tool's very answer on the same recorded Hyperliquid", async () => {
  const venue = recordedVenue({});
  const now = () => NOW;
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now, budget: 1e9 }), now, paywall: null });
  const session = newSession("rest");
  /* As rxn.gg runs it: the reader under the REST's fixed, shared questions (`apps/rxn/lib/v1/fixed.ts`). */
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = { on: true, reads: { hl, markets: createMarketData(hl, now), now }, window: memoryWindow(), cache: memoryCache(), now, callerOf: (r) => r.url, origin: "https://rxn.gg" };
  const routes = new Set();
  for (const [path, name, args] of CALLS) {
    const url = new URL(path, "https://rxn.gg");
    const response = await serveV1(new Request(url), url.pathname.split("/").slice(2).map(decodeURIComponent), deps);
    assert.equal(response.status, 200, path);
    const answer = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session);
    assert.notEqual(answer.result.isError, true, name);
    assert.deepEqual(JSON.parse(await response.text()), answer.result.structuredContent, `${path} = ${name}`);
    routes.add(V1_ROUTES.find((r) => r.read === name).path);
  }
  assert.equal(routes.size, V1_ROUTES.length, "every route against its tool");
});
