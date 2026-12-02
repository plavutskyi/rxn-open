import { test } from "node:test";
import assert from "node:assert/strict";

import {
  closedUnread,
  lossRun,
  lostTrade,
  openingValueUsd,
  roundTripUsd,
  SAFETY,
  SAFETY_CODES,
  SAFETY_NONE,
  safetyCheck,
  safetyMandate,
  safetySet,
  safetyTradesOf,
  sameSafety,
  sanitizeSafety,
  startsTrade,
  suggestedLossStreak,
  tighterSafety,
  tradesOpenedBetween,
  worstLossRun,
} from "./safety.ts";

/**
 * The safety catch: one trade's risk, the most trades a day, a pause after a run of losses, the two warnings,
 * strict — each at its edges, and a way out that goes whatever is set.
 */

const H = 3_600_000;
/** Wednesday 11 Nov 2026, 12:00 UTC; the device at UTC (offset 0): the day runs from 00:00 to 24:00 UTC. */
const WED = Date.UTC(2026, 10, 11, 12);
const MIDNIGHT = Date.UTC(2026, 10, 11);
const TOMORROW = Date.UTC(2026, 10, 12);

const trade = (openedAt, closedAt, netUsd, o = {}) => ({ coin: "BTC", side: "long", openedAt, closedAt, partial: false, netUsd, valueUsd: 100, ...o });
const book = (trades, wholeSince = null) => ({ trades, wholeSince });
const order = (o = {}) => ({ coin: "BTC", side: "long", opens: true, size: 0.001, valueUsd: 100, held: { size: 0, pnlUsd: 0 }, risk: { usd: 1, kind: "stop" }, ...o });
const check = (safety, o = {}) => safetyCheck({ safety: sanitizeSafety(safety), riskLimitUsd: null, order: order(), book: book([]), now: WED, offset: 0, ...o });
const codes = (v) => v.findings.map((f) => f.code);

test("the rules: an empty, zero or unreadable field is «not set»; past an end, that end", () => {
  assert.deepEqual(sanitizeSafety(undefined), SAFETY_NONE);
  assert.deepEqual(sanitizeSafety({ tradesPerDay: "", lossStreak: 0, strict: "yes" }), SAFETY_NONE);
  assert.deepEqual(sanitizeSafety({ tradesPerDay: "5", lossStreak: 3, streakPauseHours: 4, strict: true }), { tradesPerDay: 5, lossStreak: 3, streakPauseHours: 4, strict: true });
  assert.equal(sanitizeSafety({ tradesPerDay: 1000 }).tradesPerDay, SAFETY.tradesMax, "too many: the most a person may set");
  assert.equal(sanitizeSafety({ tradesPerDay: 2.6 }).tradesPerDay, 3, "whole trades");
  assert.equal(sanitizeSafety({ lossStreak: 1 }).lossStreak, SAFETY.streakMin, "one loss is not a run");
  assert.equal(sanitizeSafety({ lossStreak: 3, streakPauseHours: 10_000 }).streakPauseHours, SAFETY.pauseMaxHours);
  assert.equal(sanitizeSafety({ streakPauseHours: 24 }).streakPauseHours, SAFETY.pauseDefaultHours, "no run, no pause of its own");
  assert.equal(safetySet(SAFETY_NONE), false);
  assert.equal(safetySet(sanitizeSafety({ strict: true })), true);
  assert.equal(sameSafety(sanitizeSafety({ tradesPerDay: 5 }), sanitizeSafety({ tradesPerDay: "5" })), true);
});

test("stricter holds at once: fewer trades, strict once on, the run and its pause as one rule", () => {
  const a = sanitizeSafety({ tradesPerDay: 5, lossStreak: 3, streakPauseHours: 4 });
  const b = sanitizeSafety({ tradesPerDay: null, lossStreak: 2, streakPauseHours: 1, strict: true });
  assert.deepEqual(tighterSafety(a, b), { tradesPerDay: 5, lossStreak: 3, streakPauseHours: 4, strict: true }, "a shorter run with a shorter pause is not stricter: the kept run waits whole");
  assert.deepEqual(tighterSafety(b, SAFETY_NONE), { tradesPerDay: null, lossStreak: 2, streakPauseHours: 1, strict: true }, "turned off: it waits");
  assert.deepEqual(tighterSafety(SAFETY_NONE, SAFETY_NONE), SAFETY_NONE);
});

