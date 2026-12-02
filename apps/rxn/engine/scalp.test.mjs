import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_GUARD, preflight } from "./intent.ts";
import {
  CSCALP_KEYS,
  GUARD_DEFAULT,
  TIGER_KEYS,
  actionOf,
  bindKey,
  closeOrder,
  dayResult,
  dayStart,
  guardState,
  keyIsWayOut,
  keyOrder,
  keymapOf,
  lossesInRow,
  needsHold,
  panicPlan,
  cancelAllScope,
  positionsOrUnread,
  guardsPosition,
  heldMarkets,
  quickBlocked,
  sanitizeGuard,
  sanitizeKeymap,
  sanitizeSizes,
  spreadShare,
} from "./scalp.ts";

const ETH = { asset: 1, coin: "ETH", szDecimals: 4 };
const press = (code, extra = {}) => ({ code, ctrl: false, alt: false, meta: false, repeat: false, ...extra });
const fill = (orderId, time, closedPnl, fee = 0.1) => ({ coin: "ETH", time, price: 2500, size: 0.1, side: "sell", direction: "Close Long", fee, builderFee: 0, closedPnl, hash: "0x", orderId, tradeId: orderId * 10 + time });

test("keys are read by their place on the keyboard: a Ukrainian layout trades as an English one", () => {
  assert.equal(actionOf(CSCALP_KEYS, press("KeyQ")), "buyMarket");
  assert.equal(actionOf(CSCALP_KEYS, press("KeyW")), "sellMarket");
  assert.equal(actionOf(CSCALP_KEYS, press("KeyA")), "buyBest");
  assert.equal(actionOf(CSCALP_KEYS, press("KeyF")), "sellBetter");
  assert.equal(actionOf(CSCALP_KEYS, press("KeyZ")), "cancelMarket");
  assert.equal(actionOf(CSCALP_KEYS, press("Space")), "center");
  assert.equal(actionOf(CSCALP_KEYS, press("Digit7")), "size7");
  /* A press with Ctrl, Alt or Meta is the browser's or the ladder's, never a trade. */
  assert.equal(actionOf(CSCALP_KEYS, press("KeyQ", { ctrl: true })), null);
  assert.equal(actionOf(CSCALP_KEYS, press("KeyQ", { alt: true })), null);
  /* The panic has no key by default. */
  assert.equal(Object.values(CSCALP_KEYS).length, new Set(Object.values(CSCALP_KEYS)).size);
  assert.equal(CSCALP_KEYS.panic, undefined);
});

test("Tiger's profile: its documented keys — arrows at the market, Space cancels, Tab reverses", () => {
  assert.equal(actionOf(TIGER_KEYS, press("ArrowUp")), "buyMarket");
  assert.equal(actionOf(TIGER_KEYS, press("ArrowDown")), "sellMarket");
  assert.equal(actionOf(TIGER_KEYS, press("Space")), "cancelMarket");
  assert.equal(actionOf(TIGER_KEYS, press("Tab")), "reverse");
  assert.equal(actionOf(TIGER_KEYS, press("KeyQ")), null);
  assert.equal(keymapOf("tiger", null), TIGER_KEYS);
  assert.equal(keymapOf("own", null), CSCALP_KEYS);
});

test("own keys: one action per key, Escape always turns trading off, nothing unknown survives", () => {
  const kept = sanitizeKeymap({ buyMarket: "KeyJ", sellMarket: "KeyJ", close: "ControlLeft", panic: "KeyP", off: "KeyO", __proto__: { x: 1 }, nonsense: "KeyK" });
  assert.equal(kept.buyMarket, "KeyJ");
  assert.equal(kept.sellMarket, undefined);
  assert.equal(kept.close, undefined);
  assert.equal(kept.panic, "KeyP");
  assert.equal(kept.off, "Escape");
  let own = bindKey(CSCALP_KEYS, "panic", "KeyQ");
  assert.equal(own.panic, "KeyQ");
  /* The key leaves the action that had it. */
  assert.equal(own.buyMarket, undefined);
  own = bindKey(own, "buyMarket", "Escape");
  assert.equal(own.buyMarket, undefined);
  assert.equal(own.off, "Escape");
  assert.equal(bindKey(own, "off", "KeyM"), own);
});

