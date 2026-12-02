/**
 * The mandate against what really happens around an order — a dex that does not answer, a spent budget, a position gone
 * between the check and the send, a bracket half refused, a thin book, a restart — each one a case the MCP server met. What opens must see the whole budget or not open; a way out goes.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { mandateTypedData, openRisk, parseMandate } = await import("../src/trading/mandate.ts");
const { createSigner } = await import("../src/trading/signer.ts");
const { RXN_BUILDER } = await import("../src/trading/standing.ts");
const { checkValue } = await import("../src/schema.ts");
const { recordedVenue, account, state, position, order, NOW, priceOf } = await import("./venue.mjs");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");

const ownerAccount = privateKeyToAccount(OWNER_KEY);
const OWNER = ownerAccount.address.toLowerCase();
const DAY = 86_400_000;
const SITE = { open: true, agents: true, network: "mainnet", builder: { address: RXN_BUILDER }, builderState: "ACTIVE" };
const BTC = priceOf("BTC");
const TSLA = priceOf("xyz:TSLA");

async function setup({ mandate: over = {}, holder = {}, budget = 1e9, wrap = null, keep = null } = {}) {
  let clock = NOW;
  const signer = await createSigner(AGENT_KEY, "mainnet", () => clock);
  const raw = { account: OWNER, agent: signer.address, network: "mainnet", maxLossUsd: 100, maxLeverage: 5, markets: ["BTC", "ETH", "xyz:TSLA"], validUntil: NOW + 7 * DAY, issuedAt: NOW - 3_600_000, chainId: 42161, ...over };
  const { mandate } = parseMandate({ ...raw, maxLossUsd: String(raw.maxLossUsd), signature: await ownerAccount.signTypedData(mandateTypedData(raw)) });
  const accounts = keep ?? { [OWNER]: account({ dexes: { "": state(1_000, 1_000) }, agents: [{ name: "RXN MCP", address: signer.address, validUntil: NOW + 7 * DAY }], maxBuilderFee: 50, ...holder }) };
  const venue = recordedVenue({ accounts, site: SITE, now: () => clock });
  const fetchIt = wrap ? wrap(venue, accounts[OWNER]) : venue.fetch;
  const hl = createHl({ network: "mainnet", fetch: fetchIt, now: () => clock, budget });
  const server = buildServer({ network: "mainnet", hl, fetch: fetchIt, now: () => clock, trading: { signer, mandate } });
  const session = newSession("agent");
  const tool = async (name, args = {}) => {
    const { result } = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session);
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { tool, venue, hl, accounts, me: accounts[OWNER], server, session, tick: (ms) => (clock += ms) };
}

const lossOn = (coin, usd) => ({ coin, px: String(priceOf(coin)), sz: "1", side: "A", time: NOW - 1_000, dir: "Close Long", closedPnl: String(-usd), fee: "0", builderFee: "0", feeToken: "USDC", oid: 1, tid: 1, hash: "0x", startPosition: "1" });
const dexDown = (flag, dex = "xyz") => (venue) => async (url, init) => {
  const body = init?.body ? JSON.parse(init.body) : {};
  if (flag.down && body.dex === dex && flag.types.includes(body.type)) return new Response("bad gateway", { status: 502 });
  return venue.fetch(url, init);
};

test("one dex that does not answer takes nothing off the budget: its losses and risk stand, nothing opens past them; its position can still be closed", async () => {
  const flag = { down: false, types: ["metaAndAssetCtxs"] };
  const holder = { fills: [lossOn("xyz:TSLA", 60)], dexes: { "": state(1_000, 1_000), xyz: state(500, 400, [position("xyz:TSLA", 0.2, TSLA, { leverage: 2, margin: 35, liquidation: TSLA * 0.5 })]) } };
  const { tool, tick } = await setup({ holder, wrap: dexDown(flag) });
  const whole = (await tool("get_mandate")).data;
  assert.equal(whole.lostSinceSignedUsd, 60);
  tick(61_000);
  flag.down = true;
  const hole = (await tool("get_mandate")).data;
  assert.equal(hole.lostSinceSignedUsd, 60, "the dex said its token before: what it lost still counts");
  assert.ok(hole.atRiskNowUsd > 30);
  const big = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 95, leverage: 2 });
  assert.match(big.data.refused, /loss budget left/);
  const close = await tool("preview_close", { coin: "xyz:TSLA" });
  assert.equal(close.error, false, JSON.stringify(close.data));
  const protect = await tool("preview_protection", { coin: "xyz:TSLA", sl: Math.round(TSLA * 0.9) });
  assert.equal(protect.error, false, JSON.stringify(protect.data));
});

test("a dex that has never said its token: the budget cannot be counted — nothing opens, in words; a way out on it still goes", async () => {
  const flag = { down: true, types: ["metaAndAssetCtxs"] };
  const holder = { dexes: { "": state(1_000, 1_000), xyz: state(500, 400, [position("xyz:TSLA", 0.2, TSLA, { leverage: 2, margin: 35, liquidation: TSLA * 0.5 })]) } };
  const { tool, venue } = await setup({ holder, wrap: dexDown(flag) });
  const open = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 20, leverage: 2 });
  assert.equal(open.error, true);
  assert.match(typeof open.data === "string" ? open.data : open.data.refused, /did not answer for xyz/);
  assert.match((await tool("get_mandate")).data.budgetProblem, /did not answer for xyz/);
  const close = await tool("preview_close", { coin: "xyz:TSLA" });
  assert.equal(close.error, false, JSON.stringify(close.data));
  assert.equal(venue.sent.length, 0);
});

test("a «*» mandate counts a market no longer listed: a loss on it does not leave the budget", async () => {
  const fills = [{ ...lossOn("BTC", 80), coin: "OLDCOIN" }, { ...lossOn("BTC", 5), coin: "@142", tid: 3, feeToken: "USDC" }];
  const { tool } = await setup({ holder: { fills }, mandate: { markets: "*" } });
  assert.equal((await tool("get_mandate")).data.lostSinceSignedUsd, 80, "the perp that left the list counts; a spot fill is not the mandate's");
});

test("a reduce-only limit far through the market is refused, before and at execute; inside the band, or post-only, it goes", async () => {
  const held = () => ({ dexes: { "": state(5_000, 4_000, [position("BTC", 0.5, BTC, { leverage: 5, liquidation: BTC * 0.6 })]) } });
  const { tool, venue } = await setup({ holder: held(), mandate: { maxLossUsd: 1 } });
  const far = await tool("preview_order", { coin: "BTC", side: "short", type: "limit", price: Math.round(BTC * 0.5), coins: 0.5, reduceOnly: true });
  assert.equal(far.error, true);
  assert.match(far.data.refused, /through the market/);
  const near = await tool("preview_order", { coin: "BTC", side: "short", type: "limit", price: Math.round(BTC * 0.95), coins: 0.5, reduceOnly: true });
  assert.equal(near.error, false, JSON.stringify(near.data));
  const above = await tool("preview_order", { coin: "BTC", side: "short", type: "limit", price: Math.round(BTC * 1.1), coins: 0.5, reduceOnly: true, postOnly: true });
  assert.equal(above.error, false, JSON.stringify(above.data));
  venue.setPrice("BTC", BTC * 2);
  const moved = await tool("execute_preview", { previewId: near.data.previewId });
  venue.setPrice("BTC", BTC);
  assert.match(moved.data.refused, /through the market/, "the price fell away from it between the preview and the execute");
});

test("a market order that reduces goes reduce-only on the wire, at no new leverage: a position gone in between opens nothing", async () => {
  const held = () => ({ dexes: { "": state(1_000, 900, [position("BTC", 0.002, BTC, { leverage: 2, margin: 108, liquidation: 60_000 })]) } });
  for (const when of ["before the second read", "before the send"]) {
    let armed = false;
    let reads = 0;
    const { tool, venue, me } = await setup({
      holder: held(),
      mandate: { maxLossUsd: 1, maxLeverage: 2 },
      wrap: (v, acct) => async (url, init) => {
        const body = init?.body ? JSON.parse(init.body) : {};
        const flat = () => {
          acct.dexes[""].assetPositions = [];
          armed = false;
        };
        if (armed && when === "before the second read" && body.type === "clearinghouseState" && !body.dex && ++reads === 3) flat();
        if (armed && when === "before the send" && String(url).endsWith("/exchange") && body.action.type === "order") flat();
        return v.fetch(url, init);
      },
    });
    const p = await tool("preview_order", { coin: "BTC", side: "short", coins: 0.002, leverage: 20, margin: "cross" });
    assert.equal(p.data.mandate.ok, true, JSON.stringify(p.data));
    armed = true;
    await tool("execute_preview", { previewId: p.data.previewId });
    assert.ok(!venue.sent.some((s) => s.action.type === "updateLeverage"), `${when}: no leverage set`);
    for (const s of venue.sent) if (s.action.type === "order") assert.equal(s.action.orders[0].r, true, `${when}: reduce-only`);
    assert.deepEqual(me.dexes[""].assetPositions, [], `${when}: nothing opened`);
  }
});

test("what was previewed as a way out and would now open is refused: «preview again»", async () => {
  const { tool, venue, me } = await setup({ holder: { dexes: { "": state(1_000, 900, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]) } } });
  const p = await tool("preview_order", { coin: "BTC", side: "short", coins: 0.0002, leverage: 2 });
  assert.match(p.data.action, /^reduce/);
  me.dexes[""].assetPositions = [];
  const r = await tool("execute_preview", { previewId: p.data.previewId });
  assert.match(r.data.refused, /would now open/);
  assert.equal(venue.sent.length, 0);
});

test("the terms asked count even when a held position decides them now: 20× or cross without a stop is refused though the position is 2× isolated", async () => {
  const { tool } = await setup({ holder: { dexes: { "": state(2_000, 1_800, [position("BTC", 0.002, BTC, { leverage: 2, margin: 108, liquidation: 60_000 })]) } }, mandate: { maxLeverage: 2, maxLossUsd: 500 } });
  const lever = await tool("preview_order", { coin: "BTC", side: "long", coins: 0.001, leverage: 20 });
  assert.match(lever.data.refused, /above the mandate/);
  const cross = await tool("preview_order", { coin: "BTC", side: "long", coins: 0.001, leverage: 2, margin: "cross" });
  assert.match(cross.data.refused, /whole account/);
});

test("the size weighed is the size sent: a marginUsd order goes in the coins its check was made on", async () => {
  const { tool, venue } = await setup();
  const p = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 40, leverage: 2 });
  await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(venue.sent.find((s) => s.action.type === "order").action.orders[0].s, p.data.quote.size);
});

test("a bracket's stop refused while its entry filled: the Guard is still placed, the receipt says what is missing", async () => {
  const { tool, venue } = await setup({
    wrap: (v, acct) => async (url, init) => {
      const answer = await v.fetch(url, init);
      if (!String(url).endsWith("/exchange")) return answer;
      const body = JSON.parse(init.body);
      if (body.action.type !== "order" || body.action.grouping !== "normalTpsl") return answer;
      const said = await answer.json();
      said.response.data.statuses[1] = { error: "Invalid TP/SL price." };
      acct.orders[""] = (acct.orders[""] ?? []).filter((o) => o.orderType !== "Stop Market");
      return new Response(JSON.stringify(said), { status: 200 });
    },
  });
  const p = await tool("preview_order", { coin: "BTC", side: "long", riskUsd: 40, sl: Math.round(BTC * 0.98), leverage: 2 });
  const r = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(r.data.ok, false);
  assert.match(r.data.warning, /filled but part of its bracket was refused/);
  assert.equal(r.data.guard.on, true, JSON.stringify(r.data.guard));
  assert.ok(venue.sent.some((s) => s.action.grouping === "positionTpsl" && /^0x72786e6775617264/.test(s.action.orders[0].c)));
});

test("a Guard waiting to be placed survives a dex that does not answer; get_mandate says what stands, not what is meant to", async () => {
  const flag = { down: false, types: ["clearinghouseState", "frontendOpenOrders"] };
  const { tool, venue, tick } = await setup({ holder: { dexes: { "": state(1_000, 1_000), xyz: state(1_000, 1_000) } }, wrap: dexDown(flag) });
  venue.refuse.push({ when: (a) => a.type === "order" && a.grouping === "positionTpsl", words: "Insufficient margin." });
  const coin = "xyz:TSLA";
  const p = await tool("preview_order", { coin, side: "long", marginUsd: 40, leverage: 2, sl: Math.round(TSLA * 0.97) });
  const r = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(r.data.guard.on, false);
  const attempts = () => venue.sent.filter((s) => s.action.grouping === "positionTpsl" && /^0x72786e6775617264/.test(s.action.orders[0].c)).length;
  assert.equal(attempts(), 1);
  flag.down = true;
  tick(4_000);
  const during = (await tool("get_mandate")).data;
  assert.match(during.budgetProblem, /could not be read/);
  flag.down = false;
  tick(16_000);
  const after = (await tool("get_mandate")).data;
  assert.equal(attempts(), 2, "the Guard is placed once the dex answers");
  assert.deepEqual(after.guard.positions.map((g) => [g.coin, g.on]), [[coin, true]]);
});

test("a restart learns the positions to guard from the fills since the mandate; a position older than the mandate is left as it is", async () => {
  const first = await setup();
  const p = await first.tool("preview_order", { coin: "BTC", side: "long", marginUsd: 40, leverage: 2, sl: Math.round(BTC * 0.97) });
  await first.tool("execute_preview", { previewId: p.data.previewId });
  const me = first.me;
  me.orders[""] = (me.orders[""] ?? []).filter((o) => !/^0x72786e6775617264/.test(o.cloid ?? ""));
  me.dexes[""].assetPositions.push(position("ETH", 0.1, priceOf("ETH"), { leverage: 2, liquidation: priceOf("ETH") * 0.6 }));
  const again = await setup({ keep: first.accounts });
  await again.tool("get_mandate");
  const placed = again.venue.sent.filter((s) => s.action.grouping === "positionTpsl").map((s) => s.action.orders[0].a);
  assert.deepEqual(placed, [0], "BTC's Guard placed again (asset 0), ETH's position untouched");
});

test("the order's risk counts what the book will cost it: a stop 0.1% away on a thin book is weighed at the sweep, not at the middle", async () => {
  const thin = (mid) => ({ coin: "BTC", time: NOW, levels: [1, -1].map((dir) => [0.5, 1, 2, 3, 4, 5, 6, 8].map((bps, i) => ({ px: String(Math.round(mid * (1 - (dir * bps) / 1000))), sz: String(i < 7 ? 0.03 : 5), n: 1 }))) });
  const { tool } = await setup({
    holder: { dexes: { "": state(20_000, 20_000) } },
    mandate: { maxLossUsd: 50 },
    wrap: (v) => async (url, init) => (init?.body && JSON.parse(init.body).type === "l2Book" ? new Response(JSON.stringify(thin(BTC)), { status: 200 }) : v.fetch(url, init)),
  });
  const p = await tool("preview_order", { coin: "BTC", side: "long", riskUsd: 50, sl: Math.round(BTC * 0.999), leverage: 5 });
  assert.equal(p.error, true);
  assert.match(p.data.refused, /loss budget left/);
  assert.ok(p.data.mandate.orderRiskUsd > 100, String(p.data.mandate.orderRiskUsd));
});

test("cancelling the stop of a resting entry is weighed: without it the entry stands for all it is worth", async () => {
  const legged = `0x${"ab".repeat(15)}`;
  const holder = { orders: { "": [order("BTC", 80, { side: "B", limitPx: Math.round(BTC * 0.9), sz: 0.05, cloid: `${legged}00` }), order("BTC", 81, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0.05, triggerPx: Math.round(BTC * 0.89), orderType: "Stop Market", reduceOnly: true, cloid: `${legged}01` })] } };
  const { tool, venue } = await setup({ holder });
  const p = await tool("preview_cancel", { coin: "BTC", oid: 81 });
  assert.equal(p.error, true);
  assert.match(p.data, /raise what BTC may lose/);
  assert.equal(venue.sent.length, 0);
  const entry = await tool("preview_cancel", { coin: "BTC", oid: 80 });
  assert.equal(entry.error, false, "cancelling what would open is a way out");
});

test("a spent budget stops the agent's reads and what opens — never a way out: a close, a closer stop, a reduce-only order, a cancel", async () => {
  const stop = order("BTC", 60, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0, triggerPx: Math.round(BTC * 0.97), orderType: "Stop Market", reduceOnly: true, positionTpsl: true });
  const held = () => ({ dexes: { "": state(1_000, 900, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]) }, orders: { "": [stop, order("BTC", 61, { side: "B", limitPx: Math.round(BTC * 0.8), sz: 0.001 })] } });
  const { tool, hl } = await setup({ holder: held(), budget: 600 });
  await tool("get_mandate");
  for (let i = 0; i < 40; i += 1) if ((await tool("get_recent_trades", { coin: "BTC" })).error) break;
  assert.ok(hl.spent() > 580, String(hl.spent()));
  assert.match((await tool("get_recent_trades", { coin: "BTC" })).data.error, /budget/);
  const opens = await tool("preview_order", { coin: "BTC", side: "long", coins: 0.001, leverage: 2 });
  assert.equal(opens.error, true, "what opens must read the whole budget");
  let closer = null;
  for (const [name, args] of [
    ["preview_close", { coin: "BTC" }],
    ["preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.99) }],
    ["preview_order", { coin: "BTC", side: "short", type: "stop", trigger: Math.round(BTC * 0.99), coins: 0.002, reduceOnly: true }],
    ["preview_cancel", { coin: "BTC", oid: 61 }],
  ]) {
    const p = await tool(name, args);
    assert.equal(p.error, false, `${name}: ${JSON.stringify(p.data)}`);
    if (name === "preview_protection") closer = p.data.previewId;
  }
  const done = await tool("execute_preview", { previewId: closer });
  assert.equal(done.error, false, JSON.stringify(done.data));
});

test("a read that fails before anything is sent does not spend the preview: asked again as told, it goes — and once only", async () => {
  const { tool, venue, hl, tick } = await setup({ budget: 600 });
  const p = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 40, leverage: 2 });
  for (let i = 0; i < 40; i += 1) if ((await tool("get_recent_trades", { coin: "BTC" })).error) break;
  assert.ok(hl.spent() > 580);
  const spent = await tool("execute_preview", { previewId: p.data.previewId });
  assert.match(spent.data.error, /ask again/);
  assert.ok(spent.data.retryInSeconds > 0);
  assert.equal(venue.sent.length, 0);
  tick(61_000);
  const again = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(again.data.ok, true, JSON.stringify(again.data));
  assert.match((await tool("execute_preview", { previewId: p.data.previewId })).data, /executed already/);
});

test("history that cannot be counted refuses what opens; a reduce-only order, a closer stop and a close still go", async () => {
  const foreign = { ...lossOn("BTC", 1), feeToken: "USDH" };
  const holder = { fills: [foreign], dexes: { "": state(1_000, 900, [position("BTC", 0.002, BTC, { type: "cross", leverage: 2, liquidation: 60_000 })]) }, orders: { "": [order("BTC", 70, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0, triggerPx: Math.round(BTC * 0.95), orderType: "Stop Market", reduceOnly: true, positionTpsl: true })] } };
  const { tool } = await setup({ holder });
  const opens = await tool("preview_order", { coin: "ETH", side: "long", marginUsd: 20, leverage: 2 });
  assert.match(opens.data, /another token than USDC/);
  for (const [name, args] of [
    ["preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.99) }],
    ["preview_order", { coin: "BTC", side: "short", type: "stop", trigger: Math.round(BTC * 0.99), coins: 0.002, reduceOnly: true }],
    ["preview_order", { coin: "BTC", side: "short", coins: 0.001 }],
    ["preview_close", { coin: "BTC" }],
  ]) assert.equal((await tool(name, args)).error, false, name);
  const wider = await tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.9) });
  assert.match(wider.data, /another token than USDC/, "a stop moved away needs the history");
});

test("past the mandate's end get_mandate signs nothing; it says it is no plain read; what it keeps waits its turn among the executes", async () => {
  const { tool, venue, tick, server, session } = await setup({ mandate: { validUntil: NOW + 3_600_000 } });
  venue.refuse.push({ when: (a) => a.type === "order" && a.grouping === "positionTpsl", words: "x" });
  const p = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 40, leverage: 2, sl: Math.round(BTC * 0.97) });
  await tool("execute_preview", { previewId: p.data.previewId });
  tick(3_700_000);
  const before = venue.sent.length;
  await tool("get_mandate");
  assert.equal(venue.sent.length, before);
  const { result } = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, session);
  assert.equal(result.tools.find((t) => t.name === "get_mandate").annotations.readOnlyHint, false);
});

test("closing many: one that fails keeps the receipts of the others; a part filled is said, never «closed»", async () => {
  const held = () => ({ dexes: { "": state(2_000, 1_000, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 }), position("ETH", 0.1, priceOf("ETH"), { leverage: 2, liquidation: priceOf("ETH") * 0.6 })]) } });
  /* After the first close Hyperliquid's list of markets stops answering: the second close cannot even start. */
  let silent = false;
  const { tool, venue } = await setup({
    holder: held(),
    wrap: (v) => async (url, init) => {
      const body = JSON.parse(init.body ?? "{}");
      if (silent && body.type === "metaAndAssetCtxs") return new Response("bad gateway", { status: 502 });
      if (!String(url).endsWith("/exchange")) return v.fetch(url, init);
      const answer = await v.fetch(url, init);
      const said = await answer.json();
      const status = said.response?.data?.statuses?.[0];
      if (status?.filled) {
        status.filled.totalSz = "0.001";
        silent = true;
      }
      return new Response(JSON.stringify(said), { status: 200 });
    },
  });
  const all = await tool("preview_close", { coin: "all" });
  const done = await tool("execute_preview", { previewId: all.data.previewId });
  assert.equal(done.data.ok, false);
  const [btc, eth] = done.data.closes;
  assert.equal(btc.partial.filled, 0.001, JSON.stringify(btc));
  assert.equal(btc.ok, false);
  assert.equal(eth.ok, false);
  assert.ok(venue.sent.length >= 1);
});