test("the run and its pause are taken whole: never a mix stricter than either", () => {
  const run = (lossStreak, streakPauseHours) => sanitizeSafety({ lossStreak, streakPauseHours });
  const pick = (kept, next) => {
    const t = tighterSafety(kept, next);
    return [t.lossStreak, t.streakPauseHours];
  };
  assert.deepEqual(pick(run(5, 24), run(2, 1)), [5, 24], "5 losses, 24 h then 2 losses, 1 h: not 2 losses, 24 h");
  assert.deepEqual(pick(run(2, 1), run(5, 24)), [2, 1], "the other way: the kept again, until the looser may");
  assert.deepEqual(pick(run(5, 24), run(2, 24)), [2, 24], "sooner, as long: at once");
  assert.deepEqual(pick(run(3, 4), run(3, 8)), [3, 8], "as soon, longer: at once");
  assert.deepEqual(pick(run(3, 4), run(3, 4)), [3, 4]);
  assert.deepEqual(pick(SAFETY_NONE, run(3, 4)), [3, 4], "none before: at once");
  assert.deepEqual(pick(run(3, 4), SAFETY_NONE), [3, 4], "turned off: waits");
});

test("a mandate carries only what is set", () => {
  assert.deepEqual(safetyMandate(SAFETY_NONE), {});
  assert.deepEqual(safetyMandate(sanitizeSafety({ tradesPerDay: 4, lossStreak: 3, streakPauseHours: 24, strict: true })), { tradesPerDay: 4, lossStreak: 3, streakPauseHours: 24, strict: true });
});

test("a way out always goes: a close, a reduce, a stop — whatever is set and whatever is not read", () => {
  const all = { tradesPerDay: 1, lossStreak: 2, strict: true };
  const lost = book([trade(WED - 3 * H, WED - 2 * H, -5), trade(WED - 2 * H, WED - 1 * H, -5)]);
  for (const o of [{ opens: false }, { opens: false, held: null, risk: null, valueUsd: null }]) {
    const v = check(all, { riskLimitUsd: 0.01, order: order(o), book: lost });
    assert.deepEqual(v, { ok: true, strict: false, findings: [], resetsAt: null });
  }
  assert.equal(check(all, { order: order({ opens: false }), book: book(null) }).ok, true, "the trades not read: a close still goes");
});

test("a way out is never held, in every combination: every rule, every finding, every fact not read", () => {
  const rules = [{}, { strict: true }, { tradesPerDay: 1, strict: true }, { lossStreak: 2, streakPauseHours: 168, strict: true }, { tradesPerDay: 1, lossStreak: 2, strict: true }, { tradesPerDay: 1, lossStreak: 2 }];
  const losses = [trade(WED - 3 * H, WED - 2 * H, -50, { feesUsd: 1, valueUsd: 100 }), trade(WED - 2 * H, WED - 1 * H, -50, { feesUsd: 1, valueUsd: 100 }), trade(WED - 0.5 * H, null, 0, { coin: "ETH" })];
  const books = [book(null), book([]), book(losses), book(losses, WED - H), { trades: losses, wholeSince: null, sent: [{ coin: "BTC", side: "long", at: WED - 100 }] }];
  const helds = [null, { size: 0, pnlUsd: null }, { size: 0.002, pnlUsd: -40, valueUsd: 200 }, { size: -0.002, pnlUsd: -40 }, { size: 0.002, pnlUsd: null }];
  const sides = ["long", "short"];
  const risks = [null, { usd: null, kind: "account" }, { usd: 1_000, kind: "margin" }];
  let n = 0;
  for (const r of rules)
    for (const b of books)
      for (const held of helds)
        for (const side of sides)
          for (const risk of risks)
            for (const size of [null, 0.001, 0.01]) {
              const v = check(r, { riskLimitUsd: 0.01, book: b, positions: { positions: [], dexes: [""] }, order: order({ opens: false, side, held, risk, size, valueUsd: size === null ? null : size * 100_000 }) });
              assert.deepEqual(v, { ok: true, strict: false, findings: [], resetsAt: null }, JSON.stringify({ r, held, side, risk, size }));
              n += 1;
            }
  assert.equal(n, rules.length * books.length * helds.length * sides.length * risks.length * 3);
});

