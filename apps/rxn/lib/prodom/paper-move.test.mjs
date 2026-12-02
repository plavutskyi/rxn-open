import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { movePaperLines } from "./paper-move.ts";
import { gatePass, setOrderGate } from "../order-gate.ts";

/**
 * A paper limit dragged on the desk's Demo book. The paper account has no move: a drag cancels the order and
 * places it again. At the trades limit the new one was refused by the desk's limits as a new order, and the order the
 * person only meant to move was gone. Now the order placed again is the same order — not weighed as new — and one that
 * still cannot be placed goes back where it stood.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/** A paper account of resting lines, its place asking a gate unless the order is placed again as itself. */
function paper(gate) {
  const resting = new Map([["a", "100"]]);
  const said = [];
  return {
    resting,
    said,
    cancel: (line) => (resting.delete(line.id) ? { ok: true } : { ok: false, reason: "no_order" }),
    place: (line, price, moved) => {
      said.push(`${line.id}@${price}${moved ? " moved" : ""}`);
      if (!moved && gate()) return { ok: false, reason: "not_offered" };
      resting.set(line.id, price);
      return { ok: true };
    },
  };
}

test("a drag at the trades limit: the old move asked as a new order and lost it; the move keeps it at the new price", () => {
  const atLimit = () => true;
  /* The old way: cancel, then a new order the limits refuse. */
  const old = paper(atLimit);
  old.cancel({ id: "a" });
  const refused = old.place({ id: "a" }, "101", false);
  assert.equal(refused.ok, false);
  assert.equal(old.resting.size, 0, "the order the person only moved was gone");
  /* The move: placed again as itself. */
  const now = paper(atLimit);
  const answer = movePaperLines([{ id: "a", price: "100" }], "101", { cancel: now.cancel, place: (line, at) => now.place(line, at, true) });
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual([...now.resting], [["a", "101"]]);
});

test("not placed at the new price for any other reason: back where it stood, and the refusal said", () => {
  const book = paper(() => false);
  const answer = movePaperLines([{ id: "a", price: "100" }], "101", {
    cancel: book.cancel,
    place: (line, at) => (at === "101" ? { ok: false, reason: "insufficient_margin" } : book.place(line, at, true)),
  });
  assert.deepEqual(answer, { ok: false, reason: "insufficient_margin" });
  assert.deepEqual([...book.resting], [["a", "100"]], "the order stands where it stood");
});

test("a cancel that did not take places nothing: one order beside the other would be two", () => {
  const book = paper(() => false);
  const answer = movePaperLines([{ id: "b", price: "90" }], "91", { cancel: book.cancel, place: (line, at) => book.place(line, at, true) });
  assert.deepEqual(answer, { ok: false, reason: "no_order" });
  assert.deepEqual(book.said, []);
  assert.equal(movePaperLines([], "1", { cancel: book.cancel, place: book.place }), null, "nothing to move");
});

test("Demo's book moves through it, placed again as itself; the paper account does not ask the desk's limits of it", () => {
  const hand = read("./paper.ts");
  assert.match(hand, /movePaperLines\(moving, price, \{/);
  /* Placed again post-only, as the live desk's order is: a drop where it would take goes back where it stood. */
  assert.match(hand, /place: \(line, at\): Said => placePostOnly\(coin, \{ kind: 'limit', side: line\.side, size: line\.remaining, price: at \}, \{ leverage, margin, moved: true \}\)/);
  const practice = read("../practice/engine.ts");
  assert.match(practice, /const answer = asMoved\(opts\.moved === true, \(\) =>/);
  assert.match(practice, /if \(movedPlacing \|\| stepPlacing \|\| draft\.action !== 'perp_order' \|\| !draft\.size\) return null;/);
});

test("a press on Demo's book rests a post-only limit at the maker's rate alone, as the live desk sends `Alo`", () => {
  const hand = read("./paper.ts");
  assert.match(hand, /if \(plan\.kind === 'limit'\) return perpDone\(placePostOnly\(coin, \{ kind: 'limit'/);
  assert.doesNotMatch(hand, /placeOrder\(coin, \{ kind: 'limit'/, "no limit of the desk goes the ticket's way, at RXN's 2 bps");
  /* Refused where it would take: said as the book says a press that would take. */
  assert.match(hand, /answer\.reason === 'post_only' \? 'refused:CROSSES'/);
  const practice = read("../practice/engine.ts");
  assert.match(practice, /book\.takePostOnly\(draft, plain\(practiceFees\(\)\.postOnly\)\)/);
  const live = read("../../components/trading/ProDomHand.tsx");
  assert.match(live, /perpRequest\(target, \{ side, type: 'limit', tif: 'Alo'/, "live, the same press is a post-only order");
});

test("the gate the paper account asks: a refusal holds nothing, a pass holds the order at once", () => {
  const held = [];
  const release = setOrderGate({ ask: (mode, orders) => (orders[0].size > 1 ? "TRADES" : null), hold: (mode, orders) => (held.push(orders[0].size), () => held.push("off")), words: (code) => code });
  try {
    assert.equal(gatePass("paper", [{ kind: "perp", coin: "BTC", side: "buy", size: 2, price: 1 }]).problem, "page:TRADES");
    assert.deepEqual(held, []);
    assert.equal(gatePass("paper", [{ kind: "perp", coin: "BTC", side: "buy", size: 1, price: 1 }]).problem, null);
    assert.deepEqual(held, [1]);
  } finally {
    release();
  }
});
