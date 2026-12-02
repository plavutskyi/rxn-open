import assert from "node:assert/strict";
import test from "node:test";

import { IntentEngine, intentAction, legCloid } from "./intent.ts";
import { signL1Action } from "./signing.ts";
import { sentLegs, venueAction, venueAsks, venueFacts, venueGate, venueSpec, venueUnread, VENUE_DEADLINE_MS } from "./venue-order.ts";
import { IGNP_ASSET, rulesInfo, STAR } from "./fixtures/venue-rules-kit.mjs";

/*
 * Hyperliquid's own rules on every order the engine sends — on the recorded answers of 13.11.2026 and a dex
 * that keeps a list («ignp», testnet). The line: a close, a reduce and a turnover are never refused — on a dex closed to
 * the account they go carrying reduce-only; only an order that can only open is refused; without the gate the action and
 * its signature are byte for byte what they were.
 */

const KEY = "0x0123456789012345678901234567890123456789012345678901234567890123";
const OP = "0x72786e0000000000000000000000aa00";
const order = (coin, isBuy, size, over = {}) => ({ asset: coin === "BTC" ? 0 : IGNP_ASSET[coin], coin, szDecimals: 4, isBuy, price: isBuy ? "101000" : "99000", size: String(size), reduceOnly: false, kind: { limit: { tif: "Ioc" } }, ...over });
const place = (...orders) => ({ kind: "place", orders, grouping: "na", builder: null });
const facts = (over = {}) => ({ rule: "normal", hyperp: false, states: null, permissioned: new Set(["ignp"]), held: 0, margin: null, ...over });
const removed = new Map([["ignp", null]]);

test("venueSpec: a market these rules do not touch — the very same spec comes back, and so the same action", () => {
  const spec = place(order("BTC", true, 0.01));
  for (const f of [null, facts(), facts({ held: null }), facts({ held: 3 })]) assert.equal(venueSpec(spec, () => f).spec, spec);
  const cancel = { kind: "cancel", by: "oid", cancels: [{ asset: IGNP_ASSET["ignp:BTC"], coin: "ignp:BTC", oid: 1 }] };
  assert.equal(venueSpec(cancel, () => facts({ states: removed })).spec, cancel, "a cancel is never touched");
  const leverage = { kind: "leverage", asset: 0, coin: "ignp:BTC", isCross: false, leverage: 2 };
  assert.equal(venueSpec(leverage, () => facts({ states: removed })).spec, leverage);
});

test("venueSpec, approval removed: a close goes reduce-only, a turnover goes reduce-only with its rest said, an order that only opens is refused", () => {
  const ruled = (spec, held) => venueSpec(spec, () => facts({ states: removed, held }));
  const close = ruled(place(order("ignp:BTC", false, 0.5)), 0.5);
  assert.equal(close.ok, true);
  assert.equal(close.spec.orders[0].reduceOnly, true);
  assert.deepEqual(close.notes.map((n) => [n.reach, n.send, n.refusal]), [["reduces", "reduceOnly", null]]);
  /* The wire: `r` true, every field in its place — the signature is over them. */
  const sent = intentAction({ id: OP, spec: close.spec }).orders[0];
  const asked = intentAction({ id: OP, spec: place(order("ignp:BTC", false, 0.5)) }).orders[0];
  assert.deepEqual(sent, { ...asked, r: true });
  assert.deepEqual(Object.keys(sent), Object.keys(asked));

  const flip = ruled(place(order("ignp:BTC", false, 2)), 0.5);
  assert.deepEqual([flip.ok, flip.spec.orders[0].reduceOnly, flip.notes[0].reach, flip.notes[0].refusal.code], [true, true, "flips", "NOT_PERMITTED"]);
  const unread = ruled(place(order("ignp:BTC", false, 2)), null);
  assert.deepEqual([unread.ok, unread.spec.orders[0].reduceOnly, unread.notes[0].reach], [true, true, "unread"], "a read that failed never refuses a close");

  for (const [isBuy, held] of [[true, 0.5], [true, 0], [false, 0]]) {
    const opens = ruled(place(order("ignp:BTC", isBuy, 0.1)), held);
    assert.deepEqual([opens.ok, opens.note?.refusal.code, opens.note?.send], [false, "NOT_PERMITTED", "refuse"], `${isBuy} on ${held}`);
  }
  /* Set to reduce-only: the same, with its own code. */
  const ro = venueSpec(place(order("ignp:BTC", true, 0.1)), () => facts({ states: new Map([["ignp", { reduceOnly: true, liquidatorDeposit: false }]]), held: 0 }));
  assert.equal(ro.note.refusal.code, "REDUCE_ONLY");
});

