import { test } from "node:test";
import assert from "node:assert/strict";

import { ageTakes, claimsUntilOf, microOf, NOT_A_TRADE, prizeCloseOf, prizeStanding, PRIZE, walletAgeOf, walletCutoffOf } from "./versus-prize.ts";
import { weekOf } from "./versus.ts";

/**
 * A week's prize in Versus: its close, who may take it (a wallet's entry, a wallet older than the week by
 * fourteen days on Hyperliquid) and who stands to, in the table's order.
 */

const H = 3_600_000;
const DAY = 24 * H;
/** Monday 23 Nov 2026, 00:00 UTC. */
const WEEK = weekOf(Date.UTC(2026, 10, 23, 9));

test("a wallet must have filled on Hyperliquid fourteen days before its week began", () => {
  assert.equal(PRIZE.walletDays, 14);
  assert.equal(walletCutoffOf(WEEK), Date.UTC(2026, 10, 9), "the week of 23 Nov: a first fill before 9 Nov 00:00 UTC");
});

test("a wallet's age from what Hyperliquid serves: a fill before the cutoff, fills only after it, none, or more than it serves", () => {
  assert.equal(walletAgeOf({ before: 1, after: 0, capped: false }), "old");
  assert.equal(walletAgeOf({ before: 3, after: PRIZE.venueFills, capped: true }), "old", "one served before the cutoff is enough, however many since");
  assert.equal(walletAgeOf({ before: 0, after: 12, capped: false }), "new");
  assert.equal(walletAgeOf({ before: 0, after: 0, capped: false }), "none");
  assert.equal(walletAgeOf({ before: 0, after: PRIZE.venueFills - 1, capped: false }), "new", "its whole history served: nothing before the cutoff");
  assert.equal(walletAgeOf({ before: 0, after: PRIZE.venueFills, capped: true }), "unknown", "as many since as the venue serves: an earlier one cannot be ruled out");
  assert.equal(walletAgeOf({ before: 0, after: 0, capped: true }), "unknown", "capped by the venue's own conversions alone: still cannot be told");
  assert.deepEqual(NOT_A_TRADE, ["Spot Dust Conversion"]);
  assert.equal(ageTakes("old"), true);
  for (const age of ["new", "none", "unknown", null]) assert.equal(ageTakes(age), false, String(age));
});

test("a prize's close: a whole hour of its week after Monday 00:00, the week's end by default", () => {
  assert.equal(prizeCloseOf(WEEK), WEEK.to);
  const friday = Date.UTC(2026, 10, 27, 12);
  assert.equal(prizeCloseOf(WEEK, friday), friday);
  assert.equal(prizeCloseOf(WEEK, friday + 60_000), null, "not on the hour");
  assert.equal(prizeCloseOf(WEEK, WEEK.from), null, "no table before Monday 01:00");
  assert.equal(prizeCloseOf(WEEK, WEEK.from + H), WEEK.from + H);
  assert.equal(prizeCloseOf(WEEK, WEEK.to + H), null, "past the week");
  assert.equal(prizeCloseOf(WEEK, Number.NaN), null);
  assert.equal(claimsUntilOf(friday), friday + 14 * DAY);
  assert.equal(microOf(20), 20_000_000);
  assert.equal(microOf(12.5), 12_500_000);
});

test("who stands to take it: in the table's order, each prize to the highest who may take one", () => {
  const p = (id, signed, age, claimed = false) => ({ id, signed, age, claimed });
  const people = [p("anon", false, null), p("young", true, "new"), p("none", true, "none"), p("first", true, "old"), p("second", true, "old"), p("third", true, "old")];
  assert.deepEqual(prizeStanding(people, 1, false), [
    { id: "anon", status: "anon", prize: null },
    { id: "young", status: "young", prize: null },
    { id: "none", status: "none", prize: null },
    { id: "first", status: "won", prize: 0 },
    { id: "second", status: "out", prize: null },
    { id: "third", status: "out", prize: null },
  ]);
  assert.deepEqual(prizeStanding(people, 2, false).filter((l) => l.prize !== null).map((l) => [l.id, l.prize]), [["first", 0], ["second", 1]], "two prizes: the two highest who may take one");
  assert.deepEqual(prizeStanding([], 1, false), []);
});

test("a wallet not read yet holds its place until its claim reads it, and gives it up once the claims close without one", () => {
  const p = (id, signed, age, claimed = false) => ({ id, signed, age, claimed });
  const people = [p("unread", true, null), p("old", true, "old")];
  assert.deepEqual(prizeStanding(people, 1, false).map((l) => [l.id, l.status, l.prize]), [["unread", "pending", 0], ["old", "out", null]]);
  assert.deepEqual(prizeStanding(people, 1, true).map((l) => [l.id, l.status, l.prize]), [["unread", "lapsed", null], ["old", "won", 0]], "the claims closed without its claim: the next takes the place");
  const claimed = [p("unread", true, "unknown", true), p("old", true, "old")];
  assert.deepEqual(prizeStanding(claimed, 1, true).map((l) => [l.id, l.status]), [["unread", "pending"], ["old", "out"]], "claimed in time, but the venue cannot tell: it stays for the desk to decide");
  const read = [p("unread", true, "new", true), p("old", true, "old")];
  assert.deepEqual(prizeStanding(read, 1, false).map((l) => [l.id, l.status]), [["unread", "young"], ["old", "won"]], "its claim read it too young: the place goes on");
});