test("what was lost stays counted: a win after it refills nothing, and a gain on a position older than the mandate pays for nothing", async () => {
  const loss = lossOn("BTC", 100);
  const fill = (coin, over) => ({ ...lossOn(coin, 0), ...over });
  const win = fill("ETH", { time: NOW - 500, closedPnl: "500", tid: 2, side: "A", sz: "1", startPosition: "1" });
  const { tool } = await setup({ holder: { fills: [loss, win] } });
  const m = (await tool("get_mandate")).data;
  assert.equal(m.lostSinceSignedUsd, 100);
  assert.equal(m.lossBudgetLeftUsd, 0);
  assert.match((await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 40, leverage: 2 })).data.refused, /loss budget left/);

  /* Bought before the mandate, its winner sold in two fills, a new position after it: only what is the mandate's counts. */
  const parts = [
    fill("ETH", { time: NOW - 900, closedPnl: "200", tid: 11, side: "A", sz: "0.5", startPosition: "1" }),
    fill("ETH", { time: NOW - 800, closedPnl: "300", tid: 12, side: "A", sz: "0.5", startPosition: "0.5" }),
    fill("ETH", { time: NOW - 700, closedPnl: "0", tid: 13, side: "B", sz: "1", startPosition: "0" }),
    fill("ETH", { time: NOW - 600, closedPnl: "-60", tid: 14, side: "A", sz: "1", startPosition: "1" }),
  ];
  const later = await setup({ holder: { fills: parts } });
  assert.equal((await later.tool("get_mandate")).data.lostSinceSignedUsd, 60, "the older position's 500 does not lift the mark the 60 falls from");
});

