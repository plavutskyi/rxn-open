/**
 * RXN's public REST at /v1 on recorded Hyperliquid answers (`recorded.mjs`, the engine's fixtures): off without its switch, every route answering by its OpenAPI schema with the shared read's own answer,
 * failures in words with their status, the caller's limit with honest headers and 429, the shared weight budget with
 * 503, and the answers kept on the server. No network: nothing reaches Hyperliquid or a Redis.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { READS, readInputs } from "../reads/read.ts";
import { sharedWeight } from "./budget.ts";
import { memoryCache } from "./cache.ts";
import { openApiOf, V1_SCHEMAS } from "./openapi.ts";
import { argsOf, routeOf, V1_INPUTS, V1_LIMITS, V1_ROUTES } from "./routes.ts";
import { ALLOWED_HEADERS, reserve, serveV1 } from "./serve.ts";
import { FIXED, sharedReader } from "./fixed.ts";
import { memoryWindow } from "./window.ts";

import { NOW, recordedHyperliquid } from "./recorded.mjs";

/** A REST as a deployment runs it, on the recorded venue, its clock in the test's hand. */
function rest({ on = true, budget = 1e9, shared = null, hlCache = memoryCache(300) } = {}) {
  const venue = recordedHyperliquid();
  const clock = { now: NOW };
  const now = () => clock.now;
  const window = memoryWindow();
  /* As the deployment runs it (`server.ts`): the reader with its budget, under the fixed, shared questions. */
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget, reserve: 0, shared: shared ? sharedWeight(window, now, shared) : null });
  const hl = sharedReader({ base, cache: hlCache, now, reserve });
  const reads = { hl, markets: createMarketData(hl, now), now };
  const deps = { on, reads, window, cache: memoryCache(), now, callerOf: (request) => request.headers.get("x-test-caller") ?? "one", origin: "https://rxn.gg" };
  const get = async (path, { method = "GET", caller } = {}) => {
    const url = new URL(path, "https://rxn.gg");
    const segments = url.pathname.split("/").slice(2).filter((s, i, all) => s !== "" || i < all.length - 1).map(decodeURIComponent);
    const response = await serveV1(new Request(url, { method, headers: caller ? { "x-test-caller": caller } : {} }), segments, deps);
    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: response.status, headers: response.headers, body };
  };
  return { get, venue, clock, reads };
}

/* A small JSON Schema check — the parts of 2020-12 the document uses — so the answers are held to it here, with no package. */
function check(schema, value, path = "$", root = { components: { schemas: V1_SCHEMAS } }) {
  if (schema.$ref) return check(root.components.schemas[schema.$ref.split("/").pop()], value, path, root);
  if (schema.oneOf) {
    const fits = schema.oneOf.filter((s) => check(s, value, path, root) === null);
    return fits.length === 1 ? null : `${path}: fits ${fits.length} of oneOf`;
  }
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value;
  const types = schema.type === undefined ? null : [schema.type].flat();
  if (types && !types.some((t) => t === kind || (t === "number" && kind === "integer"))) return `${path}: ${kind} is not ${types.join("|")}`;
  if (schema.enum && !schema.enum.includes(value)) return `${path}: ${JSON.stringify(value)} not in enum`;
  if (schema.format === "date-time" && typeof value === "string" && Number.isNaN(Date.parse(value))) return `${path}: not a date-time`;
  if (kind === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) return `${path}.${key}: missing`;
    for (const [key, item] of Object.entries(value)) {
      const sub = schema.properties?.[key] ?? (typeof schema.additionalProperties === "object" ? schema.additionalProperties : undefined);
      if (!sub) {
        if (schema.additionalProperties === false) return `${path}.${key}: not in the schema`;
        continue;
      }
      const problem = check(sub, item, `${path}.${key}`, root);
      if (problem) return problem;
    }
  }
  if (kind === "array" && schema.items) {
    for (const [i, item] of value.entries()) {
      const problem = check(schema.items, item, `${path}[${i}]`, root);
      if (problem) return problem;
    }
  }
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum) return `${path}: below ${schema.minimum}`;
  return null;
}