test("venueSpec: orders of one action are taken in turn — the position as the ones before leave it", () => {
  /* A short of 1 closed by two buys of 0.6: the first reduces, the second turns over — both go reduce-only. */
  const two = venueSpec(place(order("ignp:BTC", true, 0.6), order("ignp:BTC", true, 0.6)), () => facts({ states: removed, held: -1 }));
  assert.deepEqual(two.notes.map((n) => n.reach), ["reduces", "flips"]);
  assert.deepEqual(two.spec.orders.map((o) => o.reduceOnly), [true, true]);
  /* An entry with its stop and take-profit (`normalTpsl`): on a dex closed to the account the entry opens — refused whole. */
  const bracket = { kind: "place", grouping: "normalTpsl", builder: null, orders: [order("ignp:BTC", true, 0.1), order("ignp:BTC", false, 0.1, { reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "90000", tpsl: "sl" } } })] };
  assert.equal(venueSpec(bracket, () => facts({ states: removed, held: 0 })).ok, false);
  /* A move and a trailing stop: the same verdict on the order they send. */
  const modify = venueSpec({ kind: "modify", target: 7, order: order("ignp:BTC", false, 0.2, { kind: { limit: { tif: "Gtc" } } }), keepCloid: null }, () => facts({ states: removed, held: 0.5 }));
  assert.equal(modify.spec.order.reduceOnly, true);
  const trailing = venueSpec({ kind: "trailing", asset: IGNP_ASSET["ignp:BTC"], coin: "ignp:BTC", szDecimals: 4, isBuy: false, size: "0.5", reduceOnly: false, retracementPct: "1", activationPx: null }, () => facts({ states: removed, held: 0.5 }));
  assert.equal(trailing.spec.reduceOnly, true);
});

test("venueGate: reads the rules, and the position only where it changes the verdict; a read that fails refuses nothing", async () => {
  const clock = () => 1_000;
  const btc = place(order("BTC", true, 0.01));
  const plain = rulesInfo();
  assert.equal((await venueGate({ user: "0x00000000000000000000000000000000000000aa", info: plain.info, now: clock })(btc)).spec, btc);
  assert.deepEqual(plain.asked.map((b) => b.type), ["metaAndAssetCtxs"], "Hyperliquid's own BTC: no standing read, no position read");

  const closed = rulesInfo({ star: STAR.removed, held: { "ignp:BTC": 0.5 } });
  const gate = venueGate({ user: "0x00000000000000000000000000000000000000AA", info: closed.info, now: clock });
  const close = await gate(place(order("ignp:BTC", false, 0.5)));
  assert.equal(close.spec.orders[0].reduceOnly, true);
  assert.ok(closed.asked.some((b) => b.type === "clearinghouseState" && b.dex === "ignp" && b.user === "0x00000000000000000000000000000000000000aa"));
  /* The standing and the list of dexes are kept: a second order reads only the position again. */
  const before = closed.asked.length;
  await gate(place(order("ignp:BTC", false, 0.5)));
  assert.deepEqual(closed.asked.slice(before).map((b) => b.type), ["clearinghouseState"]);

  /* Every read fails: nothing refused, a close still goes — reduce-only only where the standing was read as closed. */
  const silent = rulesInfo({ failing: ["userStarState", "perpDexs", "metaAndAssetCtxs", "clearinghouseState"] });
  const spec = place(order("ignp:BTC", true, 0.5));
  assert.equal((await venueGate({ user: "0x00000000000000000000000000000000000000aa", info: silent.info, now: clock })(spec)).spec, spec);
  const blind = rulesInfo({ star: STAR.removed, failing: ["clearinghouseState"] });
  const unread = await venueGate({ user: "0x00000000000000000000000000000000000000aa", info: blind.info, now: clock })(place(order("ignp:BTC", false, 0.5)));
  assert.deepEqual([unread.ok, unread.spec.orders[0].reduceOnly, unread.notes[0].reach], [true, true, "unread"]);
});

