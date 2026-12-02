/**
 * The Scalp desk's priority sees every action of the page that takes it off — the autopilot's and «Follow»'s
 * too, which sign with engines of their own and send through the same `postExchange` (`lib/trading/venue.ts`). The
 * scenario a review found: 8 bps chosen, the autopilot changes leverage, the person presses a desk key at that moment —
 * the order must go without priority, and no fee is counted or written for it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

/* A build that trades: `postExchange` sends only there. Set before the modules read it. */
process.env.NEXT_PUBLIC_RXN_TRADING = "on";
const { postExchange, priorityOffOnPage } = await import("./venue.ts");
const { venueIo } = await import("./io.ts");
const { priorityAnswered, priorityGoing } = await import("./priority-feed.ts");
const { usePriority } = await import("../speed/priority.ts");
const { IntentEngine } = await import("../../engine/intent.ts");
const { HOLD_SILENT_MS } = await import("../../engine/priority-hold.ts");

const OWNER = "0x00000000000000000000000000000000000000a1";
const accountAt = (askedAt) => ({ askedAt, answeredAt: askedAt, venueAt: askedAt, used: 100, ownAtAsk: { left: 0, answered: 0 }, ownAtAnswer: { left: 0, answered: 0 }, lastOffAt: null, twaps: 0 });
const reset = () => usePriority.setState({ bps: 8, shown: 1, owner: OWNER, undelegated: 100, delegated: 10, mode: "standard", hypePx: 40, ticketUsd: null, last: null, readAt: 0, spent: [], declined: null, reads: [accountAt(Date.now() - 1_000), accountAt(Date.now() - 11_000)] });
const market = { coin: "BTC", side: "long", type: "market", size: { coins: 0.5 }, leverage: 10, margin: "cross" };
const tick = () => new Promise((resolve) => setImmediate(resolve));
const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** Hyperliquid on this page: an order fills; a leverage change waits for `answer()` — or is never answered (`silent`). */
function venue() {
  const sent = [];
  const waiting = [];
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    sent.push(body.action);
    if (body.action.type === "updateLeverage") {
      const how = await new Promise((resolve) => waiting.push(resolve));
      if (how === "silent") return new Response("bad gateway", { status: 502 });
      return json({ status: "ok", response: { type: "default" } });
    }
    return json({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { oid: 7, totalSz: "0.5", avgPx: "68000" } }] } } });
  };
  /* An engine as the page builds one (`io.ts` `venueIo`): every action through `postExchange`, the page's register read. */
  const engine = () =>
    new IntentEngine({
      user: OWNER,
      sign: async () => ({ nonce: Date.now(), signature: { r: "0x1", s: "0x2", v: 27 } }),
      post: (body) => postExchange(body, undefined, fetchImpl),
      info: async () => null,
      now: () => Date.now(),
      sleep: async () => undefined,
      priorityHeld: () => priorityOffOnPage(),
    });
  return { sent, engine, fetchImpl, answer: (how = "ok") => waiting.shift()?.(how) };
}

test("the autopilot's leverage on its way — the person's order from the desk goes without priority, and no fee is counted", async () => {
  reset();
  const hl = venue();
  const pilot = hl.engine();
  assert.equal(priorityOffOnPage(), false, "nothing out");
  const leverage = pilot.run({ kind: "leverage", asset: 0, coin: "BTC", isCross: true, leverage: 5 }, {});
  await tick();
  assert.equal(priorityOffOnPage(), true, "the autopilot's leverage is out — the page knows, whatever engine signed it");
  /* The desk's key at that moment: the order leaves without priority, the desk says why, nothing is counted. */
  const going = priorityGoing(market, 68_000, OWNER);
  assert.equal(going.ride, null);
  assert.equal(going.request.priority, undefined);
  assert.deepEqual(usePriority.getState().spent, []);
  assert.equal(usePriority.getState().last?.dropped, "ACTION");
  hl.answer();
  assert.equal((await leverage).state, "confirmed");
  assert.equal(priorityOffOnPage(), false, "answered: nothing out");
  /* The next one rides. */
  reset();
  assert.equal(priorityGoing(market, 68_000, OWNER).request.priority, 80_000);
});

test("the leverage leaves between the switch's word and the signature — the person's engine drops the priority, and its fee is given back", async () => {
  reset();
  const hl = venue();
  const pilot = hl.engine();
  const person = hl.engine();
  /* The switch gave the order its priority: nothing was out yet. */
  const going = priorityGoing(market, 68_000, OWNER);
  assert.equal(going.request.priority, 80_000);
  assert.equal(usePriority.getState().spent.length, 1);
  /* Then the autopilot's leverage leaves, before the person's engine signs. */
  const leverage = pilot.run({ kind: "leverage", asset: 0, coin: "BTC", isCross: true, leverage: 5 }, {});
  await tick();
  const order = { asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "70000", size: "0.5", reduceOnly: false, kind: { limit: { tif: "Ioc" } } };
  const intent = await person.run({ kind: "place", orders: [order], grouping: "na", builder: null, priority: going.request.priority }, {});
  assert.deepEqual(intent.priority, { p: 80_000, rode: false, dropped: "ACTION" });
  assert.equal(hl.sent.at(-1).type, "order");
  assert.equal(hl.sent.at(-1).grouping, "na", "on the wire: no priority");
  /* What came back gives the fee back and writes none. */
  priorityAnswered(going.ride, { ok: true, state: intent.state, legs: intent.legs, priority: intent.priority });
  assert.deepEqual(usePriority.getState().spent, []);
  assert.equal(usePriority.getState().last.dropped, "ACTION");
  hl.answer();
  await leverage;
});

