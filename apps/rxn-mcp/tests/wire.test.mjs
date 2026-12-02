/**
 * In RXN's MCP server: the market wire — no tool unless `RXN_WIRE` is on; on, `get_market_wire` after the read
 * tools in every build, the catalog's too (it only reads); its answer the very one the REST's `/v1/markets/{coin}/wire`
 * gives on the same recorded Hyperliquid, each item with its time and source, and without rxn.gg's news it says where
 * that is. No network, no key; nothing is sent to `/exchange`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { main } = await import("../src/cli.ts");
const { WIRE_NAMES } = await import("../src/tools/wire.ts");
const { recordedVenue, NOW } = await import("./venue.mjs");
const { wireInputs } = await import("../../rxn/lib/reads/wire.ts");
const { createHlReader } = await import("../../rxn/lib/reads/hl.ts");
const { createMarketData } = await import("../../rxn/lib/reads/market.ts");
const { serveV1, reserve } = await import("../../rxn/lib/v1/serve.ts");
const { memoryCache } = await import("../../rxn/lib/v1/cache.ts");
const { memoryWindow } = await import("../../rxn/lib/v1/window.ts");
const { sharedReader } = await import("../../rxn/lib/v1/fixed.ts");

const READ_TOOLS = ["list_markets", "screen_markets", "get_market", "get_order_book", "get_recent_trades", "get_candles", "get_funding", "get_spot_basis", "get_account", "size_for_risk", "quote_order", "get_events"];
const HOUR = 3_600_000;

/** The recorded venue, its week of funding flat and low: this hour's rate goes past it — a record. */
function venueWithRecord() {
  const venue = recordedVenue();
  const fetch = async (url, init = {}) => {
    const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
    if (body?.type === "fundingHistory") {
      const rows = [];
      for (let t = Math.ceil(body.startTime / HOUR) * HOUR; t <= (body.endTime ?? NOW); t += HOUR) rows.push({ coin: body.coin, fundingRate: "0.000001", premium: "0", time: t });
      return new Response(JSON.stringify(rows), { status: 200, headers: { "content-type": "application/json" } });
    }
    return venue.fetch(url, init);
  };
  return { venue, fetch };
}

function rxn(options = {}) {
  const { venue, fetch } = venueWithRecord();
  const now = () => NOW;
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch, now, budget: 1e9 }), now, paywall: null, ...options });
  const session = newSession("t");
  const list = async () => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, session)).result.tools;
  const tool = async (name, args = {}) => {
    const result = (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session)).result;
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { venue, fetch, list, tool, now };
}

test("none without the switch; with it, get_market_wire after the reads in every build — the catalog's and --read-only's too — read only", async () => {
  assert.deepEqual((await rxn().list()).map((t) => t.name), READ_TOOLS);
  assert.deepEqual(WIRE_NAMES, ["get_market_wire"]);
  for (const options of [{ wire: true }, { wire: true, catalog: true }, { wire: true, readOnly: true }]) {
    const tools = await rxn(options).list();
    assert.deepEqual(tools.map((t) => t.name), [...READ_TOOLS, "get_market_wire"], JSON.stringify(options));
    const t = tools.at(-1);
    assert.deepEqual(t.annotations, { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true });
    assert.deepEqual(t.inputSchema, wireInputs().get_market_wire);
    assert.match(t.description, /Use it/);
    assert.match(t.description, /Facts, not advice/);
    assert.doesNotMatch(t.description, /\bsafe\b|guarantee|profit|\bbuy\b|\bsell\b/i);
  }
});

test("get_market_wire: the funding record of the week with its numbers, time and source; no news here — said where it is; nothing sent", async () => {
  const { tool, venue } = rxn({ wire: true });
  const answer = await tool("get_market_wire", { coin: "BTC" });
  assert.equal(answer.error, false, JSON.stringify(answer.data));
  const wire = answer.data;
  assert.equal(wire.coin, "BTC");
  assert.equal(wire.asOf, new Date(NOW).toISOString());
  const funding = wire.items.find((i) => i.kind === "funding");
  assert.ok(funding, JSON.stringify(wire.items));
  assert.equal(funding.pays, "longs");
  assert.equal(funding.timed, "read");
  assert.equal(typeof funding.fundingHourlyPct, "number");
  assert.match(funding.source.name, /Hyperliquid/);
  assert.deepEqual(wire.line, funding, "the newest within a day is the line");
  assert.ok(!wire.items.some((i) => i.kind === "earnings" || i.kind === "macro"), "crypto has no calendar here");
  assert.match(wire.read.news, /not on this server/);
  assert.match(wire.note, /not advice/);
  assert.equal(venue.sent.length, 0, "nothing sent");
  const missing = await tool("get_market_wire", { coin: "NOPE" });
  assert.equal(missing.error, true);
  assert.match(missing.data, /list_markets/);
});

test("the same answer as the REST route of the same name, on the same recorded Hyperliquid — and the route is no route while its switch is off", async () => {
  const { fetch, tool, now } = rxn({ wire: true });
  const base = createHlReader({ network: "mainnet", fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = (wire) => ({ on: true, wire, reads: { hl, markets: createMarketData(hl, now), now }, window: memoryWindow(), cache: memoryCache(), now, callerOf: (r) => r.url, origin: "https://rxn.gg" });
  for (const coin of ["BTC", "xyz:TSLA"]) {
    const url = new URL(`/v1/markets/${coin}/wire`, "https://rxn.gg");
    const segments = url.pathname.split("/").slice(2).map(decodeURIComponent);
    const off = await serveV1(new Request(url), segments, deps(false));
    assert.equal(off.status, 404, "off: no route");
    const response = await serveV1(new Request(url), segments, deps(true));
    assert.equal(response.status, 200, coin);
    const rest = JSON.parse(await response.text());
    const mcp = (await tool("get_market_wire", { coin })).data;
    assert.deepEqual({ ...rest, asOf: null }, { ...mcp, asOf: null }, coin);
  }
});

test("the switch is read strictly: a word that is not on or off refuses to start", async () => {
  const said = [];
  const write = process.stderr.write;
  process.stderr.write = (chunk) => (said.push(String(chunk)), true);
  try {
    assert.equal(await main([], { RXN_WIRE: "maybe" }), 1);
  } finally {
    process.stderr.write = write;
  }
  assert.ok(said.some((s) => /RXN_WIRE=maybe/.test(s)), said.join(""));
});
