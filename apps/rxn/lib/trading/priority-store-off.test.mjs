/**
 * In a build without `RXN_PRIORITY`: the store's `place()` sends the order it always did — whatever the desk's
 * switch would say — byte for byte, after the same reads, and counts or writes no fee. The same page as
 * `priority-store.test.mjs`, the flag left out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";
delete process.env.NEXT_PUBLIC_RXN_PRIORITY;

const everyFew = globalThis.setInterval;
globalThis.setInterval = (...args) => {
  const id = everyFew(...args);
  id.unref?.();
  return id;
};
globalThis.BroadcastChannel = undefined;
Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });

const { venue, stand, OWNER, quietReads } = await import("./priority-store.fixture.mjs");
const { useTrading } = await import("./store.ts");
const { usePriority } = await import("../speed/priority.ts");
const { useMarket } = await import("../market/store.ts");
const { PRIORITY } = await import("../network.ts");
const { packb } = await import("../../engine/msgpack.ts");
const storage = new Map();
const win = { name: "", localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
win.top = win;
win.self = win;
globalThis.window = win;

const ORDER = { coin: "BTC", side: "long", type: "market", size: { margin: 100 }, leverage: 20, margin: "cross" };
const ID_A = "0x0123456789abcdef0123456789ab0100";
const ID_B = "0x0123456789abcdef0123456789ab0200";
/** The action's bytes with its order ids set to one: two orders of the same terms under different ids compare whole. */
const bytes = (action) => Buffer.from(packb({ ...action, orders: action.orders.map((o) => ({ ...o, c: ID_A })) })).toString("hex");

test("without the flag the switch changes no byte of the order, no read before it, and no fee", async () => {
  assert.equal(PRIORITY, false);
  const hl = venue({ leverage: 5 });
  stand(useTrading, useMarket, { pageLeverage: 10 });
  /* The switch off. */
  usePriority.setState({ bps: 0, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null, readAt: null, spent: [], declined: null, reads: [] });
  let from = hl.reads();
  const first = await useTrading.getState().place(ORDER, { id: ID_A });
  assert.equal(first?.state, "confirmed", JSON.stringify(useTrading.getState().note));
  const off = hl.orders().at(-1);
  const offReads = hl.readsBeforeLast("clearinghouseState", from);
  /* The switch as on as it gets: on screen, 8 bps, the stake read, a quiet account — and a review that showed 8 bps. */
  usePriority.setState({ bps: 8, shown: 1, owner: OWNER, undelegated: 100, delegated: 10, mode: "standard", hypePx: 40, readAt: Date.now(), reads: quietReads() });
  from = hl.reads();
  const review = { bps: 8, takes: true, verdict: { ok: true, p: 80_000, usd: 0.4, hype: 0.01 }, declined: false };
  assert.equal((await useTrading.getState().place(ORDER, { id: ID_B, priorityPx: 100_000, priorityReview: review }))?.state, "confirmed");
  const on = hl.orders().at(-1);
  assert.equal(off.grouping, "na");
  assert.equal(on.grouping, "na");
  assert.equal(bytes(on), bytes(off), "byte for byte the order the switch did not touch");
  assert.equal(on.orders[0].c, ID_B, "under its own id (its first leg)");
  assert.equal(hl.readsBeforeLast("clearinghouseState", from), offReads, "the same reads before it — nothing weighed");
  assert.deepEqual([usePriority.getState().spent, usePriority.getState().last], [[], null], "no fee counted or written");
});