test("a price moved within the list's seconds counts in the risk: the book is what the fill meets", async () => {
  let moved = 1;
  const { tool, venue } = await setup({
    holder: { dexes: { "": state(20_000, 20_000) } },
    wrap: (v) => async (url, init) => {
      const body = JSON.parse(init.body ?? "{}");
      if (body.type !== "l2Book" || moved === 1) return v.fetch(url, init);
      const answer = await (await v.fetch(url, init)).json();
      const shift = (l) => ({ ...l, px: String(Number(l.px) * moved) });
      return new Response(JSON.stringify({ ...answer, levels: answer.levels.map((side) => side.map(shift)) }), { status: 200 });
    },
  });
  /* Within the notional ceiling ($2 000 on $100): a stop 4% away. */
  const p = await tool("preview_order", { coin: "BTC", side: "long", riskUsd: 70, sl: Math.round(BTC * 0.96), leverage: 2 });
  assert.equal(p.error, false, JSON.stringify(p.data));
  moved = 1.01;
  const r = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(r.data.ok, false);
  assert.match(r.data.refused ?? JSON.stringify(r.data), /loss budget left|price moved/);
  assert.equal(venue.sent.length, 0);
});

test("previews spend at most half the reserve: a close already previewed still goes after any number of them", async () => {
  const { tool, venue } = await setup({ holder: { dexes: { "": state(1_000, 900, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]) } }, budget: 600 });
  const first = await tool("preview_close", { coin: "BTC" });
  assert.equal(first.error, false);
  let refused = null;
  for (let i = 0; i < 400 && !refused; i += 1) {
    const again = await tool("preview_close", { coin: "BTC" });
    if (again.error) refused = again.data;
  }
  assert.ok(refused, "the agent's previews do run out");
  const done = await tool("execute_preview", { previewId: first.data.previewId });
  assert.equal(done.data.ok, true, JSON.stringify(done.data));
  assert.equal(venue.sent.at(-1).action.orders[0].r, true);
});