/** An engine on the made-up Hyperliquid, signing with a real key: what it signed and posted. */
function engineOn(io, gate) {
  let nonce = 1_700_000_000_000;
  const signed = [];
  const posted = [];
  const engine = new IntentEngine(
    {
      user: "0x00000000000000000000000000000000000000aa",
      async sign(action, expiresAfter) {
        nonce += 1;
        const signature = await signL1Action(KEY, action, nonce, "Testnet", expiresAfter);
        signed.push(JSON.stringify({ action, signature }));
        return { nonce, signature };
      },
      async post(body) {
        posted.push(body);
        if (body.action.type === "cancel") return { status: "ok", response: { type: "cancel", data: { statuses: body.action.cancels.map(() => "success") } } };
        return { status: "ok", response: { type: "order", data: { statuses: body.action.orders.map((o) => ({ filled: { oid: 9, totalSz: o.s, avgPx: o.p, cloid: o.c } })) } } };
      },
      info: io.info,
      now: () => 1_700_000_000_000,
      sleep: async () => {},
    },
    gate ? { venue: venueGate({ user: "0x00000000000000000000000000000000000000aa", info: io.info, now: () => 1_700_000_000_000 }) } : {},
  );
  return { engine, signed, posted };
}

test("the engine with the gate and without: an order the rules do not touch is signed byte for byte the same; a close on a closed dex carries reduce-only", async () => {
  for (const spec of [place(order("BTC", true, 0.01)), place(order("ignp:BTC", true, 0.1)), place(order("ignp:BTC", false, 0.5))]) {
    const off = engineOn(rulesInfo({ star: STAR.approved, held: { "ignp:BTC": 0.5 } }), false);
    const on = engineOn(rulesInfo({ star: STAR.approved, held: { "ignp:BTC": 0.5 } }), true);
    const a = await off.engine.run(spec, {}, undefined, OP);
    const b = await on.engine.run(spec, {}, undefined, OP);
    assert.equal(on.signed[0], off.signed[0], `${spec.orders[0].coin}: the same action and signature`);
    assert.deepEqual([a.state, b.state, "rules" in b], ["confirmed", "confirmed", false]);
  }
  const off = engineOn(rulesInfo({ star: STAR.removed, held: { "ignp:BTC": 0.5 } }), false);
  const on = engineOn(rulesInfo({ star: STAR.removed, held: { "ignp:BTC": 0.5 } }), true);
  await off.engine.run(place(order("ignp:BTC", false, 0.5)), {}, undefined, OP);
  const closed = await on.engine.run(place(order("ignp:BTC", false, 0.5)), {}, undefined, OP);
  assert.equal(off.posted[0].action.orders[0].r, false, "without the gate: as the caller asked");
  assert.equal(on.posted[0].action.orders[0].r, true, "with it: reduce-only");
  assert.equal(on.posted[0].action.orders[0].c, legCloid(OP, 0));
  assert.notEqual(on.signed[0], off.signed[0]);
  assert.deepEqual([closed.state, closed.rules.map((n) => n.send)], ["confirmed", ["reduceOnly"]]);
  /* An order that only opens: refused before anything is signed, with the rule's code. */
  const opens = await on.engine.run(place(order("ignp:BTC", true, 0.1)), {}, undefined, "0x72786e0000000000000000000000ab00");
  assert.deepEqual([opens.state, opens.problems, opens.detail, opens.rules[0].send, on.signed.length], ["rejected", ["VENUE_RULE"], "NOT_PERMITTED", "refuse", 1]);
  /* A gate that throws refuses nothing. */
  const io = engineOn(rulesInfo(), false).engine["io"];
  const broken = new IntentEngine(io, { venue: async () => { throw new Error("down"); } });
  const went = await broken.run({ kind: "cancel", by: "oid", cancels: [{ asset: 0, coin: "BTC", oid: 1 }] }, {});
  assert.deepEqual([went.state, went.problems], ["confirmed", []]);
});

/* ---------------------------------------------- a way out first, the reads short */

