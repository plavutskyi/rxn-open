import assert from "node:assert/strict";
import test from "node:test";

import { foldFills, tallyFrom } from "./competition.ts";
import {
  CUP,
  LEVERAGE_TOP,
  activeWindow,
  awardsFor,
  captainSplit,
  countAsOne,
  coveredPerpUsd,
  cupFarmDay,
  cupFileDay,
  cupFiguresOf,
  cupFoldFrom,
  dayAwards,
  dayPrizeOf,
  dayTable,
  daysOf,
  finalAwards,
  finalPrizeOf,
  finalReviews,
  flaggedOf,
  foldCup,
  gateChecks,
  leverageSteps,
  linkKeyOf,
  linkSightsOf,
  linksOf,
  missOf,
  newFills,
  pairFiguresOf,
  passes,
  payoutLeft,
  personal,
  pointsOfDay,
  returnBpsOf,
  rxnOf,
  scores,
  sharedPlaces,
  startCheck,
  streakEntries,
  streakTable,
  teamPrizeSplit,
  teamRowOf,
  teamTable,
  valueAround,
  weighted,
} from "./cup.ts";

const H = 3_600_000;
const D = 24 * H;
const FROM = Date.parse("2026-11-23T00:00:00Z");

let tid = 0;
/** A perp fill as `parseDexFills` gives it. */
const fill = (o) => ({ coin: "BTC", time: FROM + H, price: 100, size: 1, side: "buy", direction: "Open Long", fee: 0.05, builderFee: 0.02, closedPnl: 0, startPosition: 0, hash: "0x", orderId: 1, tradeId: ++tid, ...o });

/** A made-up account: value and PnL every two hours from `from` for `days` days. */
function windows(from, days, value = (t) => 1_000, pnl = () => 0) {
  const v = [];
  const p = [];
  for (let t = from; t <= from + days * D; t += 2 * H) {
    v.push([t, value(t)]);
    p.push([t, pnl(t)]);
  }
  return { week: { value: v, pnl: p, volume: null }, month: { value: v.filter((_, i) => i % 12 === 0), pnl: p.filter((_, i) => i % 12 === 0), volume: null } };
}

/** A wallet that passes every gate unless told otherwise. */
const wallet = (o = {}) => ({
  address: "0x" + "a".repeat(40),
  team: "alpha",
  pnlUsd: 100,
  capitalUsd: 1_000,
  drawdownBps: 500,
  rxnUsd: 10_000,
  perpUsd: 12_000,
  figures: { closes: 6, closeDays: 3, leverage: 4, days: {} },
  flaggedSelfUsd: 0,
  flaggedUsd: 0,
  linked: [],
  disqualified: null,
  ...o,
});

test("the rules' numbers stand in one place, as proposed", () => {
  assert.deepEqual(
    { ...CUP.gate },
    { minCapitalUsd: 250, minRxnVolumeUsd: 2_000, minCloses: 5, minCloseDays: 3, maxLeverage: 20, maxDrawdownBps: 2_500, minRxnShare: 0.5, maxFlaggedShare: 0.1 },
  );
  assert.deepEqual({ ...CUP.team }, { capUsd: 10_000, minWallets: 5 });
  assert.deepEqual({ ...CUP.link }, { minShare: 0.2, minFills: 3, minUsd: 1_000, reviewsPerTeam: 5 });
  assert.deepEqual({ ...CUP.start }, { minCaptains: 3, minWallets: 20 });
  assert.deepEqual(CUP.streak.tiers.map((t) => [t.top, t.points, t.plus]), [[0.1, 3, false], [0.25, 2, false], [0.5, 1, true]]);
  assert.equal(CUP.streak.activeDays, 3);
  assert.ok(CUP.period.days <= CUP.period.maxDays && CUP.period.lastJoinDay < CUP.period.days);
});

test("the cup folds exactly the fills the competition's tally counts", () => {
  const t = tallyFrom(FROM);
  const page = [fill({ time: FROM - 1 }), fill({ time: FROM + H }), fill({ time: FROM + 2 * H }), fill({ time: FROM + 10 * D })];
  const counted = foldFills(t, page, FROM + 2 * H, FROM + 7 * D, false);
  assert.equal(newFills(t, page, FROM + 7 * D).length, counted.count);
  // The next page starts at the cursor again: a fill already counted at that millisecond is not folded twice.
  const again = [page[2], fill({ time: FROM + 2 * H, tradeId: 999 })];
  const next = foldFills(counted, again, FROM + 2 * H, FROM + 7 * D, false);
  assert.equal(newFills(counted, again, FROM + 7 * D).length, next.count - counted.count);
  assert.deepEqual(newFills({ ...t, cut: true }, page, FROM + 7 * D), []);
});

test("closing orders are counted once each, a few a day, never a liquidation", () => {
  let f = cupFoldFrom();
  f = foldCup(f, [fill({ time: FROM + H, orderId: 1 }), fill({ time: FROM + 2 * H, side: "sell", startPosition: 1, orderId: 2, direction: "Close Long" }), fill({ time: FROM + 2 * H + 1, side: "sell", startPosition: 0.5, orderId: 2, direction: "Close Long" })]);
  assert.deepEqual(f.closes["2026-11-23"], [2]);
  // Many closes in one day count to the gate, no further.
  for (let i = 0; i < 9; i += 1) f = foldCup(f, [fill({ time: FROM + 3 * H + i, side: "sell", startPosition: 1, orderId: 10 + i })]);
  assert.equal(f.closes["2026-11-23"].length, CUP.gate.minCloses);
  f = foldCup(f, [fill({ time: FROM + D, side: "sell", startPosition: 1, orderId: 50, direction: "Liquidated Isolated Long" })]);
  assert.equal(f.closes["2026-11-24"], undefined);
  // A buy against a short closes too.
  f = foldCup(f, [fill({ time: FROM + D + H, side: "buy", startPosition: -2, orderId: 60, direction: "Close Short" })]);
  assert.deepEqual(f.closes["2026-11-24"], [60]);
  const fig = cupFiguresOf(f, null, FROM, FROM + 2 * D, null);
  assert.equal(fig.closes, CUP.gate.minCloses + 1);
  assert.equal(fig.closeDays, 2);
  assert.deepEqual(fig.closeDayList, ["2026-11-23", "2026-11-24"]);
});

test("leverage is the highest open notional over the account's value around the step, across markets", () => {
  let f = cupFoldFrom();
  f = foldCup(f, [fill({ coin: "BTC", time: FROM + H, price: 100, size: 50, startPosition: 0 }), fill({ coin: "ETH", time: FROM + H + 1, price: 10, size: 200, side: "sell", startPosition: 0 })]);
  const step = String(Math.floor((FROM + H) / CUP.leverageStepMs));
  // 50 × 100 + 200 × 10 = 7 000 open against a 1 000 account.
  assert.deepEqual(leverageSteps(f, windows(FROM, 2)), { kept: { [step]: 7 }, open: {} });
  assert.equal(cupFiguresOf(f, windows(FROM, 2), FROM, FROM + D, null).leverage, 7);
  assert.equal(cupFiguresOf(cupFoldFrom(), null, FROM, FROM + D, null).leverage, 0);
  // A closed position leaves the open notional.
  f = foldCup(f, [fill({ coin: "BTC", time: FROM + 5 * H, price: 100, size: 50, side: "sell", startPosition: 50 })]);
  assert.equal(f.pos.BTC, undefined);
  assert.equal(f.gross[String(Math.floor((FROM + 5 * H) / CUP.leverageStepMs))], 2_000);
  assert.deepEqual(valueAround(windows(FROM, 1), Math.floor((FROM + 3 * H) / CUP.leverageStepMs)), { value: 1_000, settled: true });
});

