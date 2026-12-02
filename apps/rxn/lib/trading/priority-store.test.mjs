/**
 * On the page as it runs: the chart's confirmation → `runAction` → the store's `place()` → `priorityGoing` → the
 * trade tools → the engine → `/exchange`. Nothing of it is stood in for but Hyperliquid and RXN's own server, behind
 * `fetch`, and the browser window the key signs in. What is proven here by what reaches Hyperliquid — not by the text of
 * the code: the fee is weighed on the very account read the order goes on (the position's leverage just read, not the
 * one the page held a moment before); the verdict the chart showed caps what leaves; an order with no priority in play reads
 * nothing more, and the switch's feed reads Hyperliquid's clock as the trade tools saw it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";
process.env.NEXT_PUBLIC_RXN_PRIORITY = "on";

/* The page's own clocks never hold this process open once its tests are done. */
const everyFew = globalThis.setInterval;
globalThis.setInterval = (...args) => {
  const id = everyFew(...args);
  id.unref?.();
  return id;
};
globalThis.BroadcastChannel = undefined;
Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });

const { venue, stand, OWNER, MID, quietReads } = await import("./priority-store.fixture.mjs");
await import("../../tests/page-modules.mjs");
const { useTrading, priorityFeedDeps } = await import("./store.ts");
const { usePriority } = await import("../speed/priority.ts");
const { priorityAhead } = await import("./priority-feed.ts");
const { runAction } = await import("../../components/trading/chart-run.ts");
const { useMarket } = await import("../market/store.ts");
/* The key signs only in the main window: the page's window, made up after the modules load (none of them starts a
   browser-only watch at load). */
