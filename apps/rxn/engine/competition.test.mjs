import assert from "node:assert/strict";
import test from "node:test";

import {
  COMPETITION_LIMITS,
  DEFAULT_COMPETITION_RULES,
  FILLS_KEPT,
  accountComplete,
  accountOf,
  accountPnlBetween,
  closedOf,
  countsFrom,
  drawdownBetween,
  figureOf,
  foldFills,
  foldFunding,
  isLiveAccount,
  parseCompetitionRules,
  parsePortfolio,
  peakValueBetween,
  rankStandings,
  rxnVolumeOf,
  pathOf,
  sampleAfter,
  sampleBefore,
  standingOf,
  tallyFrom,
  tallyOn,
  stillIdle,
  thinOf,
  volumeFromDay,
  whyUnranked,
} from "./competition.ts";
import { parseDexFills } from "./dexes.ts";
import { parseUserFunding } from "./funding.ts";

const H = 3_600_000;
const D = 24 * H;
const FROM = Date.parse("2026-11-09T00:00:00Z");
const TO = FROM + 7 * D;
const A = "0x" + "a1".repeat(20);

/** A `portfolio` answer: the week window in 2-hour steps from `start` value, PnL along `path` (one value a step), ending `last`. */
function portfolio(start, path, last = FROM + 5 * D, extra = []) {
  const value = [];
  const pnl = [];
  const from = last - (path.length - 1) * 2 * H;
  path.forEach((p, i) => {
    const at = from + i * 2 * H;
    value.push([at, String(start + p)]);
    pnl.push([at, String(p)]);
  });
  return [["day", { accountValueHistory: [], pnlHistory: [], vlm: "0" }], ["week", { accountValueHistory: value, pnlHistory: pnl, vlm: "0" }], ["perpWeek", { accountValueHistory: [], pnlHistory: [], vlm: "0" }], ...extra];
}

const fill = (time, closedPnl, fee, builderFee = 0, coin = "BTC", oid = time) => ({ coin, px: "100000", sz: "0.1", side: "B", time, dir: "Close Long", fee: String(fee + builderFee), builderFee: String(builderFee), feeToken: "USDC", closedPnl: String(closedPnl), startPosition: "0.1", hash: "0x", oid, tid: oid });
const funding = (time, usdc) => ({ time, delta: { type: "funding", coin: "BTC", usdc: String(usdc), szi: "0.1", fundingRate: "0.0001" } });

test("portfolio: the whole account's three windows with their volume; a live account holds $100 or has traded", () => {
  const w = parsePortfolio([["week", { accountValueHistory: [[2, "11"], [1, "10"]], pnlHistory: [[1, "0"], [2, "1"]], vlm: "5" }], ["month", { accountValueHistory: [], pnlHistory: [] }]]);
  assert.deepEqual(w.week.value, [[1, 10], [2, 11]]);
  assert.equal(w.week.volume, 5);
  assert.equal(w.month.volume, null);
  assert.equal(parsePortfolio({}), null);
  assert.equal(parsePortfolio([["perpWeek", {}]]), null);
  // An empty wallet: no value, no volume ever.
  assert.equal(isLiveAccount(parsePortfolio([["allTime", { accountValueHistory: [[1, "0"]], pnlHistory: [], vlm: "0" }]])), false);
  assert.equal(isLiveAccount(null), false);
  assert.equal(isLiveAccount(parsePortfolio([["allTime", { accountValueHistory: [[1, "250"], [2, "99.5"]], pnlHistory: [], vlm: "0" }]])), false, "its latest value counts");
  assert.equal(isLiveAccount(parsePortfolio([["day", { accountValueHistory: [[3, "100"]], pnlHistory: [], vlm: "0" }], ["allTime", { accountValueHistory: [[1, "0"]], pnlHistory: [], vlm: "0" }]])), true);
  assert.equal(isLiveAccount(parsePortfolio([["allTime", { accountValueHistory: [[1, "3"]], pnlHistory: [], vlm: "12.5" }]])), true, "traded once");
});