test("each step's leverage is kept once its value is out, never read again; no value never means the ceiling", () => {
  const f = foldCup(cupFoldFrom(), [fill({ time: FROM + H, price: 100, size: 30, startPosition: 0 })]);
  const step = String(Math.floor((FROM + H) / CUP.leverageStepMs));
  // An account worth nothing around the step has no leverage to tell there: 0, never 1 000×.
  const zero = leverageSteps(f, windows(FROM, 2, () => 0));
  assert.deepEqual(zero.kept, { [step]: 0 });
  assert.ok(cupFiguresOf(f, windows(FROM, 2, () => 0), FROM, FROM + D, null).leverage < LEVERAGE_TOP);
  // Valued while the week holds the step: 3×; a reading a week later (no sample near the step) keeps the 3×.
  const first = cupFiguresOf(f, windows(FROM, 2), FROM, FROM + D, null);
  assert.equal(first.leverage, 3);
  assert.deepEqual(first.steps, { [step]: 3 });
  const later = cupFiguresOf(f, windows(FROM + 9 * D, 2, () => 0), FROM, FROM + 10 * D, first);
  assert.equal(later.leverage, 3);
  assert.deepEqual(later.steps, first.steps);
  // A step whose value after it is not out yet is told as far as it goes, and not kept.
  const only = { week: { value: [[FROM, 1_000]], pnl: [[FROM, 0]], volume: null }, month: { value: [], pnl: [], volume: null } };
  const open = leverageSteps(f, only);
  assert.deepEqual(open, { kept: {}, open: { [step]: 3 } });
  // The month's daily samples value a step the week no longer holds.
  assert.equal(valueAround({ week: { value: [], pnl: [], volume: null }, month: { value: [[FROM, 500], [FROM + D, 2_000]], pnl: [], volume: null } }, Number(step)).value, 2_000);
});

test("each UTC day's PnL partitions the period, and keeps what the week no longer holds", () => {
  const w = windows(FROM, 3, () => 2_000, (t) => (t - FROM) / H);
  const days = daysOf(w, FROM, FROM + 3 * D);
  assert.deepEqual(Object.keys(days), ["2026-11-23", "2026-11-24", "2026-11-25"]);
  assert.equal(days["2026-11-23"][0] + days["2026-11-24"][0] + days["2026-11-25"][0], 72);
  assert.equal(days["2026-11-24"][1], 2_000);
  // Joined mid-day: its first day starts at its first sample after it joined.
  const late = daysOf(w, FROM + 13 * H, FROM + 2 * D);
  assert.equal(late["2026-11-23"][0], 10);
  const kept = daysOf(null, FROM, FROM + D, { "2026-11-20": [5, 500] });
  assert.deepEqual(kept, { "2026-11-20": [5, 500] });
});

test("the share on RXN is weighed only over the hours the builder's file covers", () => {
  let f = cupFoldFrom();
  f = foldCup(f, [fill({ time: FROM + 9 * H, price: 100, size: 10 }), fill({ time: FROM + 15 * H, price: 100, size: 30 }), fill({ time: FROM + D + H, price: 100, size: 5 })]);
  assert.equal(coveredPerpUsd(f, "2026-11-23", { "2026-11-23": FROM + 12 * H + 10 * 60_000 }), 1_000);
  assert.equal(coveredPerpUsd(f, "2026-11-23", { "2026-11-23": FROM + D - 1, "2026-11-24": FROM + D + 2 * H }), 4_500);
  assert.equal(coveredPerpUsd(f, "2026-11-24", { "2026-11-23": FROM + D - 1, "2026-11-24": null }), 0);
});

const A = "0x" + "1".repeat(40);
const B = "0x" + "2".repeat(40);
const MM = "0x" + "9".repeat(40);
const farmFill = (o) => ({ at: FROM + H, user: A, coin: "BTC", side: "B", px: 100, sz: 1, notionalMicro: 100_000_000, feeMicro: 20_000, counterparty: MM, ...o });

const C = "0x" + "3".repeat(40);
const NARROW = "0x" + "7".repeat(40);

test("the builder's day counts each entrant's volume from the very moment it joined, and how far the file reaches", () => {
  const fills = [
    farmFill({ user: A, at: FROM + H }),
    farmFill({ user: B, at: FROM + 2 * H, notionalMicro: 300_000_000 }),
    farmFill({ user: B, at: FROM + 10 * H, notionalMicro: 500_000_000 }),
    farmFill({ user: MM, at: FROM + 12 * H + 600_000 }),
  ];
  // B joined at 05:00: its 02:00 fill is not its; its 10:00 one is.
  const day = cupFileDay("2026-11-23", fills, new Map([[A, FROM], [B, FROM + 5 * H]]));
  assert.deepEqual(day.counted, { [A]: 100, [B]: 500 });
  assert.equal(day.lastAt, FROM + 12 * H + 600_000);
  assert.equal(day.flagsRead, false);
  assert.deepEqual(rxnOf([day], B, "2026-11-23"), { usd: 500, days: ["2026-11-23"] });
  assert.deepEqual(rxnOf([day], B, "2026-11-24"), { usd: null, days: [] });
  // No file: the day is not read — never a day of nothing traded: no hour of it covered, no volume, not a day read.
  const none = cupFileDay("2026-11-24", null, new Map([[A, FROM]]));
  assert.equal(none.file, false);
  assert.equal(none.lastAt, FROM + D - 1);
  assert.deepEqual(none.counted, {});
  assert.deepEqual(rxnOf([day, none], A, "2026-11-23"), { usd: 100, days: ["2026-11-23"] });
  assert.deepEqual(rxnOf([none], A, "2026-11-23"), { usd: null, days: [] });
  // The share on RXN weighs none of its hours: a day of trading elsewhere only is not held against the wallet.
  const fold = { ...cupFoldFrom(), perp: { [String((FROM + D + 3 * H) / H)]: 5_000 } };
  assert.equal(coveredPerpUsd(fold, "2026-11-23", { "2026-11-24": none.lastAt }), 0);
});

test("the rules against farming flag an entrant's own fills from its join; only entrants link, past a threshold, and no outsider joins them", () => {
  const fills = [
    farmFill({ user: A, counterparty: A }),
    farmFill({ user: A, counterparty: B, at: FROM + 2 * H }),
    farmFill({ user: B, counterparty: A, at: FROM + 2 * H, side: "A" }),
    farmFill({ user: B, counterparty: MM, at: FROM + 3 * H }),
  ];
  const day = cupFarmDay("2026-11-23", fills, new Map([[A, FROM], [B, FROM]]), new Map([[A, FROM], [B, FROM]]), { [MM]: 5_000 }, {});
  assert.deepEqual(day.flagged[A], [100, 100]);
  assert.deepEqual(day.flagged[B], [0, 100]);
  assert.equal(day.flagsRead, true);
  // One trade between A and B, its two rows: one pair of one fill.
  assert.deepEqual(day.pairs, [[A, B, 100, 1]]);
  assert.deepEqual(flaggedOf([day], A), { selfUsd: 100, usd: 200 });
  // One fill links no one: under the fills the rule asks.
  assert.deepEqual(linksOf([day], [A, B]), []);

  // Each of A, B and C traded once against one narrow RXN wallet outside the cup (a grid's user): no link at all.
  const narrow = cupFarmDay(
    "2026-11-24",
    [A, B, C].map((w, i) => farmFill({ user: w, counterparty: NARROW, at: FROM + D + (i + 1) * H })),
    new Map([[A, FROM], [B, FROM], [C, FROM]]),
    new Map([[NARROW, FROM]]),
    { [NARROW]: 30 },
    {},
  );
  assert.ok(Object.keys(narrow.flagged).length > 0, "flagged as rings against a narrow wallet");
  assert.deepEqual(linksOf([narrow], [A, B, C]), []);

  // A and B trade against each other often: 4 fills, $1,200 of A's $1,300 — linked; C's one fill with B is under the share.
  const often = cupFileDay(
    "2026-11-25",
    [
      ...[1, 2, 3, 4].map((i) => farmFill({ user: A, counterparty: B, at: FROM + 2 * D + i * H, notionalMicro: 300_000_000 })),
      farmFill({ user: A, counterparty: MM, at: FROM + 2 * D + 5 * H }),
      farmFill({ user: C, counterparty: B, at: FROM + 2 * D + 6 * H }),
      ...Array.from({ length: 30 }, (_, i) => farmFill({ user: C, counterparty: MM, at: FROM + 2 * D + 7 * H + i })),
    ],
    new Map([[A, FROM], [B, FROM], [C, FROM]]),
  );
  assert.deepEqual(linksOf([often], [A, B, C]), [[A, B]]);
  // A wallet outside the cup is never linked, whatever it traded — nor a disqualified one the caller leaves out.
  assert.deepEqual(linksOf([often], [A, C]), []);
  assert.equal(linkKeyOf(B, A), `${A}|${B}`);
});

