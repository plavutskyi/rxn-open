/**
 * Stage 1 — every read tool on recorded Hyperliquid answers (`venue.mjs`): what it says, how it counts, how it fails.
 * No network, no key; nothing is ever sent to `/exchange`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

const { buildServer } = await import("../src/server.ts");
const { createHl, WeightSpentError } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { recordedVenue, account, state, position, order, OWNER, NOW, priceOf } = await import("./venue.mjs");

const TRADER = "0x00000000000000000000000000000000000000aa";
const WHALE = "0x00000000000000000000000000000000000000bb";
const GUARD_CLOID = "0x72786e6775617264aabbccddeeff0100";

function accounts() {
  return {
    [OWNER.address]: account({ mode: OWNER.userAbstraction, dexes: { "": OWNER.clearinghouseState, xyz: OWNER.clearinghouseState }, spot: OWNER.spotClearinghouseState }),
    [TRADER]: account({
      dexes: {
        "": state(2_400, 1_500, [position("BTC", 0.01, 108_000, { leverage: 5, liquidation: 87_500, margin: 216, pnl: 12.5 })]),
        xyz: state(900, 400, [position("xyz:TSLA", -2, 430, { type: "cross", leverage: 3, liquidation: 465 })], "40.0"),
      },
      orders: {
        "": [order("BTC", 11, { side: "A", limitPx: 80_000, sz: 0.01, triggerPx: 91_650, orderType: "Stop Market", reduceOnly: true, positionTpsl: true, cloid: GUARD_CLOID }), order("BTC", 12, { side: "B", limitPx: 100_000, sz: 0.01 })],
      },
    }),
    // Unified with positions on two dexes (mainnet shapes of 1.11): USDC counted once, not once a dex.
    [WHALE]: account({
      mode: "unifiedAccount",
      dexes: { "": state(118_379.66, 0, [position("BTC", 1, 100_000, { leverage: 2, liquidation: 60_000, margin: 89_074.59 })]), xyz: state(38_945.68, 0, [position("xyz:SP500", 1, 7_600, { leverage: 2, liquidation: 4_000, margin: 38_945.68 })]) },
      spot: { balances: [{ coin: "USDC", token: 0, total: "277959.32725601", hold: "158932.046672", entryNtl: "0.0" }], tokenToAvailableAfterMaintenance: [[0, "149939.05222701"]] },
    }),
  };
}

function rxn(options = {}) {
  const venue = recordedVenue({ accounts: accounts(), ...options.venue });
  const server = buildServer({ network: options.network ?? "mainnet", hl: createHl({ network: options.network ?? "mainnet", fetch: venue.fetch, now: () => NOW, budget: options.budget ?? 1e9 }), now: () => NOW, paywall: options.paywall ?? null });
  const session = newSession("t");
  const tool = async (name, args = {}) => {
    const answer = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session);
    const result = answer.result;
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text, meta: result._meta };
  };
  return { venue, tool };
}

test("list_markets: every live market of every dex, delisted ones left out, by class with counts; a class, a dex, a search", async () => {
  const { tool, venue } = rxn();
  const all = await tool("list_markets", { limit: 100 });
  const coins = all.data.markets.map((m) => m.coin);
  const many = await tool("list_markets", { limit: 101 });
  assert.equal(many.error, true, "at most 100 a call: a list a chat can hold");
  assert.match(many.data, /at most 100/);
  assert.ok(coins.includes("BTC") && coins.includes("xyz:TSLA") && coins.includes("io:OAI"));
  assert.ok(!coins.includes("MATIC") && !coins.includes("xyz:OLDCO"), "delisted markets are not listed");
  assert.equal(coins[0], "BTC", "the busiest first");
  assert.equal(all.data.classes.stocks.markets, 4, "TSLA, NVDA, io:SNDK, para:CRDO");
  const btc = all.data.markets[0];
  assert.deepEqual([btc.class, btc.dex, btc.rxnMaxLeverage, btc.rxnFeeBps.taker, btc.rxnFeeBps.postOnly], ["crypto", "hyperliquid", 40, 2, 0]);
  const stocks = await tool("list_markets", { class: "stocks" });
  assert.deepEqual(stocks.data.markets.map((m) => m.coin).sort(), ["io:SNDK", "para:CRDO", "xyz:NVDA", "xyz:TSLA"]);
  const tesla = await tool("list_markets", { search: "tesla" });
  assert.equal(tesla.data.markets[0].coin, "xyz:TSLA");
  assert.equal(tesla.data.markets[0].growthMode, true);
  assert.equal(tesla.data.markets[0].rxnFeeBps.taker, 0.5, "0.5 bps on a HIP-3 market in growth mode");
  assert.deepEqual((await tool("list_markets", { dex: "hyperliquid" })).data.markets.map((m) => m.coin), ["BTC", "ETH", "HYPE", "SOL", "kPEPE"]);
  assert.ok(!venue.asked.some((b) => /exchange/.test(JSON.stringify(b))));
});

test("screen_markets: the screener's own views — volume, movers (both ways, or up / down), funding, equities; floors", async () => {
  const { tool } = rxn();
  const volume = await tool("screen_markets", {});
  assert.equal(volume.data.rows[0].coin, "BTC");
  const movers = await tool("screen_markets", { view: "movers", limit: 50 });
  const moves = movers.data.rows.map((r) => Math.abs(r.change24hPct));
  assert.deepEqual(moves, [...moves].sort((a, b) => b - a), "largest move first, either way");
  assert.ok(movers.data.rows.every((r) => r.volume24hUsd >= 1_000_000), "movers trade $1M+ a day");
  const down = await tool("screen_markets", { view: "movers", direction: "down", limit: 50 });
  assert.ok(down.data.rows[0].change24hPct <= down.data.rows.at(-1).change24hPct);
  const equities = await tool("screen_markets", { view: "equities", limit: 50 });
  assert.ok(equities.data.rows.every((r) => r.class === "stocks" || r.class === "indices"));
  const floors = await tool("screen_markets", { minVolumeUsd: 500_000_000, limit: 50 });
  assert.ok(floors.data.rows.every((r) => r.volume24hUsd >= 500_000_000));
  /* Depth is a paid call: while paid calls are off the tool neither offers it nor speaks of it. */
  const deep = await tool("screen_markets", { depth: true });
  assert.equal(deep.error, true);
  assert.match(deep.data, /depth is not a field/);
});