test("nothing set: everything goes, nothing is said", () => {
  const v = check({});
  assert.deepEqual(v, { ok: true, strict: false, findings: [], resetsAt: null });
});

test("one trade's risk: the worst case above the rule is said; strict holds it", () => {
  assert.deepEqual(check({}, { riskLimitUsd: 1, order: order({ risk: { usd: 1, kind: "stop" } }) }).findings, [], "at the rule: fine");
  const over = check({}, { riskLimitUsd: 1, order: order({ risk: { usd: 2.5, kind: "stop" } }) });
  assert.equal(over.ok, true, "off strict: words, the order goes");
  assert.deepEqual(over.findings, [{ code: "RISK_OVER", riskUsd: 2.5, limitUsd: 1, kind: "stop" }]);
  const strict = check({ strict: true }, { riskLimitUsd: 1, order: order({ risk: { usd: 2.5, kind: "margin" } }) });
  assert.equal(strict.ok, false);
  assert.equal(strict.resetsAt, null, "a risk does not lift by itself");
  const account = check({ strict: true }, { riskLimitUsd: 1, order: order({ risk: { usd: null, kind: "account" } }) });
  assert.deepEqual(account.findings, [{ code: "RISK_OVER", riskUsd: null, limitUsd: 1, kind: "account" }], "cross with no stop: the whole account");
  assert.deepEqual(check({ strict: true }, { riskLimitUsd: 1, order: order({ risk: null }) }).findings, [{ code: "UNREAD", what: "price" }], "not priced: not read is not zero — and said as the price, not the trades");
  assert.deepEqual(check({}, { riskLimitUsd: 1, order: order({ risk: null }) }).findings, [], "off strict: nothing to say");
});

test("trades a day: counted from flat since local midnight; reached — said, strict holds it until midnight", () => {
  const today = [trade(MIDNIGHT + H, MIDNIGHT + 2 * H, 1), trade(MIDNIGHT + 3 * H, null, 0), trade(MIDNIGHT - H, MIDNIGHT + H, 2)];
  assert.equal(tradesOpenedBetween(today, MIDNIGHT, TOMORROW), 2, "yesterday's trade closed today is yesterday's");
  assert.equal(tradesOpenedBetween([trade(MIDNIGHT + H, null, 0, { partial: true })], MIDNIGHT, TOMORROW), 0, "opened before the read: not today's");
  assert.deepEqual(check({ tradesPerDay: 3 }, { book: book(today) }).findings, [], "two of three");
  const reached = check({ tradesPerDay: 2, strict: true }, { book: book(today) });
  assert.equal(reached.ok, false);
  assert.deepEqual(reached.findings, [{ code: "TRADES_DAY", count: 2, limit: 2, resetsAt: TOMORROW }]);
  assert.equal(reached.resetsAt, TOMORROW);
  assert.equal(check({ tradesPerDay: 2 }, { book: book(today) }).ok, true, "off strict: words only");
  const adds = check({ tradesPerDay: 2, strict: true }, { book: book(today), order: order({ held: { size: 0.002, pnlUsd: 1 } }) });
  assert.equal(adds.ok, true, "more of a trade already open is not a new trade");
  const flips = check({ tradesPerDay: 2, strict: true }, { book: book(today), order: order({ size: 0.005, held: { size: -0.002, pnlUsd: 1 } }) });
  assert.deepEqual(codes(flips), ["TRADES_DAY"], "past the short it works against: a new trade");
  const reduces = check({ tradesPerDay: 2, strict: true }, { book: book(today), order: order({ size: 0.001, held: { size: -0.002, pnlUsd: 1 } }) });
  assert.equal(reduces.ok, true, "within the short: no new trade");
});

