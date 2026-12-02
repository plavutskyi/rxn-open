/**
 * Receipts in the public REST at /v1 and the hosted MCP server, on recorded Hyperliquid answers (`recorded.mjs`,
 * the verdicts' additions): off — or on without a key — the answers byte for byte as they were, `/v1/verify` no route
 * and the document without them; on — every route's answer with its signed receipt, by the document's schema, its digest
 * recounted, its signature holding with the published key alone, a kept answer stamped and signed again with its age,
 * and `POST /v1/verify` checking the signature always, a fixed record against Hyperliquid (same or differs) and a moving
 * figure only shown — within its pace per address, its body's size and the checks' own budget of weight. The hosted MCP
 * server's receipts are short, the whole one behind its link. No network: nothing reaches Hyperliquid or a Redis; every
 * key is made by the test.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { createPublicKey, generateKeyPairSync, verify as edVerify } from "node:crypto";
import { canonicalJson } from "../../engine/canonical-json.ts";
import { digestOf, readsDigestOf, RECEIPT_FORMAT, signedBytesOf } from "../reads/receipt.ts";
import { jwksOf, RECEIPT_KEYS_MAX_AGE_S, receiptsOf } from "../reads/receipt-key.ts";
import { receiptsOn } from "../reads/receipts.ts";
import { MCP_LIMITS } from "../mcp/limits.ts";
import { VERIFY_LIMITS } from "../reads/verify.ts";
import { buildHostedServer } from "../mcp/hosted.ts";
import { createMcpServer, newSession } from "../mcp/protocol.ts";
import { withReceipts } from "../mcp/receipts.ts";
import { memoryCache } from "./cache.ts";
import { sharedReader } from "./fixed.ts";
import { openApiOf } from "./openapi.ts";
import { routesOf, V1_ROUTES, VERDICT_ROUTES, WIRE_ROUTES } from "./routes.ts";
import { reserve, serveV1 } from "./serve.ts";
import { memoryWindow } from "./window.ts";
import { NOW, recordedHyperliquid } from "./recorded.mjs";
import { verdictVenue } from "./verdicts-recorded.mjs";

/** A deployment's environment with its own key, made here: PKCS#8 DER in base64, as `RXN_RECEIPT_KEY` holds it. */
const keyed = (extra = {}) => ({ RXN_RECEIPTS: "1", RXN_RECEIPT_KEY: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"), ...extra });

/** A REST as a deployment runs it, on the recorded venue: receipts as its environment says, the checks' reader apart, asking Hyperliquid now. */
function rest({ receipts = true, verifyBudget = 1e9, env = receipts ? keyed() : {} } = {}) {
  const venue = recordedHyperliquid();
  const clock = { now: NOW };
  const now = () => clock.now;
  const inner = verdictVenue(venue.fetch, now);
  /* Every question that reaches Hyperliquid, whoever answers it in the record. */
  const asked = [];
  const fetch = async (url, init = {}) => {
    if (/\/info$/.test(String(url))) asked.push(JSON.parse(String(init.body)));
    return inner(url, init);
  };
  const base = createHlReader({ network: "mainnet", fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const reads = { hl, markets: createMarketData(hl, now), now };
  const verifyHl = createHlReader({ network: "mainnet", fetch, now, budget: verifyBudget, reserve: 0, keep: false });
  const window = memoryWindow();
  /* The receipts exactly as the server decides them from its environment (`receiptsOf`): the switch and the key, or none. */
  const own = receiptsOf(env);
  const offered = [];
  const deps = { on: true, reads, window, cache: memoryCache(), now, callerOf: (request) => request.headers.get("x-test-caller") ?? "one", origin: "https://rxn.gg", verdicts: true, wire: true, receipts: own ? { verify: { hl: verifyHl, now, keys: own.keys }, signer: own.signer, offer: (r) => offered.push(r) } : null };
  const call = async (path, { method = "GET", body, caller, headers = {} } = {}) => {
    const url = new URL(path, "https://rxn.gg");
    const segments = url.pathname.split("/").slice(2).filter((s) => s !== "").map(decodeURIComponent);
    const init = { method, headers: { ...(caller ? { "x-test-caller": caller } : {}), ...headers } };
    if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
    const response = await serveV1(new Request(url, init), segments, deps);
    const text = await response.text();
    let parsed = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    return { status: response.status, headers: response.headers, body: parsed, text };
  };
  return { call, venue: { asked }, clock, reads, deps, verifyHl, fetch, own, offered };
}

/* A small JSON Schema check — the parts of 2020-12 the document uses. */
function check(schema, value, root, path = "$") {
  if (schema.$ref) return check(root[schema.$ref.split("/").pop()], value, root, path);
  if (schema.oneOf) {
    const fits = schema.oneOf.filter((s) => check(s, value, root, path) === null);
    return fits.length === 1 ? null : `${path}: fits ${fits.length} of oneOf`;
  }
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value;
  const types = schema.type === undefined ? null : [schema.type].flat();
  if (types && !types.some((t) => t === kind || (t === "number" && kind === "integer"))) return `${path}: ${kind} is not ${types.join("|")}`;
  if (schema.enum && !schema.enum.includes(value)) return `${path}: ${JSON.stringify(value)} not in enum`;
  if (schema.const !== undefined && value !== schema.const) return `${path}: not ${schema.const}`;
  if (schema.pattern && typeof value === "string" && !new RegExp(schema.pattern).test(value)) return `${path}: not ${schema.pattern}`;
  if (kind === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) return `${path}.${key}: missing`;
    for (const [key, item] of Object.entries(value)) {
      const sub = schema.properties?.[key] ?? (typeof schema.additionalProperties === "object" ? schema.additionalProperties : undefined);
      if (!sub) {
        if (schema.additionalProperties === false) return `${path}.${key}: not in the schema`;
        continue;
      }
      const problem = check(sub, item, root, `${path}.${key}`);
      if (problem) return problem;
    }
  }
  if (kind === "array" && schema.items) {
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path}: more than ${schema.maxItems}`;
    for (const [i, item] of value.entries()) {
      const problem = check(schema.items, item, root, `${path}[${i}]`);
      if (problem) return problem;
    }
  }
  return null;
}

/** A request to every route the REST serves with the verdicts and the wire on. */
const PATHS = {
  "/markets": "/v1/markets?limit=3",
  "/markets/{coin}": "/v1/markets/BTC",
  "/markets/{coin}/book": "/v1/markets/xyz:TSLA/book?levels=3",
  "/markets/{coin}/candles": "/v1/markets/BTC/candles?interval=1h&count=4",
  "/markets/{coin}/funding": "/v1/markets/BTC/funding?hours=6",
  "/markets/{coin}/size": "/v1/markets/BTC/size?side=long&stop=100000&riskUsd=50",
  "/markets/{coin}/trades": "/v1/markets/ETH/trades?limit=5",
  "/markets/{coin}/basis": "/v1/markets/BTC/basis",
  "/events": "/v1/events?coin=xyz:TSLA",
  "/screener": "/v1/screener?limit=3",
  "/markets/{coin}/cost-to-hold": "/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7",
  "/markets/{coin}/pretrade": "/v1/markets/xyz:TSLA/pretrade?side=short&coins=3&leverage=5",
  "/assets/{asset}/best-venue": "/v1/assets/flx:TSLA/best-venue?side=long&sizeUsd=5000",
  "/markets/{coin}/wire": "/v1/markets/BTC/wire",
};

test("off: answers without a receipt, /v1/verify no route, the document as it was; the switch reads only a plain word", async () => {
  const { call } = rest({ receipts: false });
  const market = await call("/v1/markets/BTC");
  assert.equal(market.status, 200);
  assert.equal(market.body.receipt, undefined);
  assert.equal((await call("/v1/verify", { method: "POST", body: {} })).status, 405, "no route takes a POST");
  assert.equal((await call("/v1/verify")).status, 404);
  const doc = (await call("/v1/openapi.json")).body;
  assert.ok(!("/verify" in doc.paths) && !("Receipt" in doc.components.schemas));
  assert.deepEqual(doc, openApiOf("https://rxn.gg", { verdicts: true, wire: true }));
  for (const word of ["1", "on", "TRUE", " yes "]) assert.equal(receiptsOn({ RXN_RECEIPTS: word }), true, word);
  for (const word of [undefined, "", "0", "off", "no", "enabled"]) assert.equal(receiptsOn({ RXN_RECEIPTS: word }), false, String(word));
});

test("on: every route's answer carries its receipt by the document's schema, and its check agrees on the recorded answers", async () => {
  const { call, venue, clock, deps } = rest();
  const doc = (await call("/v1/openapi.json")).body;
  const schemas = doc.components.schemas;
  assert.ok(doc.paths["/verify"].post && schemas.Receipt && schemas.Verification);
  assert.ok((await call("/v1")).body.routes.includes("/v1/verify"));
  const served = routesOf({ verdicts: true, wire: true }).map((r) => r.path);
  assert.deepEqual(Object.keys(PATHS).sort(), [...served].sort(), "every route the REST serves");
  const kinds = { fixed: [], moving: [] };
  for (const route of [...V1_ROUTES, ...VERDICT_ROUTES, ...WIRE_ROUTES]) {
    /* A minute between routes: the checks' pace frees, as it would. */
    clock.now += 61_000;
    const answer = await call(PATHS[route.path]);
    assert.equal(answer.status, 200, `${route.path}: ${JSON.stringify(answer.body).slice(0, 200)}`);
    assert.equal(check({ $ref: `#/components/schemas/${route.answer}` }, answer.body, schemas), null, route.path);
    const r = answer.body.receipt;
    assert.equal(r.format, RECEIPT_FORMAT);
    assert.equal(r.tool, route.read);
    assert.equal(r.verify, "POST https://rxn.gg/v1/verify");
    assert.equal(r.digest, digestOf(answer.body), `${route.path}: the digest recounted`);
    assert.equal(r.readsDigest, readsDigestOf(r.reads), route.path);
    /* The signature holds with node:crypto and the published key alone. */
    const { signature, reads: _reads, ...signed } = r;
    assert.equal(edVerify(null, Buffer.from(`${r.format}\n${canonicalJson(signed)}`), createPublicKey({ key: deps.receipts.signer.jwk, format: "jwk" }), Buffer.from(signature, "base64url")), true, `${route.path}: signed`);
    assert.equal(Date.parse(r.servedAt), clock.now);
    /* The REST's questions to Hyperliquid are its fixed ones; the receipt names the read's own — the one that answers the same. */
    if (route.read === "get_candles") assert.deepEqual(r.reads.filter((x) => x.request.type === "candleSnapshot").map((x) => x.request.req.endTime - x.request.req.startTime), [4 * 3_600_000], "the read's own window, not the fixed 500");
    const before = venue.asked.length;
    const checked = await call("/v1/verify", { method: "POST", body: { answer: answer.body } });
    assert.equal(checked.status, 200, `${route.path}: ${JSON.stringify(checked.body)}`);
    assert.equal(check({ $ref: "#/components/schemas/Verification" }, checked.body, schemas), null, route.path);
    assert.equal(checked.body.digest.matches, true, route.path);
    assert.deepEqual(checked.body.signature, { valid: true, key: deps.receipts.signer.keyId, known: true, revoked: false }, route.path);
    assert.equal(checked.body.reads.matches, true, route.path);
    assert.equal(checked.body.time.inOrder, true, route.path);
    if (r.check === null) {
      assert.ok(["get_events"].includes(route.read), `${route.path}: a figure to check`);
      assert.equal(checked.body.verdict, "nothing-to-check");
      assert.equal(checked.body.checked, false);
      assert.equal(venue.asked.length, before, "nothing read");
      continue;
    }
    assert.equal(venue.asked.length, before + 1, `${route.path}: one read, asked of Hyperliquid — not the kept answers`);
    assert.deepEqual(venue.asked.at(-1), r.check.request);
    kinds[r.check.kind].push(route.read);
    if (r.check.kind === "fixed") {
      assert.equal(checked.body.verdict, "same", `${route.path}: ${JSON.stringify(checked.body.figure)}`);
      assert.equal(checked.body.same, true);
    } else {
      assert.equal(checked.body.verdict, "moving", route.path);
      assert.equal("same" in checked.body, false, `${route.path}: a moving figure is shown, never judged`);
      assert.match(checked.body.note, /moves by itself/);
    }
  }
  /* Closed candles and funding payments are fixed records; prices, books and positions move. */
  assert.deepEqual(kinds.fixed.sort(), ["cost_to_hold", "get_candles", "get_funding", "get_market_wire", "get_spot_basis"], JSON.stringify(kinds));
});

test("a kept answer: served again stamped with its age and as kept, and signed again — the same digest, never passed off as new", async () => {
  const { call, clock, deps } = rest();
  const first = await call("/v1/markets/BTC/funding?hours=6");
  assert.equal(first.headers.get("x-rxn-cache"), "miss");
  clock.now += 20_000;
  const kept = await call("/v1/markets/BTC/funding?hours=6");
  assert.equal(kept.headers.get("x-rxn-cache"), "hit");
  const [a, b] = [first.body.receipt, kept.body.receipt];
  assert.equal(b.digest, a.digest);
  assert.equal(b.readAt, a.readAt);
  assert.equal(Date.parse(b.servedAt), clock.now);
  assert.equal(b.fresh.cached, true);
  assert.equal(b.fresh.ageSeconds, a.fresh.ageSeconds + 20);
  assert.notEqual(b.signature, a.signature, "signed again");
  assert.equal(deps.receipts.verify.keys.verify(b.key, signedBytesOf(b), b.signature), "valid");
});

test("POST /v1/verify: its methods, its body, its pace per address and the checks' own budget of weight", async () => {
  const { call } = rest();
  const book = (await call("/v1/markets/BTC/book")).body;
  assert.equal((await call("/v1/verify")).status, 405);
  const options = await call("/v1/verify", { method: "OPTIONS" });
  assert.equal(options.status, 204);
  assert.match(options.headers.get("access-control-allow-methods"), /POST/);
  assert.equal((await call("/v1/verify", { method: "POST", body: "not json", caller: "b" })).status, 400);
  assert.match((await call("/v1/verify", { method: "POST", body: { receipt: book.receipt, extra: 1 }, caller: "b" })).body.error, /extra/);
  assert.equal((await call("/v1/verify", { method: "POST", body: "x".repeat(VERIFY_LIMITS.bodyBytes + 1), caller: "c" })).status, 413);
  const wrong = await call("/v1/verify", { method: "POST", body: { receipt: { ...book.receipt, check: { ...book.receipt.check, request: { type: "userRole", user: "0x0000000000000000000000000000000000000001" } } } }, caller: "d" });
  assert.equal(wrong.status, 200);
  assert.deepEqual([wrong.body.verdict, wrong.body.checked, wrong.body.signature.valid], ["bad-signature", false, false], "a changed receipt stops at its signature");
  for (let i = 0; i < VERIFY_LIMITS.perCallerPerMinute; i += 1) assert.equal((await call("/v1/verify", { method: "POST", body: { receipt: book.receipt }, caller: "e" })).status, 200, String(i));
  const over = await call("/v1/verify", { method: "POST", body: { receipt: book.receipt }, caller: "e" });
  assert.equal(over.status, 429);
  assert.ok(Number(over.headers.get("retry-after")) >= 1);
  /* The checks' budget spent: 503 with when to ask again — the reads' own budget untouched. */
  const thin = rest({ verifyBudget: 2 });
  const one = (await thin.call("/v1/markets/BTC")).body;
  assert.equal((await thin.call("/v1/verify", { method: "POST", body: { receipt: one.receipt }, caller: "f" })).status, 200, "a book weighs 2");
  const spent = await thin.call("/v1/verify", { method: "POST", body: { receipt: one.receipt }, caller: "f" });
  assert.equal(spent.status, 503);
  assert.ok(spent.body.retryInSeconds >= 1);
  assert.equal((await thin.call("/v1/markets/ETH")).status, 200, "the reads go on");
});

/** The hosted server with receipts as `mcpDeps` builds it: the key from the environment, a shelf for the whole receipts. */
function hosted(env = keyed()) {
  const { reads, verifyHl, clock } = rest({ env });
  const now = () => clock.now;
  const own = receiptsOf(env);
  const shelf = new Map();
  let paced = 0;
  const receipts = own ? { verify: { hl: verifyHl, now, keys: own.keys }, signer: own.signer, pace: () => (paced++ < 100 ? 0 : 1_000), shelf: { put: async (id, r) => void shelf.set(id, JSON.stringify(r)), url: (id) => `https://rxn.gg/api/receipts/${id}` } } : null;
  const server = buildHostedServer(reads, "https://rxn.gg", receipts);
  const session = newSession("h");
  const raw = async (method, params) => JSON.stringify(await server.handle({ jsonrpc: "2.0", id: 2, method, ...(params ? { params } : {}) }, session, undefined, "caller"));
  const call = async (name, args) => JSON.parse(await raw("tools/call", { name, arguments: args })).result;
  return { server, call, raw, shelf, own, clock };
}

/** Every tool the hosted server answers with, and arguments it answers. */
const HOSTED_CALLS = [
  ["list_markets", { limit: 3 }],
  ["screen_markets", { view: "volume", limit: 3 }],
  ["get_market", { coin: "BTC" }],
  ["get_order_book", { coin: "xyz:TSLA", levels: 3 }],
  ["get_recent_trades", { coin: "ETH", limit: 5 }],
  ["get_candles", { coin: "BTC", interval: "1h", count: 4 }],
  ["get_funding", { coin: "BTC", hours: 6 }],
  ["get_spot_basis", { coin: "BTC" }],
  ["size_for_risk", { coin: "BTC", side: "long", stop: 100_000, riskUsd: 50 }],
  ["quote_order", { coin: "ETH", side: "long", marginUsd: 100, leverage: 5 }],
  ["get_events", { coin: "xyz:TSLA" }],
  ["preview_order", { coin: "BTC", side: "long", marginUsd: 100, leverage: 5 }],
];

test("the hosted MCP server: with receipts, its thirteen tools answer with a short signed one, the whole one behind its link; verify_receipt is the fourteenth", async () => {
  const off = hosted({});
  const on = hosted();
  const names = async (h) => JSON.parse(await h.raw("tools/list")).result.tools.map((t) => t.name);
  assert.equal((await names(off)).length, 13);
  const tools = await names(on);
  assert.deepEqual(tools.slice(0, 13), await names(off));
  assert.equal(tools[13], "verify_receipt");
  for (const [name, args] of HOSTED_CALLS) {
    on.clock.now += 61_000;
    const result = await on.call(name, args);
    assert.notEqual(result.isError, true, `${name}: ${result.content[0].text.slice(0, 200)}`);
    const answer = result.structuredContent;
    const r = answer.receipt;
    assert.equal(r.tool, name);
    assert.equal(r.verify, "verify_receipt");
    assert.equal("reads" in r, false, `${name}: short — the reads stay behind the link`);
    assert.ok(result.content[0].text.length <= MCP_LIMITS.maxResultChars, name);
    assert.ok(JSON.stringify(r).length <= 1_500, `${name}: a short receipt is ${JSON.stringify(r).length} characters`);
    /* The whole one: kept under its id, the same signature over the same bytes, its reads held by the digest the short one signs. */
    const id = r.full.split("/").pop();
    const whole = JSON.parse(on.shelf.get(id));
    assert.equal(whole.signature, r.signature, name);
    assert.equal(signedBytesOf(whole), signedBytesOf(r), name);
    assert.equal(readsDigestOf(whole.reads), r.readsDigest, name);
    assert.ok(JSON.stringify(whole).length > JSON.stringify(r).length, name);
    const checked = (await on.call("verify_receipt", { answer })).structuredContent;
    assert.equal(checked.signature.valid, true, name);
    assert.equal(checked.digest.matches, true, name);
    assert.equal(checked.reads, null, `${name}: a short receipt brings no reads to recount`);
    assert.ok((["get_events", "preview_order"].includes(name) ? ["nothing-to-check"] : ["same", "moving"]).includes(checked.verdict), `${name}: ${checked.verdict}`);
  }
});

test("off, or on without a key: the REST's answers and the hosted server's byte for byte as they were — and on, the answer's own bytes untouched, the receipt only added last", async () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const envs = [{}, { RXN_RECEIPTS: "0" }, { RXN_RECEIPTS: "1" }, { RXN_RECEIPTS: "1", RXN_RECEIPT_KEY: "not a key" }, { ...keyed(), RXN_RECEIPTS: "off" }];
    const paths = ["/v1", "/v1/openapi.json", ...Object.values(PATHS)];
    const answersOf = async (env) => {
      const r = rest({ env });
      const out = [];
      for (const path of paths) {
        const a = await r.call(path);
        out.push([path, a.status, a.text, [...a.headers].filter(([k]) => k !== "date")]);
      }
      out.push(["POST /v1/verify", (await r.call("/v1/verify", { method: "POST", body: {} })).status]);
      return out;
    };
    const base = await answersOf(envs[0]);
    assert.ok(base.every(([, , text]) => typeof text !== "string" || !text.includes('"receipt"')), "no receipt anywhere");
    for (const env of envs.slice(1)) assert.deepEqual(await answersOf(env), base, JSON.stringify(Object.keys(env)));
    const hostedAnswers = async (env) => {
      const h = hosted(env);
      const out = [await h.raw("tools/list")];
      for (const [name, args] of HOSTED_CALLS) out.push(await h.raw("tools/call", { name, arguments: args }));
      return out;
    };
    const hostedBase = await hostedAnswers(envs[0]);
    assert.ok(hostedBase.every((text) => !text.includes('"receipt"') && !text.includes("verify_receipt")));
    for (const env of envs.slice(1)) assert.deepEqual(await hostedAnswers(env), hostedBase, JSON.stringify(Object.keys(env)));
  } finally {
    console.warn = warn;
  }
  /* On: every byte of the answer as off gives it, and the receipt after them. */
  const off = rest({ receipts: false });
  const on = rest();
  for (const path of Object.values(PATHS)) {
    const [a, b] = [await off.call(path), await on.call(path)];
    assert.equal(b.text, `${a.text.slice(0, -1)},"receipt":${JSON.stringify(b.body.receipt)}}`, path);
  }
});