test("a wallet passes only when every gate is read and holds", () => {
  assert.equal(missOf(wallet()), null);
  assert.ok(passes(wallet()));
  const cases = [
    [{ capitalUsd: 249 }, "capital"],
    [{ rxnUsd: 1_999 }, "volume"],
    [{ figures: { closes: 5, closeDays: 2, leverage: 1, days: {} } }, "closes"],
    [{ figures: { closes: 4, closeDays: 4, leverage: 1, days: {} } }, "closes"],
    [{ figures: { closes: 5, closeDays: 3, leverage: 20.01, days: {} } }, "leverage"],
    [{ drawdownBps: 2_501 }, "drawdown"],
    [{ perpUsd: 20_001 }, "share"],
    [{ flaggedUsd: 1_000 }, "farm"],
    [{ flaggedSelfUsd: 1, flaggedUsd: 1 }, "farm"],
    [{ figures: null }, "unread"],
    [{ perpUsd: null }, "unread"],
    [{ pnlUsd: null }, "unread"],
    [{ linked: [B], with: B }, "linked"],
    [{ disqualified: "Mirror trades with another entrant" }, "disqualified"],
  ];
  for (const [o, why] of cases) assert.equal(missOf(wallet(o)), why, JSON.stringify(o));
  // The edges hold: exactly the gate passes.
  assert.equal(missOf(wallet({ capitalUsd: 250, rxnUsd: 5_000, drawdownBps: 2_500, perpUsd: 10_000, flaggedUsd: 499, figures: { closes: 5, closeDays: 3, leverage: 20, days: {} } })), null);
  // A wallet that carries its team's group counts for the team — and takes nothing of its own.
  assert.equal(missOf(wallet({ linked: [B], with: null, teamOnly: true })), null);
  assert.equal(personal(wallet({ linked: [B], with: null, teamOnly: true })), false);
  // A link across teams is no reason not to count: it waits for the organiser's review.
  assert.equal(missOf(wallet({ linked: [B], crossTeam: true })), null);
  assert.equal(personal(wallet({ linked: [B], crossTeam: true })), true);
  const checks = gateChecks(wallet({ rxnUsd: 1_500 }));
  assert.deepEqual(checks.find((c) => c.gate === "volume"), { gate: "volume", have: 1_500, need: 2_000, state: "miss" });
  assert.equal(checks.find((c) => c.gate === "share").have, 1_500 / 12_000);
});

const ONE = (x, y) => ({ [linkKeyOf(x, y)]: "one" });
const APART = (x, y) => ({ [linkKeyOf(x, y)]: "apart" });

test("linked entrants of one team the organiser found one person's count for the team only, as one: the first to join carries their results summed, no one takes anything of their own", () => {
  const a = wallet({ address: A, team: "alpha", pnlUsd: 300, capitalUsd: 1_000, drawdownBps: 400, rxnUsd: 6_000, perpUsd: 7_000, figures: { closes: 3, closeDays: 2, closeDayList: ["2026-11-23", "2026-11-24"], leverage: 4, days: { "2026-11-23": [30, 1_000] } } });
  const b = wallet({ address: B, team: "alpha", pnlUsd: -310, capitalUsd: 1_000, drawdownBps: 1_200, rxnUsd: 6_000, perpUsd: 7_000, figures: { closes: 3, closeDays: 2, closeDayList: ["2026-11-24", "2026-11-25"], leverage: 6, days: { "2026-11-23": [-31, 1_000] } } });
  const c = wallet({ address: C, team: "alpha" });
  const [ha, hb, hc] = countAsOne([a, b, c], [[A, B]], ONE(A, B));
  // A joined first: it carries both for the team — opposite positions add up to their fees, as in one account.
  assert.equal(ha.with, null);
  assert.equal(ha.teamOnly, true);
  assert.equal(ha.crossTeam, false);
  assert.deepEqual(ha.linked, [B]);
  assert.deepEqual(ha.group, [B]);
  assert.deepEqual(ha.review, [], "reviewed");
  assert.equal(ha.pnlUsd, -10);
  assert.equal(ha.capitalUsd, 2_000);
  assert.equal(ha.drawdownBps, 1_200);
  assert.equal(ha.rxnUsd, 12_000);
  assert.equal(ha.figures.closes, 6);
  assert.equal(ha.figures.closeDays, 3);
  assert.equal(ha.figures.leverage, 6);
  assert.deepEqual(ha.figures.days["2026-11-23"], [-1, 2_000]);
  assert.ok(passes(ha));
  // …for the team only: no place, no streak points, no share of a prize of its own.
  assert.equal(personal(ha), false);
  assert.equal(scores(ha), false);
  // B is listed as counted with A: it counts nowhere by itself — its results are inside A's.
  assert.equal(hb.with, A);
  assert.equal(hb.teamOnly, true);
  assert.deepEqual(hb.group, [A]);
  assert.equal(missOf(hb), "linked");
  assert.equal(personal(hb), false);
  assert.deepEqual(hc, { ...c, linked: [], review: [], group: [], with: null, teamOnly: false, crossTeam: false });
  assert.equal(personal(hc), true);
  const alpha = teamRowOf({ code: "alpha", wallets: [ha, hb, hc] });
  assert.equal(alpha.counted, 2);
  assert.equal(alpha.pnlUsd, -10 + 100);
  // A disqualified wallet links no one: the other stands alone, as if never linked.
  const [ra, rb] = countAsOne([a, wallet({ ...b, disqualified: "Mirror orders" })], [[A, B]], ONE(A, B));
  assert.deepEqual([ra.linked, ra.group, ra.teamOnly, ra.pnlUsd], [[], [], false, 300]);
  assert.equal(missOf(ra), "closes", "on its own figures: three closes of its own");
  assert.equal(missOf(rb), "disqualified");
  // Three linked one by one, each pair found one person's: one group, carried by the first to join.
  const three = countAsOne([a, b, c], [[A, B], [B, C]], { ...ONE(A, B), ...ONE(B, C) });
  assert.deepEqual(three.map((w) => [w.with, w.group]), [[null, [B, C]], [A, [A, C]], [A, [A, B]]]);
});

test("M1: a link once seen stays seen — the share that falls later never undoes it; the first day and its figures are kept", () => {
  const joined = new Map([[A, FROM], [B, FROM]]);
  // Day 1: A hits B's orders four times — $1,200, all of A's volume (the larger): linked. Days 2 and 3: each trades $3,000 elsewhere.
  const d1 = cupFileDay("2026-11-23", [...[1, 2, 3, 4].map((i) => farmFill({ user: A, counterparty: B, at: FROM + i * H, notionalMicro: 300_000_000 })), farmFill({ user: B, counterparty: MM, at: FROM + 5 * H })], joined);
  const quiet = (n) => cupFileDay(`2026-11-2${3 + n}`, [A, B].flatMap((w) => Array.from({ length: 30 }, (_, i) => farmFill({ user: w, counterparty: MM, at: FROM + n * D + i * 60_000 }))), joined);
  const days = [d1, quiet(1), quiet(2)];
  assert.deepEqual(linksOf([d1], [A, B]), [[A, B]]);
  // Over the three days as one span the share is under a fifth: the link of the moment is gone…
  assert.deepEqual(linksOf(days, [A, B]), []);
  assert.ok(pairFiguresOf(days, [A, B]).get(linkKeyOf(A, B)).share < CUP.link.minShare);
  // …but it was seen at the end of the first day, and stays seen, with the figures of that day.
  const seen = linkSightsOf(days, [A, B]);
  assert.deepEqual([...seen.keys()], [linkKeyOf(A, B)]);
  assert.deepEqual(seen.get(linkKeyOf(A, B)), { usd: 1_200, fills: 4, share: 1, day: "2026-11-23" });
  // Read again, or day by day: the same.
  assert.deepEqual(linkSightsOf(days.slice(0, 1), [A, B]), seen);
  assert.deepEqual(pairFiguresOf(days, [A, B]).get(linkKeyOf(A, B)), { usd: 1_200, fills: 4, share: 1_200 / 7_200 });
  // An outsider is never seen linked.
  assert.equal(linkSightsOf(days, [A]).size, 0);
});