test("trades a day: an order this device sent counts at once, before its fills are read — two quick presses are two", () => {
  const today = [trade(MIDNIGHT + H, MIDNIGHT + 2 * H, 1), trade(MIDNIGHT + 3 * H, MIDNIGHT + 4 * H, 1)];
  assert.equal(check({ tradesPerDay: 3, strict: true }, { book: book(today) }).ok, true, "two of three read");
  const sent = { trades: today, wholeSince: null, sent: [{ coin: "ETH", side: "long", at: WED - 1000 }] };
  const second = check({ tradesPerDay: 3, strict: true }, { book: sent });
  assert.equal(second.ok, false, "the first press is the third trade: the second waits");
  assert.deepEqual(second.findings, [{ code: "TRADES_DAY", count: 3, limit: 3, resetsAt: TOMORROW }]);
  const yesterday = { trades: today, wholeSince: null, sent: [{ coin: "ETH", side: "long", at: MIDNIGHT - 1000 }] };
  assert.equal(check({ tradesPerDay: 3, strict: true }, { book: yesterday }).ok, true, "sent before midnight: yesterday's");
});

test("trades a day: not read is not zero — strict waits, and a read that does not reach midnight is a floor", () => {
  assert.deepEqual(check({ tradesPerDay: 2, strict: true }, { book: book(null) }).findings, [{ code: "UNREAD", what: "trades" }]);
  assert.deepEqual(check({ tradesPerDay: 2, strict: true }, { book: book(null), order: order({ held: null, risk: null }), riskLimitUsd: 1 }).findings, [{ code: "UNREAD", what: "trades" }], "the trades said first");
  assert.deepEqual(check({ tradesPerDay: 2 }, { book: book(null) }).findings, [], "off strict: nothing to say");
  const late = [trade(MIDNIGHT + 5 * H, MIDNIGHT + 6 * H, 1)];
  assert.deepEqual(codes(check({ tradesPerDay: 2, strict: true }, { book: book(late, MIDNIGHT + 4 * H) })), ["UNREAD"], "one counted, more may be unread");
  assert.deepEqual(codes(check({ tradesPerDay: 1, strict: true }, { book: book(late, MIDNIGHT + 4 * H) })), ["TRADES_DAY"], "reached on what is read: reached");
  assert.equal(check({ tradesPerDay: 2, strict: true }, { book: book(late, MIDNIGHT - H) }).ok, true, "whole from before midnight");
  assert.equal(startsTrade({ side: "long", size: 1, held: null }), true, "the position not read: it may start one");
});

test("a run of losses: the pause from the last loss; a win ends the run; each further loss starts it again", () => {
  const run = [trade(WED - 5 * H, WED - 4 * H, 2), trade(WED - 4 * H, WED - 3 * H, -1), trade(WED - 3 * H, WED - 2 * H, -1), trade(WED - 2 * H, WED - 0.5 * H, -3)];
  assert.deepEqual(lossRun(run, WED), { losses: 3, lastAt: WED - 0.5 * H });
  assert.deepEqual(lossRun([...run, trade(WED - 0.4 * H, WED - 0.2 * H, 0.5)], WED), { losses: 0, lastAt: null }, "a win ends it");
  assert.deepEqual(lossRun([...run, trade(WED - 0.4 * H, null, 0)], WED), { losses: 3, lastAt: WED - 0.5 * H }, "an open trade does not");
  const paused = check({ lossStreak: 3, streakPauseHours: 1, strict: true }, { book: book(run) });
  assert.deepEqual(paused.findings, [{ code: "LOSS_STREAK", losses: 3, limit: 3, resetsAt: WED + 0.5 * H }]);
  assert.equal(paused.ok, false);
  assert.equal(paused.resetsAt, WED + 0.5 * H);
  assert.equal(check({ lossStreak: 3, streakPauseHours: 1, strict: true }, { book: book(run), now: WED + 0.5 * H }).ok, true, "the pause is over");
  assert.equal(check({ lossStreak: 4, strict: true }, { book: book(run) }).ok, true, "three of four");
  const adds = check({ lossStreak: 3, streakPauseHours: 4, strict: true }, { book: book(run), order: order({ held: { size: 0.001, pnlUsd: 2 } }) });
  assert.deepEqual(codes(adds), ["LOSS_STREAK"], "the pause holds more of an open trade too");
  assert.deepEqual(codes(check({ lossStreak: 3 }, { book: book(run) })), ["LOSS_STREAK"], "off strict: said");
  assert.equal(check({ lossStreak: 3 }, { book: book(run) }).ok, true);
});

