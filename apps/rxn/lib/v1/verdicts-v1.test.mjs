/**
 * The verdicts at rxn.gg/v1, on recorded Hyperliquid answers (`recorded.mjs` with `verdicts-recorded.mjs`): no
 * route and not in the document while `RXN_VERDICTS` is off — the document then is exactly the one production serves —
 * and on, each route answering by its OpenAPI schema with the very answer of the shared verdict, its parameters the
 * verdict's own schema, failures in words, the answers kept as every route's. No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { VERDICT_NAMES, VERDICTS, verdictInputs } from "../reads/verdicts.ts";
import { verdictsOn, VERDICTS_FLAG } from "../verdicts/flag.ts";
import { memoryCache } from "./cache.ts";
import { sharedReader } from "./fixed.ts";
import { openApiOf, V1_SCHEMAS } from "./openapi.ts";
import { routeOf, routesOf, V1_INPUTS, V1_ROUTES, VERDICT_ROUTES } from "./routes.ts";
import { reserve, serveV1 } from "./serve.ts";
import { VERDICT_SCHEMAS } from "./verdicts-openapi.ts";
import { memoryWindow } from "./window.ts";

import { NOW, recordedHyperliquid } from "./recorded.mjs";
import { verdictVenue, XYZ_TSLA_CAP } from "./verdicts-recorded.mjs";

function rest({ verdicts = true } = {}) {
  const venue = recordedHyperliquid();
  const now = () => NOW;
  const fetch = verdictVenue(venue.fetch, now);
  const base = createHlReader({ network: "mainnet", fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = { on: true, verdicts, reads: { hl, markets: createMarketData(hl, now), now }, window: memoryWindow(), cache: memoryCache(), now, callerOf: (r) => r.headers.get("x-test-caller") ?? "one", origin: "https://rxn.gg" };
  const get = async (path, caller) => {
    const url = new URL(path, "https://rxn.gg");
    const response = await serveV1(new Request(url, { headers: caller ? { "x-test-caller": caller } : {} }), url.pathname.split("/").slice(2).map(decodeURIComponent), deps);
    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: response.status, headers: response.headers, body };
  };
  /* The same recorded Hyperliquid read directly, with no shared questions: what the verdict itself answers. */
  const raw = createHlReader({ network: "mainnet", fetch: verdictVenue(recordedHyperliquid().fetch, now), now, budget: 1e9 });
  return { get, venue, plain: { hl: raw, markets: createMarketData(raw, now), now } };
}

/* The same small JSON Schema check as the REST's own test (`v1.test.mjs`): the parts of 2020-12 the document uses. */
const ROOT = { components: { schemas: { ...V1_SCHEMAS, ...VERDICT_SCHEMAS } } };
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
  if (kind === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) return `${path}.${key}: missing`;
    for (const [key, item] of Object.entries(value)) {
      const sub = schema.properties?.[key];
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
  ["/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7", "cost_to_hold", { coin: "BTC", side: "long", sizeUsd: 10000, days: 7 }],
  ["/v1/markets/xyz:TSLA/cost-to-hold?side=short&coins=10", "cost_to_hold", { coin: "xyz:TSLA", side: "short", coins: 10 }],
  ["/v1/markets/BTC/pretrade?side=long&sizeUsd=5000&leverage=10", "pretrade_check", { coin: "BTC", side: "long", sizeUsd: 5000, leverage: 10 }],
  ["/v1/markets/xyz:TSLA/pretrade?side=long&sizeUsd=2000&leverage=10", "pretrade_check", { coin: "xyz:TSLA", side: "long", sizeUsd: 2000, leverage: 10 }],
  ["/v1/assets/TSLA/best-venue?side=long&sizeUsd=5000", "best_venue", { asset: "TSLA", side: "long", sizeUsd: 5000 }],
  ["/v1/assets/flx:TSLA/best-venue?side=short&coins=4", "best_venue", { asset: "flx:TSLA", side: "short", coins: 4 }],
];