test("an action of several orders: one against the position the action began with is never refused — a grid's sells on a long go reduce-only together", () => {
  const ruled = (spec, held) => venueSpec(spec, () => facts({ states: removed, held }));
  /* Long 1: three sells of 0.6 — reduces, turns over, then (on what the first two leave) would add: all three against the long. */
  const sells = ruled(place(order("ignp:BTC", false, 0.6), order("ignp:BTC", false, 0.6), order("ignp:BTC", false, 0.6)), 1);
  assert.equal(sells.ok, true);
  assert.deepEqual(sells.spec.orders.map((o) => o.reduceOnly), [true, true, true]);
  assert.deepEqual(sells.notes.map((n) => [n.send, n.reach]), [["reduceOnly", "reduces"], ["reduceOnly", "flips"], ["reduceOnly", "reduces"]], "the third: against the long the action began with");
  /* An order on the position's own side still can only open: it alone is refused — the sell beside it goes. */
  const mixed = ruled(place(order("ignp:BTC", true, 0.1), order("ignp:BTC", false, 0.5)), 1);
  assert.deepEqual([mixed.ok, mixed.spec.orders.map((o) => [o.isBuy, o.reduceOnly])], [true, [[false, true]]]);
  assert.deepEqual(mixed.notes.filter((n) => n.send === "refuse").map((n) => [n.leg, n.refusal.code, n.reach]), [[0, "NOT_PERMITTED", "adds"]]);
  /* Nothing held at the start: every order opens — refused as before. */
  assert.equal(ruled(place(order("ignp:BTC", false, 0.6), order("ignp:BTC", true, 0.6)), 0).ok, false);
  /* The keeper's path, an action already built: the same. */
  const wire = (b, s) => ({ a: IGNP_ASSET["ignp:BTC"], b, p: b ? "101000" : "99000", s, r: false, t: { limit: { tif: "Ioc" } } });
  const built = venueAction({ type: "order", orders: [wire(false, "0.6"), wire(false, "0.6"), wire(false, "0.6")], grouping: "na" }, (a) => (a === IGNP_ASSET["ignp:BTC"] ? "ignp:BTC" : null), () => facts({ states: removed, held: 1 }));
  assert.deepEqual([built.ok, built.action.orders.map((o) => o.r)], [true, [true, true, true]]);
});

test("venueGate reads nothing for what only reduces — a close, Panic's closes, the Guard, TP and SL, a reduce-only move or trailing stop", async () => {
  const closed = rulesInfo({ star: STAR.removed, held: { "ignp:BTC": 0.5 } });
  const gate = venueGate({ user: "0x00000000000000000000000000000000000000aa", info: closed.info, now: () => 1_000 });
  const close = place(order("ignp:BTC", false, 0.5, { reduceOnly: true }));
  const stop = { kind: "place", grouping: "positionTpsl", builder: null, orders: [order("ignp:BTC", false, 0.5, { reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "90000", tpsl: "sl" } } })] };
  const move = { kind: "modify", target: 7, order: order("ignp:BTC", false, 0.5, { reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "91000", tpsl: "sl" } } }), keepCloid: null };
  const trailing = { kind: "trailing", asset: IGNP_ASSET["ignp:BTC"], coin: "ignp:BTC", szDecimals: 4, isBuy: false, size: "0.5", reduceOnly: true, retracementPct: "1", activationPx: null };
  for (const spec of [close, stop, move, trailing, { kind: "cancel", by: "oid", cancels: [{ asset: 0, coin: "ignp:BTC", oid: 1 }] }]) assert.equal((await gate(spec)).spec, spec);
  assert.deepEqual(closed.asked, [], "not one read");
  assert.deepEqual(venueAsks(place(order("ignp:BTC", false, 0.5, { reduceOnly: true }), order("ignp:SOL", true, 1))), ["ignp:SOL"]);
});

