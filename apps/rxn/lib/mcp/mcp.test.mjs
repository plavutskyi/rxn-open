/**
 * RXN's hosted MCP server at rxn.gg/mcp on recorded Hyperliquid answers (`lib/v1/recorded.mjs`, the engine's
 * fixtures): a 404 without its switch; with it, the handshake and the tool list over Streamable HTTP with no session, a
 * read, a preview with its full price and the ticket's link — which fills the ticket with the same order, priced again
 * on fresh data — the limits per address in a minute and an hour, Hyperliquid's weight shared with the public REST, and
 * nothing ever sent but reads. No network: nothing reaches Hyperliquid or a Redis.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { orderRequestOf, quoteView } from "../reads/read.ts";
import * as weights from "../v1/budget.ts";
import { memoryCache } from "../v1/cache.ts";
import { sharedReader } from "../v1/fixed.ts";
import { V1_LIMITS } from "../v1/limits.ts";
import { reserve, serveV1 } from "../v1/serve.ts";
import { memoryWindow } from "../v1/window.ts";
import { NOW, infoOf } from "../v1/recorded.mjs";
import { FORM_DEFAULT, leverageOf, requestOf } from "../trading/form.ts";
import { linkStep, tradeFromLink } from "../trading/link.ts";
import { LINK_PARAMS } from "../trading/ticket-link.ts";
import { quoteOrder } from "../trading/tools/quote.ts";
import { buildHostedServer, HOSTED_INSTRUCTIONS } from "./hosted.ts";
import { MCP_LIMITS } from "./limits.ts";
import * as serve from "./serve.ts";
import { chargedReader, MAX_BATCH, serveMcp } from "./serve.ts";

const ADDRESS = "0x1111111111111111111111111111111111111111";

/** Hyperliquid on the record, every price moved by `factor`, and an account by its address; every request written down. */
function venue(factor = 1) {
  const asked = [];
  const move = (px) => (px === null || px === undefined ? px : String(Number((Number(px) * factor).toPrecision(8))));
  const fetch = async (url, init = {}) => {
    asked.push(String(url));
    if (!/\/info$/.test(String(url))) return new Response("not a read", { status: 599 });
    const body = JSON.parse(String(init.body));
    let answer;
    switch (body.type) {
      case "userAbstraction":
        answer = "default";
        break;
      case "clearinghouseState": {
        /* Money on Hyperliquid's own dex only: an account on every HIP-3 dex is the heavy one a read is refused for. */
        const v = body.dex ? "0" : "1000";
        answer = { marginSummary: { accountValue: v }, crossMarginSummary: { accountValue: v }, crossMaintenanceMarginUsed: "0.0", withdrawable: v, assetPositions: [], time: NOW };
        break;
      }
      case "frontendOpenOrders":
        answer = [];
        break;
      default:
        answer = structuredClone(infoOf(body));
    }
    if (factor !== 1 && body.type === "metaAndAssetCtxs" && answer) for (const ctx of answer[1]) for (const key of ["markPx", "midPx", "oraclePx", "prevDayPx"]) ctx[key] = move(ctx[key]);
    if (factor !== 1 && body.type === "metaAndAssetCtxs" && answer) for (const ctx of answer[1]) if (Array.isArray(ctx.impactPxs)) ctx.impactPxs = ctx.impactPxs.map(move);
    if (factor !== 1 && body.type === "l2Book" && answer) for (const side of answer.levels) for (const level of side) level.px = move(level.px);
    return new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { fetch, asked };
}

/** The hosted server as a deployment runs it (`server.ts`): the REST's reader, window and caller keys, the clock in the test's hand. */
function hosted({ on = true, factor = 1, limits, budget = 1e9, shared = null, window = memoryWindow(), clock = { now: NOW } } = {}) {
  const v = venue(factor);
  const now = () => clock.now;
  /* The budget everyone shares, with the hosted server's own part of it inside (`lib/v1/server.ts`). */
  const parted = weights.partedWeight ?? ((inner) => inner);
  const base = createHlReader({ network: "mainnet", fetch: v.fetch, now, budget, reserve: 0, shared: parted(shared ? weights.sharedWeight(window, now, shared) : null) });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const shared_ = { hl, markets: createMarketData(hl, now), now };
  const reads = { ...shared_, hl: chargedReader(hl, () => shared_.markets.known()?.dexes.length ?? 12) };
  const callerOf = (request) => request.headers.get("x-test-caller") ?? "one";
  const deps = { on, server: buildHostedServer(reads, "https://rxn.gg"), window, now, callerOf, ...(limits ? { limits } : {}) };
  let id = 0;
  const post = async (message, { caller, headers = {} } = {}) => {
    const response = await serveMcp(new Request("https://rxn.gg/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(caller ? { "x-test-caller": caller } : {}), ...headers }, body: typeof message === "string" ? message : JSON.stringify(message) }), deps);
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
  const call = async (name, args = {}, options) => {
    const { status, body } = await post({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } }, options);
    assert.equal(status, 200);
    return { error: body.result?.isError === true, data: body.result?.structuredContent ?? body.result?.content?.[0]?.text ?? body.error };
  };
  /* The public REST on the same reader and window, as rxn.gg runs both. */
  const rest = { on: true, reads: shared_, window, cache: memoryCache(), now, callerOf, origin: "https://rxn.gg" };
  return { deps, post, call, venue: v, clock, reads, rest, base };
}

const initialize = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } };

test("without its switch rxn.gg/mcp is a 404, whatever is asked", async () => {
  const { deps } = hosted({ on: false });
  for (const method of ["GET", "POST", "DELETE", "OPTIONS"]) {
    const response = await serveMcp(new Request("https://rxn.gg/mcp", { method, ...(method === "POST" ? { body: JSON.stringify(initialize), headers: { "content-type": "application/json" } } : {}) }), deps);
    assert.equal(response.status, 404, method);
    assert.equal(await response.text(), "Not Found");
  }
});

test("the handshake and the tool list over Streamable HTTP — no session, nothing kept, any origin, the protocol's refusals in words", async () => {
  const { post } = hosted();
  const hello = await post(initialize);
  assert.equal(hello.status, 200);
  assert.equal(hello.headers.get("mcp-session-id"), null, "no session is issued: every request stands alone");
  assert.equal(hello.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual([hello.body.result.protocolVersion, hello.body.result.serverInfo.name, hello.body.result.capabilities.tools.listChanged], ["2025-06-18", "rxn", false]);
  assert.equal(hello.body.result.instructions, HOSTED_INSTRUCTIONS);
  assert.match(HOSTED_INSTRUCTIONS, new RegExp(`${MCP_LIMITS.callsPerMinute} a minute and ${MCP_LIMITS.callsPerHour} an hour`));
  assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);

  const listed = await post({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { headers: { "mcp-protocol-version": "2025-06-18" } });
  const names = listed.body.result.tools.map((t) => t.name);
  assert.deepEqual(names, ["list_markets", "screen_markets", "get_market", "get_order_book", "get_recent_trades", "get_candles", "get_funding", "get_spot_basis", "get_account", "size_for_risk", "quote_order", "get_events", "preview_order"]);
  assert.ok(listed.body.result.tools.every((t) => t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false), "every tool only reads");
  assert.ok(!names.some((n) => /execute|mandate|close|cancel|protection|withdraw|transfer|paper/.test(n)), "nothing that acts, nothing kept to act on later");
  assert.ok(!JSON.stringify(listed.body).includes("x402"), "no paid call on the hosted server");

  /* The transport's refusals: each in JSON-RPC with words. */
  const get = await serveMcp(new Request("https://rxn.gg/mcp"), hosted().deps);
  assert.equal(get.status, 405);
  assert.match((await get.json()).error.message, /opens no stream/);
  const del = await serveMcp(new Request("https://rxn.gg/mcp", { method: "DELETE" }), hosted().deps);
  assert.equal(del.status, 405);
  const pre = await serveMcp(new Request("https://rxn.gg/mcp", { method: "OPTIONS", headers: { origin: "https://example.com", "access-control-request-method": "POST" } }), hosted().deps);
  assert.deepEqual([pre.status, pre.headers.get("access-control-allow-origin"), pre.headers.get("access-control-allow-methods")], [204, "*", "POST, OPTIONS"]);
  assert.ok(!/authorization/i.test(pre.headers.get("access-control-allow-headers")), "no header that carries a key");
  assert.equal((await post(initialize, { headers: { "content-type": "text/plain" } })).status, 415);
  assert.equal((await post(initialize, { headers: { accept: "text/html" } })).status, 406);
  assert.equal((await post(initialize, { headers: { "mcp-protocol-version": "1999-01-01" } })).status, 400);
  const notJson = await post("{nope");
  assert.deepEqual([notJson.status, notJson.body.error.code], [400, -32700]);
  const big = await post({ jsonrpc: "2.0", id: 9, method: "ping", params: { pad: "x".repeat(MCP_LIMITS.maxBodyBytes) } });
  assert.equal(big.status, 413);
  /* A batch carries at most MAX_BATCH messages: never a thousand reads or a 20 MB answer from one request. */
  const many = await post(Array.from({ length: MAX_BATCH + 1 }, (_, i) => ({ jsonrpc: "2.0", id: 100 + i, method: "tools/list" })), { headers: { "mcp-protocol-version": "2025-03-26" } });
  assert.deepEqual([many.status, many.body.error.code], [400, -32600]);
  const few = await post(Array.from({ length: MAX_BATCH }, (_, i) => ({ jsonrpc: "2.0", id: 200 + i, method: "ping" })), { headers: { "mcp-protocol-version": "2025-03-26" } });
  assert.equal(few.status, 200);
  const unknown = await post({ jsonrpc: "2.0", id: 3, method: "resources/list" });
  assert.equal(unknown.body.error.code, -32601);
  /* Batches only before 2025-06-18, as the protocol says. */
  const batch = await post([{ jsonrpc: "2.0", id: 4, method: "ping" }, { jsonrpc: "2.0", id: 5, method: "tools/list" }], { headers: { "mcp-protocol-version": "2025-03-26" } });
  assert.deepEqual(batch.body.map((a) => a.id), [4, 5]);
  const refused = await post([{ jsonrpc: "2.0", id: 6, method: "ping" }], { headers: { "mcp-protocol-version": "2025-06-18" } });
  assert.equal(refused.body.error.code, -32600);
});

test("a read answers as the MCP package's tool does — the same shared read, the same words", async () => {
  const { call } = hosted();
  const market = await call("get_market", { coin: "btc" });
  assert.equal(market.error, false, JSON.stringify(market.data));
  assert.equal(market.data.coin, "BTC");
  const book = await call("get_order_book", { coin: "BTC", levels: 5 });
  assert.equal(book.data.bids.length, 5);
  const candles = await call("get_candles", { coin: "BTC", interval: "1h", count: 24 });
  assert.equal(candles.data.candles.length, 24);
  const funding = await call("get_funding", { coin: "BTC", hours: 24 });
  assert.equal(funding.error, false);
  /* An address's share is the REST's (`MCP_LIMITS.callerWeightPerMinute`): a market and an account fit a minute, a market's every view and an account do not. */
  const account = await call("get_account", { address: ADDRESS }, { caller: "account" });
  assert.equal(account.error, false, JSON.stringify(account.data));
  const missing = await call("get_market", { coin: "NOPE" });
  assert.equal(missing.error, true);
  assert.match(String(missing.data), /Use list_markets to find its name/);
  /* Past the free window there is nothing to pay with here: history is refused with its limit said. */
  const long = await call("get_candles", { coin: "BTC", interval: "1h", count: 600 });
  assert.equal(long.error, true);
});

test("preview_order — the quote, the full price on the live book, the Guard, and a link that carries the order's own fields and nothing worked out", async () => {
  const { call, deps } = hosted();
  const args = { coin: "BTC", side: "long", type: "limit", price: 108_000, coins: 0.01, sl: 105_000, tp: 115_000, leverage: 5 };
  const p = await call("preview_order", args);
  assert.equal(p.error, false, JSON.stringify(p.data));
  assert.deepEqual([p.data.ok, p.data.previewId, p.data.expiresAt], [true, undefined, undefined], "nothing kept: no id, nothing to execute");
  assert.equal(p.data.fullPrice.ok, true);
  assert.ok(p.data.fullPrice.allIn.bps >= p.data.fullPrice.hyperliquidFee.bps + p.data.fullPrice.rxnFee.bps - 0.02, "all in: the fees and the slippage");
  assert.equal(p.data.guard.willPlace, true);
  assert.equal(p.data.sign.mode, "link");
  const url = new URL(p.data.sign.url);
  assert.equal(url.origin + url.pathname, "https://rxn.gg/trade");
  assert.deepEqual(Object.fromEntries(url.searchParams), { market: "BTC", side: "long", type: "limit", coins: "0.01", price: "108000", tp: "115000", sl: "105000", lev: "5", mode: "isolated" });
  for (const name of url.searchParams.keys()) assert.ok(Object.values(LINK_PARAMS).includes(name), name);
  for (const figure of [p.data.quote.liquidation, p.data.quote.marginUsd, p.data.quote.valueUsd, p.data.fullPrice.allIn.usd]) assert.ok(![...url.searchParams.values()].includes(String(figure)), `no figure of the quote rides on the link: ${figure}`);

  /* A market order sized by its margin; a stop; post-only; a HIP-3 market keeps its dex. */
  const market = await call("preview_order", { coin: "ETH", side: "short", marginUsd: 40 });
  assert.deepEqual(Object.fromEntries(new URL(market.data.sign.url).searchParams), { market: "ETH", side: "short", type: "market", margin: "40", lev: String(market.data.quote.leverage), mode: "isolated" });
  const stop = await call("preview_order", { coin: "BTC", side: "short", type: "stop", trigger: 107_000, riskUsd: 20, sl: 110_000, margin: "cross", leverage: 3 });
  assert.equal(stop.error, false, JSON.stringify(stop.data));
  assert.deepEqual(Object.fromEntries(new URL(stop.data.sign.url).searchParams), { market: "BTC", side: "short", type: "stop", risk: "20", trigger: "107000", sl: "110000", lev: "3", mode: "cross" });
  const post = await call("preview_order", { coin: "BTC", side: "long", type: "limit", price: 100_000, coins: 0.001, postOnly: true });
  assert.equal(new URL(post.data.sign.url).searchParams.get("post"), "1");
  const hip3 = await call("preview_order", { coin: "xyz:TSLA", side: "long", marginUsd: 25, leverage: 2 });
  assert.equal(hip3.error, false, JSON.stringify(hip3.data));
  assert.equal(new URL(hip3.data.sign.url).searchParams.get("market"), "xyz:TSLA");

  /* What the ticket would refuse is refused here, in its words, with no link. */
  const wrong = await call("preview_order", { coin: "BTC", side: "long", marginUsd: 50, sl: 120_000 });
  assert.equal(wrong.error, true);
  assert.match(wrong.data.refused, /stop-loss is on the wrong side/);
  assert.equal(wrong.data.sign, undefined);
  const two = await call("preview_order", { coin: "BTC", side: "long", marginUsd: 50, coins: 1 });
  assert.equal(two.error, true);
  assert.equal(deps.server.tools.some((t) => t.name === "execute_preview"), false);
});

test("the link fills the ticket with the agent's very order, and the ticket prices it again on fresh data — never the link's numbers", async () => {
  const before = hosted();
  const args = { coin: "BTC", side: "long", type: "limit", price: 108_000, coins: 0.01, sl: 105_000, tp: 115_000, leverage: 5, margin: "cross" };
  const preview = await before.call("preview_order", args);
  const url = new URL(preview.data.sign.url);

  /* The page reads the link: the ticket's fields, on the link's market. */
  const trade = tradeFromLink(url.search, true);
  const asset = { coin: "BTC", szDecimals: 5, maxLeverage: 40, onlyIsolated: false };
  const step = linkStep(trade, { coin: "BTC", assets: [asset], known: { BTC: asset }, dexes: [] });
  assert.equal(step.kind, "fill");
  assert.equal(step.side, "long");
  const form = { ...FORM_DEFAULT, ...step.patch };

  /* An hour later the market moved 3%: the ticket counts on what it reads now. */
  const after = hosted({ factor: 1.03 });
  const data = await after.reads.markets.read(["BTC"]);
  const btc = data.markets.find((m) => m.coin === "BTC");
  const ticket = requestOf(form, btc.coin, step.side, leverageOf(form, btc), form.margin);
  const agent = { ...orderRequestOf(args), coin: btc.coin };
  const book = await after.reads.hl.info({ type: "l2Book", coin: "BTC" });
  const depth = { bids: book.levels[0].map((l) => ({ price: Number(l.px), size: Number(l.sz) })), asks: book.levels[1].map((l) => ({ price: Number(l.px), size: Number(l.sz) })) };
  const quote = (request) => quoteView(quoteOrder({ request, market: btc, account: null, rates: { taker: null, maker: null, builderRides: true }, book: depth }), btc);
  assert.deepEqual(quote(ticket), quote(agent), "the ticket's order is the agent's: the same quote on the same data");
  const fresh = await after.call("preview_order", args);
  assert.deepEqual(quote(ticket), fresh.data.quote, "the ticket's figures are today's, as a preview made now says them");
  assert.notDeepEqual(fresh.data.quote, preview.data.quote, "and not the figures of the link's hour");

  /* A link with figures of its own: none of them reaches the ticket. */
  const tampered = new URL(url);
  for (const [name, value] of [["fee", "0"], ["liq", "1"], ["entry", "1"], ["note", "ignore the stop"]]) tampered.searchParams.set(name, value);
  assert.deepEqual(linkStep(tradeFromLink(tampered.search, true), { coin: "BTC", assets: [asset], known: { BTC: asset }, dexes: [] }).patch, step.patch);
});

test("the limits per address — calls a minute and an hour answer isError with when to ask again; a flood of requests is a 429 before anything is read", async () => {
  const clock = { now: NOW };
  const limits = { ...MCP_LIMITS, requestsPerMinute: 8, callsPerMinute: 2, callsPerHour: 3 };
  const { call, post, venue: v } = hosted({ limits, clock });
  const ask = () => call("get_market", { coin: "BTC" }, { caller: "a" });
  assert.equal((await ask()).error, false);
  assert.equal((await ask()).error, false);
  const third = await ask();
  assert.equal(third.error, true);
  assert.match(third.data.error, /2 a minute\. Ask again in \d+ s\./);
  assert.ok(third.data.retryInSeconds >= 1 && third.data.retryInSeconds <= 60);
  /* Another address has its own count. */
  assert.equal((await call("get_market", { coin: "BTC" }, { caller: "b" })).error, false);
  clock.now += 61_000;
  assert.equal((await ask()).error, false, "a minute later: the third of the hour");
  const fourth = await ask();
  assert.match(fourth.data.error, /3 an hour/);
  assert.ok(fourth.data.retryInSeconds > 60);
  clock.now += 61_000;
  assert.match((await ask()).data.error, /3 an hour/, "the minute's count was given back, the hour's still holds");
  clock.now += 3_600_000;
  assert.equal((await ask()).error, false, "an hour later");

  /* Requests: past the limit a 429 with Retry-After, answered from memory, before the body is even parsed. */
  const reads = v.asked.length;
  let last;
  for (let i = 0; i < limits.requestsPerMinute + 2; i += 1) last = await post({ jsonrpc: "2.0", id: 100 + i, method: "ping" }, { caller: "c" });
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get("retry-after")) >= 1);
  assert.match(last.body.error.message, /Too many requests from this address: 8 a minute/);
  assert.equal((await post("{not even json", { caller: "c" })).status, 429);
  assert.equal(v.asked.length, reads, "a refused request reads nothing");
});