test("M1: a pair found one person's stays one group on the word alone — no link of the moment needed; only a disqualification lifts it", () => {
  const a = wallet({ address: A, team: "alpha", pnlUsd: 300, capitalUsd: 1_000 });
  const b = wallet({ address: B, team: "alpha", pnlUsd: -310, capitalUsd: 1_000 });
  // The share fell under the threshold: no link of the moment is passed, only the word.
  const [ha, hb] = countAsOne([a, b], [], ONE(A, B));
  assert.deepEqual([ha.group, ha.with, ha.teamOnly, hb.with, hb.teamOnly], [[B], null, true, A, true]);
  assert.deepEqual([ha.linked, hb.linked], [[B], [A]]);
  assert.equal(ha.pnlUsd, -10);
  assert.equal(personal(ha) || personal(hb) || scores(ha) || scores(hb), false, "no place, points or prize of their own");
  // «Not one person» said, the link gone from the numbers: still linked, each on its own, nothing to review.
  const [pa] = countAsOne([a, b], [], APART(A, B));
  assert.deepEqual([pa.linked, pa.review, pa.teamOnly], [[B], [], false]);
  // A word across teams makes no group, whatever it says.
  assert.equal(countAsOne([a, { ...b, team: "beta" }], [], ONE(A, B))[0].teamOnly, false);
  // Disqualified, B frees A: the word on the pair holds nothing.
  const [da] = countAsOne([a, { ...b, disqualified: "Second wallet" }], [], ONE(A, B));
  assert.deepEqual([da.linked, da.group, da.teamOnly, da.pnlUsd], [[], [], false, 300]);
});

test("the final table waits for the word on at most a few links of a team — the first seen; the rest wait at their payout", () => {
  const link = (n, team, day) => ({ key: `k${String(n).padStart(2, "0")}`, team, day });
  // Alpha: seven links, a throwaway's swarm on the 2nd and the 3rd; Beta: one.
  const links = [link(1, "alpha", "2026-11-24"), link(2, "alpha", "2026-11-23"), ...[3, 4, 5, 6, 7].map((n) => link(n, "alpha", "2026-11-25")), link(8, "beta", "2026-11-26")];
  const none = finalReviews(links, {});
  assert.deepEqual(none.open, ["k02", "k01", "k03", "k04", "k05", "k08"]);
  assert.deepEqual(none.queued, ["k06", "k07"]);
  // A word on a link within the ceiling closes it — the ceiling does not slide on to the next one.
  const said = finalReviews(links, { k02: "apart", k03: "one", k06: "apart" });
  assert.deepEqual(said, { open: ["k01", "k04", "k05", "k08"], queued: ["k07"] });
  assert.deepEqual(finalReviews(links, {}, { ...CUP, link: { ...CUP.link, reviewsPerTeam: 1 } }), { open: ["k02", "k08"], queued: ["k01", "k03", "k04", "k05", "k06", "k07"] });
  assert.deepEqual(finalReviews([], {}), { open: [], queued: [] });
});

test("a swarm of first-day throwaway pairs never pushes a prize holder's link out of the ceiling", () => {
  const link = (key, day) => ({ key, team: "alpha", day });
  // Five pairs of throwaways seen on the first day; the winner A's link with B seen on the fourth.
  const swarm = [1, 2, 3, 4, 5].map((n) => link(`0xt${n}|0xu${n}`, "2026-11-23"));
  const winner = link(linkKeyOf(A, B), "2026-11-26");
  const links = [...swarm, winner];
  // By the day alone (the old order) the winner's link is sixth: queued, the final table would not wait for it.
  assert.deepEqual(finalReviews(links, {}).queued, [winner.key]);
  // A holds a prize of the table as it stands: its link goes first, the last of the swarm waits at its payout instead.
  const held = finalReviews(links, {}, CUP, new Set([A]));
  assert.ok(held.open.includes(winner.key));
  assert.deepEqual(held.queued, ["0xt5|0xu5"]);
  assert.equal(held.open[0], winner.key);
  // A word on it closes it — the ceiling does not slide on; no holder — the day's order as before.
  assert.deepEqual(finalReviews(links, { [winner.key]: "one" }, CUP, new Set([A])), { open: swarm.slice(0, 4).map((l) => l.key), queued: ["0xt5|0xu5"] });
  assert.deepEqual(finalReviews(links, {}, CUP, new Set()), finalReviews(links, {}));
});

test("whether a prize of the final table is paid is the engine's — a link waiting holds it, «one person» said after the table takes a wallet's own prize, never a captain's", () => {
  const teamOf = (x) => ({ [A]: "alpha", [B]: "alpha", [C]: "beta" })[x];
  const w = (o = {}) => ({ team: "alpha", linked: [B], review: [], teamOnly: false, ...o });
  assert.equal(finalPrizeOf(w({ review: [B] }), A, "team", teamOf, {}), "review");
  assert.equal(finalPrizeOf(w({ review: [B] }), A, "captain", teamOf, {}), "review", "a captain's prize waits for the word too");
  assert.equal(finalPrizeOf(w(), A, "team", teamOf, ONE(A, B)), "linked");
  assert.equal(finalPrizeOf(w(), A, "streak", teamOf, ONE(A, B)), "linked");
  assert.equal(finalPrizeOf(w(), A, "captain", teamOf, ONE(A, B)), "ready");
  assert.equal(finalPrizeOf(w(), A, "team", teamOf, APART(A, B)), "ready");
  // Already counted in a group when the table was kept: it holds no prize of its own, nothing more to take.
  assert.equal(finalPrizeOf(w({ teamOnly: true }), A, "team", teamOf, ONE(A, B)), "ready");
  // A word across teams makes no group: the organiser's look at the payout.
  assert.equal(finalPrizeOf(w({ linked: [C] }), A, "team", teamOf, ONE(A, C)), "ready");
  assert.equal(finalPrizeOf(null, A, "team", teamOf, {}), "ready");
});

test("a day's prize — never to the disqualified; its links kept with the day, the word on each of its team; then every gate", () => {
  const STAR = A;
  const teamOf = (x) => ({ [A]: "alpha", [B]: "alpha", [C]: "beta" })[x];
  const w = (o = {}) => ({ team: "alpha", disqualified: false, linked: [B], counts: true, ...o });
  assert.equal(dayPrizeOf(w(), STAR, [B], teamOf, {}), "review", "no word yet: the prize stands");
  assert.equal(dayPrizeOf(w(), STAR, [B], teamOf, APART(A, B)), "ready");
  assert.equal(dayPrizeOf(w(), STAR, [B], teamOf, ONE(A, B)), "linked");
  assert.equal(dayPrizeOf(w({ counts: false }), STAR, [B], teamOf, APART(A, B)), "gates");
  // A link seen after the day was kept never reaches it; a link with a wallet disqualified since holds nothing.
  assert.equal(dayPrizeOf(w(), STAR, [], teamOf, ONE(A, B)), "ready");
  assert.equal(dayPrizeOf(w({ linked: [] }), STAR, [B], teamOf, ONE(A, B)), "ready");
  // Across teams: the organiser's look at the payout, not this.
  assert.equal(dayPrizeOf(w({ linked: [C] }), STAR, [C], teamOf, {}), "ready");
  assert.equal(dayPrizeOf(w({ disqualified: true }), STAR, [B], teamOf, APART(A, B)), "disqualified");
  assert.equal(dayPrizeOf(null, STAR, [], teamOf, {}), "gates");
});

test("a link of one team not reviewed yet, or found not one person's, changes nothing: each counts on its own, the pending one listed for review", () => {
  const a = wallet({ address: A, team: "alpha", pnlUsd: 300 });
  const b = wallet({ address: B, team: "alpha", pnlUsd: -310 });
  for (const verdicts of [{}, APART(A, B)]) {
    const [ha, hb] = countAsOne([a, b], [[A, B]], verdicts);
    for (const [w, own, other] of [[ha, a, B], [hb, b, A]]) {
      assert.deepEqual(w.linked, [other]);
      assert.deepEqual(w.review, verdicts[linkKeyOf(A, B)] ? [] : [other]);
      assert.deepEqual(w.group, []);
      assert.equal(w.with, null);
      assert.equal(w.teamOnly, false);
      assert.equal(w.pnlUsd, own.pnlUsd);
      assert.equal(missOf(w), null);
      assert.equal(personal(w), true);
      assert.equal(scores(w), true);
    }
    assert.equal(teamRowOf({ code: "alpha", wallets: [ha, hb] }).counted, 2);
  }
});

