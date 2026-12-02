/**
 * Advanced visual analytics for the trader journal: transparent discipline score, practice-to-live
 * readiness, dual equity curves (actual vs disciplined vs gross + drawdown), strongest edge detection, interactive
 * what-if simulation, weekday × hour heatmap & session breakdown, MFE/MAE scatter & exit efficiency, tag pairs,
 * calendar months with weekly rollups, and playbook performance.
 *
 * Pure: no clock, no network, no DOM, no viem. Relative imports only: `node --test` imports this module directly.
 */

import type { DayOffset } from "./day-limit.ts";
import { dayKeyOf, rOf, stopMovedFurther, type BookDay, type BookFill, type BookLevel, type BookPoint, type BookSide } from "./journal-book.ts";

const EPS = 1e-9;
const MIN = 60_000;
const DAY = 86_400_000;
const AFTER_LOSS_MS = 15 * MIN;

const round = (n: number, digits = 2): number => {
  const r = Number(n.toFixed(digits));
  return Object.is(r, -0) ? 0 : r;
};

const offsetAt = (offset: DayOffset, at: number): number => (typeof offset === "function" ? offset(at) : offset);
const localHour = (at: number, offset: DayOffset): number => new Date(at - offsetAt(offset, at) * MIN).getUTCHours();
/** 1 = Monday … 7 = Sunday */
const localWeekday = (at: number, offset: DayOffset): number => ((new Date(at - offsetAt(offset, at) * MIN).getUTCDay() + 6) % 7) + 1;

/** Minimal closed trade shape consumed by all Journal v2 engine calculations. */
export type ProTrade = Readonly<{
  id: string;
  coin: string;
  side: BookSide;
  openedAt: number;
  closedAt: number;
  net: number;
  price: number;
  fees: number;
  funding: number;
  peak: number;
  entry: number | null;
  exit: number | null;
  plan: Readonly<{ size: number; lot: number; riskUsd: number }> | null;
  levels: readonly BookLevel[];
  fills: readonly BookFill[];
  tags: readonly string[];
  playbookId?: string | null;
  processRating?: number | null;
}>;

export type ProWay = Readonly<{ best: BookPoint | null; worst: BookPoint | null }>;

export type AssetClass = "crypto" | "hip3";

/** Crypto perps carry plain symbols (BTC, SOL); HIP-3 TradFi / deployed markets carry `dex:SYMBOL` (xyz:NVDA, xyz:GOLD). */
export const assetClassOf = (coin: string): AssetClass => (coin.includes(":") ? "hip3" : "crypto");

/** Whether the trade added to a losing position (bought below avg entry on long, sold above on short). */
function isAddedLoser(fills: readonly BookFill[]): boolean {
  const ordered = [...fills].sort((a, b) => a.t - b.t);
  let pos = 0;
  let avg = 0;
  for (const f of ordered) {
    const signed = f.side === "buy" ? f.sz : -f.sz;
    if (Math.abs(pos) <= EPS) {
      pos = signed;
      avg = f.px;
      continue;
    }
    const same = Math.sign(signed) === Math.sign(pos);
    if (same) {
      const losing = pos > 0 ? f.px < avg - EPS : f.px > avg + EPS;
      if (losing) return true;
      const next = pos + signed;
      avg = (Math.abs(pos) * avg + Math.abs(signed) * f.px) / Math.abs(next);
      pos = next;
    } else {
      const next = pos + signed;
      if (Math.abs(next) <= EPS) {
        pos = 0;
        avg = 0;
      } else if (Math.sign(next) !== Math.sign(pos)) {
        pos = next;
        avg = f.px;
      } else {
        pos = next;
      }
    }
  }
  return false;
}

/** Ids of trades opened within 15 minutes of a losing trade's close. */
function revengeIds(trades: readonly ProTrade[]): ReadonlySet<string> {
  const byClose = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const byOpen = [...trades].sort((a, b) => a.openedAt - b.openedAt);
  const out = new Set<string>();
  let lastLoss = -Infinity;
  let j = 0;
  for (const t of byOpen) {
    while (j < byClose.length && byClose[j]!.closedAt <= t.openedAt) {
      if (byClose[j]!.net < -EPS) lastLoss = byClose[j]!.closedAt;
      j += 1;
    }
    if (lastLoss > -Infinity && t.openedAt - lastLoss <= AFTER_LOSS_MS) out.add(t.id);
  }
  return out;
}