test("a reduce-only limit with no book to weigh it against: the other side or the last list weighs it, nothing at all refuses it", async () => {
  const held = () => ({ dexes: { "": state(5_000, 4_000, [position("BTC", 0.5, BTC, { leverage: 5, liquidation: BTC * 0.6 })]) } });
  const far = { coin: "BTC", side: "short", type: "limit", price: Math.round(BTC * 0.01), coins: 0.5, reduceOnly: true };
  for (const answer of ["502", "one side"]) {
    const { tool, venue } = await setup({
      holder: held(),
      wrap: (v) => async (url, init) => {
        const body = JSON.parse(init.body ?? "{}");
        if (body.type !== "l2Book") return v.fetch(url, init);
        if (answer === "502") return new Response("bad gateway", { status: 502 });
        const book = await (await v.fetch(url, init)).json();
        return new Response(JSON.stringify({ ...book, levels: [[], book.levels[1]] }), { status: 200 });
      },
    });
    const p = await tool("preview_order", far);
    assert.equal(p.error, true, answer);
    assert.match(p.data.refused, /through the market/, answer);
    assert.equal(venue.sent.length, 0);
  }
});

test("no flip through the key: an order larger than the position it opposes is refused — close, then open", async () => {
  const { tool, venue } = await setup({ holder: { dexes: { "": state(20_000, 10_000, [position("BTC", 0.002, BTC, { leverage: 2, margin: 108, liquidation: 60_000 })]) } } });
  const p = await tool("preview_order", { coin: "BTC", side: "short", coins: 0.003, leverage: 2 });
  assert.equal(p.error, true);
  assert.match(p.data.refused, /does not flip/);
  assert.equal(venue.sent.length, 0);
});

test("one failed read of the account does not skip the checks of the terms held: the budget's own read decides them", async () => {
  for (const [held, args] of [
    [{ leverage: 20, type: "isolated" }, { coin: "BTC", side: "long", coins: 0.001, leverage: 2 }],
    [{ leverage: 2, type: "cross" }, { coin: "BTC", side: "long", coins: 0.001, leverage: 2 }],
  ]) {
    let fails = 1;
    const { tool, venue } = await setup({
      holder: { dexes: { "": state(20_000, 10_000, [position("BTC", 0.002, BTC, { ...held, margin: 200, liquidation: 60_000 })]) }, orders: { "": [order("BTC", 60, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0, triggerPx: Math.round(BTC * 0.97), orderType: "Stop Market", reduceOnly: true, positionTpsl: true })] } },
      mandate: { maxLeverage: 2, maxLossUsd: 500 },
      wrap: (v) => async (url, init) => {
        const body = JSON.parse(init.body ?? "{}");
        if (body.type === "clearinghouseState" && !body.dex && fails > 0) {
          fails -= 1;
          return new Response("bad gateway", { status: 502 });
        }
        return v.fetch(url, init);
      },
    });
    const p = await tool("preview_order", args);
    assert.equal(p.error, true);
    assert.match(p.data, /answered 502/, "the failed read is said, the order is not weighed on half a reading");
    /* The next look reads them, and the terms held decide. */
    const again = await tool("preview_order", args);
    assert.match(again.data.refused, held.type === "cross" ? /whole account/ : /above the mandate/);
    assert.equal(venue.sent.length, 0);
  }
});

test("a silent dex stops no way out at execute: its list as it last answered; elsewhere a closer stop and a close of all go, and say what was not read", async () => {
  const flag = { down: false, types: ["metaAndAssetCtxs"] };
  const holder = () => ({ dexes: { "": state(1_000, 1_000, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]), xyz: state(500, 400, [position("xyz:TSLA", 0.2, TSLA, { leverage: 2, margin: 35, liquidation: TSLA * 0.5 })]) }, orders: { "": [order("BTC", 60, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0, triggerPx: Math.round(BTC * 0.97), orderType: "Stop Market", reduceOnly: true, positionTpsl: true })] } });
  const { tool, venue, tick } = await setup({ holder: holder(), wrap: dexDown(flag) });
  await tool("get_mandate");
  tick(61_000);
  flag.down = true;
  const close = await tool("preview_close", { coin: "xyz:TSLA" });
  const done = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(done.data.ok, true, JSON.stringify(done.data));
  assert.equal(venue.sent.at(-1).action.orders[0].r, true);

  flag.types = ["clearinghouseState", "frontendOpenOrders"];
  const closer = await tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.99) });
  assert.equal(closer.error, false, JSON.stringify(closer.data));
  const all = await tool("preview_close", { coin: "all" });
  assert.equal(all.error, false, JSON.stringify(all.data));
  assert.deepEqual(all.data.notRead, ["xyz"]);
  assert.deepEqual(all.data.positions.map((p) => p.coin), ["BTC"]);
});

test("a restart learns only what opened since the mandate; a history that did not answer is asked again", async () => {
  let silent = 1;
  const openFill = { ...lossOn("BTC", 0), dir: "Open Long", closedPnl: "0", startPosition: "0" };
  const partOfOld = { ...lossOn("ETH", 0), tid: 2, dir: "Close Long", closedPnl: "0", startPosition: "1" };
  const { tool, venue } = await setup({
    holder: { fills: [openFill, partOfOld], dexes: { "": state(2_000, 1_000, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 }), position("ETH", 0.5, priceOf("ETH"), { leverage: 2, liquidation: priceOf("ETH") * 0.6 })]) } },
    wrap: (v) => async (url, init) => {
      const body = JSON.parse(init.body ?? "{}");
      if (body.type === "userFillsByTime" && silent > 0) {
        silent -= 1;
        return new Response("null", { status: 200 });
      }
      return v.fetch(url, init);
    },
  });
  await tool("get_mandate");
  assert.equal(venue.sent.length, 0, "the history did not answer: nothing learned yet");
  await tool("get_mandate");
  assert.deepEqual(venue.sent.filter((s) => s.action.grouping === "positionTpsl").map((s) => s.action.orders[0].a), [0], "BTC opened since the mandate; ETH is older");
});

