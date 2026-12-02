import { test } from "node:test";
import assert from "node:assert/strict";

import { parseHistory } from "./account-history.ts";
import { drawdownIn } from "./discipline.ts";
import {
  activeDaysOf,
  CHALLENGE,
  challengeOf,
  FARM,
  farmsOf,
  LEAGUE,
  liveWeekOf,
  mirrorOf,
  nextTierOf,
  practiceReplayOf,
  practiceWeekOf,
  returnIn,
  standingsOf,
  statusOf,
  TIERS,
  tradesIn,
  weekByName,
  weekOf,
  weekScoreOf,
  zoneOf,
} from "./league.ts";

const H = 3_600_000;
const DAY = 24 * H;
const WEEK = weekOf(Date.UTC(2026, 10, 18, 12));
const USER = "0x00000000000000000000000000000000000000aa";

/** `portfolio` as Hyperliquid answers it: four windows of [ms, "value"] points. */
function portfolio(points) {
  const w = { accountValueHistory: points.map(([t, v]) => [t, v.toFixed(2)]), pnlHistory: points.map(([t, , p]) => [t, p.toFixed(2)]), vlm: "0.0" };
  return [["day", w], ["week", w], ["month", w], ["allTime", w]];
}

/** Fills as `userFillsByTime` writes them, `n` a day on the given days. */
function fills(days, n = 1) {
  const out = [];
  let tid = 1;
  for (const d of days)
    for (let i = 0; i < n; i += 1)
      out.push({ coin: "BTC", px: "90000", sz: "0.01", side: i % 2 ? "A" : "B", time: WEEK.from + d * DAY + H + i * 1_000, startPosition: "0", dir: "Open Long", closedPnl: "0.0", hash: `0x${(tid).toString(16).padStart(64, "0")}`, oid: tid, crossed: true, fee: "0.4", tid: tid++, feeToken: "USDC" });
  return out;
}

test("weeks: Monday to Monday, by name and back", () => {
  assert.equal(new Date(WEEK.from).toISOString(), "2026-11-16T00:00:00.000Z");
  assert.equal(WEEK.to - WEEK.from, 7 * DAY);
  assert.equal(WEEK.name, "w2026-11-16");
  assert.deepEqual(weekByName("w2026-11-16"), WEEK);
  assert.equal(weekByName("w2026-11-17"), null, "not a Monday");
  assert.equal(weekByName("2026-11-16"), null);
});

test("score: return over drawdown, floored; below zero the drawdown multiplies", () => {
  assert.equal(weekScoreOf(0.05, 0.1), 0.5);
  assert.equal(weekScoreOf(0.02, 0), 2, "no fall: the floor of 1 %, never infinite");
  // −2 % with a 10 % fall must stand under −0.7 % with a 1 % fall.
  assert.ok(weekScoreOf(-0.02, 0.1) < weekScoreOf(-0.007, 0.01));
  // Of two gains with the same return, the shallower fall stands higher.
  assert.ok(weekScoreOf(0.03, 0.02) > weekScoreOf(0.03, 0.06));
});

test("live week: return and drawdown from the PnL line; money added is not a return", () => {
  // $1,000 at the start; +$100, a fall of $60, then $1,000 more deposited, then +$50.
  const p = portfolio([
    [WEEK.from - DAY, 1_000, 0],
    [WEEK.from + DAY, 1_100, 100],
    [WEEK.from + 2 * DAY, 1_040, 40],
    [WEEK.from + 3 * DAY, 2_040, 40],
    [WEEK.from + 4 * DAY, 2_090, 90],
  ]);
  const h = parseHistory(p);
  const r = returnIn(h, WEEK.from, WEEK.to);
  assert.equal(r.usd, 90);
  assert.ok(Math.abs(r.pct - 90 / 2_000) < 1e-12, "over the start with the most added");
  const line = liveWeekOf({ address: USER, week: WEEK, portfolio: p, fills: [fills([0, 2, 4])], fillsAll: true, readAt: WEEK.to + H });
  const dd = drawdownIn(h, WEEK.from, WEEK.to);
  assert.equal(line.drawdownPct, dd.pct, "the drawdown is discipline's own");
  assert.ok(Math.abs(dd.pct - 60 / 1_100) < 1e-12);
  assert.equal(line.activeDays, 3);
  assert.equal(line.status, "in");
  assert.equal(line.score, weekScoreOf(line.returnPct, line.drawdownPct));
});

test("gates: fewer than 3 active days is quiet; a fall past 25 % is out, whatever the days", () => {
  const p = portfolio([[WEEK.from - DAY, 1_000, 0], [WEEK.from + DAY, 1_050, 50]]);
  assert.equal(liveWeekOf({ address: USER, week: WEEK, portfolio: p, fills: [fills([0, 1])], fillsAll: true, readAt: WEEK.to }).status, "quiet");
  const deep = portfolio([[WEEK.from - DAY, 1_000, 0], [WEEK.from + DAY, 700, -300], [WEEK.from + 2 * DAY, 900, -100]]);
  const line = liveWeekOf({ address: USER, week: WEEK, portfolio: deep, fills: [fills([1])], fillsAll: true, readAt: WEEK.to });
  assert.equal(line.status, "deep");
  assert.equal(line.score, null);
  assert.equal(statusOf(0.1, LEAGUE.maxDrawdown, 3), "in", "25 % itself still plays");
  assert.equal(liveWeekOf({ address: USER, week: WEEK, portfolio: null, fills: [fills([0, 1, 2])], fillsAll: true, readAt: WEEK.to }).status, "unread");
});