/** One call of every route, with the arguments a caller would give. */
const CALLS = [
  ["/v1/markets", "list_markets", {}],
  ["/v1/markets?class=crypto&limit=3", "list_markets", { class: "crypto", limit: 3 }],
  ["/v1/markets?search=gold", "list_markets", { search: "gold" }],
  ["/v1/markets?dex=hyperliquid", "list_markets", { dex: "hyperliquid" }],
  ["/v1/markets/BTC", "get_market", { coin: "BTC" }],
  ["/v1/markets/xyz:TSLA", "get_market", { coin: "xyz:TSLA" }],
  ["/v1/markets/xyz%3ANVDA", "get_market", { coin: "xyz:NVDA" }],
  ["/v1/markets/ETH/book", "get_order_book", { coin: "ETH" }],
  ["/v1/markets/xyz:TSLA/book?levels=3", "get_order_book", { coin: "xyz:TSLA", levels: 3 }],
  ["/v1/markets/BTC/candles?interval=1h", "get_candles", { coin: "BTC", interval: "1h" }],
  ["/v1/markets/BTC/candles?interval=5m&count=3", "get_candles", { coin: "BTC", interval: "5m", count: 3 }],
  ["/v1/markets/BTC/funding", "get_funding", { coin: "BTC" }],
  ["/v1/markets/BTC/funding?hours=168", "get_funding", { coin: "BTC", hours: 168 }],
  ["/v1/markets/xyz:TSLA/funding", "get_funding", { coin: "xyz:TSLA" }],
  ["/v1/markets/BTC/size?side=long&stop=100000&riskUsd=50", "size_for_risk", { coin: "BTC", side: "long", stop: 100000, riskUsd: 50 }],
  ["/v1/markets/xyz:TSLA/size?side=short&stop=470&riskUsd=20&leverage=3&margin=cross", "size_for_risk", { coin: "xyz:TSLA", side: "short", stop: 470, riskUsd: 20, leverage: 3, margin: "cross" }],
  ["/v1/markets/ETH/size?side=long&stop=1&riskUsd=0.01", "size_for_risk", { coin: "ETH", side: "long", stop: 1, riskUsd: 0.01 }],
  ["/v1/markets/BTC/trades", "get_recent_trades", { coin: "BTC" }],
  ["/v1/markets/SOL/trades?limit=5", "get_recent_trades", { coin: "SOL", limit: 5 }],
  ["/v1/markets/BTC/basis", "get_spot_basis", { coin: "BTC" }],
  ["/v1/markets/xyz:TSLA/basis", "get_spot_basis", { coin: "xyz:TSLA" }],
  ["/v1/events", "get_events", {}],
  ["/v1/events?coin=xyz:TSLA&days=14&leverage=10", "get_events", { coin: "xyz:TSLA", days: 14, leverage: 10 }],
  ["/v1/events?coin=BTC", "get_events", { coin: "BTC" }],
  ["/v1/screener", "screen_markets", {}],
  ["/v1/screener?view=movers&direction=down&limit=5", "screen_markets", { view: "movers", direction: "down", limit: 5 }],
  ["/v1/screener?view=funding&minOpenInterestUsd=1000000", "screen_markets", { view: "funding", minOpenInterestUsd: 1000000 }],
  ["/v1/screener?view=equities", "screen_markets", { view: "equities" }],
];

test("off without its switch: every address under /v1 is a plain 404, and nothing is read", async () => {
  const { get, venue } = rest({ on: false });
  for (const path of ["/v1", "/v1/openapi.json", "/v1/markets", "/v1/markets/BTC/book", "/v1/nope"]) {
    for (const method of ["GET", "HEAD", "POST", "OPTIONS"]) {
      const r = await get(path, { method });
      assert.equal(r.status, 404, `${method} ${path}`);
      assert.equal(r.headers.get("access-control-allow-origin"), null);
    }
  }
  assert.equal(venue.asked.length, 0);
});