test("a loss is a loss past the fees: a trade about even before fees is not one of the run", () => {
  assert.equal(lostTrade({ netUsd: -0.14, feesUsd: 0.14 }), false, "even before fees");
  assert.equal(lostTrade({ netUsd: -0.15, feesUsd: 0.14 }), true);
  assert.equal(lostTrade({ netUsd: -0.01 }), true, "no fees said: any minus");
  assert.equal(lostTrade({ netUsd: 0 }), false);
  const even = [1, 2, 3].map((i) => trade(WED - (5 - i) * H, WED - (4.5 - i) * H, -0.3, { feesUsd: 0.3 }));
  assert.deepEqual(lossRun(even, WED), { losses: 0, lastAt: null }, "three trades even before fees: no run");
  assert.equal(check({ lossStreak: 3, streakPauseHours: 4, strict: true }, { book: book(even) }).ok, true, "no pause");
  const lost = even.map((t) => ({ ...t, netUsd: -0.9 }));
  assert.deepEqual(codes(check({ lossStreak: 3, streakPauseHours: 4, strict: true }, { book: book(lost) })), ["LOSS_STREAK"], "past the fees: a run");
  assert.deepEqual(check({}, { book: book([trade(WED - 2 * H, WED - H, -0.2, { feesUsd: 0.2, valueUsd: 100 })]), order: order({ valueUsd: 200 }) }).findings, [], "bigger after an even trade: nothing to say");
});

test("in and out at the market, only the spread lost: even, not a loss — within its fees and a basis point of its worth", () => {
  assert.equal(SAFETY.evenShare, 0.0001, "one basis point");
  assert.equal(lostTrade({ netUsd: -9.11, feesUsd: 9, valueUsd: 10_000 }), false, "−$0.11 past $9 of fees on $10k: the spread");
  assert.equal(lostTrade({ netUsd: -9.99, feesUsd: 9, valueUsd: 10_000 }), false, "within a basis point: $1 on $10k");
  assert.equal(lostTrade({ netUsd: -10.2, feesUsd: 9, valueUsd: 10_000 }), true, "past it: a loss");
  assert.equal(lostTrade({ netUsd: -0.5, valueUsd: 10_000 }), false, "no fees said: the basis point still holds");
  assert.equal(lostTrade({ netUsd: -0.5, feesUsd: 0, valueUsd: 0 }), true, "neither said: any minus");
  const spread = [1, 2, 3].map((i) => trade(WED - (5 - i) * H, WED - (4.5 - i) * H, -9.11, { feesUsd: 9, valueUsd: 10_000 }));
  assert.deepEqual(lossRun(spread, WED), { losses: 0, lastAt: null }, "three spread-only trades: no run");
  assert.equal(check({ lossStreak: 3, streakPauseHours: 4, strict: true }, { book: book(spread) }).ok, true, "no pause");
  assert.deepEqual(check({}, { book: book(spread), order: order({ valueUsd: 20_000 }) }).findings, [], "bigger after a spread-only trade: nothing to say");
  assert.deepEqual(worstLossRun([{ closedAt: 1, netUsd: -9.11, feesUsd: 9, valueUsd: 10_000 }, { closedAt: 2, netUsd: -30, feesUsd: 9, valueUsd: 10_000 }]), { losses: 1, netUsd: -30, lastAt: 2 }, "the journal counts it the same way");
});