test("linked entrants of different teams: nothing is taken away by the link — each counts for its own team, marked for review", () => {
  // A (alpha) and B (beta) traded against each other past the link's share.
  const a = wallet({ address: A, team: "alpha", pnlUsd: 900, capitalUsd: 1_000 });
  const b = wallet({ address: B, team: "beta", pnlUsd: -950, capitalUsd: 1_000 });
  const c = wallet({ address: C, team: "beta", pnlUsd: 50 });
  const [ha, hb, hc] = countAsOne([a, b, c], [[A, B]]);
  for (const [w, own] of [[ha, a], [hb, b]]) {
    // Each with its own figures, in its own team: nothing summed, no one carries anyone, no one is out.
    assert.equal(w.crossTeam, true);
    assert.equal(w.teamOnly, false);
    assert.equal(w.with, null);
    assert.deepEqual(w.review, [], "a link across teams is reviewed at the payout, not here");
    assert.equal(w.pnlUsd, own.pnlUsd);
    assert.equal(missOf(w), null);
    assert.equal(passes(w), true);
    assert.equal(personal(w), true);
    assert.equal(scores(w), true);
  }
  assert.equal(hc.crossTeam, false);
  assert.equal(teamRowOf({ code: "alpha", wallets: [ha] }).pnlUsd, 900);
  assert.equal(teamRowOf({ code: "beta", wallets: [hb, hc] }).pnlUsd, -900);
  // «One person» is a word for a link of one team only: across teams it joins no group.
  assert.equal(countAsOne([a, b], [[A, B]], ONE(A, B))[0].teamOnly, false);
  // A pair of one team found one person's, each also linked across teams: the pair counts for its team only, the link is marked.
  const a2 = wallet({ address: MM, team: "alpha" });
  const out = countAsOne([a, a2, b], [[A, B], [A, MM], [B, MM]], ONE(A, MM));
  assert.deepEqual(out.map((w) => [w.address, w.with, Boolean(w.teamOnly), w.crossTeam]), [[A, null, true, true], [MM, A, true, true], [B, null, false, true]]);
  assert.deepEqual(out.map((w) => missOf(w)), [null, "linked", null]);
  assert.deepEqual(out.map((w) => personal(w)), [false, false, true]);
  // Two of one team linked only through a wallet of another team: no link between them — no group, nothing to review.
  const bridge = countAsOne([a, a2, b], [[A, B], [B, MM]], {});
  assert.deepEqual(bridge.map((w) => [w.review, w.group, Boolean(w.teamOnly)]), [[[], [], false], [[], [], false], [[], [], false]]);
});

/** A day of the builder's file: `hitter` joins and hits `star`'s resting orders for a fifth of the star's volume, over three fills. */
function hitDay(hitter, star, joined) {
  const fills = [
    ...[1, 2, 3].map((i) => farmFill({ user: hitter, counterparty: star, at: FROM + i * H, notionalMicro: 4_000_000_000 })),
    ...[1, 2, 3].map((i) => farmFill({ user: star, counterparty: hitter, at: FROM + i * H, side: "A", notionalMicro: 4_000_000_000 })),
    ...Array.from({ length: 48 }, (_, i) => farmFill({ user: star, counterparty: MM, at: FROM + 4 * H + i * 60_000, notionalMicro: 1_000_000_000 })),
  ];
  return cupFileDay("2026-11-23", fills, joined);
}

test("a captain hitting their own team's star's orders, found one person's, takes nothing of the star's — PnL, days, a day's place, points or a share of a prize", () => {
  const CAP = A;
  const STAR = B;
  // The captain joined first and hits the star's resting orders for a fifth of the star's volume, over three fills.
  const links = linksOf([hitDay(CAP, STAR, new Map([[CAP, FROM], [STAR, FROM + H]]))], [CAP, STAR]);
  assert.deepEqual(links, [[CAP, STAR]].map(([x, y]) => (x < y ? [x, y] : [y, x])), "12 000 of the star's 60 000 against the captain: linked");
  const days = { "2026-11-23": [400, 2_000] };
  const cap = wallet({ address: CAP, team: "alpha", pnlUsd: 20, capitalUsd: 2_000, figures: { closes: 6, closeDays: 3, leverage: 4, days: { "2026-11-23": [20, 2_000] } } });
  const star = wallet({ address: STAR, team: "alpha", pnlUsd: 4_000, capitalUsd: 10_000, figures: { closes: 6, closeDays: 3, leverage: 4, days } });
  const mates = [1, 2, 3, 4].map((i) => wallet({ address: `0x${"abcd"[i - 1].repeat(40)}`, team: "alpha", pnlUsd: 10 * i, capitalUsd: 1_000 }));
  const merged = countAsOne([cap, star, ...mates], links, ONE(CAP, STAR));
  const [hc, hs] = merged;
  // The team keeps the group's result, as one wallet (capped as one)…
  assert.equal(hc.with, null);
  assert.equal(hs.with, CAP);
  const alpha = teamRowOf({ code: "alpha", wallets: merged });
  assert.equal(alpha.counted, 5);
  assert.equal(alpha.capitalUsd, 10_000 + 4_000);
  // …and no one of the group takes anything on their own address.
  for (const w of [hc, hs]) {
    assert.equal(personal(w), false);
    assert.equal(scores(w), false);
  }
  const sw = merged.map((w) => ({ address: w.address, days: w.figures?.days ?? {}, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: scores(w), passes: personal(w) }));
  assert.deepEqual(dayTable(sw, "2026-11-23").map((r) => r.address).filter((x) => x === CAP || x === STAR), [], "no day's place");
  assert.deepEqual(streakTable(sw, ["2026-11-23"]).map((r) => r.address).filter((x) => x === CAP || x === STAR), [], "no streak points");
  assert.deepEqual(teamPrizeSplit(100, merged).map((x) => x.address).filter((x) => x === CAP || x === STAR), [], "no share of the team's prize");
  // The captains' prize: the group the captain is in is the captain's own — it does not count for the captain.
  const awards = finalAwards({ teams: [100], streak: [], captains: 100, daily: [] }, { table: [{ ...alpha, rank: 1 }], streak: [], entrants: merged, captains: { alpha: CAP } });
  assert.equal(awardsFor(awards, CAP).awards.filter((x) => x.track === "team").length, 0);
  assert.equal(awardsFor(awards, STAR).micro, 0);
  assert.deepEqual(awards.filter((x) => x.track === "team").map((x) => x.address).sort(), mates.map((m) => m.address).sort());
  const captainOf = captainSplit(100, [{ captain: "x", counted: 4 }]);
  assert.equal(awards.find((x) => x.track === "captain").micro, captainOf.shares[0].micro, "counted: the four others, not the group");
});

test("N1: a throwaway wallet joined to a star's team and hitting the star's orders takes nothing from the star — until the review, after «not one person», and once disqualified", () => {
  const THROW = A;
  const STAR = B;
  // The rival's throwaway wallet joins the star's team a day in and hits the star's resting orders: linked by the numbers.
  const day = hitDay(THROW, STAR, new Map([[STAR, FROM], [THROW, FROM]]));
  const links = linksOf([day], [THROW, STAR]);
  assert.equal(links.length, 1, "linked by the numbers");
  const days = { "2026-11-23": [400, 2_000] };
  const star = wallet({ address: STAR, team: "alpha", pnlUsd: 4_000, capitalUsd: 10_000, figures: { closes: 6, closeDays: 3, leverage: 4, days } });
  // The throwaway wallet: a deep drawdown (it would sink any group it were counted in) and too little of its own.
  const thrown = wallet({ address: THROW, team: "alpha", pnlUsd: -2_000, capitalUsd: 2_500, drawdownBps: 9_000, figures: { closes: 1, closeDays: 1, leverage: 40, days: { "2026-11-23": [-500, 2_500] } } });
  const mates = [1, 2, 3, 4].map((i) => wallet({ address: `0x${"abcd"[i - 1].repeat(40)}`, team: "alpha", pnlUsd: 10 * i, capitalUsd: 1_000 }));
  const look = (verdicts, dq = null) => {
    const ws = countAsOne([star, dq ? { ...thrown, disqualified: dq } : thrown, ...mates], dq ? linksOf([day], [STAR, ...mates.map((m) => m.address)]) : links, verdicts);
    const hs = ws.find((w) => w.address === STAR);
    const sw = ws.map((w) => ({ address: w.address, days: w.figures?.days ?? {}, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: w.drawdownBps, scores: scores(w), passes: personal(w) }));
    return { ws, hs, sw };
  };
  for (const [why, verdicts, dq] of [["not reviewed yet", {}, null], ["not one person", APART(THROW, STAR), null], ["the throwaway disqualified", {}, "Throwaway wallet hitting a teammate's orders"]]) {
    const { ws, hs, sw } = look(verdicts, dq);
    // The star counts on its own, with its own figures — never merged with the throwaway's drawdown or leverage.
    assert.equal(hs.pnlUsd, 4_000, why);
    assert.equal(hs.drawdownBps, 500, why);
    assert.equal(hs.with, null, why);
    assert.equal(hs.teamOnly, false, why);
    assert.equal(missOf(hs), null, why);
    assert.equal(personal(hs), true, why);
    assert.equal(scores(hs), true, why);
    // A day's place, streak points and a share of the team's prize: still the star's.
    assert.equal(dayTable(sw, "2026-11-23")[0].address, STAR, why);
    assert.equal(streakTable(sw, ["2026-11-23"])[0].address, STAR, why);
    assert.ok(teamPrizeSplit(100, ws).some((x) => x.address === STAR), why);
    assert.equal(teamRowOf({ code: "alpha", wallets: ws }).counted, 5, why);
    // Listed for review only while no word was said; a disqualified throwaway links no one at all.
    assert.deepEqual(hs.review, why === "not reviewed yet" ? [THROW] : [], why);
    assert.deepEqual(hs.linked, dq ? [] : [THROW], why);
  }
});

