import assert from "node:assert/strict";
import test from "node:test";

import { answerOfSplit, closesOnly, exitIn, exitSplit, heldAction, OUTCOME_ASSET_BASE, SHARE_WHOLE, sharesOf, shareSumHold, unreadWords } from "./sub-builders.ts";
import { readAnswer } from "./intent.ts";

/* Shares past the deployment's ceiling stop the order, with words, before any key is asked. Every address
   here is made up. */
const BUILDER = `0x${"ab".repeat(20)}`;
const ACCOUNT = `0x${"77".repeat(20)}`;
const [A, B, C] = ["a1", "b2", "c3"].map((pair) => `0x${pair.repeat(20)}`);
const claim = (role, address, units) => ({ role, address, units, user: true });
const CEILING = 25_000;

test("the sum's boundary: exactly the ceiling rides, one unit past it is held", () => {
  assert.equal(shareSumHold(CEILING, CEILING), null, "exactly the ceiling");
  assert.equal(shareSumHold(CEILING - 1, CEILING), null);
  assert.equal(shareSumHold(0, CEILING), null);
  const over = shareSumHold(CEILING + 1, CEILING, ["author"]);
  assert.equal(over?.code, "CEILING");
  assert.equal(over.words, "Not signed: shares of RXN’s builder fee for the author total 25.001%, over this deployment’s 25% ceiling. Sent without them, the author would lose the share unseen.");
  /* Past the whole fee is the sum's refusal, under any ceiling. */
  assert.equal(shareSumHold(SHARE_WHOLE + 1, SHARE_WHOLE)?.code, "SUM");
  assert.match(shareSumHold(SHARE_WHOLE + 1, SHARE_WHOLE).words, /total 100\.001%, over the whole fee\./);
  /* No ceiling set: the deployment names no sub-builder on any order — nothing is held, nobody expected a share. */
  for (const ceiling of [null, undefined, -1, 1.5, SHARE_WHOLE + 1, Number.NaN]) assert.equal(shareSumHold(CEILING + 1, ceiling), null, String(ceiling));
});

test("the refusal names whose shares, in the roles' fixed order, never a number a person cannot read — and fits where an error is cut", () => {
  const words = shareSumHold(30_000, CEILING, ["partner", "author"]).words;
  assert.match(words, /for the author and the partner total 30%, over this deployment’s 25% ceiling/);
  assert.match(words, /Sent without them, they would lose the share unseen\./);
  assert.match(shareSumHold(30_000, CEILING, ["agent", "partner", "author"]).words, /the author, the agent’s creator and the partner/);
  assert.match(shareSumHold(30_000, CEILING).words, /fee on this order total 30%/);
  assert.doesNotMatch(words, /units|0x/);
  /* An agent's tool answer keeps the first 200 characters of an error: the longest refusal is whole in it. */
  const longest = shareSumHold(99_999, 99_990, ["author", "agent", "partner"]).words;
  assert.ok(longest.length <= 200, `${longest.length}: ${longest}`);
});

test("who takes a share of this order: at the ceiling the list rides, one unit past it the order is held — nobody cut, nothing dropped quietly", () => {
  const order = (claims) => sharesOf({ account: ACCOUNT, builder: BUILDER, claims, ceiling: CEILING });

  const at = order([claim("author", A, 15_000), claim("partner", C, 10_000)]);
  assert.deepEqual([at.list, at.refused, at.held], [[{ b: A, s: 15_000 }, { b: C, s: 10_000 }], null, null], "exactly the ceiling");
  assert.equal(at.builderUnits, SHARE_WHOLE - CEILING);

  const past = order([claim("author", A, 15_000), claim("partner", C, 10_001)]);
  assert.deepEqual([past.list, past.paid, past.held?.code, past.refused?.code], [[], [], "CEILING", "CEILING"], "one unit past it");
  assert.equal(past.refused, past.held, "the refusal is the hold");
  assert.match(past.held.words, /for the author and the partner total 25\.001%/);

  /* One address under two roles is counted once, with both shares. */
  const merged = order([claim("author", A, 20_000), claim("agent", A, 5_001)]);
  assert.match(merged.held?.words ?? "", /for the author and the agent’s creator total 25\.001%/);

  /* Past the whole fee, under a ceiling: held as the sum's refusal. */
  const whole = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, 60_000), claim("partner", B, 60_000)], ceiling: SHARE_WHOLE });
  assert.equal(whole.held?.code, "SUM");

  /* A claim left out does not count toward the sum: the others ride. */
  const skipped = order([claim("author", A, 20_000), { ...claim("partner", C, 10_000), user: null }]);
  assert.deepEqual([skipped.list, skipped.held, skipped.skipped.map((s) => s.code)], [[{ b: A, s: 20_000 }], null, ["UNREAD"]]);

  /* No ceiling set: refused as before, nothing held — this deployment shares nothing on purpose. */
  const none = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, 30_000)], ceiling: null });
  assert.deepEqual([none.list, none.refused?.code, none.held], [[], "CEILING", null]);
  /* Two claims for one role are a caller's fault, not a share left out: refused, nothing held. */
  assert.equal(order([claim("author", A, 1), claim("author", B, 1)]).held, null);
  /* Nobody claims: nothing to hold. */
  assert.deepEqual(order([]), { list: [], paid: [], skipped: [], refused: null, builderUnits: SHARE_WHOLE, held: null });
});