test("the account's PnL, base and drawdown come from the finest window that holds both edges", () => {
  // 2 days before the start, then the period: +500, down to −300, back up to +200.
  const path = Array.from({ length: 12 * 9 }, (_, i) => (i <= 24 ? 0 : i < 40 ? 500 : i < 60 ? -300 : 200));
  const w = parsePortfolio(portfolio(10_000, path, FROM - 2 * D + (path.length - 1) * 2 * H));
  assert.equal(accountPnlBetween(w, FROM, TO), 200);
  assert.equal(peakValueBetween(w, FROM, TO), 10_500);
  assert.equal(drawdownBetween(w, FROM, TO, 10_500), 800 / 10_500);
  assert.equal(accountPnlBetween(w, FROM - 30 * D, TO), null, "an edge with no sample near it was not read");
  assert.equal(drawdownBetween(w, FROM, TO, null), null);
});

test("an edge is never read from outside the period: the start's first sample at or after it, the end's last at or before it", () => {
  const series = [[10, 1], [20, 2], [30, 3]];
  assert.deepEqual(sampleAfter(series, 11, 100), [20, 2]);
  assert.deepEqual(sampleAfter(series, 20, 100), [20, 2]);
  assert.equal(sampleAfter(series, 11, 5), null, "too far after");
  assert.deepEqual(sampleBefore(series, 29, 100), [20, 2]);
  assert.equal(sampleBefore(series, 9, 100), null);
  // Joined at 10:30: the 10:00 sample (before it) never stands for the start — its PnL since 10:00 is not the wallet's.
  const at = FROM + 10.5 * H;
  const w = parsePortfolio([["week", { accountValueHistory: [[FROM + 10 * H, "1000"], [FROM + 12 * H, "1000"], [FROM + 20 * H, "1000"]], pnlHistory: [[FROM + 10 * H, "0"], [FROM + 12 * H, "-300"], [FROM + 20 * H, "-250"]], vlm: "1" }]]);
  assert.equal(accountPnlBetween(w, at, FROM + 21 * H), 50, "from the 12:00 sample on");
});

test("thin: no trade in the period and under $100 now — never a wallet with a fill, whatever it held before", () => {
  const value = (vs) => parsePortfolio([["week", { accountValueHistory: vs.map(([h, v]) => [FROM + h * H, String(v)]), pnlHistory: vs.map(([h]) => [FROM + h * H, "0"]), vlm: "1" }]]);
  // A case: joined at 10:15 with $0 (it had traded long ago); samples every two hours; $5,000 in at 11:00,
  // a trade at 11:05. The sample before the trade says $0 — it has a fill, so it counts, now and later.
  const joined = FROM + 10.25 * H;
  const samples = value([[10, 0], [12, 5_000], [14, 5_100]]);
  assert.equal(thinOf(samples, joined, FROM + 15 * H, FROM + 11 * H + 5 * 60_000), false);
  assert.equal(thinOf(value([[12, 0], [14, 0]]), joined, FROM + 15 * H, FROM + 11 * H), false, "a fill: never thin");
  // $150 when it joined, sent away, never traded: thin.
  assert.equal(thinOf(value([[0, 150], [2, 3], [4, 3]]), FROM, FROM + 5 * H, null), true);
  // Under $100 for a while, $500 now, no trade yet: not thin — the latest sample is what counts.
  assert.equal(thinOf(value([[0, 0], [2, 50], [4, 500]]), FROM, FROM + 5 * H, null), false);
  assert.equal(thinOf(null, FROM, FROM + 5 * H, null), false, "not known is not held against it");
  const a = accountOf({ address: A, from: FROM, until: FROM + 5 * H, closedUsd: 0, windows: value([[0, 150], [2, 3], [4, 3]]), fills: 0, firstFill: null });
  assert.equal(a.thin, true);
  assert.equal(whyUnranked(standingOf(a, 5_000), DEFAULT_COMPETITION_RULES), "thin");
  // The fresh look before it makes way: under $100 now and nothing traded in the last day — else it stays.
  const fresh = (value, dayVolume) => parsePortfolio([["day", { accountValueHistory: [[FROM, String(value)]], pnlHistory: [], vlm: dayVolume }], ["allTime", { accountValueHistory: [[FROM - D, "500"]], pnlHistory: [], vlm: "9" }]]);
  assert.equal(stillIdle(fresh(3, "0")), true);
  assert.equal(stillIdle(fresh(5_000, "0")), false, "money came in");
  assert.equal(stillIdle(fresh(3, "250")), false, "it traded today");
  assert.equal(stillIdle(parsePortfolio([["allTime", { accountValueHistory: [[1, "0"]], pnlHistory: [], vlm: "0" }]])), false, "the day not read: it stays");
});