test("a run with a trade just closed, its result not read: strict waits where one more loss starts the pause", () => {
  const run = [trade(WED - 4 * H, WED - 3 * H, -1), trade(WED - 3 * H, WED - 2 * H, -1), trade(WED - 0.2 * H, null, 0, { coin: "ETH" })];
  const held = (positions) => ({ positions, dexes: [""] });
  assert.equal(closedUnread(run, held([])), 1, "the account holds nothing on ETH: closed");
  assert.equal(closedUnread(run, held([{ coin: "ETH", size: 0.5 }])), 0, "still held");
  assert.equal(closedUnread(run, held([{ coin: "ETH", size: -0.5 }])), 1, "held the other way: it closed and flipped");
  assert.equal(closedUnread(run, null), 0, "the account not read: none known");
  const hip3 = [trade(WED - 0.2 * H, null, 0, { coin: "xyz:TSLA" })];
  assert.equal(closedUnread(hip3, held([])), 0, "a HIP-3 dex whose account is not read: nothing known of it");
  assert.equal(closedUnread(hip3, { positions: [], dexes: ["", "xyz"] }), 1, "its account read, flat: closed");
  assert.deepEqual(codes(check({ lossStreak: 3, strict: true }, { book: book(run), positions: held([]) })), ["UNREAD"], "a third loss may have closed: waits for the read");
  assert.equal(check({ lossStreak: 3 }, { book: book(run), positions: held([]) }).ok, true, "off strict: nothing held");
  assert.deepEqual(check({ lossStreak: 3 }, { book: book(run), positions: held([]) }).findings, [], "off strict: nothing said");
  assert.equal(check({ lossStreak: 3, strict: true }, { book: book(run), positions: held([{ coin: "ETH", size: 0.5 }]) }).ok, true, "still open: goes");
  assert.equal(check({ lossStreak: 4, strict: true }, { book: book(run), positions: held([]) }).ok, true, "one more loss would not reach the run");
});

test("bigger after a loss: larger than today's trade that lost, past the tolerance — a warning; strict holds it", () => {
  const lost = [trade(WED - 2 * H, WED - H, -4, { valueUsd: 100 })];
  assert.deepEqual(check({}, { book: book(lost), order: order({ valueUsd: 110 }) }).findings, [], "within the tolerance");
  const up = check({}, { book: book(lost), order: order({ valueUsd: 200 }) });
  assert.equal(up.ok, true);
  assert.deepEqual(up.findings, [{ code: "SIZE_UP", valueUsd: 200, lastUsd: 100, lastNetUsd: -4 }]);
  assert.equal(check({ strict: true }, { book: book(lost), order: order({ valueUsd: 200 }) }).ok, false);
  assert.deepEqual(check({}, { book: book([trade(WED - 2 * H, WED - H, 4)]), order: order({ valueUsd: 200 }) }).findings, [], "the last one made money");
  assert.deepEqual(check({}, { book: book([trade(MIDNIGHT - 3 * H, MIDNIGHT - H, -4)]), order: order({ valueUsd: 200 }) }).findings, [], "yesterday's loss");
  assert.deepEqual(check({}, { book: book(lost), order: order({ valueUsd: 200, held: { size: 0.001, pnlUsd: 3 } }) }).findings, [], "more of a winner: not a new trade");
});