test("the engine asks no rules at all for a way out; for an order that may open, the position the caller read stands in for a read", async () => {
  let asked = 0;
  const io = { user: "0x00000000000000000000000000000000000000aa", now: () => 1_000, async sign() { return { nonce: 1, signature: { r: "0x1", s: "0x2", v: 27 } }; }, async post() { return { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } } }; }, async info() { return null; } };
  const engine = new IntentEngine(io, { venue: async (spec) => (asked += 1, { ok: true, spec, notes: [] }) });
  await engine.run(place(order("ignp:BTC", false, 0.5, { reduceOnly: true })), {});
  await engine.run({ kind: "cancel", by: "oid", cancels: [{ asset: 0, coin: "ignp:BTC", oid: 1 }] }, {});
  assert.equal(asked, 0);
  await engine.run(place(order("ignp:BTC", false, 0.5)), {});
  assert.equal(asked, 1);

  const closed = rulesInfo({ star: STAR.removed, held: { "ignp:BTC": 0.5 } });
  const gate = venueGate({ user: "0x00000000000000000000000000000000000000aa", info: closed.info, now: () => 1_000 });
  const out = await gate(place(order("ignp:BTC", false, 0.5)), (coin) => (coin === "ignp:BTC" ? { size: 0.5, margin: "cross" } : undefined));
  assert.equal(out.spec.orders[0].reduceOnly, true);
  assert.ok(!closed.asked.some((b) => b.type === "clearinghouseState"), "the position was not read again");
  /* Known flat: an order there only opens — refused, with nothing read of the position. */
  assert.equal((await gate(place(order("ignp:BTC", false, 0.5)), () => null)).ok, false);
});

test("venueGate: the reads for an order that may open have a short deadline — past it the gate fails and the engine sends the order as it came", async () => {
  let aborted = 0;
  const silent = (body, signal) => new Promise((_, reject) => signal?.addEventListener("abort", () => (aborted += 1, reject(new Error("aborted")))));
  const gate = venueGate({ user: "0x00000000000000000000000000000000000000aa", info: silent, now: () => 1_000, deadlineMs: 30 });
  const started = Date.now();
  await assert.rejects(gate(place(order("ignp:BTC", true, 0.1))), /deadline/);
  assert.ok(Date.now() - started < 1_000);
  assert.ok(aborted > 0, "the reads are let go");
  assert.equal(VENUE_DEADLINE_MS <= 2_000, true);
  /* The engine takes a gate that fails for one that says nothing: the order goes as it came, signed as without rules. */
  const posted = [];
  const io = { user: "0x00000000000000000000000000000000000000aa", now: () => 1_000, async sign(action) { return { nonce: 1, signature: await signL1Action(KEY, action, 1, "Testnet") }; }, async post(body) { posted.push(body); return { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } } }; }, async info() { return null; } };
  const ruled = new IntentEngine(io, { venue: gate });
  const plain = new IntentEngine({ ...io, post: async (body) => (posted.push(body), { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } } }) });
  const spec = place(order("ignp:BTC", true, 0.1, { kind: { limit: { tif: "Gtc" } } }));
  await ruled.run(spec, {}, undefined, OP);
  await plain.run(spec, {}, undefined, OP);
  assert.deepEqual(posted[0], posted[1], "byte for byte, signature too");
});