test("off by default: the verdicts are no route, the document and the index are production's as they were", async () => {
  assert.equal(verdictsOn({}), false);
  assert.equal(verdictsOn({ [VERDICTS_FLAG]: "maybe" }), false);
  for (const word of ["1", "on", "TRUE", " yes "]) assert.equal(verdictsOn({ [VERDICTS_FLAG]: word }), true, word);
  const { get, venue } = rest({ verdicts: false });
  for (const [path] of CALLS) assert.equal((await get(path)).status, 404, path);
  assert.equal(venue.asked.length, 0, "nothing read for no route");
  assert.deepEqual(openApiOf("https://rxn.gg", { verdicts: false }), openApiOf("https://rxn.gg"));
  assert.deepEqual(routesOf({}), V1_ROUTES);
  assert.deepEqual(routesOf({ verdicts: false }), V1_ROUTES);
  const index = await get("/v1");
  assert.equal(index.body.routes.length, V1_ROUTES.length);
  const doc = (await get("/v1/openapi.json")).body;
  for (const route of VERDICT_ROUTES) assert.equal(doc.paths[route.path], undefined);
  assert.equal(doc.components.schemas.CostToHold, undefined);
});

test("on: the document describes each verdict's route — its parameters exactly the verdict's arguments, its answer, its failures", async () => {
  const doc = openApiOf("https://rxn.gg", { verdicts: true });
  const inputs = verdictInputs();
  assert.deepEqual(Object.keys(doc.paths).filter((p) => !p.startsWith("/webhooks")).sort(), [...V1_ROUTES, ...VERDICT_ROUTES].map((r) => r.path).concat(["/", "/openapi.json"]).sort());
  assert.ok(doc.tags.some((t) => t.name === "Verdicts"));
  for (const route of VERDICT_ROUTES) {
    const op = doc.paths[route.path].get;
    assert.deepEqual(op.tags, ["Verdicts"]);
    assert.deepEqual(op.parameters.map((p) => p.name).sort(), Object.keys(inputs[route.read].properties).sort(), route.path);
    assert.deepEqual(V1_INPUTS[route.read], inputs[route.read], "the MCP tool's own schema");
    for (const p of op.parameters) assert.equal(p.in, route.path.includes(`{${p.name}}`) ? "path" : "query");
    for (const status of ["200", "400", "404", "429", "502", "503"]) assert.ok(op.responses[status], `${route.path} ${status}`);
    assert.ok(doc.components.schemas[route.answer], route.answer);
  }
  for (const match of JSON.stringify(doc).matchAll(/"#\/components\/schemas\/([A-Za-z]+)"/g)) assert.ok(doc.components.schemas[match[1]], match[1]);
  assert.doesNotMatch(JSON.stringify(doc.paths), /privateKey|"\/exchange|withdraw|apiKey/i);
  for (const route of VERDICT_ROUTES) assert.ok(!doc.paths[route.path].get.parameters.some((p) => p.name === "address"), `${route.path}: no route of the verdicts reads an account`);
  assert.deepEqual(VERDICT_ROUTES.map((r) => r.read).sort(), VERDICT_NAMES.filter((n) => n !== "position_risk").sort(), "an account's risk stays the MCP server's");
  assert.equal(routeOf(["markets", "BTC", "cost-to-hold"]), null);
  assert.equal(routeOf(["markets", "BTC", "cost-to-hold"], { verdicts: true }).route.read, "cost_to_hold");
});

test("on: every route answers by its schema with the very answer of the shared verdict on the same data, asOf and source in it", async () => {
  const { get, plain } = rest();
  for (const [at, [path, name, args]] of CALLS.entries()) {
    const r = await get(path, `caller-${at}`);
    assert.equal(r.status, 200, `${path}: ${JSON.stringify(r.body).slice(0, 300)}`);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    const route = VERDICT_ROUTES.find((x) => x.read === name);
    assert.equal(check({ $ref: `#/components/schemas/${route.answer}` }, r.body), null, path);
    const direct = await VERDICTS[name](plain, args);
    assert.deepEqual(r.body, JSON.parse(JSON.stringify(direct.data)), `${path} = ${name}`);
    assert.ok(Date.parse(r.body.asOf) <= NOW);
    assert.equal(r.body.source.url, "https://api.hyperliquid.xyz/info");
    assert.equal(typeof r.body.verdict, "string");
  }
});

test("on: the answers say what they should — the cheaper venue of Tesla, the cap on its open interest, a cost that pays", async () => {
  const { get } = rest();
  const venue = (await get("/v1/assets/flx:TSLA/best-venue?side=long&sizeUsd=5000")).body;
  assert.equal(venue.comparedFrom, "flx:TSLA");
  assert.equal(venue.best, "xyz:TSLA");
  assert.ok(venue.saving.bps > 0);
  assert.match(venue.verdict, /^Cheaper to enter on XYZ \(xyz:TSLA\) by \d+\.\d bps \(\$\d/);
  assert.deepEqual(venue.ranked, ["xyz:TSLA", "flx:TSLA"]);
  const busiest = (await get("/v1/assets/tesla/best-venue?side=long&sizeUsd=5000")).body;
  assert.equal(busiest.comparedFrom, "xyz:TSLA", "a name is compared from its busiest venue");
  assert.equal(busiest.saving, null);
  assert.equal(busiest.next.coin, "flx:TSLA");
  const check = (await get("/v1/markets/xyz:TSLA/pretrade?side=long&sizeUsd=2000&leverage=10")).body;
  assert.equal(check.ok, true);
  assert.equal(check.market.oiCapUsd, XYZ_TSLA_CAP);
  assert.deepEqual(check.warnings.map((w) => w.code), ["OI_CAP"]);
  assert.equal(check.oracle.setBy, "the dex’s deployer");
  assert.equal(check.market.deployer, "0x8888888888888888888888888888888888888888");
  assert.equal(check.market.growthMode, true);
  assert.equal(check.price.rxnFeeBps, 0.5, "0.5 bps on a HIP-3 market in growth mode");
  const over = (await get("/v1/markets/BTC/pretrade?side=long&sizeUsd=5000&leverage=60")).body;
  assert.equal(over.ok, false);
  assert.deepEqual(over.blocking.map((b) => b.code), ["ABOVE_CEILING"]);
  const short = (await get("/v1/markets/BTC/cost-to-hold?side=short&sizeUsd=10000&days=30")).body;
  assert.ok(short.funding.nowUsd < 0, "a short is paid positive funding");
  assert.ok(short.totalUsd.atNow < 0, "a month of it pays more than the fees");
  assert.match(short.verdict, / pays \$/);
});

test("on: failures in words — two sizes or none, a market or an asset not listed, a leverage past the schema", async () => {
  const { get } = rest();
  const both = await get("/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=100&coins=1");
  assert.equal(both.status, 400);
  assert.match(both.body.error, /exactly one size/);
  assert.equal((await get("/v1/markets/BTC/pretrade?side=long")).status, 400);
  const missing = await get("/v1/markets/NOPE/cost-to-hold?side=long&coins=1");
  assert.equal(missing.status, 404);
  assert.match(missing.body.error, /GET \/v1\/markets lists every name/);
  assert.equal((await get("/v1/assets/NOPE/best-venue?side=long&coins=1")).status, 404);
  assert.equal((await get("/v1/markets/BTC/pretrade?side=long&coins=1&leverage=101")).status, 400);
  assert.equal((await get("/v1/markets/BTC/cost-to-hold?side=long&coins=1&days=91")).status, 400);
  assert.equal((await get("/v1/markets/BTC/pretrade?side=long&coins=1&address=0x0000000000000000000000000000000000000000")).status, 400, "no route takes an address");
});

test("on: kept on the server as every route — the same question within its seconds is read once", async () => {
  const { get, venue } = rest();
  const path = "/v1/markets/BTC/pretrade?side=long&sizeUsd=5000&leverage=5";
  const first = await get(path);
  const reads = venue.asked.length;
  const again = await get(path);
  assert.equal(first.headers.get("x-rxn-cache"), "miss");
  assert.equal(again.headers.get("x-rxn-cache"), "hit");
  assert.equal(venue.asked.length, reads);
  assert.deepEqual(again.body, first.body);
});
