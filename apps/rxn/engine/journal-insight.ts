/**
 * Where the money goes (on the journal's page): the closed trades of a period cut every way a trader
 * asks of them, the few things that cost the most, what breaking one's own plan and rules cost, each week and day, the
 * filters the page applies and the trades as a spreadsheet. Every input is a closed trade the journal already counted
 * (`journal-book.ts`): its money after every cost — Hyperliquid's fee, the app's fee and the funding apart — its fills,
 * its stop and target with the moments they stood, its plan and the reasons the person marked.
 *
 * - **The cuts** (`insightCuts`): by market, side, local hour and weekday of the open, how long it was held, its size in
 *   dollars and the reasons marked — each a count, the share in profit, the result and the result per trade; and the
 *   whole: the result per trade, the longest runs of profits and of losses, how long profits and losses were held (the
 *   median), and what the costs took of what the price gave — and for how many trades the funding in it was read.
 * - **What costs money** (`moneyLeaks`): from `INSIGHT.leaksFrom` trades on — fewer say nothing yet, and the page says how
 *   many more — the costliest group of three kinds: when (an hour or a weekday), what (a market or a reason), how (a
 *   trade opened right after a loss, an add to a losing position, a size well past the usual, a trade without a plan where
 *   plans are used). A group is named only with `INSIGHT.groupLeast` trades or more, not all of them, a loss in sum and a
 *   worse result per trade than the whole. The three are ordered by dollars, each with the result without it and the
 *   trades behind it.
 * - **Breaks** (`breakMap`, `breakSummary`): a trade outside the person's own plan — grown past its size, its loss past
 *   `LOSS_OVER_RISK` times its risk — or with its stop moved further from the price; and, where rules are set, outside
 *   them as they stand now: a loss past one trade's risk, opened once the day's or the week's loss limit was already
 *   spent by the trades closed before it, or without a plan while «plan only» is on. Their count, what they made, and
 *   the result without them.
 * - **Weeks and days** (`insightWeeks`): each local week, the newest first — its trades, result, costs and breaks, set
 *   against the week before where that week was read whole — the mirror of the week (with the trend and against it, the
 *   plan kept and broken) and each day.
 * - **Filters** (`filterTrades`) and **the spreadsheet** (`journalCsv`): one line a trade, in UTC and in local time, the
 *   two fees and the funding apart.
 *
 * Nothing is guessed: a trade without a known risk has no R, a trend not read is neither with nor against, a week before
 * the period is not compared with. Pure: no clock, no network, no store. Relative imports only: `node --test` imports
 * this module directly.
 */

import { dayBounds, type DayOffset } from "./day-limit.ts";
import { dayKeyOf, LOSS_OVER_RISK, rOf, stopMovedFurther, type BookEnd, type BookFill, type BookLevel, type BookSide } from "./journal-book.ts";
import { tradeRisk, weekBounds, type Rules } from "./plan.ts";
import { TREND_FRAMES, wayOfSide } from "./trend.ts";

const EPS = 1e-9;
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

const round = (n: number, digits = 2) => {
  const r = Number(n.toFixed(digits));
  return Object.is(r, -0) ? 0 : r;
};

export const INSIGHT = {
  /** «What costs money» speaks from this many trades of the period: fewer say nothing yet. */
  leaksFrom: 30,
  /** A group it names holds at least this many trades. */
  groupLeast: 5,
  /** A trade opened within this long of a losing trade's close is one opened right after a loss. */
  afterLossMs: 15 * MIN,
  /** A trade larger than usual: its size in dollars past this many times the median of the trades given. */
  sizeOver: 2,
  /** The trades a conclusion shows, the costliest first. */
  examples: 3,
  /** The ladder of sizes, in dollars at the most held. */
  sizeSteps: [100, 500, 1_000, 5_000, 10_000, 50_000, 100_000] as readonly number[],
  /** The ladder of how long a trade was held, in ms: under a minute, 5, 15 minutes, an hour, 4 hours, a day, more. */
  lengthSteps: [MIN, 5 * MIN, 15 * MIN, HOUR, 4 * HOUR, DAY] as readonly number[],
} as const;

/* ------------------------------------------------------------ input -- */

/** A trend at the entry as kept with the trade: each frame's way, null — not read. */
export type InsightTrend = Readonly<Record<string, "up" | "down" | "flat" | null>>;