test("bigger after a loss counts what an order opens: a flip only its part past the position", () => {
  assert.equal(openingValueUsd({ side: "long", size: 1, valueUsd: 10_000, held: { size: 0, pnlUsd: null } }), 10_000, "from flat: all of it");
  assert.equal(openingValueUsd({ side: "short", size: 2, valueUsd: 20_000, held: { size: 1, pnlUsd: 0 } }), 10_000, "twice the long: one long's worth opens");
  assert.equal(openingValueUsd({ side: "short", size: 3, valueUsd: 30_000, held: { size: 1, pnlUsd: 0 } }), 20_000);
  assert.equal(openingValueUsd({ side: "short", size: 0.5, valueUsd: 5_000, held: { size: 1, pnlUsd: 0 } }), 0, "within the long: opens nothing");
  assert.equal(openingValueUsd({ side: "long", size: 1, valueUsd: 10_000, held: { size: 1, pnlUsd: 0 } }), 10_000, "more of the same side: all of it");
  assert.equal(openingValueUsd({ side: "long", size: 1, valueUsd: 10_000, held: null }), 10_000, "the position not read: all of it");
  assert.equal(openingValueUsd({ side: "long", size: 1, valueUsd: null, held: null }), null);

  /* A long of $10k lost today; a new long of $10k; then the flip — a sale of $20k — opens a $10k short. */
  const strict = { strict: true };
  const lostLong = trade(WED - 3 * H, WED - 2 * H, -50, { feesUsd: 9, valueUsd: 10_000 });
  const flat = { size: 0, pnlUsd: null };
  const entered = check(strict, { book: book([lostLong]), order: order({ size: 1, valueUsd: 10_000, held: flat }) });
  assert.equal(entered.ok, true, "the new long, as large as the one that lost: goes");
  assert.deepEqual(entered.findings, []);
  const open = trade(WED - H, null, 0, { valueUsd: 10_000 });
  const long = { size: 1, pnlUsd: 5, valueUsd: 10_000 };
  const flip = check(strict, { book: book([lostLong, open]), order: order({ side: "short", size: 2, valueUsd: 20_000, held: long }) });
  assert.equal(flip.ok, true, "the flip opens $10k: not bigger than the $10k that lost");
  assert.deepEqual(flip.findings, []);
  const bigger = check({}, { book: book([lostLong, open]), order: order({ side: "short", size: 3, valueUsd: 30_000, held: long }) });
  assert.deepEqual(bigger.findings, [{ code: "SIZE_UP", valueUsd: 20_000, lastUsd: 10_000, lastNetUsd: -50 }], "a flip that opens $20k: said, by what it opens");
  assert.equal(check(strict, { book: book([lostLong, open]), order: order({ side: "short", size: 0.5, valueUsd: 5_000, held: long }) }).ok, true, "a reduce: never asked");
});

test("more of a loser: a position just entered shows the spread — not a loser until down past a round trip's fees", () => {
  assert.equal(roundTripUsd({ size: 0.01, valueUsd: 1000 }, { size: 0.001, valueUsd: 100 }, 0.0005), 1, "worth $1000 at 0.05%, in and out");
  assert.equal(roundTripUsd({ size: 0.01 }, { size: 0.001, valueUsd: 100 }, null), 0.01 * 100_000 * SAFETY.takerRateDefault * 2, "its coins at the order's price; the base rate");
  assert.equal(roundTripUsd({ size: 0.01 }, { size: null, valueUsd: null }, 0.0005), null);
  const spread = { held: { size: 0.01, pnlUsd: -0.01, valueUsd: 1000 } };
  assert.deepEqual(check({}, { takerRate: 0.0005, order: order(spread) }).findings, [], "the spread just after a market entry");
  assert.equal(check({ strict: true }, { takerRate: 0.0005, order: order(spread) }).ok, true, "strict: the add goes");
  assert.deepEqual(codes(check({}, { takerRate: 0.0005, order: order({ held: { size: 0.01, pnlUsd: -1.2, valueUsd: 1000 } }) })), ["ADD_TO_LOSER"], "down past the fees");
});

test("more of a loser: the same side as a position that loses now — a warning; strict holds it", () => {
  const add = check({}, { order: order({ held: { size: 0.002, pnlUsd: -1.5 } }) });
  assert.equal(add.ok, true);
  assert.deepEqual(add.findings, [{ code: "ADD_TO_LOSER", side: "long", pnlUsd: -1.5 }]);
  assert.equal(check({ strict: true }, { order: order({ held: { size: 0.002, pnlUsd: -1.5 } }) }).ok, false);
  assert.deepEqual(check({}, { order: order({ side: "short", size: 0.001, held: { size: 0.002, pnlUsd: -1.5 } }) }).findings, [], "the other side reduces it");
  assert.deepEqual(check({}, { order: order({ held: { size: 0.002, pnlUsd: 0.4 } }) }).findings, [], "a winner");
  assert.deepEqual(check({ strict: true }, { order: order({ held: null }) }).findings, [{ code: "UNREAD", what: "position" }], "strict: the position not read — said as the position");
  assert.deepEqual(check({ strict: true }, { order: order({ held: { size: 0.002, pnlUsd: null } }) }).findings, [{ code: "UNREAD", what: "position" }], "its PnL not read");
});