/* ----------------------------------------------------- Discipline Score -- */

export type DisciplineGrade = "A" | "B" | "C" | "D";

export type DisciplineScore = Readonly<{
  /** Overall transparent score 0–100; null when there are no trades. */
  score: number | null;
  grade: DisciplineGrade | null;
  /** Share 0..1 of trades opened with a plan. */
  planRate: number;
  /** Share 0..1 of trades where the stop was never moved further. */
  stopRate: number;
  /** Share 0..1 of trades without rule/risk breaks. */
  riskRate: number;
  /** Share 0..1 of trades neither opened right after a loss nor added to a loser. */
  calmRate: number;
  brokenCount: number;
  stopMovedCount: number;
}>;

/**
 * Transparent RXN Discipline Score (0–100): measures process quality, not luck.
 * Weights: risk & rule adherence 35%, stop discipline 25%, calm execution 25%, plan usage 15%.
 */
export function disciplineScore(trades: readonly ProTrade[], broke: ReadonlyMap<string, readonly string[]>): DisciplineScore {
  const n = trades.length;
  if (!n) {
    return { score: null, grade: null, planRate: 0, stopRate: 0, riskRate: 0, calmRate: 0, brokenCount: 0, stopMovedCount: 0 };
  }
  const rev = revengeIds(trades);
  let planned = 0;
  let stopMoved = 0;
  let broken = 0;
  let calm = 0;
  for (const t of trades) {
    if (t.plan !== null) planned += 1;
    const moved = stopMovedFurther(t.side, t.levels);
    if (moved) stopMoved += 1;
    if (broke.has(t.id)) broken += 1;
    if (!rev.has(t.id) && !isAddedLoser(t.fills)) calm += 1;
  }
  const planRate = round(planned / n, 4);
  const stopRate = round((n - stopMoved) / n, 4);
  const riskRate = round((n - broken) / n, 4);
  const calmRate = round(calm / n, 4);
  const score = Math.round(riskRate * 35 + stopRate * 25 + calmRate * 25 + planRate * 15);
  const grade: DisciplineGrade = score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : "D";
  return { score, grade, planRate, stopRate, riskRate, calmRate, brokenCount: broken, stopMovedCount: stopMoved };
}

/* --------------------------------------------------- Practice Readiness -- */

export type ReadinessGate = Readonly<{
  key: "trades" | "discipline" | "stops" | "expectancy";
  done: boolean;
  current: number;
  target: number;
}>;

export type PracticeReadiness = Readonly<{
  passed: number;
  total: number;
  ready: boolean;
  gates: readonly ReadinessGate[];
}>;

/** Objective readiness gates for Demo traders before moving to real USDC. */
export function practiceReadiness(trades: readonly ProTrade[], broke: ReadonlyMap<string, readonly string[]>): PracticeReadiness {
  const disc = disciplineScore(trades, broke);
  const net = trades.reduce((a, t) => a + t.net, 0);
  const exp = trades.length ? round(net / trades.length, 2) : 0;
  const gates: ReadinessGate[] = [
    { key: "trades", done: trades.length >= 20, current: trades.length, target: 20 },
    { key: "discipline", done: (disc.score ?? 0) >= 80, current: disc.score ?? 0, target: 80 },
    { key: "stops", done: trades.length > 0 && disc.stopMovedCount === 0, current: disc.stopMovedCount, target: 0 },
    { key: "expectancy", done: trades.length >= 10 && exp > 0, current: exp, target: 0 },
  ];
  const passed = gates.filter((g) => g.done).length;
  return { passed, total: gates.length, ready: passed === gates.length, gates };
}

/* --------------------------------------------------- Dual Equity Curves -- */

export type EquityPoint = Readonly<{
  id: string;
  coin: string;
  at: number;
  /** Cumulative net PnL after all costs. */
  net: number;
  /** Cumulative gross PnL before fees & funding. */
  gross: number;
  /** Cumulative PnL if trades that broke rules were skipped. */
  disciplined: number;
  /** Current underwater drawdown from running peak (<= 0). */
  drawdown: number;
  /** Cumulative R-multiples across trades that carried a known risk. */
  rCum: number;
  /** Single trade's own net and R. */
  tradeNet: number;
  tradeR: number | null;
  broken: boolean;
}>;

