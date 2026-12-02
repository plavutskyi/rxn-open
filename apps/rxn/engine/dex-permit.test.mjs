import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { dexPermit, parseUserStarState, permissionedDexes, permitRefusal } from "./dex-permit.ts";
import { parsePerpDexs } from "./dexes.ts";

/* Hyperliquid testnet's own answers of 13.11.2026 (`fixtures/hl-rules-2026-11-13/`), addresses made up. No test reaches the network. */
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/hl-rules-2026-11-13/${name}`, import.meta.url), "utf8"));
const STAR = fixture("user-star-state.json");
const DEXES = fixture("perp-dexs-testnet.json");
const [NONE, APPROVED, REDUCE_ONLY, LIQUIDATOR, REMOVED] = STAR.recorded;

test("recorded: userStarState is a list of [dex, state] pairs — approved, reduce-only, removed — and the documentation's object reads the same", () => {
  assert.deepEqual(NONE, { dexToState: [] });
  assert.deepEqual([...parseUserStarState(NONE)], []);
  assert.deepEqual([...parseUserStarState(APPROVED)], [["ignp", { reduceOnly: false, liquidatorDeposit: false }]]);
  assert.deepEqual([...parseUserStarState(REDUCE_ONLY)], [["ignp", { reduceOnly: true, liquidatorDeposit: false }]]);
  assert.deepEqual([...parseUserStarState(LIQUIDATOR)], [["ignp", { reduceOnly: false, liquidatorDeposit: true }]]);
  assert.deepEqual([...parseUserStarState(REMOVED)], [["nimb", null]]);
  /* The documentation's example is an object keyed by dex; the API answers pairs. Both are the same states. */
  assert.deepEqual([...parseUserStarState(STAR.documented)], [["test", { reduceOnly: false, liquidatorDeposit: true }], ["demo", null]]);
  /* Not that answer: unread, never «no state». One entry that cannot be read fails the whole read. */
  for (const junk of [null, [], "ok", {}, { dexToState: "none" }, { dexToState: [["ignp"]] }, { dexToState: [["ignp", { isReduceOnly: "no" }]] }, { dexToState: [["IGNP!", null]] }, { dexToState: [["ignp", 1]] }]) assert.equal(parseUserStarState(junk), null, JSON.stringify(junk));
});

test("recorded: perpDexs shows which dexes keep a list — a sub-deployer is granted one of the list's own operations", () => {
  assert.deepEqual(DEXES.map((d) => d?.name ?? null), [null, "ignp", "nimb", "pa", "mew", "unit"]);
  assert.deepEqual([...permissionedDexes(DEXES)], ["ignp", "nimb"]);
  /* The same answer still reads as the list of dexes it is. */
  assert.deepEqual(parsePerpDexs(DEXES).map((d) => d.name), ["", "ignp", "nimb", "pa", "mew", "unit"]);
  for (const junk of [null, {}, [null, { name: "x", subDeployers: "none" }], [null, { name: "x", subDeployers: [["setOracle", []]] }]]) assert.equal(permissionedDexes(junk).size, 0);
});

test("the verdict for an account on a dex, and the order Hyperliquid would refuse — each with one sentence", () => {
  const permissioned = permissionedDexes(DEXES);
  const on = (dex, answer) => dexPermit({ dex, states: answer === null ? null : parseUserStarState(answer), permissioned });
  const opens = { reduceOnly: false, opening: true };
  const reduces = { reduceOnly: true, opening: false };
  const closes = { reduceOnly: false, opening: false };

  /* Approved: orders go. */
  const approved = on("ignp", APPROVED);
  assert.deepEqual([approved.state, approved.open, approved.words], ["approved", true, null]);
  assert.equal(permitRefusal(approved, opens), null);

  /* Set to reduce-only by the deployer: only an order that carries reduce-only. */
  const reduceOnly = on("ignp", REDUCE_ONLY);
  assert.deepEqual([reduceOnly.state, reduceOnly.open], ["reduceOnly", false]);
  assert.deepEqual(permitRefusal(reduceOnly, opens), { code: "REDUCE_ONLY", words: "This account is set to reduce-only on ignp: Hyperliquid takes only orders that reduce a position there." });
  assert.equal(permitRefusal(reduceOnly, reduces), null);

  /* The approval removed (the state is null): nothing that opens. */
  const removed = on("nimb", REMOVED);
  assert.deepEqual([removed.state, removed.open], ["removed", false]);
  assert.deepEqual(permitRefusal(removed, opens), { code: "NOT_PERMITTED", words: "nimb takes orders only from accounts its deployer approved, and this account’s approval was removed." });
  assert.equal(permitRefusal(removed, reduces), null, "a way out is never blocked on a guess");
  /* A close without the flag is a way out too: never refused here, on any standing (it goes carrying reduce-only). */
  for (const p of [reduceOnly, removed, on("ignp", NONE)]) assert.equal(permitRefusal(p, closes), null, p.state);

  /* Never approved on a dex known to keep a list: nothing that opens. */
  const never = on("ignp", NONE);
  assert.deepEqual([never.state, never.open], ["notApproved", false]);
  assert.deepEqual(permitRefusal(never, opens), { code: "NOT_PERMITTED", words: "ignp takes orders only from accounts its deployer approved, and this account is not on its list." });
  assert.equal(on("nimb", APPROVED).state, "notApproved", "approved on another dex is not approved here");

  /* A dex nothing shows to keep a list is open: the engine refuses nothing Hyperliquid has not said it refuses. */
  for (const dex of ["unit", "xyz", "pa"]) {
    const open = on(dex, NONE);
    assert.deepEqual([open.state, open.open, permitRefusal(open, opens)], ["open", true, null], dex);
  }
  /* …and a dex the account's own state names is known to keep one, whatever perpDexs shows. */
  assert.equal(dexPermit({ dex: "pa", states: parseUserStarState(STAR.recorded[5]) }).state, "approved");
  assert.equal(dexPermit({ dex: "demo", states: parseUserStarState(STAR.documented) }).state, "removed");

  /* Hyperliquid's own perps keep no list. */
  assert.deepEqual([on("", REMOVED).state, on("", null).state, permitRefusal(on("", REMOVED), opens)], ["own", "own", null]);

  /* Not read: nothing is refused, and it is said that it was not read. */
  const unread = on("ignp", null);
  assert.deepEqual([unread.state, unread.open, permitRefusal(unread, opens)], ["unread", true, null]);
  assert.match(unread.words, /was not read/);
  for (const p of [reduceOnly, removed, never, unread]) assert.ok(p.words.length < 200 && !p.words.includes("\n"), p.words);
});

test("perpDexs not read: a dex the account's state does not name is «unread», never «open» — and refuses nothing; a dex the state names is read from it", () => {
  const unread = dexPermit({ dex: "ignp", states: parseUserStarState(NONE), permissioned: null });
  assert.deepEqual([unread.state, unread.open], ["unread", true]);
  assert.match(unread.words, /^Whether ignp keeps a list of approved accounts was not read/);
  assert.equal(permitRefusal(unread, { reduceOnly: false, opening: true }), null, "nothing refused for a read that failed");
  assert.equal(dexPermit({ dex: "nimb", states: parseUserStarState(REMOVED), permissioned: null }).state, "removed", "the state names it: no list needed");
  assert.equal(dexPermit({ dex: "", states: null, permissioned: null }).state, "own");
  assert.equal(dexPermit({ dex: "ignp", states: parseUserStarState(NONE) }).state, "open", "no list given at all (the site's verdict on a page): as before");
});