test("a fixed record that Hyperliquid now gives otherwise: «differs» — the server's error; a key the server does not publish, or none: nothing read", async () => {
  const { call, venue, fetch: _f, deps } = rest();
  const candles = (await call("/v1/markets/BTC/candles?interval=1h&count=4")).body;
  assert.equal(candles.receipt.check.kind, "fixed");
  /* The same signed receipt, checked by a server whose venue now answers that candle with another close. */
  const record = candles.receipt.check;
  const lying = rest({ env: {} });
  const checks = { hl: { network: "mainnet", api: "https://api.hyperliquid.xyz", info: async () => [{ t: record.time, T: record.time + 3_599_999, s: "BTC", i: "1h", o: "1", c: String(record.value + 1), h: "1", l: "1", v: "1", n: 1 }] }, now: () => lying.clock.now, keys: deps.receipts.verify.keys };
  const { verifyReceipt } = await import("../reads/verify.ts");
  const differs = (await verifyReceipt(checks, { receipt: candles.receipt })).data;
  assert.deepEqual([differs.verdict, differs.same, differs.figure.difference], ["differs", false, 1]);
  assert.match(differs.note, /server’s error/);
  const gone = (await verifyReceipt({ ...checks, hl: { ...checks.hl, info: async () => [] } }, { receipt: candles.receipt })).data;
  assert.equal(gone.verdict, "gone");
  /* Another server's key, or no signature: the check stops before reading. */
  const before = venue.asked.length;
  const other = rest();
  const foreign = (await other.call("/v1/verify", { method: "POST", body: { receipt: candles.receipt } })).body;
  assert.deepEqual([foreign.verdict, foreign.signature.known, foreign.checked], ["unknown-key", false, false]);
  const { signature: _s, ...unsigned } = candles.receipt;
  assert.equal((await call("/v1/verify", { method: "POST", body: { receipt: unsigned }, caller: "u" })).body.verdict, "unsigned");
  assert.equal(venue.asked.length, before, "nothing read");
});