test("a week's competition read an hour after its end: the week's samples hold both edges; past the week, the month's daily ones", () => {
  const end = TO;
  const readAt = end + H;
  // The week window as Hyperliquid answers an hour after the end: 2-hour steps over the last 7 days — the start is 1 hour outside.
  const steps = (7 * D) / (2 * H);
  const week = Array.from({ length: steps + 1 }, (_, i) => readAt - (steps - i) * 2 * H);
  const month = Array.from({ length: 31 }, (_, i) => readAt - (30 - i) * D + 3 * H);
  const w = parsePortfolio([
    ["week", { accountValueHistory: week.map((t) => [t, "1000"]), pnlHistory: week.map((t) => [t, String(t >= FROM + 3 * D ? 50 : 0)]), vlm: "1" }],
    ["month", { accountValueHistory: month.map((t) => [t, "1000"]), pnlHistory: month.map((t) => [t, String(t >= FROM + 3 * D ? 40 : 0)]), vlm: "1" }],
  ]);
  // The week's first sample is an hour after the start: within its 6 hours.
  assert.equal(accountPnlBetween(w, FROM, end), 50);
  // Read a day later the week no longer reaches the start: the month's daily samples (3 hours off) stand in.
  const later = parsePortfolio([["week", { accountValueHistory: [], pnlHistory: week.map((t) => [t + D, "50"]), vlm: "1" }], ["month", { accountValueHistory: month.map((t) => [t, "1000"]), pnlHistory: month.map((t) => [t, String(t >= FROM + 3 * D ? 40 : 0)]), vlm: "1" }]]);
  assert.equal(accountPnlBetween(later, FROM, end), 40);
  assert.ok(COMPETITION_LIMITS.maxDays * D + H < 30 * D, "the longest competition's first day is inside the month an hour after its last");
});

test("a month's competition read an hour after its end: the month's daily samples from its start, joined to the week's two-hourly ones for its end", () => {
  const start = FROM;
  const end = FROM + 20 * D;
  const readAt = end + H;
  // The month's samples daily at 03:00; the week's every two hours on odd hours, the last 7 days.
  const month = Array.from({ length: 31 }, (_, i) => readAt - 30 * D + i * D + 2 * H).filter((t) => t <= readAt);
  const week = Array.from({ length: (7 * D) / (2 * H) + 1 }, (_, i) => readAt - 7 * D + i * 2 * H);
  // PnL: +100 a day through the period; the month and the week each count from their own zero.
  const pnlAt = (t) => Math.max(0, Math.min(t, end) - start) / D * 100;
  const w = parsePortfolio([
    ["month", { accountValueHistory: month.map((t) => [t, String(5_000 + pnlAt(t))]), pnlHistory: month.map((t) => [t, String(pnlAt(t) + 7)]), vlm: "1" }],
    ["week", { accountValueHistory: week.map((t) => [t, String(5_000 + pnlAt(t))]), pnlHistory: week.map((t) => [t, String(pnlAt(t) - 900)]), vlm: "1" }],
  ]);
  const path = pathOf(w, start, end);
  assert.ok(path.pnl.length > 20);
  assert.ok(path.pnl.every((p, i) => i === 0 || p[0] > path.pnl[i - 1][0]), "one line in time");
  // The start from the month's first sample after it (3 hours in), the end from the week's last before it (an hour short),
  // not the month's (21 hours short): 2,000 less four hours' PnL.
  const pnl = accountPnlBetween(w, start, end);
  assert.ok(Math.abs(pnl - (2_000 - (100 * 4) / 24)) < 1e-6, String(pnl));
  const monthOnly = accountPnlBetween({ month: w.month }, start, end);
  assert.ok(monthOnly < pnl - 50, `the month alone stops a day short: ${monthOnly}`);
  assert.equal(drawdownBetween(w, start, end, 5_000), 0);
  assert.equal(peakValueBetween(w, start, end), 5_000 + pnlAt(week.filter((t) => t <= end).at(-1)));
});