test("volume and the number of trades are never read into the score", () => {
  const p = portfolio([[WEEK.from - DAY, 1_000, 0], [WEEK.from + 3 * DAY, 1_030, 30], [WEEK.from + 5 * DAY, 1_020, 20]]);
  const few = liveWeekOf({ address: USER, week: WEEK, portfolio: p, fills: [fills([0, 2, 4], 1)], fillsAll: true, readAt: WEEK.to });
  const many = liveWeekOf({ address: USER, week: WEEK, portfolio: p, fills: [fills([0, 2, 4], 400)], fillsAll: true, readAt: WEEK.to });
  assert.equal(few.score, many.score);
  assert.equal(few.activeDays, many.activeDays);
});

test("active days: UTC days with a fill inside the week only", () => {
  assert.deepEqual(activeDaysOf([WEEK.from - 1, WEEK.from, WEEK.from + 5, WEEK.from + DAY, WEEK.to], WEEK.from, WEEK.to), ["2026-11-16", "2026-11-17"]);
});

const line = (score, status = "in", ret = score / 10, dd = 0.1) => ({ week: WEEK.name, status, returnPct: ret, drawdownPct: dd, activeDays: 4, daysAll: true, score: status === "in" ? score : null, to: WEEK.to, readAt: WEEK.to });

test("standings: a group of 30 — five up, five down", () => {
  // Fifteen gains and fifteen losses: the top five with a gain go up, the bottom five with a loss go down.
  const entries = Array.from({ length: 30 }, (_, i) => ({ id: `p${String(i).padStart(2, "0")}`, line: line(i < 15 ? 30 - i : -i) }));
  const s = standingsOf(entries, "gold");
  assert.equal(s.upTo, 5);
  assert.equal(s.downFrom, 26);
  assert.deepEqual(s.rows.filter((r) => r.zone === "up").map((r) => r.id), ["p00", "p01", "p02", "p03", "p04"]);
  assert.deepEqual(s.rows.filter((r) => r.zone === "down").map((r) => r.id), ["p25", "p26", "p27", "p28", "p29"]);
});

test("standings: out by depth stand under who played and go down first; the quiet stay where they are", () => {
  const entries = [
    ...Array.from({ length: 10 }, (_, i) => ({ id: `in${i}`, line: line(10 - i) })),
    { id: "deep", line: line(0, "deep", -0.3, 0.4) },
    { id: "quiet", line: line(0, "quiet") },
    { id: "unread", line: null },
  ];
  const s = standingsOf(entries, "silver");
  assert.equal(zoneOf(11, 5), 1);
  const by = Object.fromEntries(s.rows.map((r) => [r.id, r]));
  assert.equal(by.in0.zone, "up");
  assert.equal(by.deep.rank, 11);
  assert.equal(by.deep.zone, "down");
  assert.equal(by.in9.zone, "stay");
  assert.equal(by.quiet.rank, null);
  assert.equal(by.quiet.zone, "stay");
  assert.equal(by.unread.zone, "stay");
});

test("standings: Hyper goes no higher, Bronze no lower; one alone moves nowhere", () => {
  const entries = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, line: line(12 - i) }));
  assert.ok(standingsOf(entries, "hyper").rows.every((r) => r.zone !== "up"));
  assert.ok(standingsOf(entries, "bronze").rows.every((r) => r.zone !== "down"));
  assert.ok(standingsOf([{ id: "solo", line: line(1) }], "gold").rows.every((r) => r.zone === "stay"));
  assert.equal(nextTierOf("bronze", "up"), "silver");
  assert.equal(nextTierOf("hyper", "up"), "hyper");
  assert.equal(nextTierOf("bronze", "down"), "bronze");
  assert.deepEqual(TIERS, ["bronze", "silver", "gold", "diamond", "hyper"]);
});

test("standings: ties are always ordered the same", () => {
  const a = standingsOf([{ id: "b", line: line(1) }, { id: "a", line: line(1) }], "gold");
  const b = standingsOf([{ id: "a", line: line(1) }, { id: "b", line: line(1) }], "gold");
  assert.deepEqual(a.rows.map((r) => r.id), b.rows.map((r) => r.id));
});

/* Practice lines as the browser's journal writes them. */
let n = 0;
const fill = (t, side, price, size, after, extra = {}) => ({ id: `l${(n += 1)}`, coin: "BTC", t, what: "market", side, price: String(price), size: String(size), fee: "0", realised: "0", after: String(after), ...extra });

test("practice: RXN counts the result from prices and sizes — the line's own P/L is never taken", () => {
  const t = WEEK.from + H;
  const honest = [fill(t, "buy", 100, 10, 10), fill(t + H, "sell", 110, 10, 0)];
  const lying = [fill(t, "buy", 100, 10, 10), fill(t + H, "sell", 110, 10, 0, { realised: "100000" })];
  const a = practiceReplayOf(honest, 0);
  const b = practiceReplayOf(lying, 0);
  assert.equal(a.points.at(-1)[1], 100);
  assert.deepEqual(a, { ...b });
  // The fee is never under the floor rate, whatever the line says.
  const fees = practiceReplayOf([fill(t, "buy", 100, 10, 10, { fee: "0" }), fill(t + H, "sell", 110, 10, 0, { fee: "0" })], 0.001);
  assert.ok(Math.abs(fees.points.at(-1)[1] - (100 - 1 - 1.1)) < 1e-9);
  assert.deepEqual(a.trades.map((x) => x.net), [100]);
});