test("strict holds on every finding at once, in order, and says when the stop lifts", () => {
  const run = [trade(WED - 4 * H, WED - 3 * H, -1, { valueUsd: 50 }), trade(WED - 3 * H, WED - 2 * H, -1, { valueUsd: 50 })];
  const v = check({ tradesPerDay: 2, lossStreak: 2, streakPauseHours: 4, strict: true }, { riskLimitUsd: 1, book: book(run), order: order({ valueUsd: 100, risk: { usd: 3, kind: "stop" } }) });
  assert.deepEqual(codes(v), ["RISK_OVER", "TRADES_DAY", "LOSS_STREAK", "SIZE_UP"]);
  assert.equal(v.resetsAt, null, "the risk does not lift by itself");
  const timed = check({ tradesPerDay: 2, lossStreak: 2, streakPauseHours: 4, strict: true }, { book: book(run), order: order({ valueUsd: 50 }) });
  assert.deepEqual(codes(timed), ["TRADES_DAY", "LOSS_STREAK"]);
  assert.equal(timed.resetsAt, TOMORROW, "the later of midnight and the pause");
  assert.deepEqual(SAFETY_CODES, ["RISK_OVER", "TRADES_DAY", "LOSS_STREAK", "SIZE_UP", "ADD_TO_LOSER", "UNREAD"]);
});

test("the trades of the fills: from flat back to flat, with what each made after fees", () => {
  const f = (time, side, size, startPosition, closedPnl, o = {}) => ({ coin: "BTC", time, price: 100_000, size, side, direction: "", fee: 0.05, builderFee: 0.02, closedPnl, startPosition, hash: "0x0", orderId: time, tradeId: time, ...o });
  const trades = safetyTradesOf([f(WED - 3 * H, "buy", 0.001, 0, 0), f(WED - 2 * H, "sell", 0.001, 0.001, -2), f(WED - H, "sell", 0.002, 0, 0)]);
  assert.equal(trades.length, 2);
  assert.deepEqual(trades[0], { coin: "BTC", side: "long", openedAt: WED - 3 * H, closedAt: WED - 2 * H, partial: false, netUsd: -2 - 0.14, feesUsd: 0.14, valueUsd: 100 });
  assert.equal(trades[1].side, "short");
  assert.equal(trades[1].closedAt, null);
});

test("a journal's longest run of losses, and the pause it suggests: the largest choice below the run", () => {
  const t = (closedAt, netUsd) => ({ closedAt, netUsd });
  assert.equal(worstLossRun([]), null);
  assert.equal(worstLossRun([t(1, 2), t(2, 0)]), null, "no loss");
  assert.deepEqual(worstLossRun([t(5, -1), t(1, -2), t(2, -1), t(3, 4), t(4, -3), t(6, -1), t(7, -2), t(8, 1)]), { losses: 4, netUsd: -7, lastAt: 7 }, "in the order they closed");
  assert.deepEqual(worstLossRun([t(1, -1), t(2, -1), t(3, 1), t(4, -5), t(5, -5)]), { losses: 2, netUsd: -10, lastAt: 5 }, "two runs as long: the costlier");
  assert.deepEqual(worstLossRun([t(1, -1), t(null, -9)]), { losses: 1, netUsd: -1, lastAt: 1 }, "an open trade is not a loss yet");
  assert.deepEqual(worstLossRun([t(1, -1), { closedAt: 2, netUsd: -0.1, feesUsd: 0.1 }, t(3, -1)]), { losses: 1, netUsd: -1, lastAt: 1 }, "a trade even before fees ends the run");
  assert.equal(suggestedLossStreak(2), null, "two in a row: a pause would stop every other trade");
  assert.equal(suggestedLossStreak(3), 2);
  assert.equal(suggestedLossStreak(5), 3);
  assert.equal(suggestedLossStreak(9), 5);
});