test("a changed answer or changed reads beside the true receipt: «mismatch» — the verdict itself, not a field beside «same» — and nothing read", async () => {
  const { call, venue } = rest();
  const candles = (await call("/v1/markets/BTC/candles?interval=1h&count=4")).body;
  assert.equal(candles.receipt.check.kind, "fixed");
  /* The answer as it came: the record read again, the same. */
  const honest = (await call("/v1/verify", { method: "POST", body: { answer: candles }, caller: "m1" })).body;
  assert.deepEqual([honest.verdict, honest.digest.matches, honest.reads.matches, honest.time.inOrder], ["same", true, true, true]);
  const before = venue.asked.length;
  /* One close changed, the receipt untouched: its signature holds, the answer is not the one it was signed for. */
  const changed = { ...candles, candles: candles.candles.map((c, i) => (i === 0 ? { ...c, close: c.close + 1 } : c)) };
  const lied = (await call("/v1/verify", { method: "POST", body: { answer: changed }, caller: "m2" })).body;
  assert.deepEqual([lied.verdict, lied.mismatches, lied.checked, lied.signature.valid], ["mismatch", ["digest"], false, true]);
  assert.match(lied.note, /Do not trust this answer/);
  /* Its reads changed — one left out — beside the signed digest of them. */
  const fewer = (await call("/v1/verify", { method: "POST", body: { receipt: { ...candles.receipt, reads: candles.receipt.reads.slice(1) } }, caller: "m3" })).body;
  assert.deepEqual([fewer.verdict, fewer.mismatches], ["mismatch", ["reads"]]);
  /* Both at once: each named. */
  const both = (await call("/v1/verify", { method: "POST", body: { answer: { ...changed, receipt: { ...candles.receipt, reads: [] } } }, caller: "m4" })).body;
  assert.deepEqual([both.verdict, both.mismatches], ["mismatch", ["digest", "reads"]]);
  assert.equal(venue.asked.length, before, "nothing read for a mismatch");
});

