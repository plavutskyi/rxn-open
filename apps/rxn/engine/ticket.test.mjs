import assert from "node:assert/strict";
import test from "node:test";

import { intentAction, preflight } from "./intent.ts";
import { isolatedLiquidationPrice, crossLiquidationPrice } from "./market.ts";
import { agentActionProblem } from "./signing.ts";
import { RYNTRA_FEE_TENTHS, buildOrderTicket, positionTpslOrders, reverseOrder, ryntraTenthsFor, ticketOrders, trailingPercent, triggerLimit } from "./ticket.ts";

const BTC = { asset: 0, coin: "BTC", szDecimals: 5 };
const ETH = { asset: 4, coin: "ETH", szDecimals: 4 };
const base = (over = {}) => ({
  coin: "BTC",
  side: "long",
  type: "market",
  tif: "Gtc",
  stopMarket: true,
  sizeMode: "margin",
  amount: 100,
  limitPrice: null,
  triggerPrice: null,
  trailPercent: null,
  tp: null,
  sl: null,
  reduceOnly: false,
  leverage: 5,
  marginMode: "isolated",
  mid: 60_000,
  szDecimals: 5,
  marketMax: 40,
  tiers: null,
  takerRate: 0.00045,
  makerRate: 0.00015,
  ryntraTenths: 20,
  available: 1_000,
  ...over,
});
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("Ryntra's rate: one on every view — 0.02 % on an order, 0 on post-only and on a trailing stop", () => {
  assert.deepEqual(RYNTRA_FEE_TENTHS, { order: 20, maker: 0 });
  assert.equal(ryntraTenthsFor("market", "Gtc"), 20);
  assert.equal(ryntraTenthsFor("limit", "Gtc"), 20, "a resting limit may fill as a maker and still carries the builder: Hyperliquid takes it per order");
  assert.equal(ryntraTenthsFor("limit", "Ioc"), 20);
  assert.equal(ryntraTenthsFor("limit", "Alo"), 0);
  assert.equal(ryntraTenthsFor("stop", "Alo"), 20, "a stop fires as a taker whatever the time-in-force chips say");
  assert.equal(ryntraTenthsFor("trailing", "Gtc"), 0);
  assert.equal(ryntraTenthsFor.length, 2, "one rate on every view: where the order is placed from is not an argument");
});

test("a post-only order's TP and SL ride in its action with no builder: neither opening nor leaving pays Ryntra", () => {
  const order = (tif, tenths) => buildOrderTicket(base({ type: "limit", tif, limitPrice: 59_000, ryntraTenths: tenths, sl: 58_000 }));
  const alo = order("Alo", ryntraTenthsFor("limit", "Alo"));
  assert.equal(alo.ryntraFee, 0);
  const gtc = order("Gtc", ryntraTenthsFor("limit", "Gtc"));
  assert.ok(alo.lossAtStop !== null && gtc.lossAtStop !== null && alo.lossAtStop < gtc.lossAtStop, `${alo.lossAtStop} < ${gtc.lossAtStop}`);
});

test("dollars put up: the margin and both fees fit in what was typed, as the v7-3 ticket did", () => {
  const ticket = buildOrderTicket(base());
  const rate = 0.00045 + 0.0002;
  const margin = 100 / (1 + 5 * rate);
  assert.equal(ticket.size, String(Math.floor(((margin * 5) / 60_000) * 1e5) / 1e5));
  near(ticket.notional, ticket.sizeNumber * 60_000);
  near(ticket.hyperliquidFee, ticket.notional * 0.00045);
  near(ticket.ryntraFee, ticket.notional * 0.0002);
  assert.ok(ticket.total <= 100 + 1e-9);
  /* The order's fee comes out of an isolated position's own margin, as Hyperliquid takes it (testnet). */
  near(ticket.liquidationPrice, isolatedLiquidationPrice({ side: "long", entry: 60_000, size: ticket.sizeNumber, margin: ticket.margin - ticket.hyperliquidFee - ticket.ryntraFee, maxLeverage: 40 }));
  assert.equal(ticket.liquidationEstimate, false);
  assert.equal(ticket.problem, null);
  assert.equal(ticket.feeUpTo, false);
});