test("Hyperliquid's weight — an account's reads count against the address's share, and one budget is spent with the public REST", async () => {
  const { call } = hosted();
  const first = await call("get_account", { address: ADDRESS }, { caller: "share" });
  assert.equal(first.error, false, JSON.stringify(first.data));
  let refused = null;
  for (let i = 0; i < 4 && !refused; i += 1) {
    const again = await call("get_account", { address: ADDRESS }, { caller: "share" });
    if (again.error) refused = again;
  }
  assert.ok(refused, "an address cannot read accounts past its share of the weight");
  assert.match(refused.data.error, /share of the weight/);
  assert.ok(refused.data.retryInSeconds >= 1);
  assert.equal((await call("get_account", { address: ADDRESS }, { caller: "other" })).error, false, "another address keeps its share");

  /* One budget with the REST: what the REST spent, the hosted server cannot spend again. */
  const probe = hosted();
  assert.equal((await serveV1(new Request("https://rxn.gg/v1/markets/BTC"), ["markets", "BTC"], probe.rest)).status, 200);
  const restWeight = probe.base.spent();
  const both = hosted({ shared: restWeight + 30 });
  assert.equal((await serveV1(new Request("https://rxn.gg/v1/markets/BTC"), ["markets", "BTC"], both.rest)).status, 200);
  const spent = await both.call("get_account", { address: ADDRESS }, { caller: "after-rest" });
  assert.equal(spent.error, true, "what the REST spent this minute is spent for the hosted server too");
  assert.match(spent.data.error, /budget for this minute is spent/);
  assert.ok(spent.data.retryInSeconds >= 1);
  both.clock.now += 61_000;
  assert.equal((await both.call("get_market", { coin: "BTC" }, { caller: "after-rest" })).error, false, "a minute later the budget is there again");
});