test("ways out are never stopped: close, cancel, panic, off", () => {
  for (const action of ["close", "cancelMarket", "panic", "off", "center", "size3"]) assert.ok(keyIsWayOut(action), action);
  for (const action of ["buyMarket", "sellBest", "reverse"]) assert.ok(!keyIsWayOut(action), action);
});

test("quick sizes: nine, each at least $10, else the defaults", () => {
  assert.equal(sanitizeSizes([1, 2]).length, 9);
  assert.deepEqual(sanitizeSizes([10, 20, 30, 40, 50, 60, 70, 80, 90.123]).at(-1), 90.12);
  assert.equal(sanitizeSizes([5, 20, 30, 40, 50, 60, 70, 80, 90])[0], 25);
});

test("Q / W at the market: immediate-or-cancel from the middle, refused while the spread is wider than the guard", () => {
  const buy = keyOrder({ action: "buyMarket", usd: 100, bestBid: 2500, bestAsk: 2500.1, maxSpread: 0.001 }, ETH);
  assert.equal(buy.problem, null);
  assert.deepEqual(buy.order.kind, { limit: { tif: "Ioc" } });
  assert.equal(buy.order.isBuy, true);
  assert.equal(buy.order.size, "0.0399");
  assert.ok(Number(buy.order.price) > 2500.1);
  const wide = keyOrder({ action: "sellMarket", usd: 100, bestBid: 2490, bestAsk: 2510, maxSpread: 0.001 }, ETH);
  assert.equal(wide.problem, "SPREAD");
  assert.equal(wide.order, null);
  assert.equal(keyOrder({ action: "sellMarket", usd: 100, bestBid: 2490, bestAsk: 2510, maxSpread: null }, ETH).problem, null);
  assert.equal(keyOrder({ action: "buyMarket", usd: 5, bestBid: 2500, bestAsk: 2500.1, maxSpread: null }, ETH).problem, "MINIMUM");
  assert.equal(keyOrder({ action: "buyMarket", usd: 100, bestBid: null, bestAsk: 2500.1, maxSpread: null }, ETH).problem, "NO_PRICE");
});

test("A / S join the queue post-only at the best price; D / F a step better, never across the spread", () => {
  const best = keyOrder({ action: "buyBest", usd: 100, bestBid: 2500, bestAsk: 2501, maxSpread: 0.0001 }, ETH);
  assert.equal(best.order.price, "2500");
  assert.deepEqual(best.order.kind, { limit: { tif: "Alo" } });
  const better = keyOrder({ action: "buyBetter", usd: 100, bestBid: 2500, bestAsk: 2501, maxSpread: null }, ETH);
  assert.equal(better.order.price, "2500.1");
  const sell = keyOrder({ action: "sellBetter", usd: 100, bestBid: 2500, bestAsk: 2501, maxSpread: null }, ETH);
  assert.equal(sell.order.price, "2500.9");
  assert.equal(sell.order.isBuy, false);
  /* One step apart: a step better is the other side's price. */
  assert.equal(keyOrder({ action: "buyBetter", usd: 100, bestBid: 2500, bestAsk: 2500.1, maxSpread: null }, ETH).problem, "CROSSES");
});

test("a close is reduce-only and the whole position", () => {
  const order = closeOrder(ETH, -0.25, 2500, 0.08);
  assert.equal(order.isBuy, true);
  assert.equal(order.reduceOnly, true);
  assert.equal(order.size, "0.25");
  assert.equal(closeOrder(ETH, 0, 2500, 0.08), null);
});