test("a size in coins, and the dollars lost at the stop worked back into a size", () => {
  const coins = buildOrderTicket(base({ sizeMode: "size", amount: 0.01 }));
  assert.equal(coins.size, "0.01");
  near(coins.notional, 600);
  const risk = buildOrderTicket(base({ sizeMode: "risk", amount: 30, sl: 58_000 }));
  /* $30 at most if the stop at 58 000 fires: the distance and both fees on both sides. */
  assert.ok(risk.lossAtStop <= 30 + 1e-9 && risk.lossAtStop > 29, String(risk.lossAtStop));
  assert.equal(risk.problem, null);
  assert.equal(buildOrderTicket(base({ sizeMode: "risk", amount: 30 })).problem, "RISK_NEEDS_STOP");
});

test("a limit: its own price; post-only at the maker rate with no Ryntra fee, refused before the button when it would cross", () => {
  const gtc = buildOrderTicket(base({ type: "limit", tif: "Gtc", limitPrice: 59_000 }));
  assert.equal(gtc.entry, 59_000);
  assert.equal(gtc.feeUpTo, true, "a resting limit may fill as maker: its fee is «up to»");
  const alo = buildOrderTicket(base({ type: "limit", tif: "Alo", limitPrice: 59_000, ryntraTenths: ryntraTenthsFor("limit", "Alo") }));
  assert.equal(alo.hyperliquidRate, 0.00015);
  assert.equal(alo.ryntraFee, 0);
  assert.equal(alo.problem, null);
  assert.equal(buildOrderTicket(base({ type: "limit", tif: "Alo", limitPrice: 60_100 })).problem, "POST_ONLY_CROSSES");
  assert.equal(buildOrderTicket(base({ type: "limit", tif: "Alo", side: "short", limitPrice: 59_900 })).problem, "POST_ONLY_CROSSES");
  assert.equal(buildOrderTicket(base({ type: "limit", limitPrice: null })).problem, "NO_PRICE");
});

test("a stop buys above the market and sells below it; at the trigger when at the market, at its limit otherwise", () => {
  const stop = buildOrderTicket(base({ type: "stop", triggerPrice: 61_000 }));
  assert.equal(stop.entry, 61_000);
  assert.equal(stop.problem, null);
  assert.equal(buildOrderTicket(base({ type: "stop", stopMarket: false, triggerPrice: 61_000, limitPrice: 61_200 })).entry, 61_200);
  assert.equal(buildOrderTicket(base({ type: "stop", triggerPrice: 59_000 })).problem, "STOP_SIDE");
  assert.equal(buildOrderTicket(base({ type: "stop", side: "short", triggerPrice: 61_000 })).problem, "STOP_SIDE");
  assert.equal(buildOrderTicket(base({ type: "stop", stopMarket: false, triggerPrice: 61_000 })).problem, "NO_PRICE");
});

test("TP and SL on the right sides of the entry, the SL before the liquidation; what each would make or lose", () => {
  assert.equal(buildOrderTicket(base({ tp: 59_000 })).problem, "TP_SIDE");
  assert.equal(buildOrderTicket(base({ sl: 61_000 })).problem, "SL_SIDE");
  assert.equal(buildOrderTicket(base({ side: "short", tp: 61_000 })).problem, "TP_SIDE");
  const deep = buildOrderTicket(base({ leverage: 20, sl: 50_000 }));
  assert.equal(deep.problem, "SL_PAST_LIQUIDATION");
  const both = buildOrderTicket(base({ tp: 63_000, sl: 58_000 }));
  assert.equal(both.problem, null);
  assert.ok(both.gainAtTarget > 0 && both.lossAtStop > 0);
});

test("cross: the whole cross account stands behind the position — an estimate, said as one", () => {
  const ticket = buildOrderTicket(base({ marginMode: "cross", leverage: 10, cross: { accountValue: 100, maintenance: 0 } }));
  assert.equal(ticket.liquidationEstimate, true);
  near(ticket.liquidationPrice, crossLiquidationPrice({ side: "long", entry: 60_000, size: ticket.sizeNumber, accountValue: 100 - ticket.hyperliquidFee - ticket.ryntraFee, otherMaintenance: 0, maxLeverage: 40 }));
  /* A small position on a large account is never liquidated — Hyperliquid itself says null (testnet, 11.10). */
  assert.equal(crossLiquidationPrice({ side: "long", entry: 2492.3, size: 0.005, accountValue: 994.4, otherMaintenance: 0, maxLeverage: 25 }), null);
  /* The isolated formula against Hyperliquid's own number for the same position (testnet, 11.10: 1492.50). */
  near(isolatedLiquidationPrice({ side: "long", entry: 2492.4, size: 0.005, margin: 5.147726, maxLeverage: 25 }), 1492.5, 0.5);
});