test("practice: a position never seen opening is not counted until flat; a size that does not follow is not counted", () => {
  const t = WEEK.from + H;
  // The first line closes a position the server never saw: nothing counts until it is flat.
  const r = practiceReplayOf([fill(t, "sell", 200, 5, 0), fill(t + H, "buy", 100, 1, 1), fill(t + 2 * H, "sell", 101, 1, 0)], 0);
  assert.equal(r.uncounted, 1);
  assert.equal(r.points.at(-1)[1], 1);
  // `after` says 50 where 10 was bought: the market waits for flat again.
  const bad = practiceReplayOf([fill(t, "buy", 100, 10, 50), fill(t + H, "sell", 200, 50, 0)], 0);
  assert.equal(bad.points.length, 0);
  assert.equal(bad.uncounted, 2);
});

test("practice: a flip closes one trade and opens the next at its price", () => {
  const t = WEEK.from + H;
  const r = practiceReplayOf([fill(t, "buy", 100, 1, 1), fill(t + H, "sell", 110, 3, -2), fill(t + 2 * H, "buy", 100, 2, 0)], 0);
  assert.deepEqual(r.trades.map((x) => x.net), [10, 20]);
});

test("practice week: the same gates and score as live, from the lines", () => {
  const base = WEEK.from;
  const lines = [];
  for (const d of [0, 1, 3]) lines.push(fill(base + d * DAY + H, "buy", 100, 10, 10), fill(base + d * DAY + 2 * H, "sell", 102, 10, 0));
  const w = practiceWeekOf({ lines, week: WEEK, minFeeRate: 0, base: 10_000, readAt: WEEK.to });
  assert.equal(w.activeDays, 3);
  assert.equal(w.status, "in");
  assert.ok(Math.abs(w.returnPct - 60 / 10_000) < 1e-12);
  assert.equal(w.drawdownPct, 0);
  assert.equal(w.score, weekScoreOf(60 / 10_000, 0));
});

/** Days of the challenge: a win of `usd` each day on a fresh trade. */
function days(from, list) {
  const out = [];
  list.forEach((usd, d) => {
    const t = from + d * DAY + H;
    out.push(fill(t, "buy", 100, 100, 100), fill(t + H, "sell", 100 + usd / 100, 100, 0));
  });
  return out;
}

test("challenge: +8 % on at least five days, no trade over 40 % of the profit — passed", () => {
  const start = WEEK.from;
  const c = challengeOf(days(start, [200, 150, 200, 150, 100]), start, 0);
  assert.equal(c.state, "passed");
  assert.equal(c.days, 5);
  assert.ok(Math.abs(c.profit - 800) < 1e-6);
  assert.ok(c.topShare <= CHALLENGE.topShare);
});

test("challenge: the target in fewer than five days is not yet; one trade over 40 % holds it back", () => {
  const start = WEEK.from;
  const quick = challengeOf(days(start, [300, 300, 300]), start, 0);
  assert.equal(quick.state, "running");
  assert.deepEqual(quick.missing, ["days"]);
  const lucky = challengeOf(days(start, [600, 50, 50, 50, 50]), start, 0);
  assert.equal(lucky.state, "running");
  assert.deepEqual(lucky.missing, ["top"]);
});

test("challenge: a day past −5 % ends it; lines before its start are not counted", () => {
  const start = WEEK.from;
  const failed = challengeOf(days(start, [300, -501, 900, 100, 100]), start, 0);
  assert.equal(failed.state, "failed");
  assert.equal(failed.endedAt, start + DAY + 2 * H);
  const before = challengeOf([...days(start - 10 * DAY, [900, 900, 900, 900, 900]), ...days(start, [100])], start, 0);
  assert.equal(before.state, "running");
  assert.ok(Math.abs(before.profit - 100) < 1e-6);
});

test("practice: a line that came late counts only for a loss — a gain found in hindsight never does", () => {
  const t = WEEK.from + H;
  const gain = practiceReplayOf([fill(t, "buy", 100, 10, 10), fill(t + H, "sell", 110, 10, 0, { late: true })], 0);
  assert.equal(gain.points.at(-1)[1], 0);
  const loss = practiceReplayOf([fill(t, "buy", 100, 10, 10), fill(t + H, "sell", 95, 10, 0, { late: true })], 0);
  assert.equal(loss.points.at(-1)[1], -50);
  assert.equal(gain.trades.length, 1, "the position still moved: it is flat");
});

/* Farms: several Practice accounts of one person, trading against each other. */

/** One account's round trips: `[open, close, side, size]` on BTC at 100 → 101, each a line in and a line out. */
function trips(list, coin = "BTC") {
  const out = [];
  for (const [open, close, side, size] of list) {
    out.push({ ...fill(open, side, 100, size, side === "buy" ? size : -size), coin }, { ...fill(close, side === "buy" ? "sell" : "buy", 101, size, 0), coin });
  }
  return practiceReplayOf(out, 0).trades;
}

test("practice trades carry their side and the most they held: what the farm check compares", () => {
  const t = WEEK.from + H;
  const r = practiceReplayOf([fill(t, "buy", 100, 1, 1), fill(t + 60_000, "buy", 100, 2, 3), fill(t + H, "sell", 110, 5, -2), fill(t + 2 * H, "buy", 100, 2, 0)], 0);
  assert.deepEqual(r.trades.map((x) => [x.side, x.notional]), [[1, 300], [-1, 220]]);
});

