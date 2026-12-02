/**
 * On the public REST: Elysium's five routes under /v1/elysium — no route while the switch is off, every one
 * answering by its OpenAPI schema with the shared read's own answer while it is on, a token's address one question in
 * any case, failures in words with their status, each source's budget shared by the instances (503), each caller's share
 * of the sources (429), Hyperliquid's weight untouched but for HYPE's mark, and every answer stamped with its source, its
 * time and Elysium's block height — on the public RPC alone too. No network: recorded sources only.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { ELYSIUM_READS, ELYSIUM_READ_NAMES, elysiumInputs } from "../reads/elysium/read.ts";
import { createElysiumSources } from "../reads/elysium/sources.ts";
import { memoryCache } from "./cache.ts";
import { callerLimitOf, elysiumShared } from "./elysium.ts";
import { ELYSIUM_SCHEMAS } from "./elysium-openapi.ts";
import { openApiOf, V1_SCHEMAS } from "./openapi.ts";
import { ELYSIUM_ROUTES, V1_INPUTS, V1_ROUTES } from "./routes.ts";
import { reserve, serveV1 } from "./serve.ts";
import { sharedReader } from "./fixed.ts";
import { memoryWindow } from "./window.ts";

import { ELYSIUM_NOW, HEAD, KNTQ, OWN_RPC, recordedElysium } from "../reads/elysium/recorded.mjs";

function rest({ elysium = true, budgets, fail = {}, rpcUrl = OWN_RPC } = {}) {
  const clock = { now: ELYSIUM_NOW };
  const now = () => clock.now;
  const venue = recordedElysium({ fail, now });
  const window = memoryWindow();
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const sources = createElysiumSources({ fetch: venue.fetch, now, rpcUrl, shared: elysiumShared(window, now, budgets ? { geckoterminal: 25, dexscreener: 120, defillama: 60, rpc: 300, publicRpc: 60, ...budgets } : undefined) });
  const deps = {
    on: true,
    reads: { hl, markets: createMarketData(hl, now), now },
    window,
    cache: memoryCache(),
    now,
    callerOf: (request) => request.headers.get("x-test-caller") ?? "one",
    origin: "https://rxn.gg",
    elysium: elysium ? { sources, hl, now } : null,
  };
  const get = async (path, { method = "GET", caller } = {}) => {
    const url = new URL(path, "https://rxn.gg");
    const segments = url.pathname.split("/").slice(2).filter((s, i, all) => s !== "" || i < all.length - 1).map(decodeURIComponent);
    const response = await serveV1(new Request(url, { method, headers: caller ? { "x-test-caller": caller } : {} }), segments, deps);
    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: response.status, headers: response.headers, body, text };
  };
  return { get, venue, clock, base, sources };
}

const ROOT = { components: { schemas: { ...V1_SCHEMAS, ...ELYSIUM_SCHEMAS } } };
/* The same small JSON Schema check as `v1.test.mjs`: the parts of 2020-12 the document uses. */
function check(schema, value, path = "$") {
  if (schema.$ref) return check(ROOT.components.schemas[schema.$ref.split("/").pop()], value, path);
  if (schema.oneOf) {
    const fits = schema.oneOf.filter((s) => check(s, value, path) === null);
    return fits.length === 1 ? null : `${path}: fits ${fits.length} of oneOf`;
  }
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value;
  const types = schema.type === undefined ? null : [schema.type].flat();
  if (types && !types.some((t) => t === kind || (t === "number" && kind === "integer"))) return `${path}: ${kind} is not ${types.join("|")}`;
  if (schema.enum && !schema.enum.includes(value)) return `${path}: ${JSON.stringify(value)} not in enum`;
  if (schema.format === "date-time" && typeof value === "string" && Number.isNaN(Date.parse(value))) return `${path}: not a date-time`;
  if (schema.pattern && typeof value === "string" && !new RegExp(schema.pattern).test(value)) return `${path}: ${value} not in its pattern`;
  if (kind === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) return `${path}.${key}: missing`;
    for (const [key, item] of Object.entries(value)) {
      const sub = schema.properties?.[key] ?? (typeof schema.additionalProperties === "object" ? schema.additionalProperties : undefined);
      if (!sub) {
        if (schema.additionalProperties === false) return `${path}.${key}: not in the schema`;
        continue;
      }
      const problem = check(sub, item, `${path}.${key}`);
      if (problem) return problem;
    }
  }
  if (kind === "array" && schema.items) {
    for (const [i, item] of value.entries()) {
      const problem = check(schema.items, item, `${path}[${i}]`);
      if (problem) return problem;
    }
  }
  return null;
}