test("OpenAPI 3.1: every route, its parameters exactly its read's arguments with the read's own schema, every answer and failure", () => {
  const doc = openApiOf("https://rxn.gg");
  assert.equal(doc.openapi, "3.1.0");
  assert.deepEqual(doc.servers, [{ url: "https://rxn.gg/v1" }]);
  assert.deepEqual(Object.keys(doc.paths).filter((p) => !p.startsWith("/webhooks")).sort(), [...V1_ROUTES.map((r) => r.path), "/", "/openapi.json"].sort());
  const ids = new Set();
  for (const route of V1_ROUTES) {
    const op = doc.paths[route.path].get;
    assert.ok(!ids.has(op.operationId), op.operationId);
    ids.add(op.operationId);
    const input = V1_INPUTS[route.read];
    assert.deepEqual(op.parameters.map((p) => p.name).sort(), Object.keys(input.properties).sort(), `${route.path}: the read's arguments, no more`);
    for (const p of op.parameters) {
      const { description, ...schema } = input.properties[p.name];
      assert.deepEqual(p.schema, schema, `${route.path} ${p.name}`);
      assert.equal(p.description, description);
      assert.equal(p.in, route.path.includes(`{${p.name}}`) ? "path" : "query");
      if (p.in === "path") assert.equal(p.required, true);
      else assert.equal(p.required, (input.required ?? []).includes(p.name));
    }
    for (const status of ["200", "400", "429", "502", "503"]) assert.ok(op.responses[status], `${route.path} ${status}`);
    assert.equal(op.responses["404"] !== undefined, "coin" in input.properties, `${route.path}: a 404 wherever a market is named`);
    assert.ok(V1_SCHEMAS[route.answer], route.answer);
    assert.ok(op.responses["429"].headers["Retry-After"] && op.responses["200"].headers["RateLimit-Remaining"]);
  }
  for (const match of JSON.stringify(doc).matchAll(/"#\/components\/schemas\/([A-Za-z]+)"/g)) assert.ok(doc.components.schemas[match[1]], match[1]);
  // Read only: the market routes are GET alone, and nothing names a key, a signature, an order to send or a wallet.
  const reads = Object.fromEntries(Object.entries(doc.paths).filter(([p]) => !p.startsWith("/webhooks")));
  for (const item of Object.values(reads)) assert.deepEqual(Object.keys(item), ["description", "get"]);
  for (const item of Object.values(reads)) assert.match(item.description, /405/);
  assert.doesNotMatch(JSON.stringify(reads), /privateKey|signature|"\/exchange|withdraw|apiKey/i);
  assert.doesNotMatch(JSON.stringify(doc.paths), /privateKey|"\/exchange|withdraw|apiKey/i);
});

test("every route answers by its schema, with the very answer of the shared read — the MCP tool's — on the same data", async () => {
  const { get } = rest();
  /* Asked directly, each read's own question to Hyperliquid: the REST's fixed questions, cut, must answer the same. */
  const venue = recordedHyperliquid();
  const raw = createHlReader({ network: "mainnet", fetch: venue.fetch, now: () => NOW, budget: 1e9 });
  const plain = { hl: raw, markets: createMarketData(raw, () => NOW), now: () => NOW };
  const seen = new Set();
  for (const [at, [path, read, args]] of CALLS.entries()) {
    const r = await get(path, { caller: `caller-${at}` });
    assert.equal(r.status, 200, `${path}: ${JSON.stringify(r.body).slice(0, 200)}`);
    assert.match(r.headers.get("content-type"), /^application\/json/);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    const route = V1_ROUTES.find((x) => x.read === read);
    seen.add(route.path);
    const problem = check({ $ref: `#/components/schemas/${route.answer}` }, r.body);
    assert.equal(problem, null, `${path}: ${problem}`);
    const direct = await READS[read](plain, args, null);
    assert.deepEqual(r.body, JSON.parse(JSON.stringify(direct.data)), `${path} = ${read}`);
  }
  assert.equal(seen.size, V1_ROUTES.length, "every route called");
});

test("failures in words with their status: a field it does not take, a number that is not one, a market that does not exist, a route, a method", async () => {
  const { get } = rest();
  const cases = [
    ["/v1/markets?limit=101", 400, /limit must be at most 100/],
    ["/v1/markets?limit=ten", 400, /limit must be a number/],
    ["/v1/markets?limit=1&limit=2", 400, /given twice/],
    ["/v1/markets?depth=true", 400, /depth is not a parameter of this route \(it takes: class, dex, search, limit\)/],
    ["/v1/screener?depth=true", 400, /depth is not a parameter/],
    ["/v1/markets/BTC/candles", 400, /interval is required/],
    ["/v1/markets/BTC/candles?interval=1h&count=501", 400, /count must be at most 500/],
    ["/v1/markets/BTC/funding?hours=169", 400, /hours must be at most 168/],
    ["/v1/markets/BTC/size?side=long&stop=100000", 400, /riskUsd is required/],
    ["/v1/markets/BTC/size?side=up&stop=1&riskUsd=1", 400, /side must be one of: long, short/],
    ["/v1/markets/BTC?coin=ETH", 400, /coin goes in the path/],
    ["/v1/markets/NOPE", 404, /No market "NOPE" on Hyperliquid mainnet\. GET \/v1\/markets lists every name/],
    ["/v1/markets/bad name!/book", 400, /coin is not in the expected form/],
    ["/v1/markets/BTC/quote", 404, /No such route/],
    ["/v1/accounts/0x0000000000000000000000000000000000000001", 404, /No such route/],
  ];
  for (const [path, status, words] of cases) {
    const r = await get(path);
    assert.equal(r.status, status, path);
    assert.match(r.body.error, words, path);
    assert.equal(check({ $ref: "#/components/schemas/Error" }, r.body), null, path);
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const r = await get("/v1/markets", { method });
    assert.equal(r.status, 405);
    assert.equal(r.headers.get("allow"), "GET, HEAD, OPTIONS");
  }
  const preflight = await get("/v1/markets", { method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-methods"), "GET, HEAD, OPTIONS");
  const head = await get("/v1/markets/BTC", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
  const index = await get("/v1");
  assert.equal(index.body.openapi, "https://rxn.gg/v1/openapi.json");
  assert.equal(index.body.readOnly, true);
  assert.deepEqual(index.body.routes, V1_ROUTES.map((r) => `/v1${r.path}`));
  assert.equal((await get("/v1/openapi.json")).body.openapi, "3.1.0");
});

test("the limit: 60 a minute per caller, said in RateLimit-* on every answer; then 429 with Retry-After; a minute later, again", async () => {
  const { get, clock } = rest();
  for (let i = 1; i <= V1_LIMITS.perMinute; i++) {
    clock.now = NOW + i * 100;
    const r = await get("/v1/markets/BTC/book");
    assert.equal(r.status, 200, `request ${i}`);
    assert.equal(r.headers.get("ratelimit-limit"), "60");
    assert.equal(r.headers.get("ratelimit-remaining"), String(V1_LIMITS.perMinute - i));
    assert.equal(r.headers.get("ratelimit-policy"), "60;w=60");
    assert.ok(Number(r.headers.get("ratelimit-reset")) >= 1 && Number(r.headers.get("ratelimit-reset")) <= 60);
  }
  const over = await get("/v1/markets/BTC/book");
  assert.equal(over.status, 429);
  assert.equal(over.headers.get("ratelimit-remaining"), "0");
  // Asked at 6.0 s; the first request (at 0.1 s) leaves the minute at 60.1 s: 54.1 s from now, said as 55.
  assert.equal(over.headers.get("retry-after"), "55");
  assert.equal(over.body.retryInSeconds, 55);
  assert.match(over.body.error, /60 a minute\. Ask again in 55 s/);
  assert.equal(check({ $ref: "#/components/schemas/Error" }, over.body), null);
  assert.match(over.headers.get("access-control-expose-headers"), /Retry-After/);
  // Held in this instance's memory until its wait ends: the next ask never reaches the store.
  const again = await get("/v1/markets/BTC/book");
  assert.equal(again.status, 429);
  assert.equal(again.headers.get("retry-after"), "55");
  // Another caller is not held by this one's count.
  assert.equal((await get("/v1/markets/BTC/book", { caller: "two" })).status, 200);
  // At 60.2 s the requests of 0.1 s and 0.2 s have left the minute: 58 still count, and this one.
  clock.now = NOW + 60_200;
  const back = await get("/v1/markets/BTC/book");
  assert.equal(back.status, 200);
  assert.equal(back.headers.get("ratelimit-remaining"), "1");
  // A refused request is not counted, and a bad one is: a loop of bad requests is still a loop.
  assert.equal((await get("/v1/markets/BTC/book?levels=99")).status, 400);
  assert.equal((await get("/v1/markets/BTC/book")).status, 429);
});

test("kept on the server: the same question within its seconds is answered from memory — Hyperliquid read once", async () => {
  const { get, venue, clock } = rest();
  const books = () => venue.asked.filter((b) => b.type === "l2Book").length;
  const first = await get("/v1/markets/ETH/book?levels=5");
  assert.equal(first.headers.get("x-rxn-cache"), "miss");
  const before = books();
  const again = await get("/v1/markets/ETH/book?levels=5");
  assert.equal(again.headers.get("x-rxn-cache"), "hit");
  assert.deepEqual(again.body, first.body);
  assert.equal(books(), before, "no second read");
  assert.equal(again.headers.get("cache-control"), "private, max-age=2");
  clock.now += 2_500;
  assert.equal((await get("/v1/markets/ETH/book?levels=5")).headers.get("x-rxn-cache"), "miss", "past its two seconds, read again");
  // A failure is never kept.
  assert.equal((await get("/v1/markets/NOPE")).status, 404);
  assert.equal((await get("/v1/markets/NOPE")).headers.get("x-rxn-cache"), null);
});

test("Hyperliquid's weight: past the budget all instances share, 503 with Retry-After — never a queue, never a guess", async () => {
  // A shared budget of 100: the market lists alone weigh more (a dex's list is 20 each).
  const { get } = rest({ shared: 100 });
  const r = await get("/v1/markets");
  assert.equal(r.status, 503);
  assert.ok(Number(r.headers.get("retry-after")) >= 1);
  assert.match(r.body.error, /share of Hyperliquid’s request weight is spent/);
  assert.equal(check({ $ref: "#/components/schemas/Error" }, r.body), null);
  // The reader's own budget says the same where no Redis is shared.
  const alone = rest({ budget: 100 });
  assert.equal((await alone.get("/v1/screener")).status, 503);
});

test("the route table: its paths are found, a path parameter is never empty, and every read's arguments are the free window", () => {
  assert.equal(routeOf(["markets", "BTC", "book"]).route.read, "get_order_book");
  assert.deepEqual(routeOf(["markets", "xyz:TSLA"]).params, { coin: "xyz:TSLA" });
  assert.equal(routeOf(["markets", "", "book"]), null);
  assert.equal(routeOf(["markets", "BTC", "book", "more"]), null);
  assert.equal(V1_INPUTS.get_candles.properties.count.maximum, 500);
  assert.equal(V1_INPUTS.get_funding.properties.hours.maximum, 168);
  assert.ok(!("depth" in V1_INPUTS.screen_markets.properties));
  const size = V1_ROUTES.find((r) => r.read === "size_for_risk");
  assert.deepEqual(argsOf(size, { coin: "BTC" }, new URLSearchParams("side=long&stop=1e5&riskUsd=.5")), { args: { coin: "BTC", side: "long", stop: 100000, riskUsd: 0.5 } });
  // Read only: no route answers with an account, an order to send, a key.
  assert.ok(V1_ROUTES.every((r) => !["get_account", "quote_order"].includes(r.read)));
});
