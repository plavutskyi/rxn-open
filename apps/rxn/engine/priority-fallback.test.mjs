import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { IntentEngine, intentAction, legCloid, withoutPriority } from "./intent.ts";
import { packb } from "./msgpack.ts";
import { isPriorityRefusal, keepsPriority, PRIORITY_REFUSAL } from "./priority.ts";

/**
 * What the engine does with Hyperliquid's refusal of a priority. On testnet (2026-11-14) every immediate order
 * sent with `{"p": 80000}` by an account with less than 10 HYPE in staking was refused whole — in each mode and at each
 * balance — and the same order without it filled. These tests feed the engine those very answers.
 */

const RECORDED = JSON.parse(readFileSync(new URL("./fixtures/priority-refusals-testnet-2026-11-14.json", import.meta.url), "utf8"));
const OP = "0x0123456789abcdef0123456789abcd00";
const btc = (over = {}) => ({ asset: 3, coin: "BTC", szDecimals: 5, isBuy: true, price: "66000", size: "0.00022", reduceOnly: false, kind: { limit: { tif: "Ioc" } }, ...over });
const fast = (over = {}) => ({ kind: "place", orders: [btc()], grouping: "na", builder: null, priority: 80_000, ...over });
/* The answer to a filled IOC, in the shape Hyperliquid writes it (the plain order of the same testnet run: `filled`). */
const FILLED = { status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.00022", avgPx: "65950.0", oid: 1001 } }] } } };

function rig(answers, { status = () => ({ status: "unknownOid" }) } = {}) {
  let now = 1_000_000;
  const calls = { sign: [], post: [], info: [] };
  const queue = [...answers];
  const io = {
    user: "0x00000000000000000000000000000000000000aa",
    async sign(action, expiresAfter) {
      calls.sign.push({ action: structuredClone(action), expiresAfter });
      now += 1;
      return { nonce: now, signature: { r: "0x1", s: "0x2", v: 27 } };
    },
    async post(body) {
      calls.post.push(structuredClone(body));
      const next = queue.length > 1 ? queue.shift() : queue[0];
      const out = typeof next === "function" ? await next(body) : next;
      if (out instanceof Error) throw out;
      return out;
    },
    async info(body) {
      if (body.type === "clearinghouseState") return { time: now };
      calls.info.push(body);
      return status(body, now);
    },
    now: () => now,
    async sleep(ms) {
      now += ms;
    },
  };
  const engine = new IntentEngine(io);
  engine.observeVenueTime(now, now);
  return { engine, calls, advance: (ms) => (now += ms) };
}

test("the recorded answers: 26 orders with a priority under 10 HYPE, refused whole with one sentence — the one the engine knows", () => {
  assert.equal(RECORDED.refusals.length, 26);
  assert.deepEqual(new Set(RECORDED.refusals.map((r) => r.mode)), new Set(["default", "disabled", "unifiedAccount"]));
  for (const { answer } of RECORDED.refusals) {
    assert.deepEqual(answer, { status: "err", response: PRIORITY_REFUSAL });
    assert.equal(isPriorityRefusal(answer), true);
  }
  /* Only that answer: another refusal, an order's own error, a near spelling, an answer that is not one. */
  for (const not of [
    { status: "err", response: "Insufficient margin to place order. asset=3" },
    { status: "ok", response: { type: "order", data: { statuses: [{ error: PRIORITY_REFUSAL }] } } },
    { status: "err", response: `${PRIORITY_REFUSAL}.` },
    { status: "err", response: PRIORITY_REFUSAL.toLowerCase() },
    { status: "ok", response: PRIORITY_REFUSAL },
    PRIORITY_REFUSAL,
    null,
    [],
  ]) assert.equal(isPriorityRefusal(not), false, JSON.stringify(not));
});

test("on that refusal the same order goes again at once without its priority — under the same id, and it fills", async () => {
  for (const { mode, answer } of RECORDED.refusals) {
    const { engine, calls } = rig([answer, FILLED]);
    const seen = [];
    const intent = await engine.run(fast(), { midOf: () => 66_000 }, (i) => seen.push(i), OP);
    assert.equal(intent.state, "confirmed", mode);
    assert.equal(intent.legs[0].kind, "filled");
    assert.deepEqual(intent.priority, { p: 80_000, rode: false, dropped: "REFUSED" }, "the page is told the priority was not taken, and why");
    assert.equal(calls.post.length, 2, "one refusal, one order");
    const [first, second] = calls.post.map((body) => body.action);
    assert.deepEqual(first.grouping, { p: 80_000 });
    assert.equal(second.grouping, "na");
    /* The same order: the same id on the wire, every field but the grouping the same. */
    assert.equal(first.orders[0].c, OP);
    assert.equal(second.orders[0].c, OP);
    assert.deepEqual({ ...first, grouping: "na" }, second);
    /* Byte for byte the order as it goes with no priority at all. */
    const plain = intentAction({ id: OP, spec: withoutPriority(fast()) });
    assert.equal(Buffer.from(packb(second)).toString("hex"), Buffer.from(packb(plain)).toString("hex"));
    assert.notEqual(calls.post[0].nonce, calls.post[1].nonce, "signed anew: a nonce is never used twice");
    assert.equal(engine.ledger.byCloid(OP).status, "filled");
    /* Every state once, in order; the refusal is said on the way, never as the end. */
    assert.deepEqual([...new Set(seen.map((i) => i.state))], ["draft", "preflight", "signed", "sent", "confirmed"]);
    assert.ok(seen.some((i) => i.state === "sent" && i.priority?.dropped === "REFUSED"));
  }
});

test("only once — refused again, the order stands refused with Hyperliquid's word; never a third send", async () => {
  const refusal = RECORDED.refusals[0].answer;
  const { engine, calls } = rig([refusal, refusal]);
  const intent = await engine.run(fast(), {}, undefined, OP);
  assert.equal(calls.post.length, 2);
  assert.equal(intent.state, "rejected");
  assert.equal(intent.detail, PRIORITY_REFUSAL);
  assert.equal(intent.priority.dropped, "REFUSED");
  /* The id was signed: the same operation run again is refused before it is signed — it never goes twice. */
  const again = await engine.run(fast(), {}, undefined, OP);
  assert.deepEqual(again.problems, ["DUPLICATE"]);
  assert.equal(calls.post.length, 2);
});

test("no retry on anything else — another refusal, an order's own error, an order that carried no priority", async () => {
  const margin = { status: "ok", response: { type: "order", data: { statuses: [{ error: "Insufficient margin to place order. asset=3" }] } } };
  for (const answer of [margin, { status: "err", response: "Order price cannot be more than 80% away from the reference price" }, FILLED]) {
    const { engine, calls } = rig([answer, FILLED]);
    const intent = await engine.run(fast(), {}, undefined, OP);
    assert.equal(calls.post.length, 1, JSON.stringify(answer));
    assert.equal(intent.priority.rode, true);
  }
  /* An order with no priority that somehow met those words is not sent again. */
  const { engine, calls } = rig([RECORDED.refusals[0].answer, FILLED]);
  const intent = await engine.run(fast({ priority: undefined }), {}, undefined, OP);
  assert.equal(calls.post.length, 1);
  assert.equal(intent.state, "rejected");
  assert.equal(intent.priority, undefined, "nothing was asked: nothing to say");
  /* Nor orders that cannot carry one: the priority never rode, and the refusal is not theirs. */
  const bracket = rig([RECORDED.refusals[0].answer, FILLED]);
  const withExits = await bracket.engine.run(fast({ orders: [btc(), btc({ isBuy: false, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "60000", tpsl: "sl" } } })], grouping: "normalTpsl" }), {}, undefined, OP);
  assert.equal(bracket.calls.post.length, 1);
  assert.equal(withExits.priority, undefined);
});