const CALLS = [
  ["/v1/elysium/network", "elysium_network", {}],
  ["/v1/elysium/new-tokens", "elysium_new_tokens", {}],
  ["/v1/elysium/new-tokens?limit=2&maxAgeHours=1&minLiquidityUsd=100", "elysium_new_tokens", { limit: 2, maxAgeHours: 1, minLiquidityUsd: 100 }],
  [`/v1/elysium/tokens/${KNTQ}`, "elysium_token", { address: KNTQ }],
  ["/v1/elysium/bridge", "elysium_bridge_flows", {}],
  ["/v1/elysium/bridge?days=1", "elysium_bridge_flows", { days: 1 }],
  ["/v1/elysium/price-gap", "elysium_price_gap", {}],
];

test("off: Elysium's routes are no route, and neither the index nor the document names them", async () => {
  const { get, venue } = rest({ elysium: false });
  for (const [path] of CALLS) {
    const r = await get(path);
    assert.equal(r.status, 404, path);
    assert.match(r.body.error, /No such route/);
  }
  assert.ok((await get("/v1")).body.routes.every((r) => !r.includes("elysium")));
  const doc = (await get("/v1/openapi.json")).body;
  assert.ok(Object.keys(doc.paths).every((p) => !p.startsWith("/elysium")));
  assert.ok(!doc.tags.some((t) => t.name === "Elysium"));
  assert.ok(!("ElysiumNetwork" in doc.components.schemas));
  assert.deepEqual(doc, JSON.parse(JSON.stringify(openApiOf("https://rxn.gg"))), "the production document, as the SDK keeps it");
  assert.equal(venue.asked.length, 0);
});

test("on: the document describes the five routes — their parameters exactly the reads' arguments — and their answers", async () => {
  const doc = openApiOf("https://rxn.gg", { elysium: true });
  assert.deepEqual(Object.keys(doc.paths).filter((p) => p.startsWith("/elysium")).sort(), ELYSIUM_ROUTES.map((r) => r.path).sort());
  assert.deepEqual(ELYSIUM_ROUTES.map((r) => r.read).sort(), [...ELYSIUM_READ_NAMES].sort());
  for (const route of ELYSIUM_ROUTES) {
    const op = doc.paths[route.path].get;
    assert.deepEqual(op.tags, ["Elysium"]);
    assert.deepEqual(op.parameters.map((p) => p.name).sort(), Object.keys(elysiumInputs()[route.read].properties).sort(), route.path);
    for (const p of op.parameters) {
      const { description, ...schema } = V1_INPUTS[route.read].properties[p.name];
      assert.deepEqual(p.schema, schema, `${route.path} ${p.name}`);
      assert.equal(p.in, route.path.includes(`{${p.name}}`) ? "path" : "query");
    }
    assert.ok(doc.components.schemas[route.answer], route.answer);
    assert.ok(op.responses["503"] && op.responses["429"] && op.responses["502"]);
  }
  assert.ok(doc.paths["/elysium/tokens/{address}"].get.responses["404"]);
  // Hyperliquid's routes are as they were.
  for (const route of V1_ROUTES) assert.deepEqual(doc.paths[route.path], openApiOf("https://rxn.gg").paths[route.path]);
});

test("on: every route answers by its schema with the shared read's own answer, and the index lists it", async () => {
  const { get } = rest();
  const index = (await get("/v1")).body;
  for (const route of ELYSIUM_ROUTES) assert.ok(index.routes.includes(`/v1${route.path}`));
  for (const [path, read, args] of CALLS) {
    const r = await get(path, { caller: path });
    assert.equal(r.status, 200, `${path}: ${r.text.slice(0, 200)}`);
    const route = ELYSIUM_ROUTES.find((x) => x.read === read);
    const problem = check({ $ref: `#/components/schemas/${route.answer}` }, r.body);
    assert.equal(problem, null, `${path}: ${problem}`);
    // The same answer as the MCP tool's read on the same sources.
    const twin = rest();
    const direct = await ELYSIUM_READS[read]({ sources: twin.sources, hl: createHlReader({ network: "mainnet", fetch: twin.venue.fetch, now: () => ELYSIUM_NOW }), now: () => ELYSIUM_NOW }, args);
    assert.deepEqual(r.body, JSON.parse(JSON.stringify(direct.data)), path);
    assert.doesNotMatch(r.text, /secret-key|rpc\.example/, `${path}: the RPC's own address is never said`);
    // Source, time and Elysium's block height on every answer; a price only under a pool's name.
    assert.deepEqual(r.body.block, { height: HEAD.latest, at: new Date(ELYSIUM_NOW).toISOString(), ageSec: 0, rpc: "own" }, path);
    assert.equal(r.body.asOf, new Date(ELYSIUM_NOW).toISOString(), path);
    assert.ok(r.body.source, path);
    assert.doesNotMatch(r.text, /"priceUsd"/, `${path}: poolPriceUsd — a DEX pool's price, not an oracle's`);
  }
});