test("rules not known, one meaning: a standing read that fails at once and one that never answers are both «unread» — the site sends the order as it came either way", async () => {
  const user = "0x00000000000000000000000000000000000000aa";
  const entry = place(order("ignp:BTC", true, 0.1));
  /* The facts: `userStarState` failing at once, and `perpDexs` failing at once on a dex the state does not name — «unread», never «open». */
  for (const failing of [["userStarState"], ["perpDexs"]]) {
    const reads = rulesInfo({ star: STAR.none, failing });
    const facts = await venueFacts({ user, info: reads.info, now: () => 1 })(["ignp:BTC", "BTC"]);
    assert.deepEqual(venueUnread(facts), ["ignp:BTC"], `${failing}: the HIP-3 market's standing unread, Hyperliquid's own BTC never`);
  }
  const read = await venueFacts({ user, info: rulesInfo({ star: STAR.approved }).info, now: () => 1 })(["ignp:BTC"]);
  assert.deepEqual(venueUnread(read), [], "read and approved: known");
  /* The gate: quick failure — the very spec; a read that never answers — the gate fails, and the engine sends the spec as it came. */
  const quick = await venueGate({ user, info: rulesInfo({ star: null }).info, now: () => 1 })(entry);
  assert.deepEqual([quick.ok, quick.spec, quick.notes], [true, entry, []]);
  const hung = venueGate({ user, info: (body, signal) => (body.type === "userStarState" ? new Promise((_, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted")))) : rulesInfo().info(body)), now: () => 1, deadlineMs: 30 });
  await assert.rejects(hung(entry), /deadline/);
  const posted = [];
  const io = { user, now: () => 1_000, async sign(action) { return { nonce: 1, signature: await signL1Action(KEY, action, 1, "Testnet") }; }, async post(body) { posted.push(body); return { status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } } }; }, async info() { return null; } };
  const gated = (gate) => new IntentEngine(io, { venue: gate });
  await gated(venueGate({ user, info: rulesInfo({ star: null }).info, now: () => 1 })).run(entry, {}, undefined, OP);
  await gated(hung).run(entry, {}, undefined, OP);
  await new IntentEngine(io).run(entry, {}, undefined, OP);
  assert.equal(posted.length, 3);
  assert.deepEqual(posted[0], posted[2], "a quick failure: signed as without the rules");
  assert.deepEqual(posted[1], posted[2], "a read that never answers: the same");
});

/* ---------------------------------------------- a refusal takes only its own order */

test("an entry refused beside a reduce-only close: the close goes, the entry alone is refused with its reason; an entry alone — refused; closes alone — go", () => {
  const ruled = (spec, held = 0.5) => venueSpec(spec, () => facts({ states: removed, held }));
  const entry = order("ignp:BTC", true, 0.1);
  const close = order("ignp:BTC", false, 0.5, { reduceOnly: true });
  /* Entry first, then the close: the close goes as asked — the very order, reduce-only already. */
  const both = ruled(place(entry, close));
  assert.equal(both.ok, true);
  assert.deepEqual(both.spec.orders, [close], "only the close is sent");
  const left = both.notes.find((n) => n.send === "refuse");
  assert.deepEqual([left.leg, left.coin, left.reach, left.refusal.code, left.permit], [0, "ignp:BTC", "adds", "NOT_PERMITTED", "removed"]);
  assert.match(left.refusal.words, /approved/, "with the rule's own sentence");
  assert.deepEqual(sentLegs(2, both.notes), [1], "leg 0 of the answer is the close asked second");
  /* The close first: the entry after it is judged on what the close leaves — still on nothing held: refused. */
  const closeFirst = ruled(place(close, entry));
  assert.deepEqual([closeFirst.ok, closeFirst.spec.orders, closeFirst.notes.map((n) => n.leg)], [true, [close], [1]]);
  assert.deepEqual(sentLegs(2, closeFirst.notes), [0]);
  /* A sell against the long that is not marked reduce-only: it goes carrying reduce-only, beside the refused entry. */
  const sell = ruled(place(entry, order("ignp:BTC", false, 0.5)));
  assert.deepEqual(sell.spec.orders.map((o) => [o.isBuy, o.reduceOnly]), [[false, true]]);
  assert.deepEqual(sell.notes.map((n) => [n.send, n.reach, n.leg]), [["reduceOnly", "reduces", undefined], ["refuse", "adds", 0]]);
  /* An entry on a market these rules do not touch goes beside it: only the refused order is left out. */
  const other = venueSpec(place(order("BTC", true, 0.01), entry), (coin) => (coin === "BTC" ? null : facts({ states: removed, held: 0.5 })));
  assert.deepEqual([other.ok, other.spec.orders.map((o) => o.coin), sentLegs(2, other.notes)], [true, ["BTC"], [0]]);

  /* An action of the entry alone: refused — nothing is left to go — as before, with no place named. */
  const alone = ruled(place(entry));
  assert.deepEqual([alone.ok, alone.note.send, alone.note.refusal.code, "leg" in alone.note], [false, "refuse", "NOT_PERMITTED", false]);
  /* Several entries, every one refused: refused whole by the first. */
  assert.equal(ruled(place(entry, order("ignp:BTC", true, 0.2))).ok, false);

  /* Closes alone: they go — the very spec, nothing read of them changes it. */
  const closes = place(close, order("ignp:BTC", false, 0.2, { reduceOnly: true }));
  const went = ruled(closes);
  assert.deepEqual([went.ok, went.spec, went.notes], [true, closes, []]);

  /* An entry with its own TP and SL (`normalTpsl`): they fire only after it — refused whole, the stop does not go alone. */
  const bracket = { kind: "place", grouping: "normalTpsl", builder: null, orders: [entry, order("ignp:BTC", false, 0.1, { reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "90000", tpsl: "sl" } } })] };
  assert.equal(ruled(bracket).ok, false);
  /* Moves stand apart: a refused move is left out (its order rests as it was), a move that closes goes. */
  const moves = { kind: "batchModify", modifies: [{ target: 1, order: entry, keepCloid: null }, { target: 2, order: close, keepCloid: null }] };
  const moved = ruled(moves);
  assert.deepEqual([moved.ok, moved.spec.modifies.map((m) => m.target), moved.notes.map((n) => n.leg)], [true, [2], [0]]);
  assert.equal(ruled({ kind: "modify", target: 1, order: entry, keepCloid: null }).ok, false, "a move of one order that only opens: refused");
});

test("the keeper's path, an action already built: the same — the close goes on the wire, the entry alone is refused", () => {
  const wire = (b, s, r = false) => ({ a: IGNP_ASSET["ignp:BTC"], b, p: b ? "101000" : "99000", s, r, t: { limit: { tif: "Ioc" } } });
  const coinOf = (a) => (a === IGNP_ASSET["ignp:BTC"] ? "ignp:BTC" : null);
  const ruled = (action) => venueAction(action, coinOf, () => facts({ states: removed, held: 0.5 }));
  const close = wire(false, "0.5", true);
  const both = ruled({ type: "order", orders: [wire(true, "0.1"), close], grouping: "na" });
  assert.equal(both.ok, true);
  assert.deepEqual(both.action, { type: "order", orders: [close], grouping: "na" });
  assert.equal(both.action.orders[0], close, "the close's own wire, untouched");
  assert.deepEqual(both.notes.map((n) => [n.send, n.leg, n.refusal.code]), [["refuse", 0, "NOT_PERMITTED"]]);
  const alone = ruled({ type: "order", orders: [wire(true, "0.1")], grouping: "na" });
  assert.deepEqual([alone.ok, alone.note.refusal.code], [false, "NOT_PERMITTED"]);
  /* The keeper's entry with its stop (`normalTpsl`): refused whole. */
  assert.equal(ruled({ type: "order", orders: [wire(true, "0.1"), { ...wire(false, "0.1", true), t: { trigger: { isMarket: true, triggerPx: "90000", tpsl: "sl" } } }], grouping: "normalTpsl" }).ok, false);
  const closes = { type: "order", orders: [close], grouping: "na" };
  const went = ruled(closes);
  assert.deepEqual([went.ok, went.action === closes, went.notes], [true, true, []]);
});

test("the engine: an entry refused beside a close — the close is signed and sent alone under its own leg, the entry said with its reason; an entry alone is never signed", async () => {
  const entry = order("ignp:BTC", true, 0.1);
  const close = order("ignp:BTC", false, 0.5, { reduceOnly: true });
  const on = engineOn(rulesInfo({ star: STAR.removed, held: { "ignp:BTC": 0.5 } }), true);
  const both = await on.engine.run(place(entry, close), {}, undefined, OP);
  assert.equal(on.posted.length, 1, "one action");
  assert.deepEqual(on.posted[0].action.orders.map((o) => [o.b, o.r, o.c]), [[false, true, legCloid(OP, 0)]]);
  assert.deepEqual([both.state, both.problems, both.legs.length], ["confirmed", [], 1]);
  assert.deepEqual(both.rules.map((n) => [n.send, n.leg, n.refusal.code]), [["refuse", 0, "NOT_PERMITTED"]]);
  /* The close alone, as asked, without the gate: the same action and signature — the close went as it would alone. */
  const off = engineOn(rulesInfo({ star: STAR.removed, held: { "ignp:BTC": 0.5 } }), false);
  await off.engine.run(place(close), {}, undefined, OP);
  assert.equal(on.signed[0], off.signed[0], "byte for byte the close alone");

  const alone = await on.engine.run(place(entry), {}, undefined, "0x72786e0000000000000000000000ac00");
  assert.deepEqual([alone.state, alone.problems, alone.detail, on.signed.length], ["rejected", ["VENUE_RULE"], "NOT_PERMITTED", 1], "nothing signed");
  const closes = await on.engine.run(place(close), {}, undefined, "0x72786e0000000000000000000000ad00");
  assert.deepEqual([closes.state, "rules" in closes, on.signed.length], ["confirmed", false, 2]);
});