test("the guard from the browser: an empty field is «no limit», nonsense takes the default", () => {
  assert.deepEqual(sanitizeGuard(null), GUARD_DEFAULT);
  const kept = sanitizeGuard({ maxPositionUsd: 5_000, maxDayLossUsd: null, maxSpreadPct: -1, cooldownMinutes: 7, lossStreak: 2.6 });
  assert.equal(kept.maxPositionUsd, 5_000);
  assert.equal(kept.maxDayLossUsd, null);
  assert.equal(kept.maxSpreadPct, null);
  assert.equal(kept.cooldownMinutes, GUARD_DEFAULT.cooldownMinutes);
  assert.equal(kept.lossStreak, 3);
  assert.equal(sanitizeGuard({ maxSpreadPct: null }).maxSpreadPct, null);
});

test("the day starts at local midnight; its result is closed results less fees since then", () => {
  const offset = -180; /* Kyiv in summer: UTC+3. */
  const noon = Date.UTC(2026, 9, 12, 9, 0); /* 12:00 in Kyiv */
  const start = dayStart(noon, offset);
  assert.equal(start, Date.UTC(2026, 9, 11, 21, 0));
  const fills = [fill(1, start - 1, -50), fill(2, start + 1, -20), fill(3, start + 2, 5)];
  assert.equal(Math.round(dayResult(fills, start) * 100) / 100, -15.2);
});

test("losses in a row: one order is one trade; a trade that made money ends the count; opening fills are skipped", () => {
  const fills = [fill(1, 1_000, 10), fill(2, 2_000, -3), fill(2, 2_001, -1), fill(3, 3_000, 0), fill(4, 4_000, -2)];
  const row = lossesInRow(fills);
  assert.equal(row.count, 2);
  assert.equal(row.lastAt, 4_000);
});

test("the day's loss locks «Quick trading» until tomorrow; losses in a row pause it", () => {
  const offset = 0;
  const now = Date.UTC(2026, 9, 12, 15, 0);
  const settings = sanitizeGuard({ maxDayLossUsd: 30, lossStreak: 2, cooldownMinutes: 5 });
  const fills = [fill(1, now - 60_000, -20), fill(2, now - 30_000, -15)];
  const state = guardState(settings, fills, now, offset);
  assert.equal(state.lockedUntil, Date.UTC(2026, 9, 13, 0, 0));
  assert.equal(quickBlocked(state, now), "DAY_LOSS");
  const fine = guardState(sanitizeGuard({ maxDayLossUsd: 100, lossStreak: 2, cooldownMinutes: 5 }), fills, now, offset);
  assert.equal(fine.lockedUntil, null);
  assert.equal(fine.coolingUntil, now - 30_000 + 5 * 60_000);
  assert.equal(quickBlocked(fine, now), "COOLDOWN");
  assert.equal(quickBlocked(fine, now + 5 * 60_000), null);
});

test("a large order is held: above the share of the account; with no account value, above $10 000", () => {
  assert.equal(needsHold(300, 1_000, 25), true);
  assert.equal(needsHold(200, 1_000, 25), false);
  assert.equal(needsHold(20_000, null, 25), true);
  assert.equal(needsHold(20_000, 1_000, null), false);
  assert.equal(Math.round(spreadShare(99, 101) * 1e4), 200);
  assert.equal(spreadShare(101, 99), null);
});

test("the panic: every order cancelled, every position closed reduce-only; what it can't price is said", () => {
  const plan = panicPlan(
    [{ coin: "ETH", oid: 1 }, { coin: "GONE", oid: 2 }],
    [{ coin: "ETH", size: 0.5 }, { coin: "BTC", size: -0.01 }, { coin: "SOL", size: 0 }],
    (coin) => (coin === "ETH" ? ETH : coin === "BTC" ? { asset: 0, coin: "BTC", szDecimals: 5 } : null),
    (coin) => (coin === "ETH" ? 2500 : null),
    0.08,
  );
  assert.deepEqual(plan.cancels, [{ asset: 1, coin: "ETH", oid: 1 }]);
  assert.equal(plan.closes.length, 1);
  assert.equal(plan.closes[0].reduceOnly, true);
  assert.equal(plan.closes[0].isBuy, false);
  assert.deepEqual(plan.missing.sort(), ["BTC", "GONE"]);
  assert.deepEqual(plan.guards, []);
});