test("the stamp on the REST: kept answers keep their time; the RPC silent or lagging is said in words; the public RPC alone still answers the chain", async () => {
  // A kept answer is told as it was read: the same `asOf` and block, not the moment it is told again.
  const { get, clock } = rest();
  const first = await get("/v1/elysium/price-gap");
  clock.now += 5_000;
  const kept = await get("/v1/elysium/price-gap");
  assert.equal(kept.headers.get("x-rxn-cache"), "hit");
  assert.deepEqual(kept.body, first.body);
  // The RPC silent: 200 with the pools' figures, no block, and the reason in words — never a zero height.
  const silent = await rest({ fail: { rpcOwn: "down", rpcPublic: "down" } }).get("/v1/elysium/new-tokens");
  assert.equal(silent.status, 200);
  assert.equal(silent.body.block, null);
  assert.deepEqual(silent.body.warnings, ["Elysium RPC did not answer. No block height: this answer is not placed on the chain."]);
  assert.equal(check({ $ref: "#/components/schemas/ElysiumNewTokens" }, silent.body), null);
  // The RPC ten minutes behind: said.
  const lagging = await rest({ fail: { headAgeSec: 600 } }).get("/v1/elysium/bridge");
  assert.equal(lagging.body.block.ageSec, 600);
  assert.match(lagging.body.warnings[0], /latest block by its RPC \(150000\) is 10 min old/);
  assert.equal(check({ $ref: "#/components/schemas/ElysiumBridgeFlows" }, lagging.body), null);
  // No RPC of the deployment's own: one address's share of the public one (15 calls a minute) covers a cold reading of the
  // chain — an earlier block and 8 counts — and the head, asked for everyone, is not taken from it.
  const open = rest({ rpcUrl: null });
  const network = await open.get("/v1/elysium/network", { caller: "one" });
  assert.equal(network.status, 200, network.text.slice(0, 200));
  assert.equal(network.body.block.rpc, "public");
  assert.equal(network.body.transactions24h.sampledBlocks, 8);
  assert.ok(9 <= callerLimitOf("publicRpc"), "an earlier block and 8 counts fit one caller's share");
  for (const path of ["/v1/elysium/new-tokens", `/v1/elysium/tokens/${KNTQ}`, "/v1/elysium/bridge", "/v1/elysium/price-gap"]) {
    open.clock.now += 6_000;
    const r = await open.get(path, { caller: "one" });
    assert.equal(r.status, 200, `${path}: ${r.text.slice(0, 200)}`);
    assert.equal(r.body.block.rpc, "public", path);
  }
});

test("a token's address is one question in any case; a token no pool trades is a 404 in the REST's words; a bad one a 400", async () => {
  const { get, venue } = rest();
  const a = await get("/v1/elysium/tokens/0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0");
  assert.equal(a.status, 200);
  assert.equal(a.headers.get("x-rxn-cache"), "miss");
  const asked = venue.asked.length;
  const b = await get(`/v1/elysium/tokens/${KNTQ}`);
  assert.equal(b.headers.get("x-rxn-cache"), "hit");
  assert.equal(venue.asked.length, asked);
  const none = await get("/v1/elysium/tokens/0x9999999999999999999999999999999999999999");
  assert.equal(none.status, 404);
  assert.match(none.body.error, /GET \/v1\/elysium\/new-tokens lists/);
  const bad = await get("/v1/elysium/tokens/0x123");
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /address is not in the expected form/);
  assert.equal((await get("/v1/elysium/new-tokens?limit=99")).status, 400);
  assert.equal((await get("/v1/elysium/network?coin=BTC")).status, 400);
});