export type DualCurves = Readonly<{
  points: readonly EquityPoint[];
  net: number;
  gross: number;
  disciplined: number;
  maxDrawdown: number;
  rTotal: number;
  rCount: number;
  /** How much extra money discipline would have kept (disciplined - net). */
  disciplineDelta: number;
}>;

export function dualCurves(trades: readonly ProTrade[], broke: ReadonlyMap<string, readonly string[]>): DualCurves {
  const ordered = [...trades].filter((t) => Number.isFinite(t.net)).sort((a, b) => a.closedAt - b.closedAt);
  let net = 0;
  let gross = 0;
  let disciplined = 0;
  let peak = 0;
  let maxDd = 0;
  let rCum = 0;
  let rCount = 0;
  const points: EquityPoint[] = [];
  for (const t of ordered) {
    const isBroken = broke.has(t.id);
    net += t.net;
    gross += t.price;
    if (!isBroken) disciplined += t.net;
    peak = Math.max(peak, net);
    const dd = Math.min(0, net - peak);
    maxDd = Math.min(maxDd, dd);
    const r = rOf(t.net, t.plan?.riskUsd);
    if (r !== null) {
      rCum += r;
      rCount += 1;
    }
    points.push({
      id: t.id,
      coin: t.coin,
      at: t.closedAt,
      net: round(net),
      gross: round(gross),
      disciplined: round(disciplined),
      drawdown: round(dd),
      rCum: round(rCum, 2),
      tradeNet: round(t.net),
      tradeR: r,
      broken: isBroken,
    });
  }
  const finalNet = round(net);
  const finalDisc = round(disciplined);
  return {
    points,
    net: finalNet,
    gross: round(gross),
    disciplined: finalDisc,
    maxDrawdown: round(maxDd),
    rTotal: round(rCum, 2),
    rCount,
    disciplineDelta: round(finalDisc - finalNet),
  };
}

/* ----------------------------------------------------- Strongest Edge -- */

export type TopEdge = Readonly<{
  kind: "coin" | "tag" | "hour" | "weekday" | "side";
  key: string;
  count: number;
  wins: number;
  winShare: number;
  net: number;
  avg: number;
  examples: readonly string[];
}>;

/**
 * The trader's strongest profitable pattern (at least 3 trades, positive total, better than the overall average).
 * Pairs with "What costs you money" so the trader knows BOTH what to stop and what to scale.
 */
export function topEdge(trades: readonly ProTrade[], offset: DayOffset, minTrades = 3): TopEdge | null {
  if (trades.length < minTrades + 2) return null;
  const overallAvg = trades.reduce((a, t) => a + t.net, 0) / trades.length;
  const candidates: TopEdge[] = [];
  const collect = (kind: TopEdge["kind"], keysOf: (t: ProTrade) => readonly string[]) => {
    const groups = new Map<string, ProTrade[]>();
    for (const t of trades) {
      for (const k of new Set(keysOf(t))) {
        const list = groups.get(k);
        if (list) list.push(t);
        else groups.set(k, [t]);
      }
    }
    for (const [key, list] of groups) {
      if (list.length < minTrades || list.length >= trades.length) continue;
      const net = list.reduce((a, t) => a + t.net, 0);
      const avg = net / list.length;
      if (net <= EPS || avg <= overallAvg + EPS) continue;
      const wins = list.filter((t) => t.net > EPS).length;
      const examples = [...list]
        .sort((a, b) => b.net - a.net)
        .slice(0, 3)
        .map((t) => t.id);
      candidates.push({ kind, key, count: list.length, wins, winShare: round(wins / list.length, 4), net: round(net), avg: round(avg), examples });
    }
  };
  collect("tag", (t) => t.tags);
  collect("coin", (t) => [t.coin]);
  collect("hour", (t) => [String(localHour(t.openedAt, offset))]);
  collect("weekday", (t) => [String(localWeekday(t.openedAt, offset))]);
  collect("side", (t) => [t.side]);
  candidates.sort((a, b) => b.net - a.net || b.winShare - a.winShare);
  return candidates[0] ?? null;
}

/* --------------------------------------------------- What-If Simulator -- */

export type WhatIfOptions = Readonly<{
  skipBroken: boolean;
  skipAfterLoss: boolean;
  skipAddedLoser: boolean;
  skipWorstHour: boolean;
  /** Cap every single losing trade at `-capLossUsd`; null = uncapped. */
  capLossUsd: number | null;
}>;