test("farms: two accounts that mirror each other — one long, one short, together — are both out; strangers are not", () => {
  const t = WEEK.from + H;
  const at = (d) => t + d * DAY;
  const long = trips([0, 1, 2].map((d) => [at(d), at(d) + H, "buy", 10]));
  const short = trips([0, 1, 2].map((d) => [at(d) + 30_000, at(d) + H + 45_000, "sell", 9]));
  assert.ok(mirrorOf(long[0], short[0]));
  const flagged = farmsOf([{ id: "a", trades: long }, { id: "b", trades: short }]);
  assert.deepEqual([...flagged].sort(), [["a", ["b"]], ["b", ["a"]]]);
  // The same side is no hedge; a size far off is none; closed far apart is none.
  assert.equal(farmsOf([{ id: "a", trades: long }, { id: "c", trades: trips([0, 1, 2].map((d) => [at(d), at(d) + H, "buy", 10])) }]).size, 0);
  assert.equal(farmsOf([{ id: "a", trades: long }, { id: "d", trades: trips([0, 1, 2].map((d) => [at(d), at(d) + H, "sell", 5])) }]).size, 0, "half the size");
  assert.equal(farmsOf([{ id: "a", trades: long }, { id: "e", trades: trips([0, 1, 2].map((d) => [at(d), at(d) + 3 * H, "sell", 10])) }]).size, 0, "closed hours apart");
  // Another market never meets.
  assert.equal(farmsOf([{ id: "a", trades: long }, { id: "f", trades: trips([0, 1, 2].map((d) => [at(d), at(d) + H, "sell", 10]), "ETH") }]).size, 0);
});

test("farms: fewer than three mirrored trades is chance; a few among many is chance — unless both came from one network", () => {
  const t = WEEK.from + H;
  const at = (d) => t + d * DAY;
  const two = farmsOf([{ id: "a", trades: trips([0, 1].map((d) => [at(d), at(d) + H, "buy", 10])) }, { id: "b", trades: trips([0, 1].map((d) => [at(d), at(d) + H, "sell", 10])) }]);
  assert.equal(two.size, 0, `under ${FARM.minTrips}`);
  // Three mirrored among ten trades of each: under half of either — two strangers who met.
  const own = (side) => trips([0, 1, 2].map((d) => [at(d), at(d) + H, side, 10]).concat([3, 4, 5, 6, 7, 8, 9].map((k) => [t + k * 3 * H + 7 * H, t + k * 3 * H + 8 * H, "buy", 3 + k])));
  assert.equal(farmsOf([{ id: "a", trades: own("buy") }, { id: "b", trades: own("sell") }]).size, 0);
  // The same three from one network: a farm.
  const flagged = farmsOf([{ id: "a", trades: own("buy"), nets: ["n1"] }, { id: "b", trades: own("sell"), nets: ["n2", "n1"] }]);
  assert.deepEqual([...flagged.keys()].sort(), ["a", "b"]);
});

test("farms: a trade mirrors one trade of the other account, not two — matched one to one", () => {
  const t = WEEK.from + H;
  // One long, three shorts at the same minutes: one mirrored couple, not three.
  const long = trips([[t, t + H, "buy", 10]]);
  const shorts = trips([[t, t + H, "sell", 10]]);
  const many = [{ id: "a", trades: long }, { id: "b", trades: shorts }, { id: "c", trades: shorts }, { id: "d", trades: shorts }];
  assert.equal(farmsOf(many).size, 0);
});

test("farms in the table: unranked, never up, their week reads farm; the rest rank as if they were not there", () => {
  const entries = Array.from({ length: 12 }, (_, i) => ({ id: `p${String(i).padStart(2, "0")}`, line: line(12 - i) }));
  const s = standingsOf(entries, "silver", new Set(["p00"]));
  const by = Object.fromEntries(s.rows.map((r) => [r.id, r]));
  assert.equal(by.p00.rank, null);
  assert.equal(by.p00.zone, "stay");
  assert.equal(by.p00.line.status, "farm");
  assert.equal(by.p00.line.score, null);
  assert.equal(by.p01.rank, 1);
  assert.equal(by.p01.zone, "up");
  // Without the farm set the table is as before.
  assert.equal(standingsOf(entries, "silver").rows[0].id, "p00");
});

test("a week's trades: those closed inside it", () => {
  const t = WEEK.from;
  const r = practiceReplayOf([fill(t - H, "buy", 100, 1, 1), fill(t + H, "sell", 101, 1, 0), fill(WEEK.to - H, "buy", 100, 1, 1), fill(WEEK.to + H, "sell", 101, 1, 0)], 0);
  assert.equal(r.trades.length, 2);
  assert.equal(tradesIn(r, WEEK.from, WEEK.to).length, 1);
});

/* Open positions, unseen closes, Resets and the size of a trade. */

import { MARK_MS, practiceHistoryOf, PRACTICE_REPLAY } from "./league.ts";

/** Hourly marks of `coin` from a price path: `px(t)` at each hour's start and end, the path's extremes between. */
function marksOf(px, from, to) {
  const out = [];
  for (let t = Math.floor(from / MARK_MS) * MARK_MS; t < to; t += MARK_MS) {
    const ps = Array.from({ length: 13 }, (_, k) => px(t + (k * MARK_MS) / 12));
    out.push({ t, o: ps[0], h: Math.max(...ps), l: Math.min(...ps), c: ps.at(-1) });
  }
  return out;
}
const marketsOf = (byCoin, lev = 40) => ({ marks: (coin) => byCoin[coin] ?? [], maxLeverage: () => lev });
const on = (coin, line) => ({ ...line, coin });
const reset = (t) => ({ id: `reset:${t}`, coin: "*", t, what: "reset", side: null, price: null, size: null, fee: "0", realised: "0", after: "0" });