test("a rival of another team hitting a star's orders knocks no one out: the star keeps its team's count and its own places, the link waits for review", () => {
  const RIVAL = A;
  const STAR = B;
  const links = linksOf([hitDay(RIVAL, STAR, new Map([[RIVAL, FROM], [STAR, FROM]]))], [RIVAL, STAR]);
  assert.equal(links.length, 1);
  const days = { "2026-11-23": [400, 2_000] };
  const rival = wallet({ address: RIVAL, team: "alpha", pnlUsd: -300, capitalUsd: 2_000 });
  const star = wallet({ address: STAR, team: "beta", pnlUsd: 4_000, capitalUsd: 10_000, figures: { closes: 6, closeDays: 3, leverage: 4, days } });
  const [hr, hs] = countAsOne([rival, star], links);
  assert.equal(hs.crossTeam, true);
  assert.equal(hr.crossTeam, true);
  assert.equal(passes(hs), true);
  assert.equal(personal(hs), true);
  assert.equal(teamRowOf({ code: "beta", wallets: [hs] }).pnlUsd, 4_000);
  const sw = [{ address: STAR, days, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: scores(hs), passes: personal(hs) }];
  assert.deepEqual(dayTable(sw, "2026-11-23").map((r) => r.address), [STAR]);
  assert.deepEqual(teamPrizeSplit(100, [hs]).map((x) => x.address), [STAR]);
});

test("a $600 wallet hitting a star's orders three times links no one: the star's PnL stays with the star's team", () => {
  const STAR = C;
  const G = A;
  const joined = new Map([[G, FROM], [STAR, FROM + H / 2]]);
  // The star trades $50,000 through RXN; G's whole volume is three $200 fills against the star's resting orders.
  const fills = [
    ...[1, 2, 3].map((i) => farmFill({ user: G, counterparty: STAR, at: FROM + i * H, notionalMicro: 200_000_000 })),
    ...[1, 2, 3].map((i) => farmFill({ user: STAR, counterparty: G, at: FROM + i * H, side: "A", notionalMicro: 200_000_000 })),
    ...Array.from({ length: 98 }, (_, i) => farmFill({ user: STAR, counterparty: MM, at: FROM + 4 * H + i * 60_000, notionalMicro: 504_081_633 })),
  ];
  const day = cupFileDay("2026-11-23", fills, joined);
  assert.equal(day.counted[G], 600);
  assert.ok(day.counted[STAR] > 49_000);
  assert.deepEqual(day.pairs, [[G, STAR, 600, 3]].map(([a, b, u, n]) => (a < b ? [a, b, u, n] : [b, a, u, n])));
  // $600 is all of G's volume but about 1 % of the star's: under the share of each one's — no link.
  assert.deepEqual(linksOf([day], [G, STAR]), []);
  const g = wallet({ address: G, team: "alpha", pnlUsd: 10, capitalUsd: 300, rxnUsd: 600 });
  const star = wallet({ address: STAR, team: "beta", pnlUsd: 8_000, capitalUsd: 20_000, rxnUsd: day.counted[STAR] });
  const [hg, hs] = countAsOne([g, star], linksOf([day], [G, STAR]));
  assert.equal(hs.pnlUsd, 8_000);
  assert.equal(passes(hs), true);
  assert.equal(teamRowOf({ code: "beta", wallets: [hs] }).counted, 1);
  assert.equal(teamRowOf({ code: "alpha", wallets: [hg] }).pnlUsd, 0, "G fails the volume gate on its own and takes nothing of the star's");
  // Two small wallets of different teams that trade mostly against each other do link — marked for review, neither out.
  const pair = cupFileDay(
    "2026-11-24",
    [...[1, 2, 3, 4].map((i) => farmFill({ user: G, counterparty: STAR, at: FROM + D + i * H, notionalMicro: 300_000_000 })), ...[1, 2, 3, 4].map((i) => farmFill({ user: STAR, counterparty: G, at: FROM + D + i * H, side: "A", notionalMicro: 300_000_000 })), farmFill({ user: G, counterparty: MM, at: FROM + D + 5 * H })],
    joined,
  );
  const links = linksOf([pair], [G, STAR]);
  assert.equal(links.length, 1);
  const both = countAsOne([wallet({ address: G, team: "alpha" }), wallet({ address: STAR, team: "beta" })], links);
  assert.deepEqual(both.map((w) => [missOf(w), w.crossTeam]), [[null, true], [null, true]]);
});

test("two honest friends who met in the book three times for $150 are not linked — a link needs $1,000 between them", () => {
  const joined = new Map([[A, FROM], [B, FROM]]);
  // Each trades $500 through RXN; three of A's $50 fills hit B's orders: 30 % of the larger one's volume, three fills.
  const fills = [
    ...[1, 2, 3].map((i) => farmFill({ user: A, counterparty: B, at: FROM + i * H, notionalMicro: 50_000_000 })),
    ...[1, 2, 3].map((i) => farmFill({ user: B, counterparty: A, at: FROM + i * H, side: "A", notionalMicro: 50_000_000 })),
    farmFill({ user: A, counterparty: MM, at: FROM + 5 * H, notionalMicro: 350_000_000 }),
    farmFill({ user: B, counterparty: MM, at: FROM + 6 * H, notionalMicro: 350_000_000 }),
  ];
  const day = cupFileDay("2026-11-23", fills, joined);
  const pair = pairFiguresOf([day], [A, B]).get(linkKeyOf(A, B));
  assert.deepEqual([pair.usd, pair.fills], [150, 3]);
  assert.ok(pair.share >= CUP.link.minShare, "past the share and the fills: the old rule linked them");
  assert.deepEqual(linksOf([day], [A, B]), []);
  assert.equal(linkSightsOf([day], [A, B]).size, 0);
  // The same pair trading on until $1,000 changed hands between them: linked, seen the day it passed.
  const more = cupFileDay("2026-11-24", [...[1, 2, 3, 4, 5, 6, 7].map((i) => farmFill({ user: A, counterparty: B, at: FROM + D + i * H, notionalMicro: 130_000_000 }))], joined);
  assert.deepEqual(linksOf([day, more], [A, B]), [[A, B]]);
  assert.equal(linkSightsOf([day, more], [A, B]).get(linkKeyOf(A, B)).day, "2026-11-24");
});