export const DEFAULT_WHATIF: WhatIfOptions = {
  skipBroken: true,
  skipAfterLoss: false,
  skipAddedLoser: false,
  skipWorstHour: false,
  capLossUsd: null,
};

export type WhatIfPoint = Readonly<{ at: number; actual: number; sim: number }>;

export type WhatIfResult = Readonly<{
  actualNet: number;
  simNet: number;
  deltaUsd: number;
  actualCount: number;
  keptCount: number;
  droppedCount: number;
  cappedCount: number;
  worstHour: number | null;
  medianLoss: number | null;
  curve: readonly WhatIfPoint[];
}>;

export function whatIfSimulate(trades: readonly ProTrade[], broke: ReadonlyMap<string, readonly string[]>, offset: DayOffset, opts: WhatIfOptions): WhatIfResult {
  const ordered = [...trades].filter((t) => Number.isFinite(t.net)).sort((a, b) => a.closedAt - b.closedAt);
  const rev = revengeIds(ordered);
  const byHour = new Map<number, number>();
  const losses: number[] = [];
  for (const t of ordered) {
    const h = localHour(t.openedAt, offset);
    byHour.set(h, (byHour.get(h) ?? 0) + t.net);
    if (t.net < -EPS) losses.push(Math.abs(t.net));
  }
  let worstHour: number | null = null;
  let worstHourNet = 0;
  for (const [h, sum] of byHour) {
    if (sum < worstHourNet) {
      worstHourNet = sum;
      worstHour = h;
    }
  }
  losses.sort((a, b) => a - b);
  const medianLoss = losses.length ? round(losses[Math.floor(losses.length / 2)]!, 0) : null;

  let actual = 0;
  let sim = 0;
  let kept = 0;
  let dropped = 0;
  let capped = 0;
  const curve: WhatIfPoint[] = [];
  for (const t of ordered) {
    actual += t.net;
    const drop =
      (opts.skipBroken && broke.has(t.id)) ||
      (opts.skipAfterLoss && rev.has(t.id)) ||
      (opts.skipAddedLoser && isAddedLoser(t.fills)) ||
      (opts.skipWorstHour && worstHour !== null && localHour(t.openedAt, offset) === worstHour);
    if (drop) {
      dropped += 1;
    } else {
      kept += 1;
      let val = t.net;
      if (opts.capLossUsd !== null && opts.capLossUsd > 0 && val < -opts.capLossUsd) {
        val = -opts.capLossUsd;
        capped += 1;
      }
      sim += val;
    }
    curve.push({ at: t.closedAt, actual: round(actual), sim: round(sim) });
  }
  return {
    actualNet: round(actual),
    simNet: round(sim),
    deltaUsd: round(sim - actual),
    actualCount: ordered.length,
    keptCount: kept,
    droppedCount: dropped,
    cappedCount: capped,
    worstHour,
    medianLoss,
    curve,
  };
}

/* ------------------------------------------- Heatmap & Session Breakdown -- */

export type HeatCell = Readonly<{
  weekday: number;
  hour: number;
  count: number;
  wins: number;
  net: number;
}>;

export type SessionKey = "asia" | "london" | "ny" | "after";

export type SessionCut = Readonly<{
  key: SessionKey;
  count: number;
  wins: number;
  winShare: number;
  net: number;
  avg: number;
}>;

export type HeatmapMatrix = Readonly<{
  cells: readonly HeatCell[];
  maxAbsNet: number;
  sessions: readonly SessionCut[];
}>;

/** UTC session windows: Asia 00–08, London 08–14, NY 14–21, After-hours 21–24. */
function sessionOfUtc(at: number): SessionKey {
  const h = new Date(at).getUTCHours();
  if (h < 8) return "asia";
  if (h < 14) return "london";
  if (h < 21) return "ny";
  return "after";
}

