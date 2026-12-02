import assert from "node:assert/strict";
import test from "node:test";
import { AUTO_MARK_MS, createAutoMarks } from "./auto-marks.ts";

/** A store as the browser keeps one: one text, shared by every page that reads it. */
const memoryStore = () => {
  let text = null;
  return { read: () => text, write: (t) => (text = t), peek: () => text };
};

test("an automatic exit is set once a position — through a reload, a trip to another coin and back, a second book", () => {
  const store = memoryStore();
  const a = createAutoMarks(store, () => 1_000);
  assert.equal(a.claim("be", "live", "BTC", 61_000), true, "the first book takes it");
  assert.equal(a.claim("be", "live", "BTC", 61_000), false, "a second book of the market does not");
  // A reload is a new page over the same storage.
  const b = createAutoMarks(store, () => 2_000);
  assert.equal(b.done("be", "live", "BTC", 61_000), true);
  assert.equal(b.claim("be", "live", "BTC", 61_000), false);
  // Another mode, another market, another entry: marks of their own.
  assert.equal(b.claim("be", "paper", "BTC", 61_000), true);
  assert.equal(b.claim("be", "live", "ETH", 61_000), true);
  assert.equal(b.claim("be", "live", "BTC", 61_050), true);
  assert.equal(b.claim("bracket", "live", "BTC", 61_000), true, "the fresh entry's stop and take-profit are a mark of their own");
});

test("a mark given back is claimed again; a closed position clears its market's marks of that mode alone", () => {
  const store = memoryStore();
  const m = createAutoMarks(store, () => 5_000);
  assert.equal(m.claim("be", "live", "BTC", 100), true);
  m.release("be", "live", "BTC", 100);
  assert.equal(m.claim("be", "live", "BTC", 100), true, "a refusal gives the mark back: the next beat tries again");
  m.claim("bracket", "live", "BTC", 100);
  m.claim("be", "paper", "BTC", 100);
  m.clear("live", "BTC");
  assert.equal(m.done("be", "live", "BTC", 100), false);
  assert.equal(m.done("bracket", "live", "BTC", 100), false);
  assert.equal(m.done("be", "paper", "BTC", 100), true, "Demo's position is another");
});

test("marks older than a week are forgotten; a broken or missing store still keeps them for the page", () => {
  const store = memoryStore();
  let now = 0;
  const m = createAutoMarks(store, () => now);
  m.claim("be", "live", "SOL", 150);
  now = AUTO_MARK_MS + 1;
  assert.equal(m.done("be", "live", "SOL", 150), false);
  const broken = { read: () => "{not json", write: () => { throw new Error("full"); } };
  const p = createAutoMarks(broken, () => 1);
  assert.equal(p.claim("be", "live", "SOL", 150), true);
  assert.equal(p.claim("be", "live", "SOL", 150), false, "a store that refused keeps the mark in the page");
  const none = createAutoMarks(null, () => 1);
  assert.equal(none.claim("be", "live", "SOL", 150), true);
  assert.equal(none.claim("be", "live", "SOL", 150), false);
});