test("a wallet that left its team after the start lifts nothing — its links stay, «one person» keeps the partner team-only and the group counts for nothing", () => {
  // A won $900 against B; B left the team after the start: no figures any more, still an entrant for the links.
  const a = wallet({ address: A, team: "alpha", pnlUsd: 900, capitalUsd: 1_000 });
  const gone = wallet({ address: B, team: "alpha", pnlUsd: null, capitalUsd: null, drawdownBps: null, rxnUsd: null, perpUsd: null, figures: null, left: true });
  const c = wallet({ address: C, team: "alpha" });
  // «One person» said on the pair: A stays in the group, team-only — and the group, half of it unreadable, counts for nothing.
  const [ha, hb, hc] = countAsOne([a, gone, c], [], ONE(A, B));
  assert.deepEqual([ha.group, ha.teamOnly, ha.leftGroup, ha.linked], [[B], true, true, [B]]);
  assert.equal(missOf(ha), "left");
  assert.equal(passes(ha) || personal(ha) || scores(ha), false, "no place, points or prize of its own — and nothing for the team");
  assert.equal(missOf(hb), "left");
  assert.equal(scores(hb), false);
  assert.equal(teamRowOf({ code: "alpha", wallets: [ha, hb, hc] }).counted, 1, "only C counts: A's $900 won against its twin is not the team's");
  assert.equal(teamRowOf({ code: "alpha", wallets: [ha, hb, hc] }).pnlUsd, 100);
  assert.deepEqual(teamPrizeSplit(100, [ha, hb, hc]).map((x) => x.address), [C]);
  // The wallet that left joined first: A is counted inside it — still nothing for the team.
  const [, hb2] = countAsOne([gone, a], [], ONE(A, B));
  assert.deepEqual([hb2.with, hb2.leftGroup, missOf(hb2)], [B, true, "left"]);
  // No word yet: A counts on its own and waits for the word — the link holds its prizes as any link does.
  const [pa] = countAsOne([a, gone], [[A, B]], {});
  assert.deepEqual([pa.linked, pa.review, pa.teamOnly, missOf(pa)], [[B], [B], false, null]);
  assert.equal(finalPrizeOf(pa, A, "team", (x) => ({ [A]: "alpha", [B]: "alpha" })[x], {}), "review");
  assert.equal(dayPrizeOf({ team: "alpha", disqualified: false, linked: pa.linked, counts: true }, A, [B], (x) => ({ [A]: "alpha", [B]: "alpha" })[x], {}), "review");
  // «Not one person»: A counts on its own, as if never linked.
  assert.deepEqual(countAsOne([a, gone], [[A, B]], APART(A, B)).map((w) => [w.teamOnly, missOf(w)]), [[false, null], [false, "left"]]);
  // Across teams: marked for the organiser's look, as before the leave.
  assert.equal(countAsOne([a, { ...gone, team: "beta" }], [[A, B]], {})[0].crossTeam, true);
  // Only a disqualification lifts it: B disqualified, A stands alone.
  const [da] = countAsOne([a, { ...gone, disqualified: "Second wallet" }], [], ONE(A, B));
  assert.deepEqual([da.linked, da.teamOnly, da.leftGroup, missOf(da)], [[], false, undefined, null]);
});

test("a team scores Σ PnL′ ÷ Σ C′ over its gated wallets, each weighing at most the cap", () => {
  assert.deepEqual(weighted({ pnlUsd: 5_000, capitalUsd: 50_000 }), { pnlUsd: 1_000, capitalUsd: 10_000 });
  const team = {
    code: "alpha",
    wallets: [
      wallet({ address: "0x01", pnlUsd: 5_000, capitalUsd: 50_000 }), // +10 %, weighs 10 000
      wallet({ address: "0x02", pnlUsd: -200, capitalUsd: 1_000 }), // −20 %… over the drawdown? 5 %, counts
      wallet({ address: "0x03", pnlUsd: 100, capitalUsd: 1_000 }),
      wallet({ address: "0x04", pnlUsd: 100, capitalUsd: 1_000 }),
      wallet({ address: "0x05", pnlUsd: 0, capitalUsd: 1_000 }),
      wallet({ address: "0x06", pnlUsd: 900, capitalUsd: 1_000, rxnUsd: 10 }), // misses volume: not counted
    ],
  };
  const row = teamRowOf(team);
  assert.equal(row.counted, 5);
  assert.equal(row.entrants, 6);
  assert.equal(row.pnlUsd, 1_000);
  assert.equal(row.capitalUsd, 14_000);
  assert.equal(row.scoreBps, Math.round((1_000 / 14_000) * 10_000));
  assert.equal(row.why, null);
  // Two of one's own wallets on opposite sides add up to their fees: nothing.
  const hedge = teamRowOf({ code: "h", wallets: [wallet({ address: "0x1", pnlUsd: 300, capitalUsd: 1_000 }), wallet({ address: "0x2", pnlUsd: -310, capitalUsd: 1_000 })] });
  assert.equal(hedge.scoreBps, -50);
});

test("the cup's table ranks teams with enough wallets; a tie goes to more wallets, then volume", () => {
  const five = (code, pnl, extra = []) => ({ code, wallets: [...Array.from({ length: 5 }, (_, i) => wallet({ address: `${code}${i}`, pnlUsd: pnl })), ...extra] });
  const rows = teamTable([five("b", 50), five("a", 100), five("c", 50, [wallet({ address: "c9", pnlUsd: 50 })]), { code: "d", wallets: [wallet({ pnlUsd: 900 })] }]);
  assert.deepEqual(rows.map((r) => [r.code, r.rank, r.why]), [["a", 1, null], ["c", 2, null], ["b", 3, null], ["d", null, "few"]]);
  const tie = teamTable([five("x", 50), five("y", 50)]);
  assert.deepEqual(tie.map((r) => r.rank), [1, 1]);
  assert.deepEqual(teamTable([{ code: "e", wallets: [] }]).map((r) => [r.scoreBps, r.why]), [[null, "few"]]);
});