/** A closed trade as this module reads it. */
export type InsightTrade = Readonly<{
  id: string;
  coin: string;
  side: BookSide;
  openedAt: number;
  closedAt: number;
  /** After every cost counted: the price's result less both fees, plus the funding where it was read. */
  net: number;
  /** The price's result before any cost. */
  price: number;
  /** Every fee paid (above zero), the app's part of it (null — none known: Demo), the funding (received — above zero). */
  fees: number;
  feeApp: number | null;
  funding: number;
  /** Whether every hour of its funding was read: else `funding` is 0 and the result is after fees only. */
  funded: boolean;
  /** The most held, in coins, the average entry and exit. */
  peak: number;
  entry: number | null;
  exit: number | null;
  end: BookEnd;
  plan: Readonly<{ size: number; lot: number; riskUsd: number }> | null;
  levels: readonly BookLevel[];
  fills: readonly BookFill[];
  /** The reasons in and out the person marked: a preset's code or their own word. */
  tags: readonly string[];
  /** The trend at the entry, where it was kept. */
  trend: InsightTrend | null;
}>;

/** A trade's size in dollars: the most held at the average entry then; null — not known. */
export const sizeUsdOf = (t: Pick<InsightTrade, "peak" | "entry">): number | null => (t.entry !== null && t.entry > 0 && t.peak > EPS ? t.peak * t.entry : null);

const offsetAt = (offset: DayOffset, at: number): number => (typeof offset === "function" ? offset(at) : offset);
/** The local hour of a moment, 0–23. */
export const localHourOf = (at: number, offset: DayOffset): number => new Date(at - offsetAt(offset, at) * MIN).getUTCHours();
/** The local weekday of a moment: 1 — Monday … 7 — Sunday. */
export const localWeekdayOf = (at: number, offset: DayOffset): number => ((new Date(at - offsetAt(offset, at) * MIN).getUTCDay() + 6) % 7) + 1;

/* ------------------------------------------------------------- cuts -- */

/** A group of trades: how many, in profit and in loss, the result, the result per trade, the share in profit, the costs. */
export type Cut = Readonly<{
  key: string;
  /** A ladder's step: from (inclusive) and to (exclusive; null — no end). */
  from?: number;
  to?: number | null;
  count: number;
  wins: number;
  losses: number;
  net: number;
  avg: number;
  winShare: number;
  /** Fees paid less funding received. */
  costs: number;
}>;

function cutOf(key: string, trades: readonly InsightTrade[], step?: Readonly<{ from: number; to: number | null }>): Cut {
  const net = trades.reduce((a, t) => a + t.net, 0);
  const wins = trades.filter((t) => t.net > EPS).length;
  return {
    key,
    ...(step ?? {}),
    count: trades.length,
    wins,
    losses: trades.filter((t) => t.net < -EPS).length,
    net: round(net),
    avg: trades.length ? round(net / trades.length) : 0,
    winShare: trades.length ? round(wins / trades.length, 4) : 0,
    costs: round(trades.reduce((a, t) => a + t.fees - t.funding, 0)),
  };
}

function groupBy(trades: readonly InsightTrade[], keys: (t: InsightTrade) => readonly string[]): Map<string, InsightTrade[]> {
  const out = new Map<string, InsightTrade[]>();
  for (const t of trades)
    for (const k of new Set(keys(t))) {
      const list = out.get(k);
      if (list) list.push(t);
      else out.set(k, [t]);
    }
  return out;
}

/** The step of a ladder a value falls in: `[from, to)`. */
function stepOf(value: number, steps: readonly number[]): Readonly<{ from: number; to: number | null }> {
  let from = 0;
  for (const s of steps) {
    if (value < s) return { from, to: s };
    from = s;
  }
  return { from, to: null };
}