test("fills and funding page by page: each row once at a page's edge, closed results less both fees, nothing outside the period", () => {
  const end = TO;
  let f = tallyFrom(FROM);
  // Page 1 (full, as if 2 rows were all the venue serves): two fills, the second at the millisecond the next page starts at.
  const p1 = [fill(FROM + H, 400, 10, 2, "BTC", 1), fill(FROM + 2 * H, -100, 5, 0, "BTC", 2)];
  f = foldFills(f, parseDexFills(p1), FROM + 2 * H, end, true);
  assert.deepEqual([f.sum, f.count, f.cursor, f.caughtUp, f.settled], [400 - 12 - 105, 2, FROM + 2 * H, false, false]);
  // Page 2 starts at that millisecond: the fill read before is not counted again; a spot fill moves the cursor only.
  const p2 = [fill(FROM + 2 * H, -100, 5, 0, "BTC", 2), fill(FROM + 2 * H, 30, 1, 0, "ETH", 3), { ...fill(FROM + 3 * H, 999, 0, 0, "@107", 4), feeToken: "HYPE" }, fill(end + H, 9_999, 0, 0, "BTC", 5)];
  f = foldFills(f, parseDexFills(p2), FROM + 3 * H, end, false);
  assert.equal(f.count, 3);
  assert.equal(f.sum, 283 + 29);
  assert.equal(f.cursor, FROM + 3 * H);
  assert.ok(f.caughtUp && f.settled && !f.cut);
  assert.equal(f.first, FROM + H, "the first counted fill");
  // Read on later: behind again until a short page; nothing new adds nothing.
  f = tallyOn(f);
  assert.equal(f.caughtUp, false);
  f = foldFills(f, [], null, end, false);
  assert.ok(f.caughtUp);
  let money = foldFunding(tallyFrom(FROM), parseUserFunding([funding(FROM + H, -3), funding(FROM - H, -500), funding(FROM + 2 * H, 1.5)]), FROM + 2 * H, end, false);
  assert.equal(money.sum, -1.5);
  assert.equal(closedOf(f, money), 312 - 1.5);
  assert.equal(closedOf(f, tallyOn(money)), null, "a list behind now: no closed result");
});

test("past the 10,000 fills the venue keeps, before catching up once, the period is not whole; a page all of one millisecond cannot move on", () => {
  let f = tallyFrom(FROM);
  for (let page = 0; page < FILLS_KEPT / 2_000; page += 1) {
    const rows = Array.from({ length: 2_000 }, (_, i) => fill(FROM + page * 2_000 + i + 1, 1, 0, 0, "BTC", page * 2_000 + i + 1));
    f = foldFills(f, parseDexFills(rows), FROM + page * 2_000 + 2_000, TO, true);
  }
  assert.equal(f.cut, true);
  assert.equal(closedOf(f, foldFunding(tallyFrom(FROM), [], null, TO, false)), null);
  const same = Array.from({ length: 3 }, (_, i) => fill(FROM + H, 1, 0, 0, "BTC", i + 1));
  let s = foldFills(tallyFrom(FROM), parseDexFills(same), FROM + H, TO, true);
  s = foldFills(s, parseDexFills(same), FROM + H, TO, true);
  assert.equal(s.cut, true);
});