/* A way out never waits on shares: what closes goes whole, said so; only what opens is held. */
const leg = (r, t = { limit: { tif: "Ioc" } }) => ({ a: 0, b: !r, p: "100", s: "1", r, t });
const action = (orders, grouping = "na") => ({ type: "order", orders, grouping, builder: { b: BUILDER, f: 20 } });
const STOP = { trigger: { isMarket: true, triggerPx: "90", tpsl: "sl" } };

test("what of an action closes: every order reduce-only, closes beside entries each on its own, or nothing", () => {
  assert.equal(exitIn(action([leg(true)])), "all", "a close");
  assert.equal(exitIn(action([leg(true, STOP), leg(true, { trigger: { isMarket: true, triggerPx: "120", tpsl: "tp" } })], "positionTpsl")), "all", "TP and SL on a position");
  assert.equal(exitIn(action([leg(true, { limit: { tif: "Gtc" } })])), "all", "a reduce-only limit");
  assert.equal(exitIn(action([leg(true), leg(false)])), "some", "a grid's step: closes first, then entries");
  assert.equal(exitIn(action([leg(true), leg(false)], { p: 3 })), "some", "a priority's grouping stands each order alone too");
  assert.equal(exitIn(action([leg(false), leg(true, STOP)], "normalTpsl")), "none", "an entry with its own stop: the stop guards only what it opens");
  assert.equal(exitIn(action([leg(true, STOP), leg(false)], "positionTpsl")), "none", "TP and SL on a position beside an order that opens: tied together, never cut");
  assert.equal(exitIn(action([leg(false)])), "none");
  assert.equal(exitIn(action([])), "none");
  assert.equal(exitIn({ type: "cancel", cancels: [{ a: 0, o: 1 }] }), "none");
  assert.equal(exitIn(action([{ ...leg(true), r: "true" }])), "none", "only `r: true` is reduce-only");
});

/* A sale where nothing not held can be sold — spot, an outcome's shares — is a way out too; a buy there opens. */
const SPOT = 10_107;
const OUTCOME_NO = OUTCOME_ASSET_BASE + 1473 * 10 + 1;
const on = (a, sells, r = false) => ({ a, b: !sells, p: "0.5", s: "40", r, t: { limit: { tif: "Ioc" } } });

test("a sale of spot or of an outcome's shares only takes away from what is held: a way out, like reduce-only", () => {
  assert.equal(OUTCOME_ASSET_BASE, 100_000_000, "the side's id: 100000000 + 10 · outcome + side");
  assert.equal(closesOnly(on(OUTCOME_NO, true)), true, "selling No shares held");
  assert.equal(closesOnly(on(OUTCOME_NO, false)), false, "buying No opens");
  assert.equal(closesOnly(on(SPOT, true)), true, "selling a spot coin held");
  assert.equal(closesOnly(on(SPOT, false)), false, "buying spot opens");
  assert.equal(closesOnly(on(0, true)), false, "a perp short opens");
  assert.equal(closesOnly(on(0, true, true)), true, "a perp's reduce-only");
  assert.equal(closesOnly(on(110_003, true)), false, "a perp of a HIP-3 dex: a sale may open a short");
  assert.equal(closesOnly(on("10107", true)), false, "an asset id is a number");
  assert.equal(closesOnly(null), false);
  assert.equal(exitIn(action([on(OUTCOME_NO, true)])), "all", "a sale of an outcome's shares");
  assert.equal(exitIn(action([on(SPOT, true)])), "all", "a spot sale");
  assert.equal(exitIn(action([on(SPOT, true), on(SPOT, false)])), "some", "a spot grid's step");
});