test("get_market: price, day, open interest, funding with its next hour, leverage, spread, and both fees — Hyperliquid's on HIP-3 as it is there", async () => {
  const { tool } = rxn();
  const btc = (await tool("get_market", { coin: "BTC" })).data;
  assert.equal(btc.price, priceOf("BTC"));
  assert.equal(btc.fundingHourlyPct, 0.00125);
  assert.equal(btc.nextFunding, "2026-11-03T16:00:00.000Z");
  assert.ok(btc.spreadBps > 0 && btc.spreadBps < 5);
  assert.deepEqual([btc.fees.hyperliquidTakerPct, btc.fees.rxnTakerPct, btc.fees.rxnPostOnlyPct], [0.045, 0.02, 0]);
  const tsla = (await tool("get_market", { coin: "xyz:tsla" })).data;
  assert.equal(tsla.coin, "xyz:TSLA", "found whatever the case");
  assert.equal(tsla.fees.hyperliquidTakerPct, 0.009, "growth mode: a tenth, the deployer's share on top (0.045% × 0.1 × 2)");
  assert.equal(tsla.fees.rxnTakerPct, 0.005);
  const missing = await tool("get_market", { coin: "NOPE" });
  assert.equal(missing.error, true);
  assert.match(missing.data, /list_markets/);
});