test("the panic keeps a position's TP, SL and trailing stop until that position is closed", () => {
  const BTC = { asset: 0, coin: "BTC", szDecimals: 5 };
  const plan = panicPlan(
    [
      { coin: "ETH", oid: 1, reduceOnly: false, triggerPrice: null, type: "limit" },
      { coin: "ETH", oid: 2, reduceOnly: true, triggerPrice: 2_300, type: "stopMarket", positionTpsl: true },
      { coin: "ETH", oid: 3, reduceOnly: true, triggerPrice: null, type: "trailing" },
      /* A reduce-only stop on a market held by nobody guards nothing: it goes with the rest. */
      { coin: "BTC", oid: 4, reduceOnly: true, triggerPrice: 50_000, type: "stopMarket" },
    ],
    [{ coin: "ETH", size: 0.5 }],
    (coin) => (coin === "ETH" ? ETH : coin === "BTC" ? BTC : null),
    () => 2500,
    0.08,
  );
  assert.deepEqual(plan.cancels.map((entry) => entry.oid), [1, 4]);
  assert.deepEqual(plan.guards.map((entry) => entry.oid), [2, 3]);
  assert.equal(plan.closes.length, 1);
});

test("«Cancel all» names its markets and leaves the TP, SL and trailing stops of positions held", () => {
  const orders = [
    { coin: "ETH", oid: 1, reduceOnly: false, triggerPrice: null, type: "limit", positionTpsl: false },
    { coin: "ETH", oid: 2, reduceOnly: true, triggerPrice: 2_800, type: "takeProfitMarket", positionTpsl: true },
    { coin: "SOL", oid: 3, reduceOnly: false, triggerPrice: 150, type: "stopMarket", positionTpsl: false },
    { coin: "BTC", oid: 4, reduceOnly: true, triggerPrice: 50_000, type: "stopMarket", positionTpsl: false },
    { coin: "ETH", oid: 5, reduceOnly: true, triggerPrice: null, type: "limit", positionTpsl: false },
  ];
  const scope = cancelAllScope(orders, [{ coin: "ETH", size: 0.5 }, { coin: "BTC", size: 0 }]);
  /* A reduce-only limit on a market held is an exit the person set — a take-profit as a limit: it stays too. */
  assert.deepEqual(scope.cancels.map((order) => order.oid), [1, 3, 4]);
  assert.deepEqual(scope.kept.map((order) => order.oid), [2, 5]);
  assert.deepEqual(scope.markets, ["ETH", "SOL", "BTC"]);
  assert.equal(guardsPosition(orders[1], heldMarkets([])), false, "flat, a TP guards nothing");
});

test("before the account is read, «Cancel all» takes no exit: every market with an order counts as held", () => {
  const orders = [
    { coin: "ETH", oid: 1, reduceOnly: false, triggerPrice: null },
    { coin: "ETH", oid: 2, reduceOnly: true, triggerPrice: 2_800, positionTpsl: true },
    { coin: "BTC", oid: 3, reduceOnly: true, triggerPrice: 50_000 },
  ];
  const unread = cancelAllScope(orders, positionsOrUnread(null, orders));
  assert.deepEqual(unread.cancels.map((order) => order.oid), [1]);
  assert.deepEqual(unread.kept.map((order) => order.oid), [2, 3]);
  /* Read and flat: the exits guard nothing and go with the rest. */
  assert.deepEqual(cancelAllScope(orders, positionsOrUnread([], orders)).cancels.map((order) => order.oid), [1, 2, 3]);
});