test("an order against the position held: no new margin until it goes past it; reduce-only never larger than the position", () => {
  const holding = { size: 0.01, entry: 58_000, margin: 120, marginMode: "isolated", leverage: 5 };
  const against = buildOrderTicket(base({ side: "short", sizeMode: "size", amount: 0.004, holding }));
  assert.equal(against.reduces, true);
  assert.equal(against.margin, 0);
  assert.equal(against.liquidationPrice, null);
  assert.equal(against.problem, null, "a part of a position may be worth less than $10");
  const past = buildOrderTicket(base({ side: "short", sizeMode: "size", amount: 0.015, holding }));
  near(past.margin, (0.005 * 60_000) / 5);
  const capped = buildOrderTicket(base({ side: "short", sizeMode: "size", amount: 1, reduceOnly: true, holding }));
  assert.equal(capped.size, "0.01");
  assert.equal(buildOrderTicket(base({ reduceOnly: true })).problem, "NO_POSITION");
  const adding = buildOrderTicket(base({ sizeMode: "size", amount: 0.01, holding }));
  /* Worked from the mark, as Hyperliquid marks it: the held margin is already at the mark, the new part opens at it. */
  near(adding.liquidationPrice, isolatedLiquidationPrice({ side: "long", entry: 60_000, size: 0.02, margin: 120 + adding.margin - adding.hyperliquidFee - adding.ryntraFee, maxLeverage: 40 }));
});

test("a trailing stop protects a position: its whole size, no Ryntra fee — and nothing without a position", () => {
  const holding = { size: -0.02, entry: 61_000, margin: 200, marginMode: "cross", leverage: 5 };
  const trail = buildOrderTicket(base({ type: "trailing", side: "long", trailPercent: 1.5, ryntraTenths: ryntraTenthsFor("trailing", "Gtc"), holding }));
  assert.equal(trail.size, "0.02");
  assert.equal(trail.ryntraFee, 0);
  assert.equal(buildOrderTicket(base({ type: "trailing", trailPercent: 1.5 })).problem, "NO_POSITION");
  assert.equal(trailingPercent(1.5), "1.5");
  assert.equal(trailingPercent(2), "2");
  assert.equal(trailingPercent(0.255), "0.26");
  assert.equal(trailingPercent(0), null);
});

test("the orders Hyperliquid takes: the shapes the testnet accepted on 11.10", () => {
  const market = ticketOrders(base({ tp: 63_000, sl: 58_000 }), { size: "0.001" }, BTC, 60_000);
  assert.equal(market.grouping, "normalTpsl");
  assert.deepEqual(market.orders[0].kind, { limit: { tif: "Ioc" } });
  assert.equal(market.orders[0].price, "61200");
  assert.deepEqual(market.orders[1], { ...BTC, isBuy: false, price: "56700", size: "0.001", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "63000", tpsl: "tp" } } });
  assert.deepEqual(market.orders[2].kind, { trigger: { isMarket: true, triggerPx: "58000", tpsl: "sl" } });
  const alo = ticketOrders(base({ type: "limit", tif: "Alo", limitPrice: 1968.6 }), { size: "0.0063" }, ETH, 2491.85);
  assert.deepEqual(alo, { orders: [{ ...ETH, isBuy: true, price: "1968.6", size: "0.0063", reduceOnly: false, kind: { limit: { tif: "Alo" } } }], grouping: "na" });
  const stopMarket = ticketOrders(base({ type: "stop", triggerPrice: 2865.6 }), { size: "0.0043" }, ETH, 2491.85);
  assert.deepEqual(stopMarket.orders[0].kind, { trigger: { isMarket: true, triggerPx: "2865.6", tpsl: "sl" } });
  assert.equal(stopMarket.orders[0].price, triggerLimit(2865.6, true, 4));
  const stopLimit = ticketOrders(base({ type: "stop", stopMarket: false, triggerPrice: 2878.1, limitPrice: 2890.5 }), { size: "0.0043" }, ETH, 2491.85);
  assert.deepEqual(stopLimit.orders[0], { ...ETH, isBuy: true, price: "2890.5", size: "0.0043", reduceOnly: false, kind: { trigger: { isMarket: false, triggerPx: "2878.1", tpsl: "sl" } } });
  const reducing = ticketOrders(base({ reduceOnly: true, tp: 63_000 }), { size: "0.001" }, BTC, 60_000);
  assert.equal(reducing.orders.length, 1, "a reduce-only order carries no bracket of its own");
  assert.throws(() => ticketOrders(base({ type: "trailing" }), { size: "0.001" }, BTC, 60_000));
});