const median = (xs: readonly number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export type InsightCuts = Readonly<{
  count: number;
  net: number;
  /** The result per trade; null — no trade. */
  perTrade: number | null;
  /** The longest runs of trades in profit and in loss, in the order they closed. */
  runs: Readonly<{ wins: number; losses: number }>;
  /** How long trades in profit and in loss were held: the median, ms; null — none. */
  held: Readonly<{ win: number | null; loss: number | null }>;
  /** The costs apart: the price's result before them, Hyperliquid's fee, the app's (null — none known), the funding (received — above zero). */
  costs: Readonly<{ price: number; venue: number; app: number | null; funding: number; total: number; share: number | null }>;
  /** How many of the trades had every hour of their funding read: the rest count it as 0, after fees only. */
  fundingRead: number;
  coin: readonly Cut[];
  side: readonly Cut[];
  /** Every local hour of the open, 0–23, the empty ones too. */
  hour: readonly Cut[];
  /** Every local weekday of the open, Monday (1) to Sunday (7), the empty ones too. */
  weekday: readonly Cut[];
  /** How long held: the ladder's steps that hold a trade, shortest first. */
  length: readonly Cut[];
  /** The size in dollars: the ladder's steps that hold a trade, smallest first. */
  size: readonly Cut[];
  /** The reasons marked: the most marked first. */
  tag: readonly Cut[];
}>;

/** The trades given, cut every way the page shows them. */
export function insightCuts(trades: readonly InsightTrade[], offset: DayOffset): InsightCuts {
  const closed = [...trades].filter((t) => Number.isFinite(t.net)).sort((a, b) => a.closedAt - b.closedAt);
  const net = closed.reduce((a, t) => a + t.net, 0);
  let wins = 0;
  let losses = 0;
  let runs = { wins: 0, losses: 0 };
  for (const t of closed) {
    wins = t.net > EPS ? wins + 1 : 0;
    losses = t.net < -EPS ? losses + 1 : 0;
    runs = { wins: Math.max(runs.wins, wins), losses: Math.max(runs.losses, losses) };
  }
  const fees = closed.reduce((a, t) => a + t.fees, 0);
  const appKnown = closed.some((t) => t.feeApp !== null);
  const app = closed.reduce((a, t) => a + (t.feeApp ?? 0), 0);
  const funding = closed.reduce((a, t) => a + t.funding, 0);
  const price = closed.reduce((a, t) => a + t.price, 0);
  const total = fees - funding;
  const byKey = (map: Map<string, InsightTrade[]>) => [...map].map(([k, ts]) => cutOf(k, ts));
  const coin = byKey(groupBy(closed, (t) => [t.coin])).sort((a, b) => b.count - a.count || a.net - b.net || a.key.localeCompare(b.key));
  const side = (["long", "short"] as const).map((s) => cutOf(s, closed.filter((t) => t.side === s))).filter((c) => c.count > 0);
  const hours = groupBy(closed, (t) => [String(localHourOf(t.openedAt, offset))]);
  const days = groupBy(closed, (t) => [String(localWeekdayOf(t.openedAt, offset))]);
  const ladder = (steps: readonly number[], value: (t: InsightTrade) => number | null) => {
    const by = new Map<number, { step: { from: number; to: number | null }; trades: InsightTrade[] }>();
    for (const t of closed) {
      const v = value(t);
      if (v === null || !Number.isFinite(v)) continue;
      const step = stepOf(v, steps);
      const b = by.get(step.from) ?? { step, trades: [] as InsightTrade[] };
      b.trades.push(t);
      by.set(step.from, b);
    }
    return [...by.values()].sort((a, b) => a.step.from - b.step.from).map((b) => cutOf(String(b.step.from), b.trades, b.step));
  };
  return {
    count: closed.length,
    net: round(net),
    perTrade: closed.length ? round(net / closed.length) : null,
    runs,
    held: { win: median(closed.filter((t) => t.net > EPS).map((t) => t.closedAt - t.openedAt)), loss: median(closed.filter((t) => t.net < -EPS).map((t) => t.closedAt - t.openedAt)) },
    costs: { price: round(price), venue: round(fees - app), app: appKnown ? round(app) : null, funding: round(funding), total: round(total), share: price > EPS && total > 0 ? round(Math.min(total / price, 9.99), 4) : null },
    fundingRead: closed.filter((t) => t.funded).length,
    coin,
    side,
    hour: Array.from({ length: 24 }, (_, h) => cutOf(String(h), hours.get(String(h)) ?? [])),
    weekday: Array.from({ length: 7 }, (_, d) => cutOf(String(d + 1), days.get(String(d + 1)) ?? [])),
    length: ladder(INSIGHT.lengthSteps, (t) => t.closedAt - t.openedAt),
    size: ladder(INSIGHT.sizeSteps, sizeUsdOf),
    tag: byKey(groupBy(closed, (t) => t.tags)).sort((a, b) => b.count - a.count || a.net - b.net || a.key.localeCompare(b.key)),
  };
}

/* ---------------------------------------------------- the behaviours -- */

/** Whether the trade added to its position while it stood at a loss: a buy under a long's average entry, a sell over a short's. */
export function addedToLoser(t: Pick<InsightTrade, "fills">): boolean {
  let pos = 0;
  let avg = 0;
  for (const f of [...t.fills].sort((a, b) => a.t - b.t)) {
    const q = f.side === "buy" ? f.sz : -f.sz;
    if (Math.abs(pos) > EPS && Math.sign(q) === Math.sign(pos)) {
      if ((f.px - avg) * Math.sign(pos) < -avg * 1e-6) return true;
      avg = (avg * Math.abs(pos) + f.px * Math.abs(q)) / (Math.abs(pos) + Math.abs(q));
      pos += q;
    } else if (Math.abs(pos) < EPS) {
      avg = f.px;
      pos = q;
    } else {
      const closing = Math.min(Math.abs(q), Math.abs(pos));
      pos -= Math.sign(pos) * closing;
      if (Math.abs(pos) < EPS) return false;
    }
  }
  return false;
}

/** The trades opened within `INSIGHT.afterLossMs` of a losing trade's close (any market), of those given. */
export function afterLossIds(trades: readonly InsightTrade[], within: number = INSIGHT.afterLossMs): ReadonlySet<string> {
  const losses = trades.filter((t) => t.net < -EPS).map((t) => t.closedAt).sort((a, b) => a - b);
  const out = new Set<string>();
  for (const t of trades) {
    /* The latest loss closed at or before this open. */
    let lo = 0;
    let hi = losses.length - 1;
    let last = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (losses[mid]! <= t.openedAt) {
        last = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    if (last >= 0 && t.openedAt - losses[last]! <= within) out.add(t.id);
  }
  return out;
}

/* ------------------------------------------------- what costs money -- */

export type LeakGroup = "how" | "when" | "what";
export type LeakKind = "afterLoss" | "addedLoser" | "bigger" | "noPlan" | "hour" | "weekday" | "coin" | "tag";

export type Leak = Readonly<{
  group: LeakGroup;
  kind: LeakKind;
  /** The group's key: an hour «0»–«23», a weekday «1»–«7», a market, a reason; the kind itself for a behaviour. */
  key: string;
  count: number;
  wins: number;
  /** Its trades in profit out of all of them. */
  winShare: number;
  /** What its trades made (below zero) and the result of the rest without them. */
  net: number;
  without: number;
  /** The trades behind it, the costliest first. */
  examples: readonly string[];
}>;

export type Leaks = Readonly<{
  count: number;
  /** How many trades «What costs money» speaks from, and how many more it needs; 0 — it speaks. */
  from: number;
  need: number;
  /** Up to three, one of each kind found, the costliest first. */
  leaks: readonly Leak[];
}>;

/**
 * What costs the most, from the trades given: one group of each kind — how, when, what — that lost the most among those
 * that hold `INSIGHT.groupLeast` trades or more, not all of them, a loss in sum and worse per trade than the whole;
 * ordered by dollars. Under `INSIGHT.leaksFrom` trades, none, and how many more it needs.
 */
export function moneyLeaks(trades: readonly InsightTrade[], offset: DayOffset): Leaks {
  const all = trades.filter((t) => Number.isFinite(t.net));
  const need = Math.max(0, INSIGHT.leaksFrom - all.length);
  if (need > 0) return { count: all.length, from: INSIGHT.leaksFrom, need, leaks: [] };
  const total = all.reduce((a, t) => a + t.net, 0);
  const perTrade = total / all.length;
  const leakOf = (group: LeakGroup, kind: LeakKind, key: string, ts: readonly InsightTrade[]): Leak | null => {
    if (ts.length < INSIGHT.groupLeast || ts.length >= all.length) return null;
    const net = ts.reduce((a, t) => a + t.net, 0);
    if (!(net < -EPS) || !(net / ts.length < perTrade - EPS)) return null;
    const examples = [...ts].sort((a, b) => a.net - b.net || b.closedAt - a.closedAt).slice(0, INSIGHT.examples).map((t) => t.id);
    const wins = ts.filter((t) => t.net > EPS).length;
    return { group, kind, key, count: ts.length, wins, winShare: round(wins / ts.length, 4), net: round(net), without: round(total - net), examples };
  };
  const worst = (leaks: readonly (Leak | null)[]): Leak | null =>
    leaks.filter((l): l is Leak => l !== null).sort((a, b) => a.net - b.net || b.count - a.count || a.key.localeCompare(b.key))[0] ?? null;

  /* How: right after a loss, adding to a loser, a size well past the usual, no plan where plans are used. */
  const after = afterLossIds(all);
  const sizes = all.map(sizeUsdOf).filter((v): v is number => v !== null);
  const usual = sizes.length >= INSIGHT.groupLeast ? median(sizes) : null;
  const planned = all.filter((t) => t.plan !== null).length;
  const how = worst([
    leakOf("how", "afterLoss", "afterLoss", all.filter((t) => after.has(t.id))),
    leakOf("how", "addedLoser", "addedLoser", all.filter(addedToLoser)),
    usual === null ? null : leakOf("how", "bigger", "bigger", all.filter((t) => (sizeUsdOf(t) ?? 0) > usual * INSIGHT.sizeOver)),
    planned >= INSIGHT.groupLeast ? leakOf("how", "noPlan", "noPlan", all.filter((t) => t.plan === null)) : null,
  ]);
  /* When: an hour or a weekday of the open. */
  const when = worst([
    ...[...groupBy(all, (t) => [String(localHourOf(t.openedAt, offset))])].map(([k, ts]) => leakOf("when", "hour", k, ts)),
    ...[...groupBy(all, (t) => [String(localWeekdayOf(t.openedAt, offset))])].map(([k, ts]) => leakOf("when", "weekday", k, ts)),
  ]);
  /* What: a market or a reason. */
  const what = worst([
    ...[...groupBy(all, (t) => [t.coin])].map(([k, ts]) => leakOf("what", "coin", k, ts)),
    ...[...groupBy(all, (t) => t.tags)].map(([k, ts]) => leakOf("what", "tag", k, ts)),
  ]);
  const leaks = [how, when, what].filter((l): l is Leak => l !== null).sort((a, b) => a.net - b.net);
  return { count: all.length, from: INSIGHT.leaksFrom, need: 0, leaks };
}

/* ----------------------------------------------------------- breaks -- */

export type BreakCode = "PLAN_ADDED" | "PLAN_LOSS" | "STOP_FURTHER" | "RULE_RISK" | "RULE_DAY" | "RULE_WEEK" | "RULE_PLAN_ONLY";
export const BREAK_CODES: readonly BreakCode[] = ["STOP_FURTHER", "PLAN_LOSS", "PLAN_ADDED", "RULE_RISK", "RULE_DAY", "RULE_WEEK", "RULE_PLAN_ONLY"];

/** The person's rules as a closed trade is measured against them: one trade's risk, the day's and the week's loss, «plan only». */
export type InsightRules = Readonly<{ riskUsd: number | null; dayLossUsd: number | null; weekLossUsd: number | null; planOnly: boolean }>;

export const NO_RULES: InsightRules = { riskUsd: null, dayLossUsd: null, weekLossUsd: null, planOnly: false };

/** «My rules» (`plan.ts`) as they stand now, as the journal measures closed trades by them. */
export function insightRulesOf(rules: Rules): InsightRules {
  return { riskUsd: tradeRisk(rules), dayLossUsd: rules.dayLimit.lossUsd, weekLossUsd: rules.weeklyBudgetUsd, planOnly: rules.planOnly };
}

const anyRule = (r: InsightRules) => r.riskUsd !== null || r.dayLossUsd !== null || r.weekLossUsd !== null || r.planOnly;

/**
 * What each trade broke, of all the account's trades given (the day's and the week's sums need every trade, whatever the
 * page filters): its plan — grown past its size, a loss past `LOSS_OVER_RISK` times its risk; its own stop moved
 * further; and the rules as they stand now — a loss past one trade's risk by the same measure, opened once the trades
 * closed before it that local day (week) had lost the day's (week's) limit, or without a plan while «plan only» is on.
 * A trade that broke nothing is not in the map.
 *
 * What a day or a week had lost by a moment is one look-up: each local day's (week's) running result is added once, in
 * the order its trades closed — the same sum, to the last bit, as adding them one by one for every trade — and the
 * trades closed by that moment are found by halving. Years of trades take milliseconds, not seconds.
 */
export function breakMap(trades: readonly InsightTrade[], rules: InsightRules, offset: DayOffset): ReadonlyMap<string, readonly BreakCode[]> {
  const closed = [...trades].filter((t) => Number.isFinite(t.net)).sort((a, b) => a.closedAt - b.closedAt);
  /* The first trade closed at or after a moment (`after`: past it), by halving the trades in the order they closed. */
  const firstOf = (at: number, after: boolean): number => {
    let lo = 0;
    let hi = closed.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (closed[mid]!.closedAt < at || (after && closed[mid]!.closedAt === at)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  /* The bounds of a moment's local day and week, once a local date: a week's walks over its days, not every trade's. */
  const bounds = new Map<number, Readonly<{ day: Readonly<{ since: number; until: number }>; week: Readonly<{ since: number; until: number }> }>>();
  const boundsOf = (at: number) => {
    const date = Math.floor((at - offsetAt(offset, at) * MIN) / DAY);
    let b = bounds.get(date);
    if (!b) bounds.set(date, (b = { day: dayBounds(at, offset), week: weekBounds(at, offset) }));
    return b;
  };
  /* A window's running result: `sums[k]` — its first k trades closed, added in that order from 0. */
  const runs = { day: new Map<number, Readonly<{ from: number; sums: number[] }>>(), week: new Map<number, Readonly<{ from: number; sums: number[] }>>() };
  /* The result of the trades closed in [window's start, at]: what was already lost when a trade opened at `at`. */
  const lostBy = (kind: "day" | "week", window: Readonly<{ since: number; until: number }>, at: number): number => {
    let run = runs[kind].get(window.since);
    if (!run) {
      const from = firstOf(window.since, false);
      const to = firstOf(window.until, false);
      const sums = [0];
      for (let i = from; i < to; i += 1) sums.push(sums[sums.length - 1]! + closed[i]!.net);
      runs[kind].set(window.since, (run = { from, sums }));
    }
    return run.sums[firstOf(at, true) - run.from]!;
  };
  const out = new Map<string, readonly BreakCode[]>();
  for (const t of closed) {
    const codes: BreakCode[] = [];
    if (stopMovedFurther(t.side, t.levels)) codes.push("STOP_FURTHER");
    if (t.plan && t.net < -t.plan.riskUsd * LOSS_OVER_RISK - EPS) codes.push("PLAN_LOSS");
    if (t.plan && t.peak > t.plan.size + t.plan.lot / 2) codes.push("PLAN_ADDED");
    if (rules.riskUsd !== null && t.net < -rules.riskUsd * LOSS_OVER_RISK - EPS) codes.push("RULE_RISK");
    if (rules.dayLossUsd !== null && lostBy("day", boundsOf(t.openedAt).day, t.openedAt) <= -rules.dayLossUsd + EPS) codes.push("RULE_DAY");
    if (rules.weekLossUsd !== null && lostBy("week", boundsOf(t.openedAt).week, t.openedAt) <= -rules.weekLossUsd + EPS) codes.push("RULE_WEEK");
    if (rules.planOnly && t.plan === null) codes.push("RULE_PLAN_ONLY");
    if (codes.length) out.set(t.id, codes);
  }
  return out;
}

export type Breaks = Readonly<{
  /** Whether there is anything to measure against: a plan on a trade given, a stop that stood over one, or a rule set. */
  measured: boolean;
  count: number;
  /** What the trades that broke something made, and the result of the rest without them. */
  net: number;
  without: number;
  kept: Readonly<{ count: number; net: number }>;
  /** Each code: how many trades broke it and what they made; a trade may break more than one. */
  byCode: Readonly<Record<BreakCode, Readonly<{ count: number; net: number }>>>;
  /** The trades behind it, the costliest first. */
  examples: readonly string[];
}>;

/** The breaks of the trades given (`breakMap` of all of them): their count, what they made, the result without them. */
export function breakSummary(trades: readonly InsightTrade[], map: ReadonlyMap<string, readonly BreakCode[]>, rules: InsightRules): Breaks {
  const all = trades.filter((t) => Number.isFinite(t.net));
  const broke = all.filter((t) => map.has(t.id));
  const net = broke.reduce((a, t) => a + t.net, 0);
  const total = all.reduce((a, t) => a + t.net, 0);
  /* Each code's sum added whole and rounded once: rounding after every trade would drift a cent a trade. */
  const sums = Object.fromEntries(BREAK_CODES.map((c) => [c, { count: 0, net: 0 }])) as Record<BreakCode, { count: number; net: number }>;
  for (const t of broke)
    for (const c of map.get(t.id)!) {
      sums[c].count += 1;
      sums[c].net += t.net;
    }
  const byCode = Object.fromEntries(BREAK_CODES.map((c) => [c, { count: sums[c].count, net: round(sums[c].net) }])) as Record<BreakCode, { count: number; net: number }>;
  return {
    measured: anyRule(rules) || all.some((t) => t.plan !== null || t.levels.some((l) => l.kind === "stop")),
    count: broke.length,
    net: round(net),
    without: round(total - net),
    kept: { count: all.length - broke.length, net: round(total - net) },
    byCode,
    examples: [...broke].sort((a, b) => a.net - b.net || b.closedAt - a.closedAt).slice(0, INSIGHT.examples).map((t) => t.id),
  };
}

/* --------------------------------------------------- weeks and days -- */

/** How a trade stood to the trend at its entry: with it on every frame read, against it on every one, mixed, or not read. */
export function trendAlignment(side: BookSide, trend: InsightTrend | null): "with" | "against" | "mixed" | "unread" {
  const ways = TREND_FRAMES.map((f) => trend?.[f] ?? null);
  if (ways.some((w) => w === null)) return "unread";
  const mine = wayOfSide(side);
  if (ways.every((w) => w === mine)) return "with";
  if (ways.every((w) => w !== "flat" && w !== mine)) return "against";
  return "mixed";
}

export type InsightBucket = Readonly<{ count: number; net: number }>;

export type InsightDay = Readonly<{ day: string; since: number; count: number; wins: number; net: number; costs: number; breaks: number }>;

export type InsightWeek = Readonly<{
  since: number;
  until: number;
  /** The week reaches before what was read (the period's start): its figures are a part of it, and it is compared with nothing. */
  part: boolean;
  count: number;
  wins: number;
  /** Its trades in profit out of all of them. */
  winShare: number;
  net: number;
  costs: number;
  breaks: number;
  /** Its result less the week before's; null — the week before was not read whole. */
  vsPrev: number | null;
  /** The mirror of the week: with the trend and against it, the plan kept and broken. */
  withTrend: InsightBucket;
  againstTrend: InsightBucket;
  planKept: InsightBucket;
  planBroken: InsightBucket;
  /** Each local day with a trade, the newest first. */
  days: readonly InsightDay[];
}>;

const PLAN_BREAKS: ReadonlySet<BreakCode> = new Set(["PLAN_ADDED", "PLAN_LOSS"]);

/**
 * Each local week with a trade closed in it, the newest first, from `from` (the period's start, or where the read
 * history begins): its figures, set against the week before where that week was read whole, the mirror of the week and
 * each day.
 */
export function insightWeeks(trades: readonly InsightTrade[], offset: DayOffset, from: number, map: ReadonlyMap<string, readonly BreakCode[]> = new Map()): readonly InsightWeek[] {
  const closed = [...trades].filter((t) => Number.isFinite(t.net)).sort((a, b) => a.closedAt - b.closedAt);
  const weeks = new Map<number, { until: number; trades: InsightTrade[] }>();
  for (const t of closed) {
    const w = weekBounds(t.closedAt, offset);
    const b = weeks.get(w.since) ?? { until: w.until, trades: [] };
    b.trades.push(t);
    weeks.set(w.since, b);
  }
  const bucket = (ts: readonly InsightTrade[]): InsightBucket => ({ count: ts.length, net: round(ts.reduce((a, t) => a + t.net, 0)) });
  const out: InsightWeek[] = [];
  for (const [since, w] of [...weeks].sort((a, b) => b[0] - a[0])) {
    const net = w.trades.reduce((a, t) => a + t.net, 0);
    const prevSince = weekBounds(since - 1, offset).since;
    const prev = weeks.get(prevSince);
    const days = new Map<string, InsightTrade[]>();
    for (const t of w.trades) {
      const k = dayKeyOf(t.closedAt, offset);
      const list = days.get(k);
      if (list) list.push(t);
      else days.set(k, [t]);
    }
    const planned = w.trades.filter((t) => t.plan !== null);
    const planBroke = (t: InsightTrade) => (map.get(t.id) ?? []).some((c) => PLAN_BREAKS.has(c));
    out.push({
      since,
      until: w.until,
      part: since < from,
      count: w.trades.length,
      wins: w.trades.filter((t) => t.net > EPS).length,
      winShare: round(w.trades.filter((t) => t.net > EPS).length / w.trades.length, 4),
      net: round(net),
      costs: round(w.trades.reduce((a, t) => a + t.fees - t.funding, 0)),
      breaks: w.trades.filter((t) => map.has(t.id)).length,
      vsPrev: since >= from && prevSince >= from ? round(net - (prev?.trades.reduce((a, t) => a + t.net, 0) ?? 0)) : null,
      withTrend: bucket(w.trades.filter((t) => trendAlignment(t.side, t.trend) === "with")),
      againstTrend: bucket(w.trades.filter((t) => trendAlignment(t.side, t.trend) === "against")),
      planKept: bucket(planned.filter((t) => !planBroke(t))),
      planBroken: bucket(planned.filter(planBroke)),
      days: [...days]
        .map(([day, ts]) => ({
          day,
          since: dayBounds(ts[0]!.closedAt, offset).since,
          count: ts.length,
          wins: ts.filter((t) => t.net > EPS).length,
          net: round(ts.reduce((a, t) => a + t.net, 0)),
          costs: round(ts.reduce((a, t) => a + t.fees - t.funding, 0)),
          breaks: ts.filter((t) => map.has(t.id)).length,
        }))
        .sort((a, b) => b.since - a.since),
    });
  }
  return out;
}

/* ---------------------------------------------------------- filters -- */

export type InsightFilter = Readonly<{
  coin: string | null;
  side: BookSide | null;
  result: "win" | "loss" | null;
  plan: "with" | "without" | null;
  tag: string | null;
  rules: "kept" | "broken" | null;
}>;

export const NO_FILTER: InsightFilter = { coin: null, side: null, result: null, plan: null, tag: null, rules: null };

/** Whether a filter picks anything out: one of its fields set. */
export const filterSet = (f: InsightFilter): boolean => Object.values(f).some((v) => v !== null);

/** The trades a filter picks, in the order given. A trade of no profit and no loss is neither «in profit» nor «in loss». */
export function filterTrades<T extends Pick<InsightTrade, "id" | "coin" | "side" | "net" | "plan" | "tags">>(trades: readonly T[], f: InsightFilter, map: ReadonlyMap<string, readonly BreakCode[]> = new Map()): readonly T[] {
  if (!filterSet(f)) return trades;
  return trades.filter(
    (t) =>
      (f.coin === null || t.coin === f.coin) &&
      (f.side === null || t.side === f.side) &&
      (f.result === null || (f.result === "win" ? t.net > EPS : t.net < -EPS)) &&
      (f.plan === null || (f.plan === "with") === (t.plan !== null)) &&
      (f.tag === null || t.tags.includes(f.tag)) &&
      (f.rules === null || (f.rules === "broken") === map.has(t.id)),
  );
}

/* ------------------------------------------------------ spreadsheet -- */

/** A typed word that a spreadsheet would run as a formula — its first sign, or the first after spaces — starts with a quote. */
const textWord = (v: string): string => (/^\s*[=+\-@]|^[\t\r]/.test(v) ? `'${v}` : v);
/**
 * A cell of the spreadsheet: quoted where it holds a comma, a semicolon (the list's mark where a spreadsheet splits by it),
 * a quote or a line; a typed word in it never runs as a formula.
 */
const textCell = (v: string): string => {
  const safe = textWord(v);
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
/** Several typed words in one cell — the reasons marked: each guarded on its own, set apart by « | », never by a list's mark. */
const wordsCell = (vs: readonly string[]): string => textCell(vs.map(textWord).join(" | "));
const num = (v: number | null, digits = 4): string => (v === null || !Number.isFinite(v) ? "" : String(round(v, digits)));
const px = (v: number | null): string => (v === null || !Number.isFinite(v) ? "" : String(Number(v.toPrecision(10))));
const utc = (at: number) => new Date(at).toISOString().replace(/\.\d{3}Z$/, "Z");
/** A moment in local time with its offset from UTC: the hour that comes twice where the clocks go back reads apart. */
const local = (at: number, offset: DayOffset) => {
  const off = offsetAt(offset, at);
  const ahead = Math.abs(off);
  const zone = `${off > 0 ? "-" : "+"}${String(Math.floor(ahead / 60)).padStart(2, "0")}:${String(ahead % 60).padStart(2, "0")}`;
  return `${new Date(at - off * MIN).toISOString().slice(0, 19).replace("T", " ")}${zone}`;
};

export const CSV_HEAD = [
  "trade",
  "market",
  "side",
  "opened_utc",
  "closed_utc",
  "opened_local",
  "closed_local",
  "held_seconds",
  "entry",
  "exit",
  "most_held",
  "size_usd",
  "result_before_costs_usdc",
  "fee_hyperliquid_usdc",
  "fee_app_usdc",
  "funding_usdc",
  "funding_read",
  "result_after_costs_usdc",
  "risk_usdc",
  "r",
  "exit_by",
  "rules_broken",
  "reasons",
] as const;

/**
 * The trades as a spreadsheet, one line each, in the order given: the moments in UTC and in local time with its offset,
 * prices, the size, the result before costs, Hyperliquid's fee and the app's apart, the funding (and whether it was read
 * whole — else the result is after fees only), the result after costs, R where the risk is known, how it ended, what it
 * broke and the reasons marked, each apart by « | ». Written in the browser and saved there: no server sees it.
 */
export function journalCsv(trades: readonly InsightTrade[], offset: DayOffset, map: ReadonlyMap<string, readonly BreakCode[]> = new Map()): string {
  const lines = trades.map((t) =>
    [
      textCell(t.id),
      textCell(t.coin),
      t.side,
      utc(t.openedAt),
      utc(t.closedAt),
      local(t.openedAt, offset),
      local(t.closedAt, offset),
      String(Math.max(0, Math.round((t.closedAt - t.openedAt) / 1_000))),
      px(t.entry),
      px(t.exit),
      px(t.peak),
      num(sizeUsdOf(t), 2),
      num(t.price),
      num(t.fees - (t.feeApp ?? 0)),
      t.feeApp === null ? "" : num(t.feeApp),
      t.funded ? num(t.funding) : "",
      t.funded ? "yes" : "no",
      num(t.net),
      t.plan ? num(t.plan.riskUsd, 2) : "",
      t.plan ? num(rOf(t.net, t.plan.riskUsd), 2) : "",
      t.end,
      (map.get(t.id) ?? []).join(" | "),
      wordsCell(t.tags),
    ].join(","),
  );
  return [CSV_HEAD.join(","), ...lines].join("\n") + "\n";
}