test("the engine's guard: limits weigh resting orders and only the side that grows the risk; a modify never", () => {
  const order = (isBuy, size, reduceOnly = false) => ({ asset: 1, coin: "ETH", szDecimals: 4, isBuy, price: "2500", size, reduceOnly, kind: { limit: { tif: "Gtc" } } });
  const place = (orders) => ({ kind: "place", orders, grouping: "na", builder: null });
  const at = (exposure, guard) => ({ now: 0, guard: { ...DEFAULT_GUARD, ...guard }, midOf: () => 2500, exposure });
  const held = (signed, buys = 0, sells = 0) => ({ signed: () => signed, resting: (_coin, side) => (side === "buy" ? buys : sells), total: (except) => (except === "ETH" ? 0 : Math.max(Math.abs(signed + buys), Math.abs(signed - sells))) });
  /* Long $950, cap $1 000 a market: another $250 buy goes past it; a $250 sell brings it down. */
  assert.ok(preflight(place([order(true, "0.1")]), at(held(950), { maxNotionalPerMarket: 1_000 })).includes("GUARD_SIZE"));
  assert.ok(!preflight(place([order(false, "0.1")]), at(held(950), { maxNotionalPerMarket: 1_000 })).includes("GUARD_SIZE"));
  /* Flat, but $900 of buys resting: one more $250 bid would reach past the cap if all of them fill. */
  assert.ok(preflight(place([order(true, "0.1")]), at(held(0, 900), { maxNotionalPerMarket: 1_000 })).includes("GUARD_SIZE"));
  /* All positions together: $900 held elsewhere, a $250 buy here passes $1 000. A reduce-only order never. */
  assert.ok(preflight(place([order(true, "0.1")]), at({ signed: () => 0, resting: () => 0, total: () => 900 }, { maxNotionalTotal: 1_000 })).includes("GUARD_SIZE"));
  /* Weighed once: $900 of sells resting here, a $250 buy — the worst of this market is still $900, under $1 000. */
  assert.ok(!preflight(place([order(true, "0.1")]), at(held(0, 0, 900), { maxNotionalTotal: 1_000 })).includes("GUARD_SIZE"));
  assert.ok(!preflight(place([order(false, "0.1", true)]), at(held(950), { maxNotionalTotal: 100 })).includes("GUARD_SIZE"));
  /* A resting order moved: one modify, never weighed. */
  assert.ok(!preflight({ kind: "modify", target: 1, order: order(true, "1"), keepCloid: null }, at(held(950), { maxNotionalPerMarket: 1_000 })).includes("GUARD_SIZE"));
  /* Orders a minute: a ladder of three after 28 is 31. */
  assert.ok(preflight(place([order(true, "0.01"), order(true, "0.01"), order(true, "0.01")]), { ...at(held(0), { maxOpensPerMinute: 30 }), recentOpens: Array.from({ length: 28 }, () => 0) }).includes("GUARD_RATE"));
});

test("a click on the book says what it lacks, in the order the person meets it", async () => {
  const { bookLack } = await import("./scalp.ts");
  const base = { pointer: "mouse", step: "ready", quickOn: false, quickBlocked: null };
  assert.equal(bookLack({ ...base, quickOn: true }), null);
  assert.equal(bookLack({ ...base, pointer: "touch", quickOn: true }), "touch");
  assert.equal(bookLack({ ...base, pointer: "pen" }), "touch");
  assert.equal(bookLack({ ...base, step: "signIn" }), "signIn");
  assert.equal(bookLack({ ...base, step: "key" }), "key");
  assert.equal(bookLack({ ...base, step: "topUp", quickBlocked: "NO_KEY" }), "topUp");
  assert.equal(bookLack(base), "quickOff");
  assert.equal(bookLack({ ...base, quickBlocked: "DAY_LOSS" }), "DAY_LOSS");
  assert.equal(bookLack({ ...base, quickBlocked: "NO_DATA" }), "NO_DATA");
});

test("«Quick trading» waits 1, 5 or 15 minutes, or only for the focus to leave", async () => {
  const { QUICK_IDLE_DEFAULT, quickIdleMs, sanitizeQuickIdle } = await import("./scalp.ts");
  assert.equal(QUICK_IDLE_DEFAULT, 1);
  assert.equal(quickIdleMs(1), 60_000);
  assert.equal(quickIdleMs(15), 900_000);
  assert.equal(quickIdleMs(0), null);
  assert.equal(sanitizeQuickIdle(5), 5);
  assert.equal(sanitizeQuickIdle(0), 0);
  assert.equal(sanitizeQuickIdle(30), 1);
  assert.equal(sanitizeQuickIdle("5"), 1);
  assert.equal(sanitizeQuickIdle(undefined), 1);
});