test("TP and SL on a position, and a reverse: one order each way, every one an action the key signs", () => {
  const legs = positionTpslOrders(ETH, 0.005, 3240, 1744.6);
  assert.deepEqual(
    legs.map((leg) => [leg.isBuy, leg.size, leg.reduceOnly, leg.kind.trigger.tpsl, leg.kind.trigger.triggerPx]),
    [
      [false, "0.005", true, "tp", "3240"],
      [false, "0.005", true, "sl", "1744.6"],
    ],
  );
  assert.equal(positionTpslOrders(ETH, -0.005, null, 2600)[0].isBuy, true);
  const reverse = reverseOrder(ETH, 0.005, 2492.2);
  assert.deepEqual([reverse.isBuy, reverse.size, reverse.reduceOnly], [false, "0.01", false]);
  const id = "0x0123456789abcdef0123456789abcd00";
  for (const spec of [
    { kind: "place", orders: legs, grouping: "positionTpsl", builder: null },
    { kind: "place", orders: [reverse], grouping: "na", builder: { address: "0x00000000000000000000000000000000000000b1", tenthsBps: 20 } },
    { kind: "place", orders: ticketOrders(base({ tp: 63_000, sl: 58_000 }), { size: "0.001" }, BTC, 60_000).orders, grouping: "normalTpsl", builder: { address: "0x00000000000000000000000000000000000000b1", tenthsBps: 20 } },
  ]) {
    assert.equal(agentActionProblem(intentAction({ id, spec })), null);
    assert.deepEqual(preflight(spec, { now: 1, midOf: () => (spec.orders[0].coin === "ETH" ? 2492 : 60_000), builderApproved: 50 }), []);
  }
  assert.equal(intentAction({ id, spec: { kind: "place", orders: [reverse], grouping: "na", builder: { address: "0x00000000000000000000000000000000000000b1", tenthsBps: 20 } } }).builder.f, 20);
});

test("an open order moved in place: a limit to its price, a trigger to its trigger, a stop-limit keeping its gap — never a trailing stop", async () => {
  const { movedOrder } = await import("./ticket.ts");
  const limit = movedOrder({ side: "buy", type: "limit", limitPrice: 1968.6, triggerPrice: null, size: 0.0063, reduceOnly: false, tif: "Alo" }, ETH, 1950.25);
  assert.deepEqual(limit, { ...ETH, isBuy: true, size: "0.0063", reduceOnly: false, price: "1950.3", kind: { limit: { tif: "Alo" } } });
  const stop = movedOrder({ side: "sell", type: "stopMarket", limitPrice: 1570.1, triggerPrice: 1744.6, size: 0.005, reduceOnly: true, tif: null }, ETH, 1800);
  assert.deepEqual(stop.kind, { trigger: { isMarket: true, triggerPx: "1800", tpsl: "sl" } });
  assert.equal(stop.price, triggerLimit(1800, false, 4));
  const tp = movedOrder({ side: "sell", type: "takeProfitMarket", limitPrice: 2916, triggerPrice: 3240, size: 0.005, reduceOnly: true, tif: null }, ETH, 3300);
  assert.equal(tp.kind.trigger.tpsl, "tp");
  const stopLimit = movedOrder({ side: "buy", type: "stopLimit", limitPrice: 2890.5, triggerPrice: 2878.1, size: 0.0043, reduceOnly: true, tif: null }, ETH, 2900);
  assert.deepEqual([stopLimit.price, stopLimit.kind.trigger.triggerPx, stopLimit.kind.trigger.isMarket], ["2912.4", "2900", false]);
  /* An entry stop is not changed in place: placed again after it fired, it would open the position twice. */
  assert.equal(movedOrder({ side: "buy", type: "stopMarket", limitPrice: 2900, triggerPrice: 2878.1, size: 0.0043, reduceOnly: false, tif: null }, ETH, 2900), null);
  assert.equal(movedOrder({ side: "sell", type: "trailing", limitPrice: 73037, triggerPrice: 81151.2, size: 0.001, reduceOnly: true, tif: null }, BTC, 80000), null);
  assert.equal(movedOrder({ side: "buy", type: "limit", limitPrice: 1, triggerPrice: null, size: 1, reduceOnly: false, tif: "Gtc" }, ETH, 0), null);
  /* Hyperliquid changes a limit only as post-only (unless it may double one that filled): an «until filled» one says so on the wire. */
  assert.deepEqual(movedOrder({ side: "buy", type: "limit", limitPrice: 1968.6, triggerPrice: null, size: 0.0063, reduceOnly: false, tif: "Gtc" }, ETH, 1950.25).kind, { limit: { tif: "Alo" } });
});