test("a revoked key: its receipts named «revoked-key», never accepted, nothing read; retired still accepted; published as revoked, kept a minute", async () => {
  const oldEnv = keyed();
  const old = rest({ env: oldEnv });
  const oldX = receiptsOf(oldEnv).signer.jwk.x;
  const signedBefore = (await old.call("/v1/markets/BTC/candles?interval=1h&count=4")).body;
  const retiring = rest({ env: keyed({ RXN_RECEIPT_RETIRED_KEYS: oldX }) });
  assert.equal((await retiring.call("/v1/verify", { method: "POST", body: { receipt: signedBefore.receipt } })).body.verdict, "same", "a retired key's receipt is still the server's word");
  /* The same key revoked — and listed retired too: revoked wins. */
  const revoking = rest({ env: keyed({ RXN_RECEIPT_RETIRED_KEYS: oldX, RXN_RECEIPT_REVOKED_KEYS: oldX }) });
  const before = revoking.venue.asked.length;
  const out = (await revoking.call("/v1/verify", { method: "POST", body: { receipt: signedBefore.receipt } })).body;
  assert.deepEqual([out.verdict, out.checked, out.signature.valid, out.signature.known, out.signature.revoked], ["revoked-key", false, false, true, true]);
  assert.equal(revoking.venue.asked.length, before, "nothing read");
  /* A forged receipt under the revoked key is still a bad signature, not «revoked». */
  assert.equal((await revoking.call("/v1/verify", { method: "POST", body: { receipt: { ...signedBefore.receipt, digest: "sha256:" + "0".repeat(64) } }, caller: "x" })).body.verdict, "bad-signature");
  assert.deepEqual(jwksOf(revoking.own.keys).keys.map((k) => k.status), ["active", "revoked"]);
  /* The deployment's own key named revoked: no receipts at all — the answers as with the switch off. */
  const selfRevoked = keyed();
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(receiptsOf({ ...selfRevoked, RXN_RECEIPT_REVOKED_KEYS: receiptsOf(selfRevoked).signer.jwk.x }), null);
  } finally {
    console.warn = warn;
  }
  /* The published set is kept a minute, not an hour: a key changed or revoked reaches readers within it. */
  assert.ok(RECEIPT_KEYS_MAX_AGE_S <= 60);
  const route = await import("node:fs").then((fs) => fs.readFileSync(new URL("../../app/.well-known/rxn-receipt-keys.json/route.ts", import.meta.url), "utf8"));
  assert.match(route, /max-age=\$\{RECEIPT_KEYS_MAX_AGE_S\}/);
  assert.doesNotMatch(route, /max-age=3600/);
});