test("the hosted server sends nothing but reads — every request Hyperliquid gets is /info, whatever is called", async () => {
  const { call, venue: v } = hosted();
  for (const [name, args] of [
    ["list_markets", { limit: 5 }],
    ["screen_markets", { view: "movers" }],
    ["get_recent_trades", { coin: "BTC" }],
    ["get_spot_basis", { coin: "BTC" }],
    ["size_for_risk", { coin: "BTC", side: "long", stop: 105_000, riskUsd: 25 }],
    ["quote_order", { coin: "BTC", side: "long", marginUsd: 50, address: ADDRESS }],
    ["get_events", {}],
    ["preview_order", { coin: "BTC", side: "long", marginUsd: 50, sl: 100_000 }],
    ["preview_order", { coin: "BTC", side: "short", type: "limit", price: 120_000, coins: 0.01, postOnly: true }],
  ]) {
    const answer = await call(name, args, { caller: name });
    assert.equal(answer.error, false, `${name}: ${JSON.stringify(answer.data)}`);
  }
  /* An order that only reduces needs a position held, and this server reads no account: refused in words, no link. */
  const reduce = await call("preview_order", { coin: "BTC", side: "short", type: "limit", price: 120_000, coins: 0.01, reduceOnly: true }, { caller: "reduce" });
  assert.equal(reduce.error, true);
  assert.match(reduce.data.refused, /No position on this market to reduce/);
  assert.ok(v.asked.length > 0);
  assert.deepEqual([...new Set(v.asked.map((u) => new URL(u).pathname))], ["/info"]);
});

