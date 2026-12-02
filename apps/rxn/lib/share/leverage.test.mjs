import { test } from "node:test";
import assert from "node:assert/strict";

import { isolatedMargin, leverageFor, marginFor, NOTE_FROM_START_MS, NOTES_KEPT, noteLeverage, parseNotes } from "./leverage.ts";

const OWNER = "0x7e57000000000000000000000000000000000001";
const pos = (coin, size, value) => ({ coin, size, leverage: value === null ? null : { value } });

test("a position seen at one leverage is one stretch; a change starts the next", () => {
  let notes = noteLeverage([], OWNER, [pos("BTC", 0.1, 2)], 1_000);
  notes = noteLeverage(notes, OWNER, [pos("BTC", 0.1, 2)], 5_000);
  assert.equal(notes.length, 1);
  assert.deepEqual({ first: notes[0].first, last: notes[0].last, value: notes[0].value, owner: notes[0].owner }, { first: 1_000, last: 5_000, value: 2, owner: OWNER.toLowerCase() });
  notes = noteLeverage(notes, OWNER, [pos("BTC", 0.1, 5)], 9_000);
  assert.equal(notes.length, 2);
  notes = noteLeverage(notes, OWNER, [pos("BTC", -0.1, 5)], 12_000);
  assert.equal(notes.length, 3, "the other side is another position");
  assert.equal(noteLeverage(notes, OWNER, [pos("ETH", 1, null), pos("SOL", 0, 3)], 13_000).length, 3, "no leverage and no size note nothing");
});

test("a closed trade takes the leverage seen while it was held — the lowest — and only its owner's, side's and market's", () => {
  let notes = noteLeverage([], OWNER, [pos("BTC", 0.1, 2)], 1_000);
  notes = noteLeverage(notes, OWNER, [pos("BTC", 0.1, 3)], 4_000);
  notes = noteLeverage(notes, "0x0000000000000000000000000000000000000001", [pos("BTC", 0.1, 20)], 4_500);
  assert.equal(leverageFor(notes, OWNER, "BTC", "long", 500, 5_000), 2, "raised to 3× before the close: the percent stays on 2×");
  assert.equal(leverageFor(notes, OWNER.toLowerCase(), "BTC", "long", 3_000, 5_000), 3, "a later trade at 3× only");
  assert.equal(leverageFor(notes, OWNER, "BTC", "short", 500, 5_000), null);
  assert.equal(leverageFor(notes, OWNER, "ETH", "long", 500, 5_000), null);
  assert.equal(leverageFor(notes, OWNER, "BTC", "long", 6_000, 9_000), null, "a trade the page never saw open has none");
});

test("a note seen only near the close speaks for no trade: raising the leverage and opening the page a minute before never multiplies days of holding", () => {
  const DAY = 24 * 60 * 60_000;
  const close = 3 * DAY;
  const notes = noteLeverage([], OWNER, [pos("BTC", 1, 40)], close - 60_000);
  assert.equal(leverageFor(notes, OWNER, "BTC", "long", 0, close), null);
  // Seen from about the start: the note speaks for it.
  const watched = noteLeverage([], OWNER, [pos("BTC", 1, 3)], NOTE_FROM_START_MS - 1);
  assert.equal(leverageFor(watched, OWNER, "BTC", "long", 0, close), 3);
});

test("margin added to an isolated position is noted, its unrealised P/L apart; a cross position has none of its own", () => {
  const iso = (margin, pnl) => ({ coin: "BTC", size: 1, leverage: { type: "isolated", value: 20 }, margin, pnl });
  assert.equal(isolatedMargin(iso(1_000, 0)), 1_000);
  assert.equal(isolatedMargin(iso(2_000, 1_000)), 1_000, "a gain is not margin put up");
  assert.equal(isolatedMargin({ coin: "BTC", size: 1, leverage: { type: "cross", value: 20 }, margin: 500, pnl: 0 }), null);
  let notes = noteLeverage([], OWNER, [iso(500, 0)], 1_000);
  notes = noteLeverage(notes, OWNER, [iso(5_000, 0)], 2_000);
  notes = noteLeverage(notes, OWNER, [iso(5_100, 100)], 3_000);
  assert.equal(notes.length, 1);
  assert.equal(marginFor(notes, OWNER, "BTC", "long", 500, 4_000), 5_000);
  assert.equal(marginFor(notes, OWNER, "ETH", "long", 500, 4_000), null);
  assert.equal(parseNotes(JSON.stringify({ v: 1, notes }))[0].margin, 5_000);
});

test("the notes keep the newest few hundred, and read back only what is whole", () => {
  let notes = [];
  for (let i = 0; i < NOTES_KEPT + 10; i += 1) notes = noteLeverage(notes, OWNER, [pos(`C${i}`, 1, 2)], i);
  assert.equal(notes.length, NOTES_KEPT);
  const text = JSON.stringify({ v: 1, notes: [...notes.slice(0, 2), { owner: "nope", coin: "BTC", side: "long", value: 2, first: 1, last: 2 }, { owner: OWNER.toLowerCase(), coin: "BTC", side: "long", value: 500, first: 1, last: 2 }, { owner: OWNER.toLowerCase(), coin: "BTC", side: "up", value: 2, first: 1, last: 2 }] });
  assert.equal(parseNotes(text).length, 2);
  assert.deepEqual(parseNotes("{"), []);
  assert.deepEqual(parseNotes(JSON.stringify({ v: 2, notes })), []);
  assert.deepEqual(parseNotes(null), []);
});

test("a stretch ends when the market is seen flat, and after a break in watching: a trade between never takes it", () => {
  const O = OWNER;
  let notes = noteLeverage([], O, [pos("BTC", 1, 10)], 1_000);
  notes = noteLeverage(notes, O, [pos("BTC", 1, 10)], 2_000);
  notes = noteLeverage(notes, O, [], 3_000);
  assert.equal(notes.at(-1).ended, true);
  notes = noteLeverage(notes, O, [pos("BTC", 1, 10)], 10_000);
  assert.equal(notes.length, 2, "seen again after flat: a new stretch");
  assert.equal(leverageFor(notes, O, "BTC", "long", 4_000, 8_000), null, "the trade between was never seen");
  assert.equal(leverageFor(notes, O, "BTC", "long", 500, 2_500), 10);
  // The page closed while the position was open, opened again long after: what happened between was not watched.
  let away = noteLeverage([], O, [pos("ETH", 1, 3)], 0);
  away = noteLeverage(away, O, [pos("ETH", 1, 3)], 60 * 60_000);
  assert.equal(away.length, 2);
  assert.equal(leverageFor(away, O, "ETH", "long", 10 * 60_000, 50 * 60_000), null);
  // Read back with its end.
  assert.equal(parseNotes(JSON.stringify({ v: 1, notes })).at(0).ended, true);
});