test("what only reduces is never stopped by what opening needs; a flip is an open; cross from the mark", () => {
  const long = { size: 0.1, entry: 58_000, margin: 120, marginMode: "isolated", leverage: 40 };
  /* A fully margined account still places its trailing stop and a reduce-only order — even above Ryntra's ceiling. */
  const trail = buildOrderTicket(base({ type: "trailing", side: "short", trailPercent: 1, available: 0, leverage: 40, holding: long }));
  assert.equal(trail.problem, null);
  const reduceOnly = buildOrderTicket(base({ side: "short", sizeMode: "size", amount: 0.05, reduceOnly: true, available: 0, leverage: 40, holding: long }));
  assert.equal(reduceOnly.problem, null);
  assert.equal(reduceOnly.bracket, false);
  /* Reduce-only on the position's own side, and a trailing distance of nothing: said, not silent. */
  assert.equal(buildOrderTicket(base({ reduceOnly: true, sizeMode: "size", amount: 0.05, holding: long })).problem, "SAME_SIDE");
  assert.equal(buildOrderTicket(base({ type: "trailing", side: "short", trailPercent: 0.001, holding: long })).problem, "NO_TRAIL");
  /* 1 BTC short against a 0.1 BTC long: it flips — 0.9 BTC opens, with its own margin, liquidation and bracket. */
  const flip = buildOrderTicket(base({ side: "short", sizeMode: "size", amount: 1, leverage: 5, tp: 55_000, sl: 62_000, holding: { ...long, leverage: 5 } }));
  assert.equal(flip.flips, true);
  near(flip.opening, 0.9);
  near(flip.margin, (0.9 * 60_000) / 5);
  assert.ok(flip.liquidationPrice > 60_000);
  assert.equal(flip.bracketSize, "0.9");
  const legs = ticketOrders(base({ side: "short", tp: 55_000, sl: 62_000 }), flip, BTC, 60_000);
  assert.deepEqual(legs.orders.slice(1).map((leg) => leg.size), ["0.9", "0.9"]);
  /* A shrink only: no bracket of its own, no TP/SL problems from it. */
  const shrink = buildOrderTicket(base({ side: "short", sizeMode: "size", amount: 0.05, tp: 1, holding: long }));
  assert.equal(shrink.bracket, false);
  assert.equal(shrink.problem, null);
  assert.equal(ticketOrders(base({ side: "short", tp: 50_000 }), shrink, BTC, 60_000).orders.length, 1);
  /* Cross, adding 0.01 to 1 BTC long bought at 60k, the mark at 70k, the account 20k at the mark: ≈ 50.8k, not 41.7k. */
  const cross = buildOrderTicket(base({ marginMode: "cross", sizeMode: "size", amount: 0.01, mid: 70_000, leverage: 10, takerRate: 0, ryntraTenths: 0, cross: { accountValue: 20_000, maintenance: 875 }, holding: { size: 1, entry: 60_000, margin: null, marginMode: "cross", leverage: 10 } }));
  assert.ok(Math.abs(cross.liquidationPrice - 50_835) < 5, String(cross.liquidationPrice));
  /* A maker rebate is a rebate: below zero, never replaced by the base fee. */
  const rebate = buildOrderTicket(base({ type: "limit", tif: "Alo", limitPrice: 59_000, makerRate: -0.00002 }));
  assert.equal(rebate.hyperliquidRate, -0.00002);
  assert.ok(rebate.hyperliquidFee < 0);
});