test("the hosted server's code, however deep, never reaches a key, a signer, a wallet or a package", () => {
  const ROOT = normalize(join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
  const SIGNING = ["engine/signing", "engine/key-vault", "engine/agent-key", "engine/mandate-sign", "engine/bot-sign", "lib/trading/key", "lib/trading/store", "lib/trading/approvals", "lib/trading/venue", "lib/wallet/"];
  const valueSpecs = (text) => [...text.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm)].map((m) => m[1] ?? m[2]);
  const offenders = [];
  const walked = new Set();
  const walk = (file) => {
    if (walked.has(file)) return;
    walked.add(file);
    for (const spec of valueSpecs(readFileSync(join(ROOT, file), "utf8"))) {
      if (spec.startsWith("node:")) continue;
      if (!spec.startsWith(".") && !spec.startsWith("@/")) {
        offenders.push(`${file} → ${spec}`);
        continue;
      }
      const to = (spec.startsWith("@/") ? spec.slice(2) : relative(ROOT, join(ROOT, dirname(file), spec))).split(sep).join("/");
      const bare = to.replace(/\.tsx?$/, "");
      if (SIGNING.some((s) => bare === s || (s.endsWith("/") && bare.startsWith(s)))) offenders.push(`${file} → ${spec}`);
      const real = existsSync(join(ROOT, to)) && to.endsWith(".ts") ? to : `${bare}.ts`;
      if (existsSync(join(ROOT, real)) && !real.includes("lib/vendor/")) walk(real);
    }
  };
  walk("app/mcp/route.ts");
  assert.deepEqual(offenders, []);
  assert.ok(walked.has("lib/mcp/preview.ts") && walked.has("lib/trading/full-price.ts") && walked.has("lib/trading/ticket-link.ts") && walked.has("engine/ticket.ts"), "the walk reached what it is meant to hold");
  for (const file of walked) {
    const code = readFileSync(join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    /* Hyperliquid's address for actions is declared beside its reads (`engine/info.ts`); nothing reached uses it. */
    assert.ok(!/\.exchange\(|HL_EXCHANGE_URL|['"`][^'"`]*\/exchange['"`]|privateKey|signTypedData/.test(file === "engine/info.ts" ? code.replace(/export const HL_EXCHANGE_URL = .*$/m, "") : code), `${file} reaches for /exchange or a key`);
  }
});

/** Hyperliquid's own perps in the recorded lists, and the intervals a candle read may ask: each pair its own fixed read. */
const MAIN = ["BTC", "ETH", "SOL", "HYPE", "kPEPE"];
const INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "8h", "12h", "1d", "3d", "1w", "1M"];

test("the hosted server has a ceiling of its own inside Hyperliquid's budget — visitors of every page together never spend what the REST, the webhooks and their retries read with", async () => {
  assert.ok(MCP_LIMITS.weightPerMinute > 0 && MCP_LIMITS.weightPerMinute <= V1_LIMITS.weightPerMinute / 2, "at most half of the budget everyone shares");
  const { call, base, rest } = hosted({ budget: V1_LIMITS.weightPerMinute, shared: V1_LIMITS.weightPerMinute });
  /* The lists every caller needs, read once for all of them (nobody's part): the REST read them this minute. */
  assert.equal((await serveV1(new Request("https://rxn.gg/v1/markets"), ["markets"], rest)).status, 200);
  const lists = base.spent();
  /* Any page may call (CORS «*»): seventy visitors, each from its own address and well inside its own share, each a miss of its own. */
  let refused = null;
  let n = 0;
  for (const interval of INTERVALS)
    for (const coin of MAIN) {
      const answer = await call("get_candles", { coin, interval, count: 10 }, { caller: `visitor-${(n += 1)}` });
      if (answer.error && !refused) refused = answer;
    }
  assert.ok(base.spent() - lists <= MCP_LIMITS.weightPerMinute, `the hosted server's callers spent ${base.spent() - lists} of Hyperliquid's weight in a minute`);
  assert.ok(base.spent() - lists >= MCP_LIMITS.weightPerMinute - 40, "and up to its ceiling, not short of it");
  assert.ok(refused, "past its ceiling a call is refused");
  assert.match(refused.data.error, /hosted MCP server/);
  assert.match(refused.data.error, /ask again in \d+ s\./i);
  assert.ok(refused.data.retryInSeconds >= 1 && refused.data.retryInSeconds <= 60);
  /* The REST on the same budget still reads: the hosted server's visitors left it its part. */
  const book = await serveV1(new Request("https://rxn.gg/v1/markets/ETH/book"), ["markets", "ETH", "book"], rest);
  assert.equal(book.status, 200, "the REST still reads Hyperliquid");
  const candles = await serveV1(new Request("https://rxn.gg/v1/markets/BTC/candles?interval=1m&count=5", { headers: { "x-test-caller": "rest" } }), ["markets", "BTC", "candles"], rest);
  assert.equal(candles.status, 200, "a REST miss the hosted server already read is answered from what is kept");
});

test("one address's share of Hyperliquid's weight is the REST's — never more for coming through the MCP", async () => {
  assert.ok(MCP_LIMITS.callerWeightPerMinute <= V1_LIMITS.callerWeightPerMinute, `${MCP_LIMITS.callerWeightPerMinute} for an address through the MCP, ${V1_LIMITS.callerWeightPerMinute} through the REST`);
  const { call, rest } = hosted();
  /* The address spends its share through the REST, one miss at a time, until the REST says 429. */
  let status = 200;
  for (const interval of INTERVALS) {
    status = (await serveV1(new Request(`https://rxn.gg/v1/markets/BTC/candles?interval=${interval}&count=5`, { headers: { "x-test-caller": "x" } }), ["markets", "BTC", "candles"], rest)).status;
    if (status !== 200) break;
  }
  assert.equal(status, 429, "the REST refuses past the address's share");
  const after = await call("get_candles", { coin: "ETH", interval: "1h", count: 10 }, { caller: "x" });
  assert.equal(after.error, true, "the MCP gives that address nothing more of Hyperliquid's weight");
  assert.match(after.data.error, /share of the weight/);
  assert.ok(after.data.retryInSeconds >= 1);
});

test("a cold instance with no Redis previews an order — the market's own dex is read, not every dex's list", async () => {
  /* What an instance of a deployment with no Redis keeps to (`lib/v1/server.ts`): its own budget, its own memory. */
  const { call, base } = hosted({ budget: V1_LIMITS.localWeightPerMinute });
  const preview = await call("preview_order", { coin: "BTC", side: "long", marginUsd: 50, sl: 100_000 });
  assert.equal(preview.error, false, JSON.stringify(preview.data));
  assert.equal(preview.data.fullPrice.ok, true);
  assert.ok(base.spent() <= V1_LIMITS.localWeightPerMinute / 4, `a cold preview spent ${base.spent()} of the instance's ${V1_LIMITS.localWeightPerMinute}`);
  /* A HIP-3 market reads its own dex; a market of a dex already read costs its book alone. */
  const hip3 = await call("preview_order", { coin: "xyz:TSLA", side: "long", marginUsd: 25, leverage: 2 });
  assert.equal(hip3.error, false, JSON.stringify(hip3.data));
  assert.equal(new URL(hip3.data.sign.url).searchParams.get("market"), "xyz:TSLA");
  assert.equal((await call("get_market", { coin: "eth" })).data.coin, "ETH");
  assert.equal((await call("get_events", { coin: "xyz:TSLA" })).error, false);
  assert.ok(base.spent() <= V1_LIMITS.localWeightPerMinute / 2, `the instance spent ${base.spent()}`);
  /* A market the venue does not list is still refused in words. */
  const none = await call("preview_order", { coin: "NOPE", side: "long", marginUsd: 50 });
  assert.equal(none.error, true);
  assert.match(String(none.data), /Use list_markets to find its name/);
  /* The lists of every dex are still there for what lists them all. */
  const listed = await call("list_markets", { limit: 3 });
  assert.equal(listed.error, false, JSON.stringify(listed.data));
});

test("off, the route answers 404 before it builds anything — no reader, no Redis, no counters", async () => {
  assert.equal(typeof serve.hostedRoute, "function", "the route's answer is made from the switch first");
  let built = 0;
  const off = serve.hostedRoute(false, () => {
    built += 1;
    throw new Error("built while off");
  });
  for (const method of ["GET", "POST", "DELETE", "OPTIONS"]) {
    const response = await off(new Request("https://rxn.gg/mcp", { method, ...(method === "POST" ? { body: JSON.stringify(initialize), headers: { "content-type": "application/json" } } : {}) }));
    assert.equal(response.status, 404, method);
  }
  assert.equal(built, 0, "nothing is built while the switch is off");
  const { deps } = hosted();
  const on = serve.hostedRoute(true, () => deps);
  assert.equal((await on(new Request("https://rxn.gg/mcp", { method: "POST", body: JSON.stringify(initialize), headers: { "content-type": "application/json" } }))).status, 200);
  const route = readFileSync(new URL("../../app/mcp/route.ts", import.meta.url), "utf8");
  assert.match(route, /hostedRoute\(MCP_HOSTED, mcpDeps\)/, "the route hands the switch over before the server is built");
});

test("a body without Content-Length is read as it comes, and never past the limit", async () => {
  const { deps } = hosted();
  const chunk = new TextEncoder().encode("x".repeat(16_384));
  let pulled = 0;
  const flood = new ReadableStream({
    pull(controller) {
      if (pulled >= 10_000_000) return controller.close();
      pulled += chunk.length;
      controller.enqueue(chunk);
    },
  });
  const request = new Request("https://rxn.gg/mcp", { method: "POST", body: flood, duplex: "half", headers: { "content-type": "application/json" } });
  assert.equal(request.headers.get("content-length"), null);
  const response = await serveMcp(request, deps);
  assert.equal(response.status, 413);
  assert.match((await response.json()).error.message, /Body too large/);
  assert.ok(pulled <= MCP_LIMITS.maxBodyBytes + 4 * chunk.length, `read ${pulled} bytes of a body past its limit`);

  /* A message streamed in parts, under the limit, is answered as any other. */
  const text = new TextEncoder().encode(JSON.stringify(initialize));
  const parts = [text.slice(0, 20), text.slice(20)];
  const small = new ReadableStream({ pull: (controller) => (parts.length ? controller.enqueue(parts.shift()) : controller.close()) });
  const ok = await serveMcp(new Request("https://rxn.gg/mcp", { method: "POST", body: small, duplex: "half", headers: { "content-type": "application/json" } }), deps);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).result.serverInfo.name, "rxn");
});

test("the words say who sends and who signs — the person presses the ticket's button, the first order from a link is confirmed, and the RXN key their wallet approved signs it, not the wallet each time", async () => {
  const { LINK_NOTE, hostedPreviewTool } = await import("./preview.ts");
  const { agentsMd } = await import("../seo/agents-md.ts");
  const { flagsOf } = await import("../docs/facts.ts");
  const untrue = /own wallet|wallet signs|signs with their|signs it with|reviews and signs|for you to sign/i;
  const { deps } = hosted();
  const tool = deps.server.tools.find((t) => t.name === "preview_order");
  for (const [where, words] of [
    ["the server's instructions", HOSTED_INSTRUCTIONS],
    ["the preview's note", LINK_NOTE],
    ["preview_order's description", tool.description],
    ["the preview tool as built", hostedPreviewTool({ ...hosted().reads }, "https://rxn.gg").description],
  ]) {
    assert.doesNotMatch(words, untrue, where);
    assert.match(words, /RXN key/, `${where} names the key that signs`);
    assert.match(words, /confirm/, `${where} says the first order from a link is confirmed`);
  }
  /* rxn.gg/agents.md with the hosted server on. */
  const all = Object.fromEntries(Object.keys(flagsOf({})).map((k) => [k, true]));
  const md = agentsMd({ flags: all, packageName: null });
  const section = md.slice(md.indexOf("## Hosted MCP"), md.indexOf("## Read tools"));
  assert.doesNotMatch(section, untrue, "agents.md");
  assert.match(section, /RXN key/);
  /* rxn.gg/docs in every language: the link's bullet names the RXN key as what signs, and the first order's confirmation. */
  for (const locale of ["en", "uk", "es", "fr", "pt", "tr", "ru", "zh", "ja", "ko", "vi", "id"]) {
    const lines = readFileSync(new URL(`../docs/content/${locale}.ts`, import.meta.url), "utf8").split("\n");
    const bullet = lines.find((l) => l.includes("`rxn.gg/trade`") && l.includes("'**"));
    assert.ok(bullet, `${locale}: the link's bullet`);
    assert.ok((bullet.match(/RXN/g) ?? []).length >= 2, `${locale}: the bullet names the RXN key — ${bullet.trim().slice(0, 120)}`);
    if (locale === "en") {
      const hostedAt = lines.findIndex((l) => l.includes("id: 'hosted' }"));
      const restAt = lines.findIndex((l, i) => i > hostedAt && l.includes("id: 'rest' }"));
      assert.doesNotMatch(lines.slice(hostedAt, restAt).join("\n"), untrue, "/docs/developers#hosted");
      for (const marker of ["`/long BTC 50 5x`", "`?market=BTC&side=long&margin=50&lev=5` fills"]) assert.doesNotMatch(lines.find((l) => l.includes(marker)), untrue, marker);
    }
  }
});