export function heatmapMatrix(trades: readonly ProTrade[], offset: DayOffset): HeatmapMatrix {
  const grid = new Map<string, { count: number; wins: number; net: number }>();
  const sess = new Map<SessionKey, { count: number; wins: number; net: number }>([
    ["asia", { count: 0, wins: 0, net: 0 }],
    ["london", { count: 0, wins: 0, net: 0 }],
    ["ny", { count: 0, wins: 0, net: 0 }],
    ["after", { count: 0, wins: 0, net: 0 }],
  ]);
  for (const t of trades) {
    const wd = localWeekday(t.openedAt, offset);
    const hr = localHour(t.openedAt, offset);
    const k = `${wd}:${hr}`;
    const cell = grid.get(k) ?? { count: 0, wins: 0, net: 0 };
    cell.count += 1;
    if (t.net > EPS) cell.wins += 1;
    cell.net += t.net;
    grid.set(k, cell);

    const sk = sessionOfUtc(t.openedAt);
    const sc = sess.get(sk)!;
    sc.count += 1;
    if (t.net > EPS) sc.wins += 1;
    sc.net += t.net;
  }
  const cells: HeatCell[] = [];
  let maxAbsNet = 0;
  for (let wd = 1; wd <= 7; wd += 1) {
    for (let hr = 0; hr < 24; hr += 1) {
      const c = grid.get(`${wd}:${hr}`);
      const net = c ? round(c.net) : 0;
      maxAbsNet = Math.max(maxAbsNet, Math.abs(net));
      cells.push({ weekday: wd, hour: hr, count: c?.count ?? 0, wins: c?.wins ?? 0, net });
    }
  }
  const sessions: SessionCut[] = (["asia", "london", "ny", "after"] as const).map((key) => {
    const s = sess.get(key)!;
    return {
      key,
      count: s.count,
      wins: s.wins,
      winShare: s.count ? round(s.wins / s.count, 4) : 0,
      net: round(s.net),
      avg: s.count ? round(s.net / s.count) : 0,
    };
  });
  return { cells, maxAbsNet: Math.max(0.01, maxAbsNet), sessions };
}

/* ------------------------------------------- MFE / MAE Scatter & Pairs -- */

export type MfeMaePoint = Readonly<{
  id: string;
  coin: string;
  side: BookSide;
  closedAt: number;
  net: number;
  mfe: number;
  /** Stored as positive magnitude of worst adverse excursion ($). */
  mae: number;
  r: number | null;
  /** Share 0..1 of MFE captured on winning trades; null for losers or zero MFE. */
  exitEfficiency: number | null;
}>;

export type MfeMaeSummary = Readonly<{
  points: readonly MfeMaePoint[];
  avgMfe: number | null;
  avgMae: number | null;
  avgEfficiency: number | null;
}>;

export function mfeMaeSummary(trades: readonly ProTrade[], ways: Readonly<Record<string, ProWay | null | undefined>>): MfeMaeSummary {
  const points: MfeMaePoint[] = [];
  for (const t of trades) {
    const w = ways[t.id];
    if (!w?.best && !w?.worst) continue;
    const mfe = Math.max(0, round(w.best?.usd ?? 0));
    const mae = Math.max(0, round(Math.abs(Math.min(0, w.worst?.usd ?? 0))));
    const eff = t.net > EPS && mfe > EPS ? Math.min(1, round(t.net / mfe, 4)) : null;
    points.push({ id: t.id, coin: t.coin, side: t.side, closedAt: t.closedAt, net: round(t.net), mfe, mae, r: rOf(t.net, t.plan?.riskUsd), exitEfficiency: eff });
  }
  const effs = points.map((p) => p.exitEfficiency).filter((v): v is number => v !== null);
  return {
    points,
    avgMfe: points.length ? round(points.reduce((a, p) => a + p.mfe, 0) / points.length) : null,
    avgMae: points.length ? round(points.reduce((a, p) => a + p.mae, 0) / points.length) : null,
    avgEfficiency: effs.length ? round(effs.reduce((a, v) => a + v, 0) / effs.length, 4) : null,
  };
}

export type TagPairCut = Readonly<{
  a: string;
  b: string;
  count: number;
  wins: number;
  winShare: number;
  net: number;
  avg: number;
}>;