/*
 * What a spot sale is read as comes from the wire alone: no balance is seen here, so a sale of more than the account
 * holds is read as a way out like any other. Under portfolio margin a spot sale past the balance may borrow the coin —
 * a short that would go whole, without its shares. Whether Hyperliquid lets it is not known here: only the exchange can
 * say. This test pins the reading as it is, so a change to it is a change someone makes on purpose.
 */
test("a spot sale is a way out whatever its size: the wire has no balance — a sale past it is read like any other", () => {
  const huge = { ...on(SPOT, true), s: "1000000000" };
  assert.equal(closesOnly(huge), true, "read from the wire alone");
  assert.equal(exitIn(action([huge])), "all");
  const held = shareSumHold(CEILING + 1, CEILING, ["partner"]);
  assert.equal(heldAction(action([huge]), held).go, true, "sent whole, without the shares");
});

test("an action held for its shares: what opens stays held; a way out goes whole and says why in words", () => {
  const held = shareSumHold(CEILING + 1, CEILING, ["author", "partner"]);
  assert.deepEqual(held.shares, { sum: CEILING + 1, limit: CEILING, roles: ["author", "partner"] });
  assert.deepEqual(heldAction(action([leg(false)]), held), { go: false, held });
  for (const way of [action([leg(true)]), action([leg(true, STOP)], "positionTpsl"), action([on(OUTCOME_NO, true)]), action([on(SPOT, true)])]) {
    const verdict = heldAction(way, held);
    assert.equal(verdict.go, true);
    assert.equal(verdict.released.code, "EXIT");
    assert.equal(verdict.released.words, "Sent whole: a way out never waits on shares. Shares of RXN’s builder fee for the author and the partner total 25.001%, over this deployment’s 25% ceiling, and none of them rides on it.");
    assert.deepEqual(verdict.released.shares, held.shares);
  }
  /* Past the whole fee: the same release, the whole fee its limit. */
  const whole = shareSumHold(SHARE_WHOLE + 1, SHARE_WHOLE, ["agent"]);
  assert.deepEqual(whole.shares, { sum: SHARE_WHOLE + 1, limit: SHARE_WHOLE, roles: ["agent"] });
  assert.match(heldAction(action([leg(true)]), whole).released.words, /for the agent’s creator total 100\.001%, over the whole fee, and none of them rides on it\.$/);
});

test("an entry tied to its own TP and SL is never cut: held whole, its stop with it — and TP and SL on a position beside an entry too", () => {
  const held = shareSumHold(CEILING + 1, CEILING, ["author"]);
  for (const tied of [action([leg(false), leg(true, STOP)], "normalTpsl"), action([leg(true, STOP), leg(false)], "positionTpsl")]) {
    assert.equal(exitSplit(tied), null, `${tied.grouping} is never cut`);
    assert.deepEqual(heldAction(tied, held), { go: false, held });
  }
});

test("a grid's step past the ceiling is cut in two: the closes go first, whole; the entries are held with the refusal in words", () => {
  const held = shareSumHold(CEILING + 1, CEILING, ["author"]);
  const c = (n) => `0x${String(n).padStart(32, "0")}`;
  const step = action([{ ...leg(true), c: c(0) }, { ...leg(false), c: c(1) }, { ...leg(true), c: c(2) }, { ...leg(false), c: c(3) }], { p: 2 });
  const verdict = heldAction(step, held);
  assert.equal(verdict.go, "exits");
  assert.deepEqual(verdict.exits.legs, [0, 2]);
  assert.deepEqual(verdict.entries.legs, [1, 3]);
  assert.deepEqual(verdict.exits.action, { type: "order", orders: [step.orders[0], step.orders[2]], grouping: { p: 2 }, builder: { b: BUILDER, f: 20 } }, "every field kept, the closes alone, their ids with them");
  assert.deepEqual(Object.keys(verdict.exits.action), Object.keys(step), "the fields in the order they were: the bytes the key hashes");
  assert.ok(verdict.exits.action.orders.every((o) => o.r === true));
  assert.ok(verdict.entries.action.orders.every((o) => o.r === false));
  assert.deepEqual(verdict.held, held, "the entries alone, under the rule of any action: held");
  assert.equal(verdict.released.code, "EXIT");
  assert.equal(verdict.released.words, "Sent apart: a way out never waits on shares. 2 orders that close went whole, without them; 2 orders that open were held: shares of RXN’s builder fee for the author total 25.001%, over this deployment’s 25% ceiling.");
  assert.equal(step.orders.length, 4, "the action given is untouched");
});

