/**
 * In RXN's MCP server: the prediction reads — no tool unless `RXN_PREDICT_BOTS_LIVE` is on; on, four tools after
 * the read tools in every build, the catalog's too (they only read). Hyperliquid answers from its recorded outcome
 * markets (`apps/rxn/lib/predictions/fixtures`), rxn.gg's AGG routes from answers in their own shapes
 * (`apps/rxn/lib/predictions/bots/fixtures/agg-answers.json`). No network, no key; no tool buys, nothing is sent.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { PREDICTION_NAMES, AGG_FEE_BIPS } = await import("../src/tools/predictions.ts");

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const OUTCOMES = json("../../rxn/lib/predictions/fixtures/outcomes.json");
const HELD = json("../../rxn/lib/predictions/fixtures/held-lakers.json");
const AGG = json("../../rxn/lib/predictions/bots/fixtures/agg-answers.json");
const READ_TOOLS = ["list_markets", "screen_markets", "get_market", "get_order_book", "get_recent_trades", "get_candles", "get_funding", "get_spot_basis", "get_account", "size_for_risk", "quote_order", "get_events"];
/** 1 November 2026, noon UTC: the recorded daily questions are still open. */
const NOW = Date.UTC(2026, 10, 1, 12, 0, 0);
const ME = "0x00000000000000000000000000000000000000bb";

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A Yes book around a middle, five levels a side, as Hyperliquid writes it. */
const l2 = (coin, mid) => ({ coin, time: NOW, levels: [[0, 1, 2, 3, 4].map((i) => ({ px: (mid - 0.01 * (i + 1)).toFixed(2), sz: String(100 * (i + 1)), n: 2 })), [0, 1, 2, 3, 4].map((i) => ({ px: (mid + 0.01 * (i + 1)).toFixed(2), sz: String(100 * (i + 1)), n: 2 }))] });

function venue({ aggDown = false } = {}) {
  const calls = { hl: [], site: [], exchange: 0 };
  const fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith("/exchange")) {
      calls.exchange += 1;
      return reply({ status: "err", response: "nothing is sent from a read" }, 400);
    }
    if (u.includes("/api/predictions/agg/")) {
      calls.site.push(u);
      if (aggDown) return reply({ error: { message: "AGG is off on this deployment." } }, 503);
      const path = u.split("/api/predictions/agg/")[1];
      if (path.startsWith("events?")) return reply({ items: [AGG.event.item], nextCursor: null, readAt: AGG.event.readAt });
      if (path.startsWith("events/")) return decodeURIComponent(path.slice(7)) === "agg:ev-fed-dec" ? reply(AGG.event) : reply({ error: { message: "No such event." } }, 404);
      if (path.startsWith("book?")) {
        const yes = { bids: [{ price: 0.6, size: 50 }, { price: 0.59, size: 80 }], asks: [{ price: 0.62, size: 20 }, { price: 0.63, size: 40 }, { price: 0.65, size: 500 }] };
        return reply({ book: { marketId: "agg:mk-fed-dec", yes, no: { bids: yes.asks.map((l) => ({ price: +(1 - l.price).toFixed(2), size: l.size })), asks: yes.bids.map((l) => ({ price: +(1 - l.price).toFixed(2), size: l.size })) }, readAt: AGG.event.readAt }, status: "OK", error: null, venues: ["polymarket", "limitless"] });
      }
      return reply({ error: { message: "No such route." } }, 404);
    }
    const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
    calls.hl.push(body.type);
    if (body.type === "outcomeMeta") return reply(OUTCOMES.outcomeMeta);
    if (body.type === "outcomeTemplates") return reply(OUTCOMES.outcomeTemplates);
    if (body.type === "spotMetaAndAssetCtxs") return reply([{ universe: [], tokens: [] }, OUTCOMES.ctxs]);
    if (body.type === "l2Book") return reply(l2(body.coin, 0.43));
    if (body.type === "spotClearinghouseState") return reply({ balances: [{ coin: "+62970", token: 1, total: "40.0", hold: "0.0", entryNtl: "16.0" }] });
    return reply({ error: "unknown" }, 400);
  };
  return { fetch, calls };
}

function rxn(options = {}, v = venue()) {
  const now = () => NOW;
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: v.fetch, now, budget: 1e9 }), fetch: v.fetch, now, paywall: null, ...options });
  const session = newSession("t");
  const list = async () => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, session)).result.tools;
  const tool = async (name, args = {}) => {
    const result = (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session)).result;
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { list, tool, calls: v.calls };
}

test("none without the switch; with it, four read tools after the reads in every build — the catalog's and --read-only's too", async () => {
  assert.deepEqual((await rxn().list()).map((t) => t.name), READ_TOOLS);
  assert.deepEqual(PREDICTION_NAMES, ["list_prediction_events", "get_prediction_event", "get_prediction_positions", "preview_prediction_buy"]);
  for (const options of [{ predictions: true }, { predictions: true, catalog: true }, { predictions: true, readOnly: true }]) {
    const tools = await rxn(options).list();
    assert.deepEqual(tools.map((t) => t.name), [...READ_TOOLS, ...PREDICTION_NAMES]);
    for (const t of tools.slice(READ_TOOLS.length)) {
      assert.equal(t.annotations.readOnlyHint, true, t.name);
      assert.equal(t.annotations.destructiveHint, false, t.name);
    }
  }
  const preview = (await rxn({ predictions: true }).list()).find((t) => t.name === "preview_prediction_buy");
  assert.match(preview.description, /buys nothing and no tool here can/);
  /* The site's own default rate, where this tree holds AGG's server code (the open copy does not). */
  const ticket = new URL("../../rxn/lib/predictions/agg/ticket.ts", import.meta.url);
  assert.equal(AGG_FEE_BIPS, existsSync(ticket) ? (await import(ticket.href)).FEE_BIPS_DEFAULT : 50);
});