/** Top tag combinations (sorted by absolute net impact, min 2 trades). */
export function tagPairs(trades: readonly ProTrade[], limit = 8): readonly TagPairCut[] {
  const map = new Map<string, { a: string; b: string; count: number; wins: number; net: number }>();
  for (const t of trades) {
    const uniq = [...new Set(t.tags)].sort();
    for (let i = 0; i < uniq.length; i += 1) {
      for (let j = i + 1; j < uniq.length; j += 1) {
        const a = uniq[i]!;
        const b = uniq[j]!;
        const k = `${a}\u0000${b}`;
        const cur = map.get(k) ?? { a, b, count: 0, wins: 0, net: 0 };
        cur.count += 1;
        if (t.net > EPS) cur.wins += 1;
        cur.net += t.net;
        map.set(k, cur);
      }
    }
  }
  return [...map.values()]
    .filter((x) => x.count >= 2)
    .map((x) => ({ a: x.a, b: x.b, count: x.count, wins: x.wins, winShare: round(x.wins / x.count, 4), net: round(x.net), avg: round(x.net / x.count) }))
    .sort((x, y) => Math.abs(y.net) - Math.abs(x.net) || y.count - x.count)
    .slice(0, limit);
}

/* ------------------------------------------- Asset Class & Calendar -- */

export type ClassCut = Readonly<{
  key: AssetClass;
  count: number;
  wins: number;
  winShare: number;
  net: number;
  avg: number;
}>;

export function assetClassCuts(trades: readonly ProTrade[]): readonly ClassCut[] {
  const out: ClassCut[] = [];
  for (const key of ["crypto", "hip3"] as const) {
    const list = trades.filter((t) => assetClassOf(t.coin) === key);
    if (!list.length) continue;
    const wins = list.filter((t) => t.net > EPS).length;
    const net = list.reduce((a, t) => a + t.net, 0);
    out.push({ key, count: list.length, wins, winShare: round(wins / list.length, 4), net: round(net), avg: round(net / list.length) });
  }
  return out;
}

export type CalendarCell = Readonly<{
  day: string | null;
  dayNum: number | null;
  count: number;
  net: number;
  rNet: number | null;
  costs: number;
  breaks: number;
  /** 0..1 intensity relative to the month's biggest day. */
  intensity: number;
}>;

export type CalendarWeek = Readonly<{
  week: number;
  cells: readonly CalendarCell[];
  count: number;
  net: number;
  rNet: number | null;
  wins: number;
}>;

export type CalendarMonth = Readonly<{
  year: number;
  month: number; // 0..11
  weeks: readonly CalendarWeek[];
  net: number;
  rNet: number | null;
  winDays: number;
  lossDays: number;
  tradeCount: number;
  maxAbsDay: number;
}>;

/**
 * Full calendar month split into Monday–Sunday rows WITH an 8th weekly summary column and proportional heatmap
 * intensity. Works in both USD and R-multiples.
 */