test("one wallet: closed results never more than the account's own PnL; a reading is complete when the rule's figures are there", () => {
  const path = Array.from({ length: 108 }, (_, i) => (i <= 24 ? 0 : 100));
  const w = parsePortfolio(portfolio(10_000, path, FROM - 2 * D + 107 * 2 * H));
  const a = accountOf({ address: A.toUpperCase().replace("0X", "0x"), from: FROM, until: TO, closedUsd: 280, windows: w, fills: 2, firstFill: FROM + H });
  assert.equal(a.address, A);
  assert.equal(a.accountUsd, 100);
  assert.equal(a.pnlUsd, 100, "a loss kept open counts");
  assert.equal(a.capitalUsd, 10_100);
  assert.equal(a.returnBps, Math.round((100 / 10_100) * 10_000));
  assert.equal(accountComplete(a, DEFAULT_COMPETITION_RULES), true);
  const unread = accountOf({ address: A, from: FROM, until: TO, closedUsd: null, windows: w, fills: 0, firstFill: null });
  assert.equal(unread.pnlUsd, null);
  assert.equal(accountComplete(unread, DEFAULT_COMPETITION_RULES), false);
  assert.equal(accountComplete(unread, { rank: "volume", minVolumeUsd: 0, maxDrawdownBps: 2_500 }), true, "volume needs only the drawdown here");
  assert.equal(accountComplete(accountOf({ address: A, from: FROM, until: TO, closedUsd: 1, windows: null, fills: 0, firstFill: null }), { rank: "volume", minVolumeUsd: 0, maxDrawdownBps: 2_500 }), false);
  assert.equal(a.thin, false);
  assert.deepEqual(standingOf(a, 25_000.4), { ...a, volumeUsd: 25_000 });
});

test("volume on RXN over a wallet's whole counted days; none read yet — counting; a late joiner counts from the moment it joined", () => {
  const days = [
    { day: "2026-11-09", traders: { [A]: 1_000 } },
    { day: "2026-11-10", traders: { [A]: 500.4 } },
    { day: "2026-11-12", traders: { [A]: 2_000 } },
  ];
  assert.equal(rxnVolumeOf(days, A.toUpperCase().replace("0X", "0x"), "2026-11-09"), 3_500);
  assert.equal(rxnVolumeOf(days, A, "2026-11-11"), 2_000);
  assert.equal(rxnVolumeOf(days, "0x" + "b".repeat(40), "2026-11-09"), 0, "a day read with no trade is a 0");
  assert.equal(rxnVolumeOf(days, A, "2026-11-13"), null, "its first day: not out yet");
  assert.equal(rxnVolumeOf([], A, "2026-11-09"), null);
  // The moment of joining, or the start if earlier: the last day's joiner brings no month with it, nor its own morning.
  assert.equal(countsFrom(FROM, FROM - 3 * D), FROM);
  assert.equal(countsFrom(FROM, FROM + 6 * D + 17 * H), FROM + 6 * D + 17 * H);
  // Volume from the first whole day: the start's, or the day after the joining day.
  assert.equal(volumeFromDay(FROM, FROM - 3 * D), "2026-11-09");
  assert.equal(volumeFromDay(FROM, FROM), "2026-11-09");
  assert.equal(volumeFromDay(FROM, FROM + 2 * D + 17 * H), "2026-11-12");
});

const st = (address, over) => ({ address, volumeUsd: 5_000, closedUsd: 0, accountUsd: 0, pnlUsd: 0, capitalUsd: 1_000, returnBps: 0, drawdownBps: 100, fills: 3, thin: false, ...over });