test("list_prediction_events: both sources, each market's chance, its id and its link; one source down is said, not hidden", async () => {
  const { tool } = rxn({ predictions: true });
  const all = await tool("list_prediction_events", { limit: 6 });
  assert.equal(all.error, false);
  const ids = all.data.events.map((e) => e.id);
  assert.ok(ids.includes("agg:ev-fed-dec"), "AGG's event");
  assert.ok(ids.some((id) => /^[oq]\d+$/.test(id)), "Hyperliquid's own");
  const fed = all.data.events.find((e) => e.id === "agg:ev-fed-dec");
  assert.equal(fed.markets[0].yes.chance, 0.61);
  assert.equal(fed.markets[0].no.chance, 0.39);
  assert.deepEqual(fed.venues, ["polymarket", "limitless"]);
  assert.equal(fed.url, "https://rxn.gg/trade?tab=predictions&event=agg%3Aev-fed-dec");
  const btc = await tool("list_prediction_events", { source: "hyperliquid", query: "BTC" });
  assert.ok(btc.data.events.length >= 1 && btc.data.events.every((e) => e.source === "hyperliquid" && /BTC|Bitcoin/i.test(e.title)), JSON.stringify(btc.data.events.map((e) => e.title)));
  const down = await rxn({ predictions: true }, venue({ aggDown: true })).tool("list_prediction_events", {});
  assert.equal(down.error, false);
  assert.ok(down.data.events.length > 0);
  assert.match(down.data.warnings.join(" "), /^AGG: rxn\.gg's AGG routes answered 503/);
});

test("get_prediction_event: every market and one book — Yes and No; an unknown id says where to look", async () => {
  const { tool } = rxn({ predictions: true });
  const fed = await tool("get_prediction_event", { id: "agg:ev-fed-dec" });
  assert.equal(fed.error, false);
  assert.equal(fed.data.book.yes.asks[0].price, 0.62);
  assert.equal(fed.data.book.no.asks[0].price, 0.4);
  assert.deepEqual(fed.data.book.venues, ["polymarket", "limitless"]);
  const hip = await tool("get_prediction_event", { id: "o6297" });
  assert.equal(hip.error, false);
  assert.equal(hip.data.book.yes.asks[0].price, 0.44);
  assert.equal(hip.data.book.no.asks[0].price, 0.58, "No's ask is Yes's bid's complement: one book");
  assert.equal((await tool("get_prediction_event", { id: "agg:nope" })).error, true);
  assert.equal((await tool("get_prediction_event", { id: "bad id" })).error, true);
  assert.equal((await tool("get_prediction_event", { id: "o6297", market: 3 })).error, true, "a market the event does not have");
});

test("get_prediction_positions: Hyperliquid's shares of a public address, named and valued; AGG's said to be private", async () => {
  const { tool } = rxn({ predictions: true });
  const mine = await tool("get_prediction_positions", { address: ME });
  assert.equal(mine.error, false);
  assert.equal(mine.data.hyperliquid.length, 1);
  const row = mine.data.hyperliquid[0];
  assert.equal(row.shares, 40);
  assert.equal(row.costUsd, 16);
  assert.equal(row.bid, 0.42);
  assert.ok(row.valueUsd < 40 * 0.42 && row.valueUsd > 16, "at the bid, less the sale's fees");
  assert.equal(mine.data.agg.readable, false);
  assert.match(mine.data.agg.why, /not|no public read/);
});

test("preview_prediction_buy: full price and fees, both ways it ends, a link the person signs — and nothing sent", async () => {
  const { tool, calls } = rxn({ predictions: true });
  const agg = await tool("preview_prediction_buy", { id: "agg:ev-fed-dec", side: "yes", usd: 20 });
  assert.equal(agg.error, false);
  assert.equal(agg.data.previewOnly, true);
  assert.equal(agg.data.worstPrice, 0.63);
  assert.ok(Math.abs(agg.data.totalUsd - 20) < 1e-4, "the sum is the most it takes, RXN's fee in");
  assert.equal(agg.data.fees.rxnRate, 0.005);
  assert.equal(agg.data.fees.venueUsd, null, "the venues' fees are not in the book: said, not zero");
  assert.equal(agg.data.ifLoses.netUsd, -20);
  assert.match(agg.data.draft.note, /sign it yourself/);
  assert.match(agg.data.warnings.join(" "), /rxn\.gg’s ticket states them/);
  const hip = await tool("preview_prediction_buy", { id: "o6297", side: "no", usd: 30 });
  assert.equal(hip.error, false);
  assert.equal(hip.data.fees.rxnUsd, 0, "no RXN fee on a Hyperliquid buy");
  assert.ok(Number.isInteger(hip.data.shares), "whole shares on Hyperliquid");
  assert.ok(hip.data.ifWins.payoutUsd < hip.data.shares, "the venue's fee at a win's settlement");
  const small = await tool("preview_prediction_buy", { id: "o6297", side: "yes", usd: 5 });
  assert.match(small.data.warnings.join(" "), /at least \$10/);
  assert.equal(calls.exchange, 0, "nothing was sent to /exchange");
});