export function calendarMonth(args: Readonly<{
  year: number;
  month: number;
  days: readonly BookDay[];
  shown?: ReadonlyMap<string, Readonly<{ net: number; costs: number }>>;
  trades: readonly ProTrade[];
  broke?: ReadonlyMap<string, readonly string[]>;
  offset: DayOffset;
}>): CalendarMonth {
  const { year, month, days, shown, trades, broke, offset } = args;
  const byDay = new Map(days.map((d) => [d.day, d] as const));
  const extra = new Map<string, { breaks: number; rSum: number; rHas: boolean; wins: number }>();
  for (const t of trades) {
    const k = dayKeyOf(t.closedAt, offset);
    const cur = extra.get(k) ?? { breaks: 0, rSum: 0, rHas: false, wins: 0 };
    if (broke?.has(t.id)) cur.breaks += 1;
    if (t.net > EPS) cur.wins += 1;
    const r = rOf(t.net, t.plan?.riskUsd);
    if (r !== null) {
      cur.rSum += r;
      cur.rHas = true;
    }
    extra.set(k, cur);
  }
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const totalDays = new Date(year, month + 1, 0).getDate();
  const rawDays: Array<{ key: string; dayNum: number; count: number; net: number; rNet: number | null; costs: number; breaks: number; wins: number }> = [];
  let maxAbsDay = 0;
  for (let d = 1; d <= totalDays; d += 1) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const b = byDay.get(key);
    const ex = extra.get(key);
    const net = b ? (shown?.get(key)?.net ?? b.net) : 0;
    const costs = b ? (shown?.get(key)?.costs ?? b.costs) : 0;
    const count = b?.count ?? 0;
    if (count > 0) maxAbsDay = Math.max(maxAbsDay, Math.abs(net));
    rawDays.push({ key, dayNum: d, count, net: round(net), rNet: ex?.rHas ? round(ex.rSum, 2) : null, costs: round(costs), breaks: ex?.breaks ?? 0, wins: ex?.wins ?? 0 });
  }
  const scale = Math.max(0.01, maxAbsDay);
  const flat: CalendarCell[] = [
    ...Array.from({ length: lead }, (): CalendarCell => ({ day: null, dayNum: null, count: 0, net: 0, rNet: null, costs: 0, breaks: 0, intensity: 0 })),
    ...rawDays.map((r): CalendarCell => ({
      day: r.key,
      dayNum: r.dayNum,
      count: r.count,
      net: r.net,
      rNet: r.rNet,
      costs: r.costs,
      breaks: r.breaks,
      intensity: r.count > 0 ? Math.min(1, Math.max(0.18, Math.abs(r.net) / scale)) : 0,
    })),
  ];
  while (flat.length % 7 !== 0) flat.push({ day: null, dayNum: null, count: 0, net: 0, rNet: null, costs: 0, breaks: 0, intensity: 0 });
  const weeks: CalendarWeek[] = [];
  let monthNet = 0;
  let monthR = 0;
  let monthRHas = false;
  let winDays = 0;
  let lossDays = 0;
  let tradeCount = 0;
  for (let w = 0; w < flat.length; w += 7) {
    const slice = flat.slice(w, w + 7);
    let wNet = 0;
    let wCount = 0;
    let wWins = 0;
    let wR = 0;
    let wRHas = false;
    for (const c of slice) {
      if (c.count <= 0) continue;
      wNet += c.net;
      wCount += c.count;
      monthNet += c.net;
      tradeCount += c.count;
      if (c.net > EPS) {
        wWins += 1;
        winDays += 1;
      } else if (c.net < -EPS) {
        lossDays += 1;
      }
      if (c.rNet !== null) {
        wR += c.rNet;
        wRHas = true;
        monthR += c.rNet;
        monthRHas = true;
      }
    }
    weeks.push({ week: weeks.length + 1, cells: slice, count: wCount, net: round(wNet), rNet: wRHas ? round(wR, 2) : null, wins: wWins });
  }
  return { year, month, weeks, net: round(monthNet), rNet: monthRHas ? round(monthR, 2) : null, winDays, lossDays, tradeCount, maxAbsDay: round(maxAbsDay) };
}

/* ----------------------------------------------------- Playbook Stats -- */

export type PlaybookDef = Readonly<{
  id: string;
  name: string;
  tag: string;
  rules: readonly string[];
}>;

export type PlaybookMetrics = Readonly<{
  id: string;
  count: number;
  wins: number;
  winShare: number;
  net: number;
  avg: number;
  profitFactor: number | null;
  avgR: number | null;
  bestId: string | null;
  worstId: string | null;
}>;

export function playbookStats(playbooks: readonly PlaybookDef[], trades: readonly ProTrade[]): readonly PlaybookMetrics[] {
  return playbooks.map((pb) => {
    const list = trades.filter((t) => t.playbookId === pb.id || (pb.tag && t.tags.includes(pb.tag)));
    if (!list.length) {
      return { id: pb.id, count: 0, wins: 0, winShare: 0, net: 0, avg: 0, profitFactor: null, avgR: null, bestId: null, worstId: null };
    }
    const wins = list.filter((t) => t.net > EPS);
    const losses = list.filter((t) => t.net < -EPS);
    const grossWin = wins.reduce((a, t) => a + t.net, 0);
    const grossLoss = Math.abs(losses.reduce((a, t) => a + t.net, 0));
    const net = list.reduce((a, t) => a + t.net, 0);
    const rs = list.map((t) => rOf(t.net, t.plan?.riskUsd)).filter((v): v is number => v !== null);
    const sorted = [...list].sort((a, b) => b.net - a.net);
    return {
      id: pb.id,
      count: list.length,
      wins: wins.length,
      winShare: round(wins.length / list.length, 4),
      net: round(net),
      avg: round(net / list.length),
      profitFactor: grossLoss > EPS ? round(grossWin / grossLoss, 2) : null,
      avgR: rs.length ? round(rs.reduce((a, v) => a + v, 0) / rs.length, 2) : null,
      bestId: sorted[0]?.id ?? null,
      worstId: sorted[sorted.length - 1]?.id ?? null,
    };
  });
}

/** Suppress unused constant warnings while keeping DAY exported for helpers. */
export const PRO_DAY_MS = DAY;