test("the table: ranked by the rule, ties share a rank, the rest below with why, the not-yet-read last", () => {
  const rules = DEFAULT_COMPETITION_RULES;
  const rows = rankStandings(
    [
      { address: "0x03", standing: st("0x03", { returnBps: 500 }) },
      { address: "0x01", standing: st("0x01", { returnBps: 900 }) },
      { address: "0x02", standing: st("0x02", { returnBps: 500, volumeUsd: 9_000 }) },
      { address: "0x04", standing: st("0x04", { returnBps: 5_000, volumeUsd: 999 }) },
      { address: "0x05", standing: st("0x05", { returnBps: 4_000, drawdownBps: 2_501 }) },
      { address: "0x06", standing: st("0x06", { returnBps: 3_000, capitalUsd: 99 }) },
      { address: "0x07", standing: st("0x07", { returnBps: null }) },
      { address: "0x08", standing: null },
      { address: "0x09", standing: st("0x09", { returnBps: -700 }) },
      { address: "0x0a", standing: st("0x0a", { returnBps: 9_000, volumeUsd: null }) },
    ],
    rules,
  );
  assert.deepEqual(
    rows.map((r) => [r.address, r.rank, r.why]),
    [
      ["0x01", 1, null],
      ["0x02", 2, null],
      ["0x03", 2, null],
      ["0x09", 4, null],
      ["0x0a", null, "waiting"],
      ["0x04", null, "volume"],
      ["0x05", null, "drawdown"],
      ["0x06", null, "capital"],
      ["0x07", null, "unread"],
      ["0x08", null, "waiting"],
    ],
  );
  assert.equal(rows[3].returnBps, -700, "a loss is ranked like a gain, shown as it is");
  assert.ok(rows.every((r) => !("read" in r)));
});

test("each rule orders by its own figure; no drawdown ceiling ranks a deep fall; the first day is counting, not under the floor", () => {
  const entries = [
    { address: "0x01", standing: st("0x01", { pnlUsd: 50, volumeUsd: 90_000, drawdownBps: 9_000, capitalUsd: 50 }) },
    { address: "0x02", standing: st("0x02", { pnlUsd: 900, volumeUsd: 2_000 }) },
  ];
  assert.deepEqual(rankStandings(entries, { rank: "volume", minVolumeUsd: 0, maxDrawdownBps: null }).map((r) => r.address), ["0x01", "0x02"]);
  assert.deepEqual(rankStandings(entries, { rank: "pnl", minVolumeUsd: 0, maxDrawdownBps: null }).map((r) => [r.address, r.rank]), [["0x02", 1], ["0x01", 2]]);
  assert.equal(whyUnranked(entries[0].standing, { rank: "pnl", minVolumeUsd: 0, maxDrawdownBps: 2_500 }), "drawdown");
  assert.equal(figureOf(entries[1].standing, "volume"), 2_000);
  assert.equal(whyUnranked(st("0x03", { volumeUsd: null }), DEFAULT_COMPETITION_RULES), "waiting");
  assert.equal(whyUnranked(st("0x03", { volumeUsd: null }), { rank: "volume", minVolumeUsd: 0, maxDrawdownBps: null }), "waiting");
});

test("rules from anything: a rank, a whole floor and a ceiling inside the limits", () => {
  assert.deepEqual(parseCompetitionRules({ rank: "pnl", minVolumeUsd: 0, maxDrawdownBps: null }), { rank: "pnl", minVolumeUsd: 0, maxDrawdownBps: null });
  assert.deepEqual(parseCompetitionRules(DEFAULT_COMPETITION_RULES), DEFAULT_COMPETITION_RULES);
  for (const bad of [null, {}, { rank: "points", minVolumeUsd: 0, maxDrawdownBps: null }, { rank: "pnl", minVolumeUsd: -1, maxDrawdownBps: null }, { rank: "pnl", minVolumeUsd: 1.5, maxDrawdownBps: null }, { rank: "pnl", minVolumeUsd: 0, maxDrawdownBps: 0 }, { rank: "pnl", minVolumeUsd: 0, maxDrawdownBps: COMPETITION_LIMITS.maxDrawdownBps + 1 }, { rank: "pnl", minVolumeUsd: 0 }])
    assert.equal(parseCompetitionRules(bad), null, JSON.stringify(bad));
});