test("get_order_book and get_recent_trades: levels, spread, depth within 0.5/1/2 %; trades newest first with buy and sell volume", async () => {
  const { tool } = rxn();
  const book = (await tool("get_order_book", { coin: "ETH", levels: 5 })).data;
  assert.equal(book.bids.length, 5);
  assert.ok(book.bids[0].price < book.asks[0].price);
  assert.ok(book.depthUsd.within2Pct.bids >= book.depthUsd.within1Pct.bids && book.depthUsd.within1Pct.bids >= book.depthUsd["within0.5Pct"].bids);
  const trades = (await tool("get_recent_trades", { coin: "ETH", limit: 9 })).data;
  assert.equal(trades.trades.length, 9);
  assert.ok(trades.buyUsd > trades.sellUsd, "two of three recorded trades are buys");
  assert.ok(trades.trades[0].time > trades.trades[8].time);
});

test("get_candles: the count asked, newest last; past 500 is history — while paid calls are off the tool offers 500 and says so", async () => {
  const { tool } = rxn();
  const candles = (await tool("get_candles", { coin: "BTC", interval: "1h", count: 48 })).data;
  assert.equal(candles.candles.length, 48);
  assert.ok(candles.candles[0].time < candles.candles[47].time);
  /* The engine keeps a candle's time in seconds, as the chart wants it: the tool says the real moment. */
  assert.ok(Math.abs(Date.parse(candles.candles[47].time) - NOW) < 2 * 3_600_000, candles.candles[47].time);
  const long = await tool("get_candles", { coin: "BTC", interval: "1m", count: 2000 });
  assert.equal(long.error, true);
  assert.match(long.data, /count must be at most 500/);
});

test("get_funding: now per hour, 8 h and year, the next payment, predicted on three venues with the widest gap, history stats and open interest", async () => {
  const { tool } = rxn();
  const f = (await tool("get_funding", { coin: "BTC", hours: 48 })).data;
  assert.deepEqual([f.now.hourlyPct, f.now.per8hPct, f.now.annualPct], [0.00125, 0.01, 10.95]);
  assert.equal(f.predicted.binanceHourlyPct, 0.00125, "Binance's 0.01 % per 8 h is 0.00125 % an hour");
  assert.deepEqual([f.predicted.widestGap.paysMost, f.predicted.widestGap.paysLeast], ["hyperliquid", "bybit"], "Bybit's 0.005 % per 8 h is half Hyperliquid's hour");
  assert.ok(f.history.hours >= 47 && f.history.minHourlyPct <= f.history.meanHourlyPct && f.history.meanHourlyPct <= f.history.maxHourlyPct);
  assert.ok(f.openInterest.usd > 1e9);
  const hip3 = (await tool("get_funding", { coin: "xyz:TSLA" })).data;
  assert.equal(hip3.predicted, null, "HIP-3 markets have no predicted rates elsewhere");
  assert.equal((await tool("get_funding", { coin: "BTC", hours: 720 })).error, true, "30 days is history — paid, off");
});

test("get_spot_basis: BTC beside UBTC/USDC (@142), the basis in bps, the day's median and the signal; a HIP-3 market has none", async () => {
  const { tool } = rxn();
  const b = (await tool("get_spot_basis", { coin: "BTC" })).data;
  assert.equal(b.spot.pair, "UBTC/USDC");
  assert.equal(b.spot.coin, "@142");
  const expected = ((priceOf("BTC") - 109_190) / 109_190) * 10_000;
  assert.ok(Math.abs(b.basis.bps - expected) < 0.01, `${b.basis.bps} vs ${expected}`);
  assert.ok(b.historyBars >= 24 && typeof b.dayMedianBps === "number");
  assert.equal(typeof b.signal, "boolean");
  assert.equal((await tool("get_spot_basis", { coin: "xyz:TSLA" })).data.spot, null);
});

test("get_account — a unified account (made up, in the shape mainnet answered on 1.11): 18.41 USDC in spot is the margin, counted once — not zero, not twice", async () => {
  const { tool } = rxn();
  const a = (await tool("get_account", { address: OWNER.address })).data;
  assert.equal(a.marginMode, "unified");
  assert.equal(a.accountValueUsd, 18.41);
  assert.equal(a.freeMarginUsd, 18.41, "the perps state alone says 0");
  assert.deepEqual(a.positions, []);
  const w = (await tool("get_account", { address: WHALE })).data;
  assert.equal(w.accountValueUsd, 277_959.33, "USDC once — not 277 959 on each dex");
  assert.equal(w.freeMarginUsd, Math.round((277_959.32725601 - 158_932.046672) * 100) / 100);
  assert.deepEqual(w.positions.map((p) => p.coin).sort(), ["BTC", "xyz:SP500"]);
});