test("Reset after the winners closed: the loser still open closes at that hour's worst — the week counts the loss", () => {
  const t = WEEK.from + DAY + 2 * H;
  // Three longs of $10,000 each; ETH and SOL close at +2 %; BTC falls 6 % and is still open when the account is Reset.
  const btc = (x) => (x < t + H ? 100 : x < t + 3 * H ? 100 - (6 * (x - t - H)) / (2 * H) : 94);
  const markets = marketsOf({ BTC: marksOf(btc, WEEK.from, WEEK.to), ETH: marksOf(() => 102, WEEK.from, WEEK.to), SOL: marksOf(() => 102, WEEK.from, WEEK.to) });
  const lines = [
    on("BTC", fill(t, "buy", 100, 100, 100)),
    on("ETH", fill(t + 60_000, "buy", 100, 100, 100)),
    on("SOL", fill(t + 120_000, "buy", 100, 100, 100)),
    on("ETH", fill(t + 2 * H, "sell", 102, 100, 0)),
    on("SOL", fill(t + 2 * H + 60_000, "sell", 102, 100, 0)),
    reset(t + 4 * H),
    // The fresh account trades on: BTC again from flat, a small win.
    on("BTC", fill(t + 5 * H, "buy", 94, 10, 10)),
    on("BTC", fill(t + 6 * H, "sell", 95, 10, 0)),
  ];
  const r = practiceReplayOf(lines, 0, markets, { until: WEEK.to - 1 });
  // +200 +200 −600 (BTC at the hour's low, 94) +10.
  assert.ok(Math.abs(r.points.at(-1)[1] - (200 + 200 - 600 + 10)) < 1e-6, String(r.points.at(-1)[1]));
  assert.deepEqual(r.trades.map((x) => [x.coin, Math.round(x.net)]), [["ETH", 200], ["SOL", 200], ["BTC", -600], ["BTC", 10]]);
  // The account came back to $10,000: $190 went in as money added — never a result.
  assert.ok(Math.abs(r.deposits[0][1] - 200) < 1e-6);
  const w = practiceWeekOf({ lines, week: WEEK, minFeeRate: 0, base: 10_000, readAt: WEEK.to, markets });
  assert.ok(w.returnPct < 0, `the week lost: ${w.returnPct}`);
  assert.ok(Math.abs(w.returnPct - -190 / 10_200) < 1e-9, `over the start with what was added: ${w.returnPct}`);
  // Without the Reset line — a browser that never said so — the next BTC line closes it the same way.
  const quiet = practiceReplayOf(lines.filter((l) => l.what !== "reset"), 0, markets, { until: WEEK.to - 1 });
  assert.ok(Math.abs(quiet.points.at(-1)[1] - (200 + 200 - 600 + 10)) < 1e-6, String(quiet.points.at(-1)[1]));
});

test("a losing position held open counts at the hour's prices — in the return and in the drawdown", () => {
  const t = WEEK.from + H;
  const px = (x) => (x < t + DAY ? 100 : 97);
  const markets = marketsOf({ BTC: marksOf(px, WEEK.from, WEEK.to), ETH: marksOf(() => 100, WEEK.from, WEEK.to) });
  const lines = [];
  // Three days of small ETH wins, and a BTC long that loses 3 % and is never closed.
  for (const d of [0, 1, 2]) lines.push(on("ETH", fill(t + d * DAY, "buy", 100, 50, 50)), on("ETH", fill(t + d * DAY + H, "sell", 101, 50, 0)));
  lines.push(fill(t + 30 * 60_000, "buy", 100, 100, 100));
  const honest = practiceWeekOf({ lines, week: WEEK, minFeeRate: 0, base: 10_000, readAt: WEEK.to, markets });
  const blind = practiceWeekOf({ lines, week: WEEK, minFeeRate: 0, base: 10_000, readAt: WEEK.to });
  assert.ok(Math.abs(honest.returnPct - (150 - 300) / 10_000) < 1e-9, String(honest.returnPct));
  assert.ok(honest.drawdownPct >= 300 / 10_050 - 1e-9, String(honest.drawdownPct));
  assert.ok(honest.score < 0 && blind.score > 0, "unmarked, the open loss would not be seen");
  // The view counted before the hours are read says which hours it still needs.
  const r = practiceReplayOf(lines, 0, marketsOf({}), { until: WEEK.to - 1 });
  assert.ok(r.holes.some(([coin]) => coin === "BTC"));
  assert.deepEqual(r.open, ["BTC"]);
});

test("a position marked through the hours: its worst for the holder, then its close; a new hour starts at its open", () => {
  const t = WEEK.from + 10 * 60_000;
  const markets = marketsOf({ BTC: [{ t: WEEK.from + H, o: 100, h: 104, l: 95, c: 101 }, { t: WEEK.from + 2 * H, o: 101, h: 103, l: 99, c: 102 }] });
  const r = practiceReplayOf([fill(t, "buy", 100, 1, 1)], 0, markets, { until: WEEK.from + 3 * H - 1 });
  assert.deepEqual(r.points.map(([at, v]) => [at - WEEK.from, v]), [[10 * 60_000, 0], [H, 0], [2 * H - 1, -5], [2 * H - 1, 1], [3 * H - 1, -1], [3 * H - 1, 2]]);
  const short = practiceReplayOf([fill(t, "sell", 100, 1, -1)], 0, markets, { until: WEEK.from + 2 * H - 1 });
  assert.equal(short.points.find(([at, v]) => at === WEEK.from + 2 * H - 1 && v < 0)[1], -4, "a short's worst is the high");
  assert.deepEqual(r.holes, []);
});