test("the key's approval not read: a way out goes on the list as last read, what opens does not", async () => {
  const flag = { down: false };
  const { tool, tick } = await setup({
    holder: { dexes: { "": state(1_000, 1_000, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]) } },
    wrap: (v) => async (url, init) => (flag.down && JSON.parse(init.body ?? "{}").type === "extraAgents" ? new Response("bad gateway", { status: 502 }) : v.fetch(url, init)),
  });
  await tool("get_mandate");
  tick(61_000);
  flag.down = true;
  assert.equal((await tool("preview_close", { coin: "BTC" })).error, false);
  const opens = await tool("preview_order", { coin: "ETH", side: "long", marginUsd: 20, leverage: 2 });
  assert.match(opens.data, /did not say which keys/);
});

test("slicing saves nothing: each slice is weighed for closing all the position through the book", async () => {
  const thin = (mid) => ({ coin: "BTC", time: NOW, levels: [1, -1].map((dir) => Array.from({ length: 20 }, (_, i) => ({ px: String(Math.round(mid * (1 - (dir * (i + 1) * 6) / 10_000))), sz: i < 19 ? "0.03" : "5", n: 1 }))) });
  const { tool, venue } = await setup({
    holder: { dexes: { "": state(60_000, 60_000) } },
    mandate: { maxLossUsd: 100 },
    wrap: (v) => async (url, init) => (init?.body && JSON.parse(init.body).type === "l2Book" ? new Response(JSON.stringify(thin(BTC)), { status: 200 }) : v.fetch(url, init)),
  });
  let notional = 0;
  let refused = null;
  for (let i = 0; i < 60 && !refused; i += 1) {
    const p = await tool("preview_order", { coin: "BTC", side: "long", coins: 0.01, leverage: 5, sl: Math.round(BTC * 0.999) });
    if (p.error) refused = typeof p.data === "string" ? p.data : p.data.refused;
    else {
      assert.equal((await tool("execute_preview", { previewId: p.data.previewId })).data.ok, true);
      notional += 0.01 * BTC;
    }
  }
  /* The notional ceiling (20 × the loss budget) cuts slicing first; the way out stays counted either way. */
  assert.match(refused, /loss budget left|of notional/);
  const held = venue.accounts[OWNER].dexes[""].assetPositions[0].position;
  /* What closing all of it would cost through these bids, on top of the stop's own loss, fits what was signed. */
  let left = Math.abs(Number(held.szi));
  let cost = 0;
  for (const l of thin(BTC).levels[0]) {
    const take = Math.min(left, Number(l.sz));
    cost += take * (BTC - Number(l.px));
    left -= take;
  }
  assert.ok(cost + 0.001 * notional <= 100, `sweep $${cost.toFixed(2)} + stop $${(0.001 * notional).toFixed(2)}`);
});

test("a cross position past its stops: their cover does not shrink, no stop anywhere moves away; a stop on all of it goes", async () => {
  const held = () => ({
    dexes: { "": state(5_000, 3_000, [position("BTC", 1, BTC, { type: "cross", leverage: 5, liquidation: BTC * 0.8 }), position("ETH", 0.5, priceOf("ETH"), { leverage: 2, liquidation: priceOf("ETH") * 0.6 })]) },
    orders: { "": [order("BTC", 70, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0.5, triggerPx: Math.round(BTC * 0.97), orderType: "Stop Market", reduceOnly: true }), order("ETH", 71, { side: "A", limitPx: Math.round(priceOf("ETH") * 0.5), sz: 0.5, triggerPx: Math.round(priceOf("ETH") * 0.99), orderType: "Stop Market", reduceOnly: true })] },
  });
  const { tool, venue } = await setup({ holder: held(), mandate: { maxLossUsd: 1_000 } });
  assert.deepEqual((await tool("get_mandate")).data.positionsUnbounded, ["BTC"]);
  const cancel = await tool("preview_cancel", { coin: "BTC", oid: 70 });
  assert.match(cancel.data, /does not let that cover shrink/);
  const wider = await tool("preview_protection", { coin: "ETH", sl: Math.round(priceOf("ETH") * 0.9) });
  assert.match(wider.data, /no stop moves away/);
  const whole = await tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.999) });
  assert.equal(whole.error, false, JSON.stringify(whole.data));
  assert.equal(venue.sent.length, 0);
});

test("polling get_mandate spends at most half the reserve and keeps the Guard every 15 s at most: a close already previewed goes", async () => {
  /* No liquidation price: the Guard can never stand, each look would read again. */
  const { tool, venue, tick, hl } = await setup({ holder: { fills: [{ ...lossOn("BTC", 0), dir: "Open Long", closedPnl: "0", startPosition: "0" }], dexes: { "": state(1_000, 1_000, [position("BTC", 0.002, BTC, { type: "isolated", leverage: 2, margin: 108 })]) } }, budget: 600 });
  const close = await tool("preview_close", { coin: "BTC" });
  for (let i = 0; i < 30; i += 1) {
    await tool("get_mandate");
    tick(1_000);
  }
  assert.ok(hl.spent() <= 750, `spent ${hl.spent()}`);
  const done = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(done.data.ok, true, JSON.stringify(done.data));
  assert.equal(venue.sent.at(-1).action.orders[0].r, true);
});

test("a close stopped by a read before anything went leaves its preview standing, and says when to ask again", async () => {
  let fail = false;
  const { tool, venue } = await setup({
    holder: { dexes: { "": state(1_000, 1_000, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]) } },
    wrap: (v) => async (url, init) => {
      const body = JSON.parse(init.body ?? "{}");
      if (fail && (body.type === "metaAndAssetCtxs" || body.type === "clearinghouseState") && !String(url).endsWith("/exchange")) return new Response("bad gateway", { status: 502 });
      return v.fetch(url, init);
    },
  });
  const close = await tool("preview_close", { coin: "BTC" });
  fail = true;
  const first = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(first.error, true);
  assert.equal(venue.sent.length, 0);
  fail = false;
  const again = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(again.data.ok, true, JSON.stringify(again.data));
});

test("a stop or take-profit on the position replaces those that stood — as Hyperliquid lists them, sized — the Guard stays", async () => {
  const GUARD = "0x72786e6775617264aabbccddeeff0100";
  const size = 0.002;
  const stop = (oid, trigger, type = "Stop Market", cloid = null) => order("BTC", oid, { side: "A", limitPx: Math.round(BTC * 0.5), sz: size, triggerPx: trigger, orderType: type, reduceOnly: true, cloid });
  const { tool, venue, me } = await setup({ holder: { dexes: { "": state(1_000, 900, [position("BTC", size, BTC, { leverage: 2, liquidation: 60_000 })]) }, orders: { "": [stop(50, Math.round(BTC * 0.9), "Stop Market", GUARD), stop(51, Math.round(BTC * 0.97)), stop(52, Math.round(BTC * 1.2), "Take Profit Market")] } } });
  const p = await tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.98) });
  const done = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(done.data.ok, true, JSON.stringify(done.data));
  assert.deepEqual(done.data.replaced, [51]);
  const left = me.orders[""].map((o) => o.oid);
  assert.ok(left.includes(50), "the Guard stays");
  assert.ok(left.includes(52), "a take-profit stays when only the stop was asked");
  assert.ok(!left.includes(51), "the old stop went");
  assert.ok(venue.sent.findIndex((s) => s.action.type === "order") < venue.sent.findIndex((s) => s.action.type === "cancel"), "the new one first");
});