test("the leverage leaves while the person's order is being signed — after every check before it: the order is signed again without its priority, and nothing is paid", async () => {
  reset();
  const hl = venue();
  const pilot = hl.engine();
  /* The person's engine, as the page builds it — and a key that takes a moment to sign: the autopilot's leverage leaves
     through the same `postExchange` in that moment, after the switch's word and after the engine's check as it started. */
  let leverage = null;
  let signs = 0;
  const person = new IntentEngine({
    user: OWNER,
    sign: async () => {
      signs += 1;
      if (signs === 1) {
        leverage = pilot.run({ kind: "leverage", asset: 0, coin: "BTC", isCross: true, leverage: 5 }, {});
        await tick();
      }
      return { nonce: Date.now() + signs, signature: { r: "0x1", s: "0x2", v: 27 } };
    },
    post: (body) => postExchange(body, undefined, hl.fetchImpl),
    info: async () => null,
    now: () => Date.now(),
    sleep: async () => undefined,
    priorityHeld: () => priorityOffOnPage(),
  });
  const going = priorityGoing(market, 68_000, OWNER);
  assert.equal(going.request.priority, 80_000, "nothing was out when the switch gave it");
  const order = { asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "70000", size: "0.5", reduceOnly: false, kind: { limit: { tif: "Ioc" } } };
  const intent = await person.run({ kind: "place", orders: [order], grouping: "na", builder: null, priority: going.request.priority }, {});
  assert.equal(signs, 2, "signed with the priority, then again without it");
  const orders = hl.sent.filter((action) => action.type === "order");
  assert.equal(orders.length, 1, "one order reached Hyperliquid");
  assert.equal(orders[0].grouping, "na", "on the wire: no priority");
  assert.deepEqual(intent.priority, { p: 80_000, rode: false, dropped: "ACTION" });
  priorityAnswered(going.ride, { ok: true, state: intent.state, legs: intent.legs, priority: intent.priority });
  assert.deepEqual(usePriority.getState().spent, [], "its fee given back");
  assert.equal(usePriority.getState().last.dropped, "ACTION", "the desk says why");
  hl.answer();
  await leverage;
});

test("a leverage change Hyperliquid did not answer may still be committed — the page holds the priority off a while longer", async () => {
  reset();
  const hl = venue();
  const sent = postExchange({ action: { type: "updateLeverage", asset: 0, isCross: true, leverage: 3 }, nonce: 1, signature: { r: "0x1", s: "0x2", v: 27 } }, undefined, async (url, init) => {
    hl.sent.push(JSON.parse(init.body).action);
    return new Response("bad gateway", { status: 502 });
  });
  await assert.rejects(sent, (error) => error.code === "VENUE_SILENT");
  const at = Date.now();
  assert.equal(priorityOffOnPage(at), true, "silent: held");
  assert.equal(priorityGoing(market, 68_000, OWNER, at).ride, null);
  assert.equal(priorityOffOnPage(at + HOLD_SILENT_MS + 1_000), false, "past the window it may be committed in: let go");
});

test("an order, a cancel, a modify keep the priority — they are never in the page's register", async () => {
  reset();
  const fetchImpl = async () => json({ status: "ok", response: { type: "default" } });
  for (const action of [{ type: "order", orders: [], grouping: "na" }, { type: "cancel", cancels: [] }, { type: "batchModify", modifies: [] }, { type: "noop" }]) {
    let during = null;
    await postExchange({ action, nonce: 1, signature: {} }, undefined, async (...args) => ((during = priorityOffOnPage()), fetchImpl(...args)));
    assert.equal(during, false, action.type);
  }
  /* A transfer is: Hyperliquid takes the priority off for it too. */
  let during = null;
  await postExchange({ action: { type: "usdClassTransfer", amount: "1", toPerp: false }, nonce: 1, signature: {} }, undefined, async (...args) => ((during = priorityOffOnPage()), fetchImpl(...args)));
  assert.equal(during, true);
  assert.equal(priorityOffOnPage(), false);
});

test("the page's io gives every engine built on it the page's register — the person's, the autopilot's, «Follow»'s", () => {
  const io = venueIo({ owner: OWNER, address: OWNER });
  assert.equal(typeof io.priorityHeld, "function");
  assert.equal(io.priorityHeld(), priorityOffOnPage());
});