test("size: no fill past the account's value at the market's own leverage — 500 BTC is not a trade", () => {
  const t = WEEK.from + H;
  const markets = marketsOf({}, 40);
  // 500 BTC at $90,000 is $45,000,000: over $10,000 × 40.
  const huge = practiceReplayOf([fill(t, "buy", 90_000, 500, 500), fill(t + H, "sell", 91_000, 500, 0)], 0, markets);
  assert.equal(huge.capped, 1);
  assert.equal(huge.points.at(-1)?.[1] ?? 0, 0);
  // 4 BTC ($360,000) stands inside $400,000.
  const fine = practiceReplayOf([fill(t, "buy", 90_000, 4, 4), fill(t + H, "sell", 91_000, 4, 0)], 0, markets);
  assert.equal(fine.capped, 0);
  assert.equal(fine.points.at(-1)[1], 4_000);
  // The server's fills: a small position, then a huge add — that fill alone is not counted; the small one stands, and the
  // exit after it closes it.
  const own = (at, side, price, size, book) => ({ id: `book:${at}`, coin: "BTC", t: at, what: "order", side, price: String(price), size: size === null ? null : String(size), fee: "0", realised: "0", after: "0", book });
  const add = practiceReplayOf([own(t, "buy", 90_000, 1, "entry"), own(t + H, "buy", 88_000, 499, "entry"), own(t + 2 * H, "sell", 95_000, null, "exit")], 0, markets);
  assert.equal(add.capped, 1);
  assert.equal(add.points.at(-1)[1], 5_000);
  // Three days of 500 BTC no longer make +4,094 %.
  const lines = [];
  for (const d of [0, 1, 2]) lines.push(fill(t + d * DAY, "buy", 90_000, 500, 500), fill(t + d * DAY + H, "sell", 92_000, 500, 0));
  assert.equal(practiceWeekOf({ lines, week: WEEK, minFeeRate: 0, base: 10_000, readAt: WEEK.to, markets }).status, "quiet");
  // Margin across markets adds up: a second market's position is held against what is left.
  const two = practiceReplayOf([fill(t, "buy", 90_000, 4, 4), on("ETH", fill(t + 60_000, "buy", 3_000, 30, 30))], 0, markets);
  assert.equal(two.capped, 1);
  assert.equal(PRACTICE_REPLAY.sizeSlack, 0.1);
});

test("a week counts from the day the player took its place, when that was within it", () => {
  const lines = [];
  for (const d of [0, 1, 4, 5]) lines.push(fill(WEEK.from + d * DAY + H, "buy", 100, 10, 10), fill(WEEK.from + d * DAY + 2 * H, "sell", d < 2 ? 110 : 101, 10, 0));
  const whole = practiceWeekOf({ lines, week: WEEK, minFeeRate: 0, base: 10_000, readAt: WEEK.to });
  const joined = practiceWeekOf({ lines, week: WEEK, minFeeRate: 0, base: 10_000, readAt: WEEK.to, from: WEEK.from + 3 * DAY });
  assert.equal(whole.activeDays, 4);
  assert.equal(joined.activeDays, 2, "days before it joined are not its");
  assert.ok(Math.abs(joined.returnPct - 20 / 10_200) < 1e-9, String(joined.returnPct));
  const p = portfolio([[WEEK.from - DAY, 1_000, 0], [WEEK.from + DAY, 1_200, 200], [WEEK.from + 4 * DAY, 1_210, 210]]);
  const live = liveWeekOf({ address: USER, week: WEEK, portfolio: p, fills: [fills([0, 1, 4, 5])], fillsAll: true, readAt: WEEK.to, from: WEEK.from + 3 * DAY });
  assert.equal(live.activeDays, 2);
  assert.ok(Math.abs(live.returnPct - 10 / 1_200) < 1e-9, String(live.returnPct));
});

test("standings: a week played with a gain never goes down; a loss never goes up — sitting out is never better", () => {
  // Five who played, all with gains, and twenty-five quiet: no one goes down.
  const gains = [...Array.from({ length: 5 }, (_, i) => ({ id: `g${i}`, line: line(5 - i) })), ...Array.from({ length: 25 }, (_, i) => ({ id: `q${i}`, line: line(0, "quiet") }))];
  const s = standingsOf(gains, "gold");
  assert.equal(s.rows.filter((r) => r.zone === "down").length, 0);
  assert.equal(s.rows.filter((r) => r.zone === "up").length, 1);
  // Two who lost: the worse goes down, no one goes up.
  const losses = standingsOf([{ id: "a", line: line(-1) }, { id: "b", line: line(-2) }], "gold");
  assert.deepEqual(losses.rows.map((r) => [r.id, r.zone]), [["a", "stay"], ["b", "down"]]);
});