test("the hosted MCP server: a changed answer with its true short receipt — «mismatch», nothing read", async () => {
  const on = hosted();
  const answer = (await on.call("get_candles", { coin: "BTC", interval: "1h", count: 4 })).structuredContent;
  const honest = (await on.call("verify_receipt", { answer })).structuredContent;
  assert.notEqual(honest.verdict, "mismatch");
  const changed = { ...answer, candles: answer.candles.map((c, i) => (i === 0 ? { ...c, close: c.close + 1 } : c)) };
  const out = (await on.call("verify_receipt", { answer: changed })).structuredContent;
  assert.deepEqual([out.verdict, out.mismatches, out.checked, out.signature.valid], ["mismatch", ["digest"], false, true]);
});

test("the receipt counts toward the hosted server's limit before the answer is given: one that fits only without it is refused as too long, its receipt neither kept nor offered", async () => {
  const own = receiptsOf(keyed());
  const max = MCP_LIMITS.maxResultChars;
  /* An answer of exactly `chars` characters of JSON. */
  const sized = (chars) => {
    const shell = JSON.stringify({ coin: "BTC", pad: "" }).length;
    return { coin: "BTC", pad: "x".repeat(chars - shell) };
  };
  const build = (data, receipts) => {
    const shelf = new Map();
    const offered = [];
    const tool = { name: "padded", title: "Padded", description: "A sized answer.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: {}, run: async () => ({ data }) };
    const door = { network: "mainnet", api: "https://api.hyperliquid.xyz", verify: "verify_receipt", signer: own.signer, shelf: { put: async (id, r) => void shelf.set(id, r), url: (id) => `https://rxn.gg/api/receipts/${id}` }, offer: (r) => offered.push(r) };
    const tools = receipts ? withReceipts([tool], door, () => NOW, max) : [tool];
    const server = createMcpServer({ name: "t", title: "T", version: "0", instructions: "" }, tools, { maxResultChars: max });
    const call = async () => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "padded", arguments: {} } }, newSession("s"))).result;
    return { call, shelf, offered };
  };
  /* Just under the limit alone: given without receipts; with them, the receipt would take it past — refused, nothing kept. */
  const near = sized(max - 200);
  assert.notEqual((await build(near, false).call()).isError, true);
  const tight = build(near, true);
  const refused = await tight.call();
  assert.equal(refused.isError, true);
  assert.equal(refused.structuredContent.maxChars, max);
  assert.ok(refused.structuredContent.answerChars > max, "the length counted with the receipt");
  assert.ok(refused.structuredContent.answerChars < max + 2_000);
  assert.deepEqual([tight.shelf.size, tight.offered.length], [0, 0], "no receipt kept or offered for an answer not given");
  /* With room for it: given, receipt and all, never past the limit. */
  const room = build(sized(max - 3_000), true);
  const given = await room.call();
  assert.notEqual(given.isError, true);
  assert.ok(given.content[0].text.length <= max);
  assert.equal(typeof given.structuredContent.receipt.full, "string");
  assert.deepEqual([room.shelf.size, room.offered.length], [1, 1]);
});