const storage = new Map();
const win = { name: "", localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
win.top = win;
win.self = win;
globalThis.window = win;

/** The order of the chart's «+» and the desk's keys: a market long on BTC of $100 margin at 20× — on a held market it goes at the position's leverage. */
const ORDER = { coin: "BTC", side: "long", type: "market", size: { margin: 100 }, leverage: 20, margin: "cross" };
/** The desk's switch: on screen, 8 bps, the stake of the account read, a quiet account. */
const SWITCH = () => usePriority.setState({ bps: 8, shown: 1, owner: OWNER, undelegated: 100, delegated: 10, mode: "standard", hypePx: 40, ticketUsd: null, last: null, readAt: Date.now(), spent: [], declined: null, reads: quietReads() });

test("the fee is weighed on the account the order goes on — the position's leverage just read, not the page's older one — and that read is the tools' only one", async () => {
  /* The page held BTC at 10×; the autopilot has since set it to 5× on Hyperliquid. */
  const hl = venue({ leverage: 5 });
  stand(useTrading, useMarket, { pageLeverage: 10 });
  SWITCH();
  /* What a review on the page's older account would have shown: $100 × 10 = $1,000 — $0.80 at 8 bps. */
  assert.ok(Math.abs(priorityAhead(ORDER, MID, OWNER, Date.now(), useTrading.getState().accounts[""]).verdict.usd - 0.8) < 1e-9);
  const reads = hl.reads();
  const outcome = await useTrading.getState().place(ORDER);
  assert.equal(outcome?.state, "confirmed", JSON.stringify(outcome ?? useTrading.getState().note));
  const [order] = hl.orders();
  assert.deepEqual(order.grouping, { p: 80_000 }, "the order went with its priority");
  /* The order is sized on the account read now: $100 at the position's 5× — $500 of BTC. */
  const coins = Number(order.orders[0].s);
  assert.ok(coins * MID > 490 && coins * MID <= 500, `about 0.005 BTC (the margin holds the fees too), not 0.01: ${coins}`);
  /* Its fee was counted on that same read: $500 × 8 bps = $0.40 — 0.01 HYPE at $40 — not the $0.80 of 10×. */
  const counted = usePriority.getState().spent;
  assert.equal(counted.length, 1);
  assert.ok(Math.abs(counted[0].hype - 0.01) < 1e-9, `the cover counted as it left: ${counted[0].hype} HYPE`);
  assert.equal(hl.readsBeforeLast("clearinghouseState", reads), 1, "one read of the account for the order: weighed on it, sent on it");
  /* Written once Hyperliquid took it: on what filled, at that size. */
  assert.ok(Math.abs(usePriority.getState().last.usd - 0.4) < 0.01, JSON.stringify(usePriority.getState().last));
});

test("with no priority in play the order reads nothing more and goes as it always did", async () => {
  const hl = venue({ leverage: 5 });
  stand(useTrading, useMarket, { pageLeverage: 10 });
  for (const [why, state] of [
    ["no rate chosen", { bps: 0 }],
    ["the switch out of sight", { shown: 0 }],
    ["another account's stake", { owner: "0x00000000000000000000000000000000000000b2" }],
  ]) {
    SWITCH();
    usePriority.setState(state);
    const reads = hl.reads();
    const outcome = await useTrading.getState().place(ORDER);
    assert.equal(outcome?.state, "confirmed", why);
    assert.equal(hl.orders().at(-1).grouping, "na", why);
    assert.equal(hl.readsBeforeLast("clearinghouseState", reads), 1, `${why}: the tools' own read alone`);
    assert.deepEqual(usePriority.getState().spent, [], `${why}: nothing counted`);
  }
  /* An order that takes none — a resting limit — the same, with the switch on. */
  SWITCH();
  const reads = hl.reads();
  await useTrading.getState().place({ ...ORDER, type: "limit", tif: "Gtc", price: MID * 0.9 });
  assert.equal(hl.orders().at(-1).grouping, "na");
  assert.equal(hl.readsBeforeLast("clearinghouseState", reads), 1);
});

test("a close, «Flip» and «Panic» never ask the switch — with 8 bps chosen they go as they always did, and count no fee", async () => {
  const hl = venue({ leverage: 5 });
  stand(useTrading, useMarket, { pageLeverage: 5 });
  for (const [why, act] of [
    ["a close", () => useTrading.getState().close("BTC", 1)],
    ["«Flip»", () => useTrading.getState().flip("BTC")],
    ["«Panic»", () => useTrading.getState().panic()],
  ]) {
    SWITCH();
    const before = hl.orders().length;
    await act();
    const sent = hl.orders().slice(before);
    assert.ok(sent.length >= 1, `${why}: something went`);
    for (const order of sent) assert.equal(order.grouping, "na", why);
    assert.deepEqual([usePriority.getState().spent, usePriority.getState().last], [[], null], `${why}: no fee`);
  }
});

test("the chart's confirmation → runAction → place(): the verdict the chart showed caps what leaves, and its price is the one the fee is counted at", async () => {
  const hl = venue({ leverage: 5 });
  stand(useTrading, useMarket, { pageLeverage: 5 });
  const action = { kind: "place", request: ORDER };
  /* The chart's book as it shows it. */
  const book = { bids: Array.from({ length: 20 }, (_, i) => ({ price: MID - 1 - i, size: 50 })), asks: Array.from({ length: 20 }, (_, i) => ({ price: MID + 1 + i, size: 50 })) };
  /* The review showed 4 bps; the switch says 8 as the order leaves: 4 go. */
  SWITCH();
  const shown4 = { bps: 4, takes: true, verdict: { ok: true, p: 40_000, usd: 0.2, hype: 0.005 }, declined: false };
  const first = await runAction(action, book, { px: MID, review: shown4 });
  assert.equal(first?.state, "confirmed", `${JSON.stringify(first)} ${JSON.stringify(useTrading.getState().note)}`);
  assert.deepEqual(hl.orders().at(-1).grouping, { p: 40_000 }, "never more than the person was shown");
  assert.equal(usePriority.getState().last.bps, 4);
  /* The review said this order goes without: none rides. */
  SWITCH();
  const said = { bps: 8, takes: true, verdict: { ok: false, why: "SHORT", usd: 0.4, hype: 0.01 }, declined: false };
  await runAction(action, book, { px: MID, review: said });
  assert.equal(hl.orders().at(-1).grouping, "na");
  assert.deepEqual(usePriority.getState().spent, []);
  /* The review showed no priority in play: none rides, whatever the switch says now. */
  SWITCH();
  await runAction(action, book, { px: MID, review: null });
  assert.equal(hl.orders().at(-1).grouping, "na");
  /* The fee is counted at the price the chart showed: an order the chart reviewed at a price 10 % off the market's. */
  SWITCH();
  await runAction({ kind: "place", request: { ...ORDER, size: { coins: 0.01 } } }, book, { px: MID * 1.1, review: { bps: 8, takes: true, verdict: { ok: true, p: 80_000, usd: 0.88, hype: 0.022 }, declined: false } });
  assert.deepEqual(hl.orders().at(-1).grouping, { p: 80_000 });
  assert.ok(Math.abs(usePriority.getState().spent.at(-1).hype - 0.022) < 1e-9, "0.01 BTC at the price the chart showed: $1,100 × 8 bps");
  assert.equal(usePriority.getState().last.px, MID * 1.1);
  /* No review at all (one click, the desk's keys): read as the order leaves. */
  SWITCH();
  await runAction(action, book);
  assert.deepEqual(hl.orders().at(-1).grouping, { p: 80_000 });
});

test("the switch's feed reads Hyperliquid's clock as the trade tools saw it — and the page's own count of what it sent", async () => {
  const hl = venue({ leverage: 5, ahead: 7_000 });
  stand(useTrading, useMarket, { pageLeverage: 5 });
  const deps = priorityFeedDeps();
  assert.equal(deps.owner(), OWNER);
  /* The tools stand once the account is read: Hyperliquid's clock — 7 s ahead of this machine's — learned on that read. */
  SWITCH();
  await useTrading.getState().place(ORDER);
  const venueNow = deps.venueNow();
  assert.ok(venueNow !== null && Math.abs(venueNow - (Date.now() + 7_000)) < 1_000, `Hyperliquid's clock, not this machine's: ${venueNow - Date.now()} ms`);
  /* What this page sent, as Hyperliquid counts it: the order above left and was answered. */
  const own = deps.own();
  assert.ok(own.left >= 1 && own.answered === own.left, JSON.stringify(own));
  /* The whole account, read fresh, by the page's reader. */
  const before = hl.count("userRateLimit");
  await deps.rateLimit(OWNER);
  assert.equal(hl.count("userRateLimit") - before, 1);
  assert.equal(deps.modeHint(), "standard");
});