test("get_account — a standard account: every dex's positions with liquidation distance, the Guard, the stop, funding now, orders and flags", async () => {
  const { tool } = rxn();
  const a = (await tool("get_account", { address: TRADER })).data;
  assert.equal(a.marginMode, "standard");
  assert.equal(a.accountValueUsd, 3_300);
  const btc = a.positions.find((p) => p.coin === "BTC");
  assert.equal(btc.guard.on, true);
  assert.equal(btc.guard.trigger, 91_650);
  assert.deepEqual(btc.flags, []);
  const tsla = a.positions.find((p) => p.coin === "xyz:TSLA");
  assert.equal(tsla.side, "short");
  assert.ok(tsla.flags.includes("no stop-loss and no Guard"));
  assert.ok(tsla.flags.some((f) => /liquidation within/.test(f)), `${tsla.liquidationDistancePct}% to liquidation`);
  assert.equal(a.openOrders.length, 2);
  assert.equal(a.openOrders.find((o) => o.oid === 11).guard, true);
  assert.match(a.hyperliquid, /^https:\/\/app\.hyperliquid\.xyz\//);
});

test("get_account: an account whose margin mode Hyperliquid does not say is an error — never read as standard", async () => {
  const venue = { accounts: { [TRADER]: account({ mode: null }) } };
  const { tool } = rxn({ venue });
  const silent = await tool("get_account", { address: TRADER });
  assert.equal(silent.error, true);
  assert.match(silent.data, /margin/);
});

test("size_for_risk: «I can lose $20 at 105 000» → the size, its value and margin, the loss at the stop with fees; the stop's side is checked", async () => {
  const { tool } = rxn();
  const s = (await tool("size_for_risk", { coin: "BTC", side: "long", stop: 105_000, riskUsd: 20, leverage: 5 })).data;
  assert.equal(s.problem, null);
  assert.ok(s.lossAtStopUsd <= 20 && s.lossAtStopUsd > 18, `${s.lossAtStopUsd}`);
  assert.ok(Math.abs(s.marginUsd - s.valueUsd / 5) < 0.02);
  const wrong = (await tool("size_for_risk", { coin: "BTC", side: "long", stop: 120_000, riskUsd: 20 })).data;
  assert.match(wrong.problem, /below the entry/);
  const tiny = (await tool("size_for_risk", { coin: "BTC", side: "long", stop: 100_000, riskUsd: 0.5 })).data;
  assert.match(tiny.problem, /minimum/);
  assert.equal((await tool("size_for_risk", { coin: "BTC", side: "long", stop: 105_000, riskUsd: 20, leverage: 50 })).data.leverage, 40, "the market's own 40×");
});

test("quote_order: the ticket before a signature — fees, liquidation, at risk, the round-trip guard; against a unified account it is not «not enough margin»", async () => {
  const { tool } = rxn();
  const q = (await tool("quote_order", { coin: "BTC", side: "long", marginUsd: 6, leverage: 2, address: OWNER.address })).data;
  assert.equal(q.ok, true, JSON.stringify(q.problem));
  assert.ok(q.takesFromFreeUsd < 18.41);
  assert.equal(q.fees.rxnBps, 2);
  assert.equal(q.atRisk.basis, "the whole isolated margin");
  const more = (await tool("quote_order", { coin: "BTC", side: "long", marginUsd: 20, leverage: 2, address: OWNER.address })).data;
  assert.equal(more.problem.code, "NOT_ENOUGH");
  const withStop = (await tool("quote_order", { coin: "ETH", side: "short", riskUsd: 15, sl: priceOf("ETH") * 1.02, leverage: 3 })).data;
  assert.equal(withStop.atRisk.basis, "loss at the stop-loss, fees included");
  const post = (await tool("quote_order", { coin: "ETH", side: "long", type: "limit", price: priceOf("ETH") * 0.99, coins: 0.05, postOnly: true, leverage: 2 })).data;
  assert.equal(post.fees.rxnBps, 0, "0 on post-only");
  const two = await tool("quote_order", { coin: "BTC", side: "long", marginUsd: 6, coins: 1 });
  assert.equal(two.error, true);
});

test("get_events: a stock's earnings, US macro and closures with RXN's leverage advice and the US session; crypto has none", async () => {
  const { tool } = rxn();
  const macro = (await tool("get_events", { days: 30, leverage: 10 })).data;
  assert.deepEqual(macro.usMarket.open, true, "10:00 New York on a Tuesday");
  assert.ok(macro.events.length > 0 && macro.events.every((e) => typeof e.suggestedMaxLeverage === "number"));
  assert.ok(macro.events.some((e) => e.aboveAdvice), "10× is above RXN's advice through a release");
  const tsla = (await tool("get_events", { coin: "xyz:TSLA", days: 7 })).data;
  assert.ok(tsla.events.some((e) => e.kind === "closed"), "nights and the weekend close the US market");
  assert.deepEqual((await tool("get_events", { coin: "BTC" })).data.events, []);
});

test("Hyperliquid's weight: the server spends at most its budget a minute — past it a read is refused with when to ask again; protection draws on a reserve, never past 1 200", async () => {
  const { tool } = rxn({ budget: 60 });
  const partial = await tool("list_markets", {});
  assert.equal(partial.error, true, "a budget spent in the middle of a reading is said — a list with holes is never kept");
  assert.match(partial.data.error, /budget/);
  const spent = await tool("get_recent_trades", { coin: "BTC" });
  assert.equal(spent.error, true);
  assert.match(spent.data.error, /budget.*ask again in \d+ s\.$/, "one full stop, not two");
  assert.ok(Number.isInteger(spent.data.retryInSeconds) && spent.data.retryInSeconds > 0, "when to ask again, as a number too");
  const venue = recordedVenue();
  let clock = NOW;
  const hl = createHl({ network: "mainnet", fetch: venue.fetch, now: () => clock, budget: 40 });
  await hl.info({ type: "userFees", user: TRADER });
  await hl.info({ type: "userFees", user: TRADER });
  await assert.rejects(hl.info({ type: "userFees", user: TRADER }), WeightSpentError);
  await hl.info({ type: "userFees", user: TRADER }, undefined, true);
  clock += 61_000;
  await hl.info({ type: "userFees", user: TRADER });
  const tight = createHl({ network: "mainnet", fetch: venue.fetch, now: () => clock, budget: 1_100, reserve: 300 });
  for (let i = 0; i < 55; i += 1) await tight.info({ type: "userFees", user: TRADER });
  await assert.rejects(tight.info({ type: "userFees", user: TRADER }), WeightSpentError);
  await tight.info({ type: "userFees", user: TRADER }, undefined, true);
  for (let i = 0; i < 4; i += 1) await tight.info({ type: "userFees", user: TRADER }, undefined, true);
  await assert.rejects(tight.info({ type: "userFees", user: TRADER }, undefined, true), WeightSpentError, "the reserve never takes it past Hyperliquid's 1 200");
});

test("testnet reads Hyperliquid's own perps — and a HIP-3 dex only when a market names it (hundreds of test dexes are never all read)", async () => {
  const { tool, venue } = rxn({ network: "testnet" });
  const all = await tool("list_markets", { limit: 100 });
  assert.ok(all.data.markets.every((m) => m.dex === "hyperliquid"));
  const tsla = await tool("get_market", { coin: "xyz:TSLA" });
  assert.equal(tsla.data.coin, "xyz:TSLA");
  const metas = venue.asked.filter((b) => b.type === "metaAndAssetCtxs").map((b) => b.dex ?? "");
  assert.deepEqual([...new Set(metas)].sort(), ["", "xyz"]);
});