test("refused, then silent — the order without priority is asked for by its own id, never sent a third time", async () => {
  const { engine, calls } = rig([RECORDED.refusals[0].answer, new Error("socket closed")], {
    status: (body) => (body.type === "orderStatus" && body.oid === OP ? { status: "order", order: { order: { coin: "BTC", side: "B", limitPx: "66000", sz: "0.0", oid: 1001, timestamp: 1, origSz: "0.00022", reduceOnly: false, cloid: OP }, status: "filled", statusTimestamp: 2 } } : { status: "unknownOid" }),
  });
  const intent = await engine.run(fast(), {}, undefined, OP);
  assert.equal(calls.post.length, 2);
  assert.equal(intent.state, "confirmed");
  assert.equal(intent.settledBy, "status");
  assert.equal(intent.priority.dropped, "REFUSED");
  assert.ok(calls.info.every((body) => body.oid === legCloid(OP, 0)), "asked by the order's id");
});

test("while an action that takes the priority off is on its way, an order goes without one — and with one once it is answered", async () => {
  assert.equal(keepsPriority("order"), true);
  for (const type of ["updateLeverage", "updateIsolatedMargin", "twapOrder", "usdClassTransfer", undefined]) assert.equal(keepsPriority(type), false, String(type));
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const { engine, calls } = rig([() => held.then(() => ({ status: "ok", response: { type: "default" } })), FILLED, FILLED]);
  const lever = engine.run({ kind: "leverage", asset: 3, coin: "BTC", isCross: true, leverage: 10 }, {});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(engine.priorityHeld(), true);
  const during = await engine.run(fast(), {}, undefined, "0x0123456789abcdef0123456789abce00");
  assert.equal(calls.post[1].action.grouping, "na", "no fee paid for a priority Hyperliquid has taken off");
  assert.deepEqual(during.priority, { p: 80_000, rode: false, dropped: "ACTION" });
  release();
  assert.equal((await lever).state, "confirmed");
  assert.equal(engine.priorityHeld(), false, "answered: committed");
  const after = await engine.run(fast(), {}, undefined, "0x0123456789abcdef0123456789abcf00");
  assert.deepEqual(calls.post[2].action.grouping, { p: 80_000 });
  assert.deepEqual(after.priority, { p: 80_000, rode: true, dropped: null });
});