test("a new stop and TP on the position leave a ladder, a stop for part of it and a bracket waiting alone; the old one left is said", async () => {
  const size = 0.002;
  const exit = (oid, trigger, sz, type = "Stop Market") => order("BTC", oid, { side: "A", limitPx: Math.round(BTC * 0.5), sz, triggerPx: trigger, orderType: type, reduceOnly: true });
  const leg = exit(61, Math.round(BTC * 0.7), size);
  const parent = { ...order("BTC", 60, { side: "B", limitPx: Math.round(BTC * 0.8), sz: size }), children: [leg] };
  const holder = () => ({ dexes: { "": state(1_000, 900, [position("BTC", size, BTC, { leverage: 2, liquidation: 60_000 })]) }, orders: { "": [exit(51, Math.round(BTC * 0.97), size), exit(52, Math.round(BTC * 1.1), size, "Take Profit Market"), exit(53, Math.round(BTC * 0.96), size / 2), exit(54, Math.round(BTC * 1.2), size / 2, "Take Profit Market"), exit(55, Math.round(BTC * 1.3), size / 2, "Take Profit Market"), parent, leg] } });
  const { tool, venue, me } = await setup({ holder: holder() });
  const p = await tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.98), tp: Math.round(BTC * 1.05) });
  const done = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(done.data.ok, true, JSON.stringify(done.data));
  assert.deepEqual(done.data.replaced.sort(), [51, 52]);
  const left = me.orders[""].map((o) => o.oid);
  for (const oid of [53, 54, 55, 60, 61]) assert.ok(left.includes(oid), `${oid} stays`);
  assert.equal(venue.sent.filter((s) => s.action.type === "cancel").length, 1, "one cancel: nothing is cancelled twice");

  const stuck = await setup({ holder: holder() });
  const q = await stuck.tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.98) });
  stuck.venue.refuse.push({ when: (a) => a.type === "cancel", words: "Cannot cancel this order right now." });
  const said = await stuck.tool("execute_preview", { previewId: q.data.previewId });
  assert.equal(said.data.ok, false);
  assert.match(said.data.left.words, /still listed/);
  assert.ok(stuck.me.orders[""].some((o) => o.oid === 51) && stuck.me.orders[""].some((o) => Number(o.triggerPx) === Math.round(BTC * 0.98)), "the new one stands beside it");
});

test("a bracket's stop put back after a refusal goes beside what stands: an older stop nearer than it is not moved away", async () => {
  const older = Math.round(BTC * 0.99);
  const { tool, venue, me } = await setup({
    holder: { dexes: { "": state(20_000, 19_000, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]) }, orders: { "": [order("BTC", 51, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0.002, triggerPx: older, orderType: "Stop Market", reduceOnly: true })] } },
    wrap: (v, acct) => async (url, init) => {
      const answer = await v.fetch(url, init);
      if (!String(url).endsWith("/exchange")) return answer;
      const body = JSON.parse(init.body);
      if (body.action.type !== "order" || body.action.grouping !== "normalTpsl") return answer;
      const said = await answer.json();
      said.response.data.statuses[1] = { error: "Invalid TP/SL price." };
      acct.orders[""] = (acct.orders[""] ?? []).filter((o) => o.oid === 51);
      return new Response(JSON.stringify(said), { status: 200 });
    },
  });
  const p = await tool("preview_order", { coin: "BTC", side: "long", riskUsd: 30, sl: Math.round(BTC * 0.98), leverage: 2 });
  assert.equal(p.error, false, JSON.stringify(p.data));
  const r = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(r.data.repair.stop, "placed again", JSON.stringify(r.data));
  assert.equal(venue.sent.filter((s) => s.action.type === "cancel").length, 0);
  assert.ok(me.orders[""].some((o) => o.oid === 51), "the older stop stands");
});

test("an order that only reduces carries no bracket: it says so instead of dropping it", async () => {
  const { tool } = await setup({ holder: { dexes: { "": state(1_000, 900, [position("BTC", 0.01, BTC, { leverage: 2, liquidation: 60_000 })]) } } });
  const p = await tool("preview_order", { coin: "BTC", side: "short", coins: 0.005, sl: Math.round(BTC * 1.02) });
  assert.equal(p.error, true);
  assert.match(p.data.refused, /preview_protection/);
});

test("the history is asked only from the last rows; a long one is read over several looks, then counted whole", async () => {
  const funding = Array.from({ length: 3_000 }, (_, i) => ({ time: NOW - 2_500_000 + i * 800, delta: { type: "funding", coin: "BTC", usdc: i === 2_800 ? "-40" : "0" } }));
  const { tool, venue } = await setup({ holder: { funding } });
  const long = await tool("get_mandate");
  assert.match(long.data.budgetProblem, /long and still being read/);
  const whole = (await tool("get_mandate")).data;
  assert.equal(whole.budgetProblem, undefined, JSON.stringify(whole.budgetProblem));
  assert.equal(whole.lostSinceSignedUsd, 40);
  const asked = () => venue.asked.filter((b) => b.type === "userFunding").map((b) => b.startTime);
  const before = asked().length;
  await tool("get_mandate");
  const later = asked().slice(before);
  assert.ok(later.length > 0 && later.every((from) => from > NOW - 500_000), "a look does not read from the start again");
});

test("each position held carries its own way out in the budget: orders across markets on thin bids cannot add up past it", async () => {
  /* Bids thin enough that a way out costs more than a twentieth of what it closes: the loss budget binds before the notional ceiling. */
  const thinBids = (coin, mid) => ({ coin, time: NOW, levels: [Array.from({ length: 20 }, (_, i) => ({ px: String(mid * (1 - (0.0002 + i * 0.025))), sz: String(i < 19 ? (100 / mid) : (500_000 / mid)), n: 1 })), Array.from({ length: 20 }, (_, i) => ({ px: String(mid * (1 + 0.0001 + i * 0.0001)), sz: String(500_000 / mid), n: 1 }))] });
  const coins = ["ETH", "SOL", "BTC"];
  const { tool } = await setup({
    holder: { dexes: { "": state(60_000, 60_000) } },
    mandate: { maxLossUsd: 100, markets: coins },
    wrap: (v) => async (url, init) => {
      const body = init?.body ? JSON.parse(init.body) : {};
      return body.type === "l2Book" ? new Response(JSON.stringify(thinBids(body.coin, priceOf(body.coin))), { status: 200 }) : v.fetch(url, init);
    },
  });
  let opened = 0;
  for (const coin of coins) {
    const price = priceOf(coin);
    const p = await tool("preview_order", { coin, side: "long", coins: 600 / price, leverage: 1, sl: price * 0.999 });
    if (p.error) continue;
    assert.equal((await tool("execute_preview", { previewId: p.data.previewId })).data.ok, true);
    opened += 1;
  }
  assert.ok(opened < coins.length, "the budget sees every way out");
  const m = (await tool("get_mandate")).data;
  assert.ok(m.atRiskNowUsd > 30 * opened, `at risk ${m.atRiskNowUsd} on ${opened}`);
});

test("a stop refused while its entry filled goes on again at once; refused again, what the order opened is closed — in the receipt", async () => {
  const run = async (refuseAgain) => {
    const { tool, venue, me } = await setup({
      wrap: (v, acct) => async (url, init) => {
        const answer = await v.fetch(url, init);
        if (!String(url).endsWith("/exchange")) return answer;
        const body = JSON.parse(init.body);
        if (body.action.type !== "order" || body.action.grouping !== "normalTpsl") return answer;
        const said = await answer.json();
        said.response.data.statuses[1] = { error: "Invalid TP/SL price." };
        acct.orders[""] = (acct.orders[""] ?? []).filter((o) => o.orderType !== "Stop Market");
        return new Response(JSON.stringify(said), { status: 200 });
      },
    });
    if (refuseAgain) venue.refuse.push({ when: (a) => a.type === "order" && a.grouping === "positionTpsl", words: "Invalid TP/SL price." });
    const p = await tool("preview_order", { coin: "BTC", side: "long", riskUsd: 40, sl: Math.round(BTC * 0.98), leverage: 2 });
    const r = await tool("execute_preview", { previewId: p.data.previewId });
    return { r, me };
  };
  const placed = await run(false);
  assert.equal(placed.r.data.repair.stop, "placed again", JSON.stringify(placed.r.data));
  const closed = await run(true);
  assert.equal(closed.r.data.repair.stop, "refused again");
  assert.match(closed.r.data.repair.closed, /was closed/);
  assert.deepEqual(closed.me.dexes[""].assetPositions, []);
});