test("challenge: the profit passes only with every trade closed; an open loss past the day's limit ends it", () => {
  const start = WEEK.from;
  const markets = marketsOf({ BTC: marksOf(() => 108, start, start + 10 * DAY) });
  // Five days of wins, then a long that brings the account to +$800, still open.
  const lines = days(start, [100, 100, 100, 100, 100]);
  const open = [...lines, fill(start + 5 * DAY + H, "buy", 100, 100, 100)];
  const c = challengeOf(open, start, 0, marketsOf({ BTC: marksOf((x) => (x < start + 5 * DAY + 2 * H ? 100 : 103), start, start + 10 * DAY) }), start + 6 * DAY);
  assert.equal(c.state, "running");
  assert.deepEqual(c.missing, ["open"]);
  // Closed: passed.
  const closed = challengeOf([...open, fill(start + 6 * DAY, "sell", 103, 100, 0)], start, 0, marketsOf({ BTC: marksOf((x) => (x < start + 5 * DAY + 2 * H ? 100 : 103), start, start + 10 * DAY) }), start + 6 * DAY + H);
  assert.equal(closed.state, "passed");
  // An open position that falls $600 within a day, never closed: ended.
  const falls = challengeOf([fill(start + H, "buy", 100, 100, 100)], start, 0, marketsOf({ BTC: marksOf((x) => (x < start + 2 * H ? 100 : 94), start, start + 2 * DAY) }), start + DAY);
  assert.equal(falls.state, "failed");
  assert.ok(markets.marks("BTC").length > 0);
});

test("history: money added at a Reset is in the value, never in the PnL", () => {
  const r = { points: [[10, -500, 0], [20, -500, 0], [30, -400, 0]], deposits: [[20, 500]] };
  const h = practiceHistoryOf(r, 10_000, 0);
  assert.deepEqual(h.week.pnl, [[0, 0], [10, -500], [20, -500], [30, -400]]);
  assert.deepEqual(h.week.value, [[0, 10_000], [10, 9_500], [20, 10_000], [30, 10_100]]);
});

test("a late opening never picks its entry in hindsight: it stands at the worst price until the server saw it", () => {
  const t = WEEK.from + H;
  // The buy is said to have filled at 90 an hour before it came; by then the market was at 96.
  const markets = marketsOf({ BTC: [{ t: WEEK.from + H, o: 90, h: 93, l: 90, c: 93 }, { t: WEEK.from + 2 * H, o: 93, h: 96, l: 93, c: 96 }] });
  const lines = [fill(t, "buy", 90, 10, 10, { late: true, at: t + H + 30 * 60_000 }), fill(t + 2 * H, "sell", 96, 10, 0)];
  const r = practiceReplayOf(lines, 0, markets);
  assert.equal(r.points.at(-1)[1], 0, "entered at 96: no gain from the hour it waited");
  const onTime = practiceReplayOf([fill(t, "buy", 90, 10, 10), fill(t + 2 * H, "sell", 96, 10, 0)], 0, markets);
  assert.equal(onTime.points.at(-1)[1], 60);
});

/* Funding, the price a line came at, the fills the server decides, and a week read after its end. */

import { historyFrom } from "./league.ts";

/** Hours of a still price `px` with Hyperliquid's funding `f` paid at each one's start. */
const fundedMarks = (px, f, from, to) => marksOf(() => px, from, to).map((m) => ({ ...m, f }));

test("funding is RXN's own count: the hour's open × size × Hyperliquid's rate at each hour's start held — the browser's lines are never read", () => {
  const t = WEEK.from + 10 * 60_000;
  const markets = marketsOf({ BTC: fundedMarks(90_000, 0.0001, WEEK.from, WEEK.to) });
  // A long of 1 BTC held over five hours' starts, closed flat: it pays 0.01 % of $90,000 at each.
  const lines = [fill(t, "buy", 90_000, 1, 1), fill(t + 5 * H, "sell", 90_000, 1, 0)];
  const r = practiceReplayOf(lines, 0, markets);
  assert.ok(Math.abs(r.funded - -45) < 1e-9, String(r.funded));
  assert.ok(Math.abs(r.points.at(-1)[1] - -45) < 1e-9);
  assert.ok(Math.abs(r.trades[0].net - -45) < 1e-9, "funding is part of the trade's result");
  // A short takes what the long pays.
  const short = practiceReplayOf([fill(t, "sell", 90_000, 1, -1), fill(t + 5 * H, "buy", 90_000, 1, 0)], 0, markets);
  assert.ok(Math.abs(short.funded - 45) < 1e-9, String(short.funded));
  // A hundred lines of funding a minute, each «+0.2 %», as a browser could send them: nothing.
  const spam = Array.from({ length: 100 }, (_, k) => ({ id: `f${k}`, coin: "BTC", t: t + 60_000 + k * 600, what: "funding", side: null, price: null, size: null, fee: "0", realised: "180", after: "1" }));
  const spammed = practiceReplayOf([...lines, ...spam], 0, markets);
  assert.deepEqual(spammed.points.at(-1), r.points.at(-1));
  assert.equal(spammed.funded, r.funded);
  // Flat over an hour's start: nothing paid; held over none: nothing either.
  assert.equal(practiceReplayOf([fill(t, "buy", 90_000, 1, 1), fill(t + 30 * 60_000, "sell", 90_000, 1, 0)], 0, markets).funded, 0);
});