test("an action that takes the priority off and is never answered holds it only until it can no longer be committed", async () => {
  const { engine, calls } = rig([new Error("no answer"), FILLED]);
  const lever = await engine.run({ kind: "leverage", asset: 3, coin: "BTC", isCross: true, leverage: 10 }, {});
  assert.equal(lever.detail, "unknown");
  assert.equal(engine.priorityHeld(), true, "it may still be on its way");
  const during = await engine.run(fast(), {}, undefined, "0x0123456789abcdef0123456789abce00");
  assert.equal(during.priority.dropped, "ACTION");
  assert.equal(calls.post[1].action.grouping, "na");
  /* Past its expiry and the grace, it can no longer be committed: an order rides again. */
  const { engine: later, calls: laterCalls, advance } = rig([new Error("no answer"), FILLED]);
  await later.run({ kind: "leverage", asset: 3, coin: "BTC", isCross: true, leverage: 10 }, {});
  advance(15_000 + 5_000 - 10);
  assert.equal(later.priorityHeld(), true);
  advance(10);
  assert.equal(later.priorityHeld(), false);
  await later.run(fast(), {}, undefined, "0x0123456789abcdef0123456789abce00");
  assert.deepEqual(laterCalls.post[1].action.grouping, { p: 80_000 });
});

test("the window between the check and the send — an action that takes the priority off leaves while the order is signed: signed again without it, sent without it, nothing paid", async () => {
  /* Another engine of the page (the autopilot's) — known to this one only through its io, as `venueIo` reads the page's
     register. It leaves while this engine waits for the key: after the check as the run starts, before the send. */
  let elsewhere = false;
  let signing = 0;
  const { engine, calls } = rig([FILLED]);
  const io = engine.io;
  io.priorityHeld = () => elsewhere;
  const sign = io.sign;
  io.sign = async (action, expiresAfter) => {
    signing += 1;
    if (signing === 1) elsewhere = true;
    return sign(action, expiresAfter);
  };
  const seen = [];
  const intent = await engine.run(fast(), { midOf: () => 66_000 }, (i) => seen.push(i), OP);
  assert.equal(calls.sign.length, 2, "signed with the priority, then again without it — nothing went in between");
  assert.deepEqual(calls.sign[0].action.grouping, { p: 80_000 });
  assert.equal(calls.sign[1].action.grouping, "na");
  assert.equal(calls.post.length, 1, "one order sent: the one without the priority");
  assert.equal(calls.post[0].action.grouping, "na");
  /* Byte for byte the order with no priority at all, under the same id. */
  assert.equal(Buffer.from(packb(calls.post[0].action)).toString("hex"), Buffer.from(packb(intentAction({ id: OP, spec: withoutPriority(fast()) }))).toString("hex"));
  assert.equal(intent.state, "confirmed");
  assert.deepEqual(intent.priority, { p: 80_000, rode: false, dropped: "ACTION" }, "the page is told: no fee, and why");
  assert.ok(seen.some((i) => i.state === "signed" && i.priority?.dropped === "ACTION"), "said before the send");
  /* Nothing on its way at the check, nothing at the send: it rides, signed once. */
  const quiet = rig([FILLED]);
  quiet.engine.io.priorityHeld = () => false;
  const rode = await quiet.engine.run(fast(), {}, undefined, OP);
  assert.equal(quiet.calls.sign.length, 1);
  assert.deepEqual(quiet.calls.post[0].action.grouping, { p: 80_000 });
  assert.deepEqual(rode.priority, { p: 80_000, rode: true, dropped: null });
});

test("the second check never touches an order without a priority, a close, the Guard or «Panic»: one signature, no wait, the same bytes", async () => {
  for (const [name, spec] of [
    ["an order with no priority", fast({ priority: undefined })],
    ["a close (reduce-only IOC)", fast({ priority: undefined, orders: [btc({ isBuy: false, reduceOnly: true })] })],
    ["the Guard's stop", { kind: "place", orders: [btc({ isBuy: false, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "60000", tpsl: "sl" } } })], grouping: "positionTpsl", builder: null }],
    ["a cancel («Panic»)", { kind: "cancel", by: "oid", cancels: [{ asset: 3, oid: 1001 }] }],
  ]) {
    const { engine, calls } = rig([FILLED]);
    let asked = 0;
    engine.io.priorityHeld = () => (asked += 1) > 0;
    await engine.run(spec, {}, undefined, OP);
    assert.equal(calls.sign.length, 1, `${name}: signed once`);
    assert.equal(asked, 0, `${name}: the register is never even read`);
    if (spec.kind === "place") assert.equal(Buffer.from(packb(calls.post[0].action)).toString("hex"), Buffer.from(packb(intentAction({ id: OP, spec }))).toString("hex"), `${name}: the same bytes`);
  }
});