test("a day's points: top 10 % three, top 25 % two, top half one with a plus", () => {
  const entries = Array.from({ length: 20 }, (_, i) => ({ address: `w${String(i).padStart(2, "0")}`, returnBps: 1_000 - i * 100 }));
  const p = pointsOfDay(entries);
  assert.deepEqual([...p.values()], [3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  // The top half scores one only above zero.
  const down = pointsOfDay(Array.from({ length: 4 }, (_, i) => ({ address: `w${i}`, returnBps: -10 - i })));
  assert.deepEqual([...down.values()], [3, 0, 0, 0]);
  // Equal returns share the place of the first of them.
  const tie = pointsOfDay([{ address: "a", returnBps: 50 }, { address: "b", returnBps: 50 }, { address: "c", returnBps: 10 }, { address: "d", returnBps: 5 }]);
  assert.deepEqual(Object.fromEntries(tie), { a: 3, b: 3, c: 0, d: 0 });
  assert.equal(pointsOfDay([]).size, 0);
});

test("the streak counts a day only for a wallet active on RXN within three days and with the capital", () => {
  assert.deepEqual(activeWindow("2026-11-25"), ["2026-11-25", "2026-11-24", "2026-11-23"]);
  const day = (pnl, base = 1_000) => [pnl, base];
  const ws = [
    { address: "a", days: { "2026-11-23": day(10), "2026-11-24": day(20), "2026-11-26": day(30) }, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 100, scores: true, passes: true },
    { address: "b", days: { "2026-11-23": day(5), "2026-11-24": day(30), "2026-11-26": day(40) }, rxnDays: ["2026-11-26"], fromDay: "2026-11-23", drawdownBps: 50, scores: true, passes: true },
    { address: "c", days: { "2026-11-23": day(500, 100) }, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: true, passes: true },
    { address: "d", days: { "2026-11-23": day(999) }, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: false, passes: false },
    { address: "e", days: { "2026-11-23": day(1) }, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: true, passes: false },
  ];
  const rows = streakTable(ws, ["2026-11-23", "2026-11-24", "2026-11-26"]);
  const by = Object.fromEntries(rows.map((r) => [r.address, r]));
  // 23: a, e ranked (b not active yet, c under the capital, d may not score): a 3. 24: a alone (b still not active) 3.
  // 26: b active, a's last RXN day is three days back — out: b 3.
  assert.equal(by.a.points, 6);
  assert.equal(by.b.points, 3);
  assert.equal(by.c, undefined);
  assert.equal(by.d, undefined);
  assert.deepEqual(rows.map((r) => [r.address, r.rank]), [["a", 1], ["b", 2], ["e", null]]);
  // A day's standing: equal returns share a rank.
  const tie = [
    { address: "x", days: { "2026-11-23": day(20) }, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: true, passes: true },
    { address: "y", days: { "2026-11-23": day(20) }, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: true, passes: true },
    { address: "z", days: { "2026-11-23": day(10) }, rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: true, passes: true },
  ];
  assert.deepEqual(dayTable(tie, "2026-11-23").map((r) => [r.address, r.rank]), [["x", 1], ["y", 1], ["z", 3]]);
});

test("a wallet that can never pass again takes no place in a day's tiers, and pushes no one down", () => {
  assert.equal(scores(wallet()), true);
  assert.equal(scores(wallet({ figures: { closes: 6, closeDays: 3, leverage: 25, days: {} } })), false);
  assert.equal(scores(wallet({ drawdownBps: 3_000 })), false);
  assert.equal(scores(wallet({ flaggedUsd: 5_000 })), false);
  assert.equal(scores(wallet({ with: B })), false);
  assert.equal(scores(wallet({ teamOnly: true })), false);
  assert.equal(scores(wallet({ crossTeam: true, linked: [B] })), true);
  // Still short of volume or closes: it may still pass, so it still takes its place.
  assert.equal(scores(wallet({ rxnUsd: 100 })), true);
  const day = (pnl) => ({ "2026-11-23": [pnl, 1_000] });
  const ws = (over) => ["p", "q", "r", "s"].map((address, i) => ({ address, days: day(40 - i * 10), rxnDays: ["2026-11-23"], fromDay: "2026-11-23", drawdownBps: 0, scores: !(over && address === "p"), passes: true }));
  // Without p (over the ceiling for good) q leads the day.
  assert.deepEqual(streakEntries(ws(true), "2026-11-23").map((e) => e.address), ["q", "r", "s"]);
  assert.equal(pointsOfDay(streakEntries(ws(true), "2026-11-23")).get("q"), 3);
});

test("the cup starts only with enough teams that have a captain and enough wallets", () => {
  assert.deepEqual(startCheck(3, 20), { ok: true, captains: 3, wallets: 20, needCaptains: 3, needWallets: 20 });
  assert.equal(startCheck(2, 50).ok, false);
  assert.equal(startCheck(5, 19).ok, false);
});

test("a team's prize goes in equal parts to its gated wallets with a gain, adding up exactly", () => {
  const ws = [wallet({ address: "x1", pnlUsd: 10 }), wallet({ address: "x2", pnlUsd: 30 }), wallet({ address: "x3", pnlUsd: 20 }), wallet({ address: "x4", pnlUsd: -5 }), wallet({ address: "x5", pnlUsd: 99, rxnUsd: 1 })];
  const split = teamPrizeSplit(100, ws);
  assert.deepEqual(split.map((s) => s.address), ["x2", "x3", "x1"]);
  assert.equal(split.reduce((s, x) => s + x.micro, 0), 100_000_000);
  assert.equal(split[1].micro, 33_333_333);
  const many = Array.from({ length: 14 }, (_, i) => wallet({ address: `m${i}`, pnlUsd: 1 + i }));
  assert.equal(teamPrizeSplit(450, many).length, CUP.prize.teamWallets);
  assert.deepEqual(teamPrizeSplit(450, [wallet({ pnlUsd: -1 })]), []);
});

test("no captain takes more than 40 % of the captains' prize; the rest goes to the others in proportion", () => {
  const { shares, left } = captainSplit(350, [{ captain: "big", counted: 30 }, { captain: "mid", counted: 6 }, { captain: "small", counted: 4 }, { captain: "none", counted: 0 }]);
  const by = Object.fromEntries(shares.map((s) => [s.captain, s.micro]));
  assert.equal(by.big, 140_000_000);
  assert.equal(by.mid + by.small, 210_000_000);
  assert.equal(by.mid, 126_000_000);
  assert.equal(by.none, undefined);
  assert.equal(left, 0);
  // Two captains: each capped at 40 %, a fifth is left.
  const two = captainSplit(100, [{ captain: "a", counted: 1 }, { captain: "b", counted: 3 }]);
  assert.deepEqual(two.shares.map((s) => s.micro), [40_000_000, 40_000_000]);
  assert.equal(two.left, 20_000_000);
});

test("places that share a rank share the prizes of the places they hold", () => {
  const rows = [{ k: "a", rank: 1 }, { k: "b", rank: 2 }, { k: "c", rank: 2 }, { k: "d", rank: 4 }, { k: "e", rank: null }];
  const got = sharedPlaces(rows, (r) => r.rank, [200, 120, 80, 50]);
  assert.deepEqual(got.map((x) => [x.row.k, x.place, x.micro]), [["a", 0, 200_000_000], ["b", 1, 100_000_000], ["c", 1, 100_000_000], ["d", 3, 50_000_000]]);
  // Three sharing the first place of two prizes: the two prizes in three parts, adding up exactly.
  const three = sharedPlaces([{ rank: 1 }, { rank: 1 }, { rank: 1 }], (r) => r.rank, [100, 50]);
  assert.equal(three.reduce((s, x) => s + x.micro, 0), 150_000_000);
  assert.deepEqual(three.map((x) => x.micro), [50_000_000, 50_000_000, 50_000_000]);
});

test("the final table's prizes: teams, the streak's shared places, the captains as the final table names them", () => {
  const team = (code, n, pnl) => Array.from({ length: n }, (_, i) => wallet({ address: `${code}${i}`, team: code, pnlUsd: pnl }));
  const entrants = [...team("a", 5, 50), ...team("b", 5, 10)];
  const table = [{ code: "a", rank: 1 }, { code: "b", rank: 2 }];
  const streak = [{ address: "a0", rank: 1 }, { address: "b0", rank: 1 }, { address: "a1", rank: 3 }];
  const prizes = { teams: [100, 50], streak: [60, 40, 10], captains: 100, daily: [] };
  const awards = finalAwards(prizes, { table, streak, entrants, captains: { a: "0xcap", b: null } });
  const sum = (track) => awards.filter((x) => x.track === track).reduce((s, x) => s + x.micro, 0);
  assert.equal(sum("team"), 150_000_000);
  // Two share the streak's first place: its first two prizes in halves.
  assert.deepEqual(awards.filter((x) => x.track === "streak").map((x) => [x.address, x.micro]), [["a0", 50_000_000], ["b0", 50_000_000], ["a1", 10_000_000]]);
  // One captain named: capped at 40 % of the captains' prize.
  assert.deepEqual(awards.filter((x) => x.track === "captain").map((x) => [x.address, x.team, x.micro]), [["0xcap", "a", 40_000_000]]);
  assert.equal(awardsFor(awards, "a0").micro, 20_000_000 + 50_000_000);
  assert.deepEqual(finalAwards(null, { table, streak, entrants, captains: {} }), []);
});

test("a day's prizes go by the day's standing, equal returns sharing", () => {
  const rows = [{ address: "x", returnBps: 90, rank: 1 }, { address: "y", returnBps: 50, rank: 2 }, { address: "z", returnBps: 50, rank: 2 }];
  const got = dayAwards([30, 20, 10], "2026-11-24", rows, (a) => (a === "x" ? "alpha" : null));
  assert.deepEqual(got.map((a) => [a.address, a.place, a.micro, a.day, a.track, a.team]), [["x", 0, 30_000_000, "2026-11-24", "daily", "alpha"], ["y", 1, 15_000_000, "2026-11-24", "daily", null], ["z", 1, 15_000_000, "2026-11-24", "daily", null]]);
  assert.deepEqual(dayAwards([], "2026-11-24", rows), []);
});

test("a payout never passes the wallet's part of the place, nor what the place still holds after what was paid to anyone", () => {
  const place = [{ address: "0xaa", track: "daily", place: 1, micro: 15_000_000, team: null, day: "2026-11-24" }, { address: "0xbb", track: "daily", place: 1, micro: 15_000_000, team: null, day: "2026-11-24" }];
  assert.equal(payoutLeft(place, "0xAA", []), 15_000_000);
  // 20 USDC already went out for the place (one written by mistake to the other wallet): 10 are left for it in all.
  assert.equal(payoutLeft(place, "0xaa", [20_000_000]), 10_000_000);
  assert.equal(payoutLeft(place, "0xaa", [30_000_000]), 0);
  assert.equal(payoutLeft(place, "0xcc", []), 0, "a wallet that holds no part of the place");
});

test("a wallet's return is its PnL over its capital", () => {
  assert.equal(returnBpsOf({ pnlUsd: 25, capitalUsd: 1_000 }), 250);
  assert.equal(returnBpsOf({ pnlUsd: 25, capitalUsd: null }), null);
});