test("a stop on the wrong side of the mark or the book is refused before anything opens", async () => {
  const { tool, venue } = await setup({
    wrap: (v) => async (url, init) => {
      const body = init?.body ? JSON.parse(init.body) : {};
      if (body.type !== "l2Book") return v.fetch(url, init);
      const answer = await (await v.fetch(url, init)).json();
      const shift = (l) => ({ ...l, px: String(Number(l.px) * 0.99) });
      return new Response(JSON.stringify({ ...answer, levels: answer.levels.map((side) => side.map(shift)) }), { status: 200 });
    },
  });
  const p = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 40, leverage: 2, sl: Math.round(BTC * 0.995) });
  assert.equal(p.error, true);
  assert.match(p.data.refused, /wrong side/);
  assert.equal(venue.sent.length, 0);
});

test("a failed read of the account is said, not taken for no position: a reduce-only order, with the position standing", async () => {
  let fails = 0;
  const { tool } = await setup({
    holder: { dexes: { "": state(5_000, 4_000, [position("BTC", 0.5, BTC, { leverage: 5, liquidation: BTC * 0.6 })]) } },
    wrap: (v) => async (url, init) => {
      const body = init?.body ? JSON.parse(init.body) : {};
      if (fails > 0 && body.type === "clearinghouseState") {
        fails -= 1;
        return new Response("bad gateway", { status: 502 });
      }
      return v.fetch(url, init);
    },
  });
  fails = 1;
  const p = await tool("preview_order", { coin: "BTC", side: "short", type: "stop", trigger: Math.round(BTC * 0.99), coins: 0.5, reduceOnly: true });
  assert.equal(p.error, true);
  assert.doesNotMatch(JSON.stringify(p.data), /NO_POSITION|No position/);
  assert.match(JSON.stringify(p.data), /502|answer/);
});

test("a market order that reduces is a way out at execute and, on a spent budget, at preview: the reserve carries it", async () => {
  const { tool, venue, hl } = await setup({ holder: { dexes: { "": state(5_000, 4_000, [position("BTC", 0.5, BTC, { leverage: 5, liquidation: BTC * 0.6 })]) } }, budget: 600 });
  const early = await tool("preview_order", { coin: "BTC", side: "short", coins: 0.1 });
  assert.equal(early.error, false, JSON.stringify(early.data));
  for (let i = 0; i < 40; i += 1) if ((await tool("get_recent_trades", { coin: "BTC" })).error) break;
  assert.ok(hl.spent() > 580);
  const late = await tool("preview_order", { coin: "BTC", side: "short", coins: 0.05 });
  assert.equal(late.error, false, JSON.stringify(late.data));
  const done = await tool("execute_preview", { previewId: early.data.previewId });
  assert.equal(done.data.ok, true, JSON.stringify(done.data));
  assert.equal(venue.sent.at(-1).action.orders[0].r, true);
});

test("looks at the history side by side, one failing half way, lose no loss already counted", async () => {
  const rows = Array.from({ length: 1_400 }, (_, i) => ({ time: NOW - 3_000_000 + i * 1_000, delta: { type: "funding", coin: "BTC", usdc: i === 1_100 ? "-90" : "0" } }));
  let failOn = -1;
  let asks = 0;
  const { tool } = await setup({
    holder: { funding: rows },
    wrap: (v) => async (url, init) => {
      const body = init?.body ? JSON.parse(init.body) : {};
      if (body.type === "userFunding" && ++asks === failOn) return new Response("bad gateway", { status: 502 });
      return v.fetch(url, init);
    },
  });
  assert.equal((await tool("get_mandate")).data.lostSinceSignedUsd, 90);
  failOn = asks + 1;
  await tool("get_mandate");
  assert.equal((await tool("get_mandate")).data.lostSinceSignedUsd, 90);
});

test("the size shown is the size sent: a size from a risk does not grow as the price nears the stop — it is refused when it no longer fits", async () => {
  const { tool, venue } = await setup({ holder: { dexes: { "": state(50_000, 50_000) } }, mandate: { maxLossUsd: 500 } });
  const stop = Math.round(BTC * 0.99);
  const p = await tool("preview_order", { coin: "BTC", side: "long", riskUsd: 90, sl: stop, leverage: 5 });
  assert.equal(p.error, false, JSON.stringify(p.data));
  venue.setPrice("BTC", stop + 25);
  const r = await tool("execute_preview", { previewId: p.data.previewId });
  venue.setPrice("BTC", BTC);
  const sent = venue.sent.find((s) => s.action.type === "order");
  if (sent) assert.equal(sent.action.orders[0].s, p.data.quote.size);
  else assert.equal(r.data.ok, false);
});

test("a stop at or nearer than what it replaces goes by its place: the first one on a cross position, one trailing a winner — on a spent budget and an unread history too", async () => {
  const flag = { down: false };
  const cross = await setup({ holder: { dexes: { "": state(20_000, 10_000, [position("BTC", 0.5, BTC, { type: "cross", leverage: 5, liquidation: BTC * 0.8 }), position("ETH", 5, priceOf("ETH"), { type: "cross", leverage: 5, liquidation: priceOf("ETH") * 0.8 })]) } } });
  for (const [coin, price] of [["BTC", BTC], ["ETH", priceOf("ETH")]]) assert.equal((await cross.tool("preview_protection", { coin, sl: Math.round(price * 0.95) })).error, false, coin);

  const entry = Math.round(BTC * 0.8);
  const winner = await setup({
    holder: { fills: [lossOn("BTC", 100)], dexes: { "": state(20_000, 10_000, [position("BTC", 0.5, entry, { leverage: 5, liquidation: entry * 0.8 })]) }, orders: { "": [order("BTC", 90, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0.5, triggerPx: Math.round(BTC * 0.85), orderType: "Stop Market", reduceOnly: true })] } },
    wrap: (v) => async (url, init) => (flag.down && JSON.parse(init.body ?? "{}").type === "userFillsByTime" ? new Response("bad gateway", { status: 502 }) : v.fetch(url, init)),
  });
  flag.down = true;
  const trail = await winner.tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.95) });
  assert.equal(trail.error, false, JSON.stringify(trail.data));
  const done = await winner.tool("execute_preview", { previewId: trail.data.previewId });
  assert.equal(done.data.ok, true, JSON.stringify(done.data));
  assert.deepEqual(done.data.replaced, [90]);
  const away = await winner.tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.7) });
  assert.equal(away.error, true, "a stop moved away needs the budget, still");
});

test("a failed read inside the send leaves the preview standing: a way out asked again goes", async () => {
  let reads = -1;
  const { tool, venue } = await setup({
    holder: { dexes: { "": state(5_000, 4_000, [position("BTC", 0.5, BTC, { leverage: 5, liquidation: BTC * 0.6 })]) } },
    wrap: (v) => async (url, init) => {
      const body = JSON.parse(init.body ?? "{}");
      if (reads >= 0 && body.type === "clearinghouseState" && ++reads === 2) return new Response("bad gateway", { status: 502 });
      return v.fetch(url, init);
    },
  });
  const p = await tool("preview_order", { coin: "BTC", side: "short", type: "limit", price: Math.round(BTC * 1.01), coins: 0.5, reduceOnly: true });
  assert.equal(p.error, false, JSON.stringify(p.data));
  reads = 0;
  const first = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(first.error, true);
  assert.equal(venue.sent.length, 0);
  const again = await tool("execute_preview", { previewId: p.data.previewId });
  assert.equal(again.data.ok, true, JSON.stringify(again.data));
});