test("budgets: a source's budget spent is 503 with Retry-After; a caller past its share is 429; Hyperliquid's weight untouched", async () => {
  const { get, base, venue } = rest({ budgets: { geckoterminal: 2 } });
  assert.equal((await get(`/v1/elysium/tokens/${KNTQ}`)).status, 200);
  const spent = await get("/v1/elysium/new-tokens");
  assert.equal(spent.status, 503);
  assert.ok(Number(spent.headers.get("retry-after")) >= 1);
  assert.match(spent.body.error, /budget for GeckoTerminal is spent/);
  assert.equal(base.spent(), 0, "Elysium's reads spend none of Hyperliquid's weight");
  // One caller asking for many tokens runs out of its share before everyone's budget does.
  const { get: ask } = rest({ budgets: { geckoterminal: 1_000, dexscreener: 1_000 } });
  let last;
  for (let i = 0; i < callerLimitOf("geckoterminal"); i += 1) {
    last = await ask(`/v1/elysium/tokens/0x${String(i + 1).padStart(40, "0")}`, { caller: "greedy" });
    if (last.status === 429) break;
  }
  assert.equal(last.status, 429);
  assert.match(last.body.error, /asked GeckoTerminal for its share this minute \(6 requests\)/);
  const other = await ask(`/v1/elysium/tokens/0x${"7".repeat(40)}`, { caller: "another" });
  assert.equal(other.status, 404, `another caller still has its share: ${other.text}`);
  // One more of the greedy one's: its share of GeckoTerminal is spent, so «no such token» cannot be said — 429, when to ask again.
  const again = await ask(`/v1/elysium/tokens/0x${"8".repeat(40)}`, { caller: "greedy" });
  assert.equal(again.status, 429);
  assert.ok(Number(again.headers.get("retry-after")) >= 1);
  // The price gap reads HYPE's mark once from Hyperliquid's lists, within Hyperliquid's own budget.
  const gap = rest();
  assert.equal((await gap.get("/v1/elysium/price-gap")).status, 200);
  assert.ok(gap.base.spent() > 0);
  assert.ok(venue.asked.every((a) => !String(a.url).includes("hyperliquid")));
});

test("failures in words: no source answering is a 502, never an empty answer taken for none", async () => {
  const { get } = rest({ fail: { geckoterminal: 503 } });
  const r = await get("/v1/elysium/new-tokens");
  assert.equal(r.status, 502);
  assert.match(r.body.error, /GeckoTerminal answered 503/);
  const dark = rest({ fail: { rpcOwn: "down", rpcPublic: 429, defillama: 500 } });
  const n = await dark.get("/v1/elysium/network");
  assert.equal(n.status, 502);
  assert.doesNotMatch(n.text, /secret-key/);
});

test("the paid own RPC only with a budget all instances share: without Redis the REST reads Elysium through the public RPC alone", async () => {
  const { ownRpcOf } = await import("./elysium.ts");
  const { v1Deps } = await import("./server.ts");
  const { ELYSIUM_SWITCH } = await import("../reads/elysium/switch.ts");
  const OWN = "https://elysium.example-provider.test/v1/key-not-real";
  assert.equal(ownRpcOf({ RXN_ELYSIUM_RPC: OWN }, true), OWN);
  assert.equal(ownRpcOf({ RXN_ELYSIUM_RPC: OWN }, false), null, "no shared budget — no own RPC");
  assert.equal(ownRpcOf({}, true), null);
  const asked = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    asked.push(String(url));
    const calls = JSON.parse(init.body);
    return new Response(JSON.stringify(calls.map((c) => ({ jsonrpc: "2.0", id: c.id, result: "0x10" }))), { headers: { "content-type": "application/json" } });
  };
  try {
    const deps = v1Deps({ [ELYSIUM_SWITCH]: "on", RXN_ELYSIUM_RPC: OWN });
    assert.ok(deps.elysium, "Elysium reads on");
    const read = await deps.elysium.sources.rpc([{ method: "eth_blockNumber", params: [] }], 0);
    assert.equal(read.via, "public");
    assert.deepEqual(asked, ["https://rpc.elysium.kinetiq.xyz"], "the deployment's own RPC is never asked without Redis");
  } finally {
    globalThis.fetch = real;
  }
});
