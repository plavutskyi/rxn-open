/**
 * The market wire at rxn.gg/v1, on recorded Hyperliquid answers (`recorded.mjs`): no route and not in the
 * document while `RXN_WIRE` is off — the document then is exactly the one production serves — and on, the route answering
 * by its OpenAPI schema, with the deployment's news among the items and its slow parts in the kept answers. No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { fundingRecordOf, newsItems, WIRE } from "../calendar/wire.ts";
import { fundingRecordOf as webhookRecord, RECORD_HOURS } from "./webhooks/events.ts";
import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { memoryCache } from "./cache.ts";
import { sharedReader } from "./fixed.ts";
import { openApiOf, V1_SCHEMAS } from "./openapi.ts";
import { routeOf, routesOf, V1_INPUTS, WIRE_ROUTES } from "./routes.ts";
import { reserve, serveV1 } from "./serve.ts";
import { WIRE_SCHEMAS } from "./wire-openapi.ts";
import { memoryWindow } from "./window.ts";
import { NOW, recordedHyperliquid } from "./recorded.mjs";

function rest({ wire = true, extras = null } = {}) {
  const venue = recordedHyperliquid();
  const now = () => NOW;
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = { on: true, wire, wireExtras: extras, reads: { hl, markets: createMarketData(hl, now), now }, window: memoryWindow(), cache: memoryCache(), now, callerOf: () => "one", origin: "https://rxn.gg" };
  const get = async (path) => {
    const url = new URL(path, "https://rxn.gg");
    const response = await serveV1(new Request(url), url.pathname.split("/").slice(2).map(decodeURIComponent), deps);
    return { status: response.status, body: JSON.parse(await response.text()) };
  };
  return { get, venue };
}

/* The same small JSON Schema check as the REST's own tests: the parts of 2020-12 the document uses. */
const ROOT = { components: { schemas: { ...V1_SCHEMAS, ...WIRE_SCHEMAS } } };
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

test("off: no route, and the document is exactly production's; on: the route, its parameters the read's own, its answer's schema", () => {
  assert.equal(routeOf(["markets", "BTC", "wire"]), null);
  assert.deepEqual(openApiOf("https://rxn.gg"), openApiOf("https://rxn.gg", { wire: false }));
  assert.ok(!JSON.stringify(openApiOf("https://rxn.gg")).includes("MarketWire"));
  assert.equal(routeOf(["markets", "BTC", "wire"], { wire: true })?.route.read, "get_market_wire");
  assert.deepEqual(routesOf({ wire: true }).slice(-WIRE_ROUTES.length), WIRE_ROUTES);
  const doc = openApiOf("https://rxn.gg", { wire: true });
  assert.ok(doc.paths["/markets/{coin}/wire"], "in the document");
  assert.deepEqual(doc.paths["/markets/{coin}/wire"].get.parameters.map((p) => [p.name, p.in]), [["coin", "path"]]);
  assert.ok(doc.components.schemas.MarketWire && doc.components.schemas.WireItem);
  assert.deepEqual(V1_INPUTS.get_market_wire.required, ["coin"]);
});

test("on: the wire of a stock and of BTC by the schema, the deployment's news among the items, failures in words", async () => {
  const off = rest({ wire: false });
  assert.equal((await off.get("/v1/markets/BTC/wire")).status, 404);
  const extras = { items: async (coin, at) => ({ items: newsItems([{ slug: "tsla-day", title: "Tesla's day", published: new Date(at - 2 * 3_600_000).toISOString(), market: coin, author: "RXN Data Desk" }], coin, at, "https://rxn.gg"), unread: [] }) };
  const { get } = rest({ extras });
  for (const coin of ["xyz:TSLA", "BTC", "btc"]) {
    const { status, body } = await get(`/v1/markets/${coin}/wire`);
    assert.equal(status, 200, coin);
    assert.equal(check({ $ref: "#/components/schemas/MarketWire" }, body), null, coin);
    assert.match(body.read.news, /rxn\.gg\/news articles/);
    const news = body.items.find((i) => i.kind === "news");
    assert.equal(news?.source.url, "https://rxn.gg/news/tsla-day", coin);
  }
  assert.equal((await get("/v1/markets/BTC/wire")).body.coin, "BTC");
  assert.equal((await get("/v1/markets/NOPE/wire")).status, 404);
  assert.equal((await get("/v1/markets/BTC/wire?days=3")).status, 400);
});

test("a funding record is the webhooks' own: the same week, the same direction, the same hours behind it", () => {
  const HOUR = 3_600_000;
  const at = NOW;
  for (const [rate, flat] of [[0.0002, 0.00001], [-0.0002, 0.00001], [0.00001, 0.00001]]) {
    const history = Array.from({ length: 168 }, (_, i) => ({ hour: Math.floor(at / HOUR) * HOUR - (168 - i) * HOUR, rate: flat + (i % 5) * 0.000001 }));
    const max = Math.max(...history.map((h) => h.rate));
    const min = Math.min(...history.map((h) => h.rate));
    const hook = webhookRecord({ coin: "BTC", now: { hourlyPct: rate }, history: { hours: 168, maxHourlyPct: max, minHourlyPct: min } });
    const wire = fundingRecordOf(history, rate, at);
    assert.equal(wire?.direction ?? null, hook?.direction ?? null, String(rate));
  }
  assert.equal(RECORD_HOURS, WIRE.recordHours);
});