test("more fills since the mandate than Hyperliquid serves: the loss cannot be counted, nothing opens, a way out still goes", async () => {
  const fills = Array.from({ length: 10_050 }, (_, i) => ({ ...lossOn("BTC", 0), time: NOW - 2_500_000 + i * 100, tid: i + 10, fee: "0", closedPnl: "0" }));
  const { tool } = await setup({ holder: { fills, dexes: { "": state(1_000, 1_000, [position("BTC", 0.002, BTC, { leverage: 2, liquidation: 60_000 })]) } } });
  let last = null;
  for (let i = 0; i < 3; i += 1) last = (await tool("get_mandate")).data;
  assert.match(last.budgetProblem, /new mandate/);
  assert.equal((await tool("preview_order", { coin: "ETH", side: "long", marginUsd: 20, leverage: 2 })).error, true);
  assert.equal((await tool("preview_close", { coin: "BTC" })).error, false);
});

test("a gain is no cushion: adds on a position in gain are weighed from the price now, and a stop that gives the gain back is weighed", async () => {
  const entry = Math.round(BTC * 0.6);
  const old = () => ({ dexes: { "": state(100_000, 60_000, [position("BTC", 1, entry, { type: "cross", leverage: 3, liquidation: entry * 0.4 })]) }, orders: { "": [order("BTC", 80, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 1, triggerPx: Math.round(BTC * 0.95), orderType: "Stop Market", reduceOnly: true })] } });
  const { tool, venue } = await setup({ holder: old(), mandate: { maxLossUsd: 200 } });
  const m = (await tool("get_mandate")).data;
  assert.ok(m.atRiskNowUsd > 5_000, `the 5% to the stop stands at risk: ${m.atRiskNowUsd}`);
  const add = await tool("preview_order", { coin: "BTC", side: "long", riskUsd: 90, sl: Math.round(BTC * 0.95), leverage: 3 });
  assert.equal(add.error, true);
  assert.match(add.data.refused, /loss budget left/);
  const away = await tool("preview_protection", { coin: "BTC", sl: Math.round(entry * 1.01) });
  assert.equal(away.error, true);
  assert.match(away.data, /raise what BTC may lose/);
  const trail = await tool("preview_protection", { coin: "BTC", sl: Math.round(BTC * 0.98) });
  assert.equal(trail.error, false, JSON.stringify(trail.data));
  assert.equal(venue.sent.length, 0);
});

test("the long lists weigh what they carry: a page of fills is not 20", async () => {
  const fills = Array.from({ length: 2_000 }, (_, i) => ({ ...lossOn("BTC", 0), time: NOW - 2_500_000 + i * 100, tid: i + 10 }));
  const { hl } = await setup({ holder: { fills } });
  await hl.info({ type: "userFillsByTime", user: OWNER, startTime: NOW - 3_000_000 });
  assert.equal(hl.spent(), 120);
});

test("a repair looks at what covers all the position, and says when a close filled only in part", async () => {
  const refusing = (v, acct) => async (url, init) => {
    const answer = await v.fetch(url, init);
    if (!String(url).endsWith("/exchange")) return answer;
    const body = JSON.parse(init.body);
    if (body.action.type !== "order") return answer;
    const said = await answer.json();
    if (body.action.grouping === "normalTpsl") {
      said.response.data.statuses[1] = { error: "Invalid TP/SL price." };
      acct.orders[""] = (acct.orders[""] ?? []).filter((o) => o.oid === 77);
    } else if (body.action.orders[0].r && said.response?.data?.statuses?.[0]?.filled) said.response.data.statuses[0].filled.totalSz = "0.0001";
    return new Response(JSON.stringify(said), { status: 200 });
  };
  const sl = Math.round(BTC * 0.98);
  const oldStop = order("BTC", 77, { side: "A", limitPx: Math.round(BTC * 0.5), sz: 0.001, triggerPx: sl, orderType: "Stop Market", reduceOnly: true });
  const holder = () => ({ dexes: { "": state(20_000, 10_000, [position("BTC", 0.001, BTC, { leverage: 2, liquidation: 60_000 })]) }, orders: { "": [oldStop] } });
  const covered = await setup({ holder: holder(), wrap: refusing });
  const p = await covered.tool("preview_order", { coin: "BTC", side: "long", coins: 0.01, leverage: 2, sl });
  assert.equal(p.error, false, JSON.stringify(p.data));
  assert.equal((await covered.tool("execute_preview", { previewId: p.data.previewId })).data.repair.stop, "placed again", "the old stop covers its own size only");

  const partly = await setup({ wrap: refusing });
  partly.venue.refuse.push({ when: (a) => a.type === "order" && a.grouping === "positionTpsl", words: "Invalid TP/SL price." });
  const q = await partly.tool("preview_order", { coin: "BTC", side: "long", coins: 0.01, leverage: 2, sl });
  const r = await partly.tool("execute_preview", { previewId: q.data.previewId });
  assert.equal(r.data.repair.closed, null, JSON.stringify(r.data.repair));
  assert.match(r.data.repair.problem, /only in part/);
});

test("Hyperliquid's clock counts: nothing opens before the mandate starts by it, nothing past its end by it", async () => {
  const atVenue = (ms) => (v) => async (url, init) => {
    const answer = await v.fetch(url, init);
    if (init?.body && JSON.parse(init.body).type === "clearinghouseState") return new Response(JSON.stringify({ ...(await answer.json()), time: ms }), { status: 200 });
    return answer;
  };
  const early = await setup({ mandate: { issuedAt: NOW + 240_000 }, wrap: atVenue(NOW) });
  const p = await early.tool("preview_order", { coin: "BTC", side: "long", marginUsd: 20, leverage: 2 });
  assert.match(p.data.refused, /starts later/);
  const late = await setup({ mandate: { validUntil: NOW + 3_600_000 }, wrap: atVenue(NOW + 3_700_000) });
  await late.tool("get_mandate");
  assert.match((await late.tool("preview_order", { coin: "BTC", side: "long", marginUsd: 20, leverage: 2 })).data, /mandate has ended/);
});

test("candles weigh what is asked before they go: parallel reads stop at the budget", async () => {
  const { weightOf } = await import("../src/hl.ts");
  assert.equal(weightOf({ type: "candleSnapshot", req: { interval: "1m", startTime: 0, endTime: 30_000_000 } }), 28);
  assert.equal(weightOf({ type: "candleSnapshot", req: { interval: "1h", startTime: 0, endTime: 1 } }), 20);
});

test("a stdout gone mid-call does not kill the server: what runs goes on to its end", async () => {
  const { serveStdio } = await import("../src/stdio.ts");
  const { PassThrough, Writable } = await import("node:stream");
  const input = new PassThrough();
  let finished = false;
  const output = new Writable({ write: (_chunk, _encoding, done) => done(new Error("EPIPE: broken pipe, write")) });
  const server = { handle: async () => { await new Promise((resolve) => setTimeout(resolve, 20)); finished = true; return { jsonrpc: "2.0", id: 1, result: {} }; } };
  const ended = serveStdio(server, input, output);
  input.write('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
  input.write('{"jsonrpc":"2.0","id":2,"method":"ping"}\n');
  input.end();
  await ended;
  assert.equal(finished, true);
});

test("a stop's exit fee is its market's: a HIP-3 dex's rate counts in what stands at risk", () => {
  const p = { coin: "xyz:GOLD", size: 10, entry: 100, margin: 500, leverage: 2, marginMode: "isolated", stops: [{ trigger: 100, size: null }] };
  const rates = (coin) => (coin.includes(":") ? 0.0011 : 0.00065);
  assert.ok(Math.abs(openRisk(() => true, [p], [], rates).usd - 1.1) < 1e-9);
  assert.ok(Math.abs(openRisk(() => true, [p], [], 0.00065).usd - 0.65) < 1e-9);
});

test("the schema: a field an object inherits is no field of a tool", () => {
  const schema = { type: "object", properties: { coin: { type: "string" } }, additionalProperties: false };
  assert.match(checkValue(schema, JSON.parse('{"constructor":"x"}')), /not a field/);
  assert.match(checkValue(schema, JSON.parse('{"__proto__":"x"}')), /not a field/);
  assert.equal(checkValue(schema, { coin: "BTC" }), null);
});
