/**
 * The API reference at rxn.gg/docs/api, held to the code it describes. The description is the REST's own
 * OpenAPI document, drawn from its route table; these tests fail when a route and its description part ways — in the
 * handler, in the document or on the page — when a form's example is not a call its route takes, when a language lacks
 * a route's or a parameter's words, and when the page is not registered as a page built once in every language.
 * On recorded Hyperliquid answers (`lib/v1/recorded.mjs`): nothing reaches the network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

import { isLocalizedPath, LIVE_LOCALES, LOCALE_INFO, localePath } from "../../../i18n/config.ts";
import { DICTIONARIES, browserMessages } from "../../../i18n/messages/index.ts";
import { createHlReader } from "../../reads/hl.ts";
import { createMarketData } from "../../reads/market.ts";
import { STATIC_PAGES } from "../../route.ts";
import { searchWidth } from "../../site.ts";
import { memoryCache } from "../../v1/cache.ts";
import { sharedReader } from "../../v1/fixed.ts";
import { openApiOf } from "../../v1/openapi.ts";
import { argsOf, routeOf, routesOf, V1_LIMITS } from "../../v1/routes.ts";
import { reserve, serveV1 } from "../../v1/serve.ts";
import { memoryWindow } from "../../v1/window.ts";
import { NOW, recordedHyperliquid } from "../../v1/recorded.mjs";
import { verdictVenue } from "../../v1/verdicts-recorded.mjs";
import { chapterOf, TRANSLATIONS } from "../content/index.ts";
import { searchDocs } from "../search.ts";
import { chapterWords, linksOf } from "../text.ts";
import { API_DOCS_AFTER, API_DOCS_PATH, API_DOCS_UPDATED, REF_EXAMPLES, REF_GROUPS, REF_ROUTE_IDS, routeOfHash } from "./catalog.ts";
import { prettyJson, tokensOf } from "./highlight.ts";
import { apiDocsEntries, apiDocsMetadata, apiDocsStructuredData, apiSearchEntries } from "./meta.ts";
import { fallbackOf, readOperations, referenceOf, routesIn, shapeOf, wholeDocument } from "./reference.ts";
import { callOf, SAMPLE_LANGS, SAMPLE_NAMES, sampleOf, urlOf } from "./samples.ts";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const sorted = (xs) => [...xs].sort();
const ALL = { api: true, verdicts: true };

/** The REST as a deployment runs it, on the recorded venue, with the verdicts on or off. */
function rest({ verdicts = true, on = true } = {}) {
  const now = () => NOW;
  const base = createHlReader({ network: "mainnet", fetch: verdictVenue(recordedHyperliquid().fetch, now), now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = { on, verdicts, reads: { hl, markets: createMarketData(hl, now), now }, window: memoryWindow(), cache: memoryCache(), now, callerOf: (r) => r.headers.get("x-test-caller") ?? "one", origin: "https://rxn.gg" };
  return async (path, caller) => {
    const url = new URL(path, "https://rxn.gg");
    const segments = url.pathname.split("/").slice(2).filter(Boolean).map(decodeURIComponent);
    const response = await serveV1(new Request(url, { headers: caller ? { "x-test-caller": caller } : {} }), segments, deps);
    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: response.status, headers: response.headers, body };
  };
}

const valuesOf = (route) => Object.fromEntries(route.params.flatMap((p) => (p.example !== undefined ? [[p.name, p.example]] : [])));
/** A documented path with its braces filled by the form's own values. */
const written = (route) => urlOf("/v1", route.path, route.params, valuesOf(route));

// ---------- the description and the code are one ----------

test("a route in the code and not in the description, or the other way, fails: the handler, the table and the document name the same addresses", async () => {
  // Every address under /v1 is one file's — the catch-all — and it hands each to the handler: no route beside it.
  const files = readdirSync(new URL("../../../app/v1/", import.meta.url), { recursive: true }).filter((f) => /\.(?:ts|tsx)$/.test(String(f))).map(String);
  assert.deepEqual(files.map((f) => f.split("\\").join("/")), ["[[...path]]/route.ts"], "a route file beside the catch-all would be a route the document does not describe");
  assert.match(read("app/v1/[[...path]]/route.ts"), /const answer = async \(request: Request, context: Context\) => serveV1\(request, await segmentsOf\(context\), v1Deps\(\)\);/);

  for (const verdicts of [false, true]) {
    const get = rest({ verdicts });
    const doc = openApiOf("https://rxn.gg", { verdicts });
    const described = [...readOperations(doc).values()].map((r) => r.path);
    const table = routesOf({ verdicts }).map((r) => r.path);
    // The document describes the table's routes and the API's own two pages — no more, no less.
    assert.deepEqual(sorted(described), sorted([...table, "/", "/openapi.json"]), `verdicts ${verdicts}: the document's read routes`);
    // The handler's own list of what it serves is the same.
    const index = await get("/v1");
    assert.deepEqual(sorted(index.body.routes), sorted(table.map((p) => `/v1${p}`)), `verdicts ${verdicts}: the index`);
    // What it serves at /v1/openapi.json is that document.
    assert.deepEqual((await get("/v1/openapi.json")).body, JSON.parse(JSON.stringify(doc)));
  }

  // Each described route is one the handler finds — and answers, on the form's own values; an address that is not described is no route.
  const get = rest({ verdicts: true });
  for (const [at, route] of routesIn(referenceOf(ALL)).entries()) {
    const answer = await get(written(route), `caller-${at}`);
    assert.equal(answer.status, 200, `${written(route)}: ${JSON.stringify(answer.body).slice(0, 160)}`);
    if (route.counted) assert.ok(routeOf(route.path.split("/").slice(1), { verdicts: true }), `${route.path}: in the table`);
  }
  for (const stray of ["/v1/nope", "/v1/markets/BTC/nope", "/v1/account/0x0000000000000000000000000000000000000000", "/v1/markets/BTC/book/deep"]) {
    const answer = await get(stray, "stray");
    assert.equal(answer.status, 404, stray);
    assert.match(answer.body.error, /No such route/);
  }
  // A set of routes behind a switch that is off is no route — and the page says «soon», never calls it (below).
  const off = rest({ verdicts: false });
  assert.equal((await off("/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000", "off")).status, 404);
});

test("the description is served at one address, kept by caches, to any site, outside the limit", async () => {
  const get = rest({ verdicts: false });
  const answer = await get("/v1/openapi.json");
  assert.equal(answer.status, 200);
  assert.equal(answer.body.openapi, "3.1.0");
  assert.match(answer.headers.get("content-type"), /^application\/json/);
  assert.equal(answer.headers.get("cache-control"), "public, max-age=300");
  assert.equal(answer.headers.get("access-control-allow-origin"), "*");
  assert.equal(answer.headers.get("ratelimit-limit"), null, "not counted against the caller");
  // Off without the REST's switch, as every address under /v1.
  assert.equal((await rest({ on: false })("/v1/openapi.json")).status, 404);
});

// ---------- the page is a view of the document ----------

test("the page lists every read route of the document, each once, in one group — and nothing the document does not have", () => {
  const doc = wholeDocument();
  assert.deepEqual(sorted(REF_ROUTE_IDS), sorted([...readOperations(doc).keys()]), "a route added to the code needs its group in lib/docs/api/catalog.ts; one removed leaves it");
  assert.equal(new Set(REF_ROUTE_IDS).size, REF_ROUTE_IDS.length, "a route in one group only");
  assert.deepEqual(sorted(Object.keys(REF_EXAMPLES)), sorted(REF_ROUTE_IDS), "a form for each route");
  for (const group of REF_GROUPS) assert.ok(group.routes.length > 0, group.id);
  // The webhooks are not reads: they stay in their chapter, and the page's menu leads there.
  assert.ok(Object.keys(doc.paths).some((p) => p.startsWith("/webhooks")));
  assert.ok(![...readOperations(doc).values()].some((r) => r.path.startsWith("/webhooks")));
});

test("a form says what the document says: each parameter's place, type, values and bounds are the read's own schema", () => {
  const doc = wholeDocument();
  const operations = readOperations(doc);
  const reference = referenceOf(ALL);
  assert.equal(reference.base, "https://rxn.gg/v1");
  assert.equal(reference.version, doc.info.version);
  assert.equal(reference.perMinute, V1_LIMITS.perMinute);
  for (const route of routesIn(reference)) {
    const { path, operation } = operations.get(route.id);
    assert.equal(route.path, path);
    assert.deepEqual(route.params.map((p) => p.name), (operation.parameters ?? []).map((p) => p.name), `${route.id}: the document's parameters, in its order`);
    for (const p of route.params) {
      const raw = operation.parameters.find((x) => x.name === p.name);
      assert.equal(p.in, raw.in, `${route.id} ${p.name}`);
      assert.equal(p.required, raw.required, `${route.id} ${p.name}`);
      assert.equal(p.type, raw.schema.type, `${route.id} ${p.name}`);
      assert.deepEqual(p.values, raw.schema.enum?.map(String), `${route.id} ${p.name}`);
      assert.equal(p.min, raw.schema.minimum);
      assert.equal(p.above, raw.schema.exclusiveMinimum);
      assert.equal(p.max, raw.schema.maximum);
      if (p.in === "path") assert.ok(route.path.includes(`{${p.name}}`));
    }
    assert.ok(route.answer.type, `${route.id}: an answer`);
  }
  // What a read takes when a field is left empty is the document's own word for it.
  assert.equal(fallbackOf("How many to return (default 50, at most 100)."), "50");
  assert.equal(fallbackOf('How to rank (default "volume").'), "volume");
  assert.equal(fallbackOf("Days ahead (default 7)."), "7");
  assert.equal(fallbackOf("The stop-loss price."), undefined);
  const fallbacks = Object.fromEntries(routesIn(reference).flatMap((r) => r.params.filter((p) => p.fallback !== undefined).map((p) => [`${r.id}.${p.name}`, p.fallback])));
  assert.deepEqual(fallbacks, { "listMarkets.limit": "50", "screenMarkets.view": "volume", "screenMarkets.limit": "20", "getOrderBook.levels": "10", "getRecentTrades.limit": "30", "getCandles.count": "100", "getFunding.hours": "24", "sizeForRisk.margin": "isolated", "getEvents.days": "7", "costToHold.days": "7" });
});

test("an answer's fields are its schema's: references followed, «or null» said, the shapes an answer may take kept apart", () => {
  const doc = wholeDocument();
  const list = routesIn(referenceOf(ALL)).find((r) => r.id === "listMarkets").answer;
  assert.equal(list.type, "object");
  assert.deepEqual(list.fields.map((f) => f.name), Object.keys(doc.components.schemas.MarketList.properties));
  const markets = list.fields.find((f) => f.name === "markets");
  assert.equal(markets.type, "object[]");
  assert.deepEqual(markets.fields.map((f) => f.name), Object.keys(doc.components.schemas.MarketSummary.properties));
  assert.equal(markets.fields.find((f) => f.name === "price").type, "number | null");
  assert.deepEqual(markets.fields.find((f) => f.name === "class").values, ["crypto", "stocks", "indices", "preipo", "commodities", "fx", "rates"]);
  assert.equal(list.fields.find((f) => f.name === "unanswered").optional, true);
  assert.equal(list.fields.find((f) => f.name === "asOf").type, "string (date-time)");
  const basis = routesIn(referenceOf(ALL)).find((r) => r.id === "getSpotBasis").answer;
  assert.equal(basis.variants.length, 2, "with a spot pair, and without");
  assert.equal(shapeOf({ oneOf: [{ type: "string", format: "date-time" }, { type: "null" }] }, doc).type, "string (date-time) | null");
  assert.equal(shapeOf({ const: true }, doc).type, "true");
});

test("every form opens on a call its route takes: the example fits the read's schema, and the route answers it", async () => {
  const get = rest({ verdicts: true });
  for (const [at, route] of routesIn(referenceOf(ALL)).entries()) {
    const example = REF_EXAMPLES[route.id];
    for (const name of Object.keys(example)) assert.ok(route.params.some((p) => p.name === name), `${route.id}: ${name} is no parameter of it`);
    for (const p of route.params) {
      if (p.required) assert.ok(example[p.name], `${route.id}: ${p.name} is required`);
      if (p.values && example[p.name] !== undefined) assert.ok(p.values.includes(example[p.name]), `${route.id}: ${p.name}=${example[p.name]}`);
    }
    assert.deepEqual(callOf(route.path, route.params, valuesOf(route)).missing, []);
    if (!route.counted) continue;
    // The REST's own check of a query, on the form's values.
    const found = routeOf(new URL(written(route), "https://rxn.gg").pathname.split("/").slice(2).map(decodeURIComponent), { verdicts: true });
    assert.ok(found, written(route));
    const parsed = argsOf(found.route, found.params, new URL(written(route), "https://rxn.gg").searchParams);
    assert.equal(parsed.problem, undefined, `${written(route)}: ${parsed.problem}`);
    const answer = await get(written(route), `example-${at}`);
    assert.equal(answer.status, 200, written(route));
    // The limit is said on the answer «Run» shows it from.
    assert.equal(answer.headers.get("ratelimit-limit"), String(V1_LIMITS.perMinute));
  }
});

test("a route this deployment does not serve is described and marked «soon» — and the page never calls it", () => {
  const soonIn = (on) => routesIn(referenceOf(on)).filter((r) => r.soon).map((r) => r.id);
  assert.deepEqual(soonIn({ api: true, verdicts: true }), []);
  assert.deepEqual(soonIn({ api: true, verdicts: false }), ["costToHold", "pretradeCheck", "bestVenue"]);
  assert.deepEqual(soonIn({ api: false, verdicts: false }), REF_ROUTE_IDS, "with the REST off, nothing is called");
  assert.deepEqual(soonIn({ api: false, verdicts: true }), REF_ROUTE_IDS);
  // Described all the same: its parameters and its answer are on the page.
  const verdict = routesIn(referenceOf({ api: true, verdicts: false })).find((r) => r.id === "costToHold");
  assert.ok(verdict.params.length > 0 && verdict.answer.fields.length > 0);
  // The switches are the deployment's own (`lib/docs/facts.ts`), and «Run» stands only where the route is served.
  const page = read("components/docs/api/ApiDocs.tsx");
  assert.match(page, /referenceOf\(\{ api: flags\.publicApi, verdicts: flags\.verdicts \}\)/);
  const form = read("components/docs/api/Try.tsx");
  assert.match(form, /if \(!soon\) void send\(\);/, "a «soon» form sends nothing");
  assert.match(form, /\{soon \? \(\s*<p className=\{s\.soonLine\}>\{words\.soonLine\}<\/p>\s*\) : \(\s*<button type="submit" form=\{`\$\{own\}-form`\} className=\{s\.run\}/, "no «Run» on a «soon» route");
  assert.equal(form.match(/type="submit"/g).length, 1, "one «Run»");
  assert.equal(form.match(/\bfetch\(/g).length, 1, "one request: «Run»'s");
});

test("«Run» is the visitor's own call to this site's /v1: no key, no side door past the limit, nothing from another site", () => {
  const form = read("components/docs/api/Try.tsx");
  // The address is the page's own origin's /v1 — the same route, limit and answer as anyone's code gets.
  assert.match(form, /await fetch\(urlOf\('\/v1', path, params, values\), \{ headers: \{ Accept: 'application\/json' \}, cache: 'no-store', signal: control\.signal \}\)/);
  assert.match(form, /response\.headers\.get\('RateLimit-Remaining'\)/, "what is left of the limit is the API's own word");
  assert.match(form, /response\.headers\.get\('Retry-After'\)/, "past the limit the button waits as long as the API says");
  // The browser's half takes data, never the reads: no server code, no router, no script or style from anywhere else.
  for (const file of readdirSync(new URL("../../../components/docs/api/", import.meta.url)).filter((f) => /\.tsx?$/.test(f))) {
    const text = read(`components/docs/api/${file}`);
    assert.doesNotMatch(text, /https?:\/\//, `${file}: no address of another site`);
    assert.doesNotMatch(text, /from ['"]next\//, `${file}: every way between pages is a page load`);
    if (!text.startsWith("'use client'")) continue;
    for (const spec of [...text.matchAll(/from ['"]([^'"]+)['"]/g)].map((m) => m[1])) {
      assert.doesNotMatch(spec, /lib\/(?:v1|reads)\/|docs\/api\/reference|docs\/api\/meta|lib\/docs\/facts/, `${file} → ${spec}: the browser takes plain data`);
    }
  }
  for (const pure of ["catalog", "samples", "highlight"]) assert.doesNotMatch(read(`lib/docs/api/${pure}.ts`), /^import /m, `${pure}.ts rides in the browser: it imports nothing`);
  assert.doesNotMatch(read("components/docs/api/api.module.css"), /url\((?!["']?data:)/, "no file from anywhere in the style");
  // The page's words are the server's: they do not ride in every page of the site.
  for (const locale of LIVE_LOCALES) assert.deepEqual(browserMessages(locale, true).apiDocs, {}, locale);
});

// ---------- the code a person copies ----------

test("the samples are the call the form makes: curl, TypeScript and Python name the same address", () => {
  assert.deepEqual(SAMPLE_LANGS, ["curl", "ts", "py"]);
  assert.deepEqual(SAMPLE_NAMES, { curl: "curl", ts: "TypeScript", py: "Python" });
  const reference = referenceOf(ALL);
  const size = routesIn(reference).find((r) => r.id === "sizeForRisk");
  const values = valuesOf(size);
  const url = "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50";
  assert.equal(urlOf(reference.base, size.path, size.params, values), url);
  assert.equal(urlOf("/v1", size.path, size.params, values), "/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50", "what «Run» asks");
  assert.equal(sampleOf("curl", reference.base, size.path, size.params, values), `curl "${url}"`);
  assert.equal(sampleOf("ts", reference.base, size.path, size.params, values), [`const res = await fetch("${url}");`, "if (!res.ok) throw new Error(`RXN API ${res.status}`);", "const data = await res.json();"].join("\n"));
  assert.equal(
    sampleOf("py", reference.base, size.path, size.params, values),
    ["import requests", "", "res = requests.get(", '    "https://rxn.gg/v1/markets/BTC/size",', '    params={"side": "long", "stop": 95000, "riskUsd": 50},', ")", "res.raise_for_status()", "data = res.json()"].join("\n"),
  );
  // No query: one line. The API's own page: its base, no slash after it.
  const market = routesIn(reference).find((r) => r.id === "getMarket");
  assert.match(sampleOf("py", reference.base, market.path, market.params, { coin: "BTC" }), /^res = requests\.get\("https:\/\/rxn\.gg\/v1\/markets\/BTC"\)$/m);
  const index = routesIn(reference).find((r) => r.id === "getIndex");
  assert.equal(urlOf(reference.base, index.path, index.params, {}), "https://rxn.gg/v1");
  // A HIP-3 market keeps its colon; anything a shell or an address would read is encoded; an empty field is left out.
  assert.equal(urlOf(reference.base, market.path, market.params, { coin: "xyz:TSLA" }), "https://rxn.gg/v1/markets/xyz:TSLA");
  const list = routesIn(reference).find((r) => r.id === "listMarkets");
  assert.equal(urlOf(reference.base, list.path, list.params, { search: 'gold & "oil"!', limit: " ", class: "" }), "https://rxn.gg/v1/markets?search=gold%20%26%20%22oil%22%21");
  assert.equal(urlOf(reference.base, market.path, market.params, { coin: "a/b?c" }), "https://rxn.gg/v1/markets/a%2Fb%3Fc");
  // A required field left empty is asked for before anything is sent.
  assert.deepEqual(callOf(size.path, size.params, { coin: "BTC", side: "long" }).missing, ["stop", "riskUsd"]);
  assert.deepEqual(callOf(market.path, market.params, {}).missing, ["coin"]);
  // A number typed as words stays text in Python, never bare code.
  assert.match(sampleOf("py", reference.base, size.path, size.params, { ...values, stop: "__import__" }), /"stop": "__import__"/);
});

test("the colours are RXN's own code: every piece kept, a field's name told from its value, nothing loaded", () => {
  const reference = referenceOf(ALL);
  for (const route of routesIn(reference)) {
    for (const lang of SAMPLE_LANGS) {
      const code = sampleOf(lang, reference.base, route.path, route.params, valuesOf(route));
      const tokens = tokensOf(code, lang);
      assert.equal(tokens.map((t) => t.text).join(""), code, `${route.id} ${lang}: put together, the code as it was`);
      assert.ok(tokens.some((t) => t.kind === "string" && t.text.includes("https://rxn.gg/v1")), `${route.id} ${lang}: the address is a string`);
    }
  }
  const answer = prettyJson('{"coin":"BTC","price":109251.5,"note":"a \\"quoted\\" word: here","open":true,"spot":null,"levels":[-1,2e-3]}');
  const tokens = tokensOf(answer, "json");
  assert.equal(tokens.map((t) => t.text).join(""), answer);
  assert.deepEqual(tokens.filter((t) => t.kind === "key").map((t) => t.text), ['"coin"', '"price"', '"note"', '"open"', '"spot"', '"levels"']);
  assert.deepEqual(tokens.filter((t) => t.kind === "string").map((t) => t.text), ['"BTC"', '"a \\"quoted\\" word: here"']);
  assert.deepEqual(tokens.filter((t) => t.kind === "number").map((t) => t.text), ["109251.5", "-1", "0.002"]);
  assert.deepEqual(tokensOf("[2e-3, -1.5E+4]", "json").filter((t) => t.kind === "number").map((t) => t.text), ["2e-3", "-1.5E+4"]);
  assert.deepEqual(tokens.filter((t) => t.kind === "keyword").map((t) => t.text), ["true", "null"]);
  assert.deepEqual(tokensOf("const a = await f(1); // why", "ts").filter((t) => t.kind !== "text" && t.kind !== "mark"), [{ kind: "keyword", text: "const" }, { kind: "keyword", text: "await" }, { kind: "number", text: "1" }, { kind: "comment", text: "// why" }]);
  assert.equal(prettyJson("not json"), "not json", "an answer that is not JSON is shown as it came");
  // No library: the page's policy lets in no script but the site's own.
  const deps = JSON.parse(read("package.json")).dependencies;
  for (const name of Object.keys(deps)) assert.doesNotMatch(name, /prism|highlight|shiki|swagger|redoc|scalar|stoplight/i, name);
});

// ---------- the words ----------

test("every route, parameter and group has its words in all 12 languages; English names a route as its document does", () => {
  const doc = wholeDocument();
  const operations = readOperations(doc);
  const params = sorted(new Set([...operations.values()].flatMap((r) => (r.operation.parameters ?? []).map((p) => p.name))));
  assert.equal(LIVE_LOCALES.length, 12);
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].apiDocs;
    assert.deepEqual(sorted(Object.keys(words.routes)), sorted(REF_ROUTE_IDS), `${locale}: a name and a line for each route, none for a route that is gone`);
    assert.deepEqual(Object.keys(words.params), params, `${locale}: a line for each parameter of the document, by its name, in the alphabet's order`);
    assert.deepEqual(Object.keys(words.groups), REF_GROUPS.map((g) => g.id), `${locale}: the menu's groups`);
    for (const id of REF_ROUTE_IDS) {
      const { title, line } = words.routes[id];
      assert.ok(searchWidth(title) <= 44, `${locale} ${id}: a title of ${searchWidth(title)}`);
      // One sentence: what the route gives. About two lines on a wide screen, three on a phone.
      assert.ok(searchWidth(line) >= 20 && searchWidth(line) <= 150, `${locale} ${id}: a line of ${searchWidth(line)}`);
      assert.ok(!/[.!?。]\s+\p{Lu}/u.test(line), `${locale} ${id}: one sentence — «${line}»`);
    }
    for (const name of params) assert.ok(searchWidth(words.params[name]) <= 110, `${locale} ${name}: a short line, ${searchWidth(words.params[name])}`);
    assert.ok(searchWidth(words.title) <= 40, `${locale}: title`);
    assert.ok(searchWidth(words.description) >= 70 && searchWidth(words.description) <= 160, `${locale}: description ${searchWidth(words.description)}`);
    assert.ok(searchWidth(words.lead) <= 170, `${locale}: lead ${searchWidth(words.lead)}`);
    // The one line of limits: the limit's number is the code's, never typed into a sentence.
    assert.match(words.facts.limit, /\{n\}/, locale);
    assert.doesNotMatch(Object.values(words.facts).join(" "), /\d/, `${locale}: no figure by hand in the facts`);
  }
  // English is the document's own name for a route: one name in the reference, the document and the SDK.
  for (const id of REF_ROUTE_IDS) assert.equal(DICTIONARIES.en.apiDocs.routes[id].title, operations.get(id).operation.summary, id);
  // The page's own places for its words: its own section, written into every language's list in the alphabet's order.
  for (const locale of LIVE_LOCALES) {
    const index = read(`i18n/messages/${locale}/index.ts`);
    const at = (name) => index.indexOf(`./${name}.ts'`);
    assert.ok(at("algos") > 0 && at("algos") < at("apiDocs") && at("apiDocs") < at("apps"), `${locale}: between algos and apps`);
    assert.match(index, /\n {2}algos,\n {2}apiDocs,\n/, `${locale}: in the dictionary too, after algos`);
  }
});

// ---------- a page of the docs ----------

test("the page is built once in every language, named in the middleware's matcher, the sitemap and the docs' menu", () => {
  assert.equal(API_DOCS_PATH, "/docs/api");
  for (const locale of LIVE_LOCALES) assert.ok(STATIC_PAGES.includes(localePath(locale, API_DOCS_PATH)), `${locale}: built once`);
  assert.ok(isLocalizedPath(API_DOCS_PATH) && !isLocalizedPath(`${API_DOCS_PATH}/x`));
  const page = read("app/(site)/docs/api/page.tsx");
  assert.match(page, /apiDocsMetadata\('en'\)/);
  assert.match(page, /<ApiDocs locale="en" \/>/);
  assert.match(page, /export const dynamic = 'error';/);
  for (const locale of LIVE_LOCALES.filter((l) => l !== "en")) assert.ok(existsSync(new URL(`../../../app/${locale}/docs/api/page.tsx`, import.meta.url)), `${locale}: run node scripts/locales.mjs`);
  // The matcher is a literal Next reads at build: it names the page for English and under every language's prefix.
  const matcher = new RegExp(`^${read("middleware.ts").match(/source: '([^']+)'/)[1]}$`);
  for (const locale of LIVE_LOCALES) assert.equal(matcher.test(localePath(locale, API_DOCS_PATH)), false, `${locale}: passes the middleware by, with the policy of its build`);
  assert.equal(matcher.test("/docs/api/x"), true);
  assert.equal(matcher.test("/docs/apis"), true);

  // To a search: its own title and description, its address in every language, the day its words changed.
  const sitemap = apiDocsEntries();
  assert.deepEqual(sitemap.map((e) => e.url), LIVE_LOCALES.map((l) => `https://rxn.gg${localePath(l, API_DOCS_PATH)}`));
  for (const entry of sitemap) {
    assert.equal(entry.lastModified, API_DOCS_UPDATED);
    assert.equal(Object.keys(entry.alternates.languages).length, LIVE_LOCALES.length + 1);
  }
  assert.match(API_DOCS_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(read("app/sitemap.ts"), /\.\.\.docEntries\(\), \.\.\.apiDocsEntries\(\),/);
  const titles = new Set();
  for (const locale of LIVE_LOCALES) {
    const meta = apiDocsMetadata(locale);
    assert.equal(meta.alternates.canonical, localePath(locale, API_DOCS_PATH));
    assert.equal(meta.alternates.languages["x-default"], API_DOCS_PATH);
    assert.equal(meta.alternates.languages[LOCALE_INFO[locale].tag], localePath(locale, API_DOCS_PATH));
    assert.match(String(meta.title), /RXN/);
    assert.ok(searchWidth(String(meta.title)) <= 60, `${locale}: title ${searchWidth(String(meta.title))} wide`);
    titles.add(meta.title);
    const data = apiDocsStructuredData(locale);
    assert.equal(data["@graph"][0].url, `https://rxn.gg${localePath(locale, API_DOCS_PATH)}`);
    assert.equal(data["@graph"][1].itemListElement.length, 2);
  }
  assert.equal(titles.size, LIVE_LOCALES.length, "its own title in each language");

  // From the docs: the menu on every chapter lists it under the chapter that describes the API, the search finds its
  // routes, and that chapter's REST part links to it — in every language.
  assert.equal(API_DOCS_AFTER, "developers");
  const docs = read("components/docs/Docs.tsx");
  assert.match(docs, /const menuExtra = \{ after: API_DOCS_AFTER, href: to\(API_DOCS_PATH\), title: getT\(locale, 'apiDocs'\)\('title'\) \};/);
  assert.match(docs, /\[\.\.\.docsIndexOf\(locale, values, flags\), \.\.\.apiSearchEntries\(locale\)\]/);
  for (const locale of LIVE_LOCALES) {
    const { chapter, lang } = chapterOf(locale, "developers");
    assert.equal(lang, locale, `${locale}: the chapter in its own words`);
    const at = chapter.blocks.findIndex((b) => "h2" in b && b.id === "rest");
    const line = chapter.blocks[at + 1];
    assert.ok("p" in line && linksOf(line.p).includes(API_DOCS_PATH), `${locale}: the REST part's line leads to the reference`);
    assert.ok(chapterWords(chapter).flatMap(linksOf).includes(API_DOCS_PATH));
    const entries = apiSearchEntries(locale);
    assert.equal(entries.length, REF_ROUTE_IDS.length + 1);
    assert.equal(entries[0].href, localePath(locale, API_DOCS_PATH));
    for (const entry of entries.slice(1)) assert.match(entry.href, new RegExp(`^${localePath(locale, API_DOCS_PATH)}#[A-Za-z]+$`));
  }
  assert.equal(searchDocs(apiSearchEntries("en"), "funding")[0].href, "/docs/api#getFunding");
  assert.ok(Object.keys(TRANSLATIONS).length === LIVE_LOCALES.length - 1);
});

test("one line of limits and honesty, one main action, a finger's 44 px: the page's own rules, held in its code", () => {
  const page = read("components/docs/api/ApiDocs.tsx");
  // The line: no key, the limit — its number the code's — and whose data it is.
  assert.match(page, /<li>\{t\('facts\.key'\)\}<\/li>\s*<li>\{t\('facts\.limit', \{ n: reference\.perMinute \}\)\}<\/li>\s*<li>\{t\('facts\.source'\)\}<\/li>/);
  assert.equal(page.match(/<h1\b/g).length, 1, "one H1");
  // An answer's fields wait behind a disclosure, closed; so do the parameters a call rarely needs.
  assert.match(page, /<details className=\{`\$\{d\.details\} \$\{s\.fields\}`\}>/);
  assert.doesNotMatch(page, /<details[^>]*\bopen\b/);
  const form = read("components/docs/api/Try.tsx");
  assert.match(form, /<details className=\{s\.more\}>/);
  assert.doesNotMatch(form, /<details[^>]*\bopen\b/);
  // One main action: «Run» is the only button drawn in the action's colour.
  const css = read("components/docs/api/api.module.css");
  const filled = [...css.matchAll(/^(\.[\w-]+)[^{}]*\{[^}]*background: linear-gradient\(180deg, var\(--action-top\), var\(--action\)\)/gm)].map((m) => m[1]);
  assert.deepEqual(filled, [".run"]);
  // A finger's targets: the fields, «Run», the tabs, the copy, «show all», the fold and its links — 44 px or more.
  // Every rule a selector stands in — alone or in a list — read together.
  const rule = (selector) => [...css.matchAll(new RegExp(`(?:^|\\n)(?:[^{}\\n]*,\\s*)?${selector.replace(/[.[\]='>*+ ]/g, "\\$&")}(?:,[^{]*)? \\{([^}]*)\\}`, "g"))].map((m) => m[1]).join("\n");
  const px = (selector, property) => Number(rule(selector).match(new RegExp(`(?:^|\\s)${property}: (\\d+)px`))?.[1] ?? 0);
  assert.ok(px(".param input", "height") >= 44, "a field");
  assert.ok(px(".run", "height") >= 44, "Run");
  assert.ok(px(".tabs button", "height") >= 44, "a tab");
  assert.ok(px(".copy", "height") >= 44 && px(".copy", "min-width") >= 44, "Copy");
  assert.ok(px(".all", "min-height") >= 44, "Show all");
  assert.ok(px(".fold > summary", "min-height") >= 44, "the menu's bar");
  assert.ok(px(".fold .group a", "min-height") >= 44, "a route in the menu on a phone");
  assert.ok(px(".more > summary", "min-height") >= 44, "more parameters");
  // The fields' text is 16 px: a phone never zooms the page into one.
  assert.ok(px(".param input", "font-size") >= 16);
});

test("the menu reads the route from the address's hash — a hash that is not valid percent-encoding names none and throws nothing", () => {
  assert.equal(routeOfHash("#v1-markets"), "v1-markets");
  assert.equal(routeOfHash("#v1%2Dmarkets"), "v1-markets");
  assert.equal(routeOfHash(""), "");
  assert.doesNotThrow(() => routeOfHash("#%E0%A4%A"));
  assert.equal(routeOfHash("#%E0%A4%A"), "%E0%A4%A");
  assert.equal(REF_ROUTE_IDS.includes(routeOfHash("#%E0%A4%A")), false, "no route: the menu lights the first");
  const nav = readFileSync(new URL("../../../components/docs/api/RouteNav.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(nav, /decodeURIComponent/, "the menu decodes only through routeOfHash");
});