test("funding: a fill right on an hour's start pays on the position held before it; an hour not read waits as a hole", () => {
  const markets = marketsOf({ BTC: fundedMarks(100, 0.001, WEEK.from, WEEK.to) });
  const at = WEEK.from + 2 * H;
  // Opened before 02:00, doubled at 02:00 exactly, closed at 03:30: 1 BTC pays at 02:00, 2 BTC at 03:00.
  const r = practiceReplayOf([fill(at - 30 * 60_000, "buy", 100, 1, 1), fill(at, "buy", 100, 1, 2), fill(at + 90 * 60_000, "sell", 100, 2, 0)], 0, markets);
  assert.ok(Math.abs(r.funded - -(0.1 + 0.2)) < 1e-9, String(r.funded));
  const unread = practiceReplayOf([fill(at - 30 * 60_000, "buy", 100, 1, 1)], 0, marketsOf({}), { until: at + H });
  assert.ok(unread.holes.some(([coin, h]) => coin === "BTC" && h === at), "the hour's funding needs its hour");
});

test("a fill never counts at a better price than the market had when the server saw it come", () => {
  const t = WEEK.from + H;
  // Bought at 99, «a minute ago» — when it came the market was at 100: counted at 100. Sold at 103 against 102: at 102.
  const picked = practiceReplayOf([fill(t, "buy", 99, 10, 10, { ref: 100 }), fill(t + H, "sell", 103, 10, 0, { ref: 102 })], 0);
  assert.equal(picked.points.at(-1)[1], 20);
  // Paying more than the market is the trader's own loss and stands.
  const dear = practiceReplayOf([fill(t, "buy", 101, 10, 10, { ref: 100 }), fill(t + H, "sell", 101, 10, 0, { ref: 102 })], 0);
  assert.equal(dear.points.at(-1)[1], 0);
});

test("a fill the server decided from the market: its size from the position RXN counts — an entry of its own size, an exit reduce only", () => {
  const t = WEEK.from + H;
  const book = (at, side, price, size, kind) => ({ id: `b${at}`, coin: "BTC", t: at, what: "order", side, price: String(price), size: size === null ? null : String(size), fee: "0", realised: "0", after: "0", book: kind });
  // A limit buy of 2 the market reached, then the position's take profit — of the whole — at 110.
  const r = practiceReplayOf([book(t, "buy", 100, 2, "entry"), book(t + H, "sell", 110, null, "exit")], 0);
  assert.equal(r.points.at(-1)[1], 20);
  assert.deepEqual(r.open, []);
  // An exit of 5 on a position of 2 closes 2; an exit on the same side as the position, or on nothing, is nothing.
  const over = practiceReplayOf([fill(t, "buy", 100, 2, 2), book(t + H, "sell", 105, 5, "exit")], 0);
  assert.equal(over.points.at(-1)[1], 10);
  assert.deepEqual(over.open, []);
  const same = practiceReplayOf([fill(t, "buy", 100, 2, 2), book(t + H, "buy", 105, 1, "exit")], 0);
  assert.deepEqual(same.open, ["BTC"]);
  assert.equal(practiceReplayOf([book(t, "sell", 105, null, "exit")], 0).trades.length, 0);
  // The browser's next line, said as if the fill had been its own: it follows on, no gap.
  const after = practiceReplayOf([book(t, "buy", 100, 2, "entry"), fill(t + H, "sell", 104, 2, 0)], 0);
  assert.equal(after.uncounted, 0);
  assert.equal(after.points.at(-1)[1], 8);
});

test("a live week read after it ended: the week window carries it from where it begins, never the month's coarse points", () => {
  const readAt = WEEK.to + 40 * 60_000;
  // Hourly points over the last seven days, with a dip of $600 on Wednesday the month's twelve-hour points step over.
  const value = (t) => 10_000 + (t - WEEK.from) / H + (Math.abs(t - (WEEK.from + 2 * DAY + 6 * H)) < 2 * H ? -600 : 0);
  const hourly = [];
  for (let t = readAt - 7 * DAY; t <= readAt; t += H) hourly.push([t, value(t), value(t) - 10_000]);
  const coarse = [];
  for (let t = WEEK.from - 20 * DAY; t <= readAt; t += 12 * H) coarse.push([t, value(t), value(t) - 10_000]);
  const w = (points) => ({ accountValueHistory: points.map(([t, v]) => [t, v.toFixed(2)]), pnlHistory: points.map(([t, , p]) => [t, p.toFixed(2)]), vlm: "0.0" });
  const answer = [["day", w(hourly.filter(([t]) => t >= readAt - DAY))], ["week", w(hourly)], ["month", w(coarse)], ["allTime", w(coarse)]];
  const line = liveWeekOf({ address: USER, week: WEEK, portfolio: answer, fills: [fills([0, 1, 2, 3])], fillsAll: true, readAt });
  const monthOnly = drawdownIn(parseHistory(answer), WEEK.from, WEEK.to);
  assert.ok(monthOnly.pct < 0.01, `the month's points miss the dip: ${monthOnly.pct}`);
  assert.ok(line.drawdownPct > 0.05, `the week's own points see it: ${line.drawdownPct}`);
  // The seam: the week window's first point moved to the month's level — the return is the whole week's.
  const stitched = historyFrom(parseHistory(answer), WEEK.from);
  assert.ok(stitched.week.pnl[0][0] <= WEEK.from, "it reaches back to the week's start");
  assert.equal(stitched.week.pnl.filter(([t]) => t >= readAt - 7 * DAY).length, hourly.length, "the week's own points from where they begin");
  assert.ok(Math.abs(line.returnPct - (WEEK.to - 1 - WEEK.from) / H / 10_000) < 0.002, String(line.returnPct));
  // While the week runs, its own window reaches back and nothing is stitched.
  const during = parseHistory(answer);
  assert.equal(historyFrom(during, readAt - 3 * DAY), during);
});