test("a reduce-only that reduces nothing is no pass for the entry beside it: only the reduce-only goes", () => {
  const held = shareSumHold(CEILING + 1, CEILING, ["partner"]);
  /* No position at all: the «close» is refused by Hyperliquid; the buy beside it must not ride on it, without the share. */
  const fake = action([leg(true), leg(false)]);
  const verdict = heldAction(fake, held);
  assert.equal(verdict.go, "exits");
  assert.equal(verdict.exits.action.orders.length, 1);
  assert.equal(verdict.exits.action.orders[0].r, true);
  assert.equal(verdict.exits.action.orders.some((o) => o.r === false), false, "the entry is not in what is sent");
  /* What Hyperliquid answers to the «close» alone, read back for the whole: the entry held at its leg, in words. */
  const answer = { status: "ok", response: { type: "order", data: { statuses: [{ error: "Reduce only order would increase position." }] } } };
  assert.deepEqual(answerOfSplit(answer, 2, verdict.exits.legs, verdict.held.words).response.data.statuses, [{ error: "Reduce only order would increase position." }, { error: held.words }]);
});

test("the answer to the ways out, read back for the whole: each status at its leg; a refusal of the whole as it came", () => {
  const ok = (statuses) => ({ status: "ok", response: { type: "order", data: { statuses } } });
  assert.deepEqual(answerOfSplit(ok([{ resting: { oid: 7 } }, { filled: { oid: 8, totalSz: "1", avgPx: "100" } }]), 4, [0, 2], "held"), ok([{ resting: { oid: 7 } }, { error: "held" }, { filled: { oid: 8, totalSz: "1", avgPx: "100" } }, { error: "held" }]));
  assert.deepEqual(answerOfSplit(ok(["waitingForTrigger"]), 2, [1], "held"), ok([{ error: "held" }, "waitingForTrigger"]));
  const refused = { status: "err", response: "User or API Wallet does not exist." };
  assert.equal(answerOfSplit(refused, 3, [0], "held"), refused, "nothing in it is about one order");
  /* A list that is not one status for each order sent: nothing is read at a place it does not name — every order sent is
     still to be known, asked for by its id; every held entry refused, as ever: it never went. */
  const unread = (statuses, sent) => ({ waitingForFill: { unread: unreadWords(statuses, sent) } });
  assert.deepEqual(answerOfSplit(ok([{ resting: { oid: 7 } }]), 3, [0, 1], "held"), ok([unread(1, 2), unread(1, 2), { error: "held" }]));
  assert.deepEqual(answerOfSplit(ok([{ resting: { oid: 7 } }, { resting: { oid: 8 } }]), 3, [2], "held"), ok([{ error: "held" }, { error: "held" }, unread(2, 1)]), "more statuses than sent: none of them is read at the held legs");
  assert.deepEqual(answerOfSplit(ok([]), 2, [1], "held"), ok([{ error: "held" }, unread(0, 1)]));
  assert.equal(unreadWords(1, 2), "Not known: Hyperliquid answered 1 status for 2 orders sent, so which is which cannot be read — ask for this order by its id.");
  assert.equal(answerOfSplit(undefined, 2, [0], "held"), undefined);
});

test("an answer that cannot be placed leg by leg is read by the engine as still to be known — never as a rest, a fill or a refusal of the order sent", () => {
  const ok = (statuses) => ({ status: "ok", response: { type: "order", data: { statuses } } });
  const read = readAnswer(answerOfSplit(ok([{ resting: { oid: 7 } }]), 3, [0, 2], "held"));
  assert.equal(read.state, "confirmed", "not refused whole: what was sent may rest");
  assert.deepEqual(read.legs, [{ kind: "waiting" }, { kind: "error", detail: "held" }, { kind: "waiting" }]);
});
