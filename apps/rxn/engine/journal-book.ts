/**
 * The trader journal's own counting: what one trade did on its way from the open to the close, what the price
 * did after it, what the plan said against what happened, and the figures of many trades at once. Every input is a fact
 * the venue or the practice account already wrote — fills, funding, bars, the stop and the take-profit orders with the
 * moments they stood — and nothing here guesses what is not there: a trade without a known risk has no R, a trade
 * without a stop or a target has no fact about them.
 *
 * - **The way of a trade** (`bookPath`): the net at each bar's close — what was realised, less every fee paid by then,
 *   with the funding paid or received by then, and what was still held valued at that close from its average entry —
 *   and the most it was in profit and in loss (`best`, `worst`) with the moment. On a bar where the position changed the
 *   bar's range is counted with what was held before and after its fills: a finer bar (a second's) says it closer, so a
 *   trade of a few minutes is counted from the seconds the terminal heard when they are there (`SECONDS_TRADE_MS`).
 * - **After the exit** (`afterExit`): how far the price went the trade's way after the close, and when a take-profit
 *   that stood until the close would have filled — and what the last part closed would have made there.
 * - **The cost to cover** (`breakEven`): how far the price had to move from the entry for the fees and the funding paid
 *   to be covered.
 * - **The plan against the facts** (`planFacts`): added past the plan's size, the stop moved nearer, to break-even (at
 *   the entry within `BREAKEVEN_NEAR`, or past it) or further, how the trade ended, and a loss past the plan's risk — each with its moment where it has one.
 * - **Many trades** (`bookSummary`): the share in profit, the average profit and loss, the profit for each dollar of
 *   loss, the deepest fall of the running result, the running result itself, each local day and the best and worst
 *   market.
 * - **Practice** (`practiceSources`): the practice account's lines as the sources `tradesOf` takes, so a Demo trade is a
 *   trade of the same journal, counted the same way.
 *
 * Pure: no clock, no network, no store. Relative imports only: `node --test` imports this module directly.
 */

import { dayBounds, type DayOffset } from "./day-limit.ts";
import { PLAN } from "./plan.ts";
import type { TradeSource } from "./journal-trades.ts";

export type BookSide = "long" | "short";

/** A bar: its start (ms), open, high, low, close, and its volume in the base asset where the source gives one. */
export type BookBar = readonly [t: number, o: number, h: number, l: number, c: number, v?: number];

/** One fill of the trade's market, in time order: coins above zero, the whole fee in dollars (below zero — a rebate). */
/**
 * One fill of a trade. `pnl` — the venue's own price result of it, as it credited the account (Hyperliquid's
 * `closedPnl`; 0 for an open or an add): the venue rounds the entry it keeps, so over many adds its result can stand a few
 * cents off the prices' own. Where every fill carries it, the trade's result is the venue's.
 */
export type BookFill = Readonly<{ t: number; px: number; sz: number; side: "buy" | "sell"; fee: number; pnl?: number }>;

/** A funding payment on the trade: received above zero, paid below. */
export type BookFunding = Readonly<{ t: number; usdc: number }>;

/** A stop or a take-profit over the trade, from the moment it stood to the moment it went (filled, cancelled, closed). */
export type BookLevel = Readonly<{ kind: "stop" | "take-profit"; px: number; from: number; to: number }>;

/** How the trade ended. */
export type BookEnd = "close" | "stop" | "take-profit" | "liquidation";

/** A trade shorter than this is kept and counted from second bars too, when the terminal heard them. */
export const SECONDS_TRADE_MS = 15 * 60_000;
/** The seconds kept around such a trade: this long before the open and after the close. */
export const SECONDS_PAD_MS = 2 * 60_000;

/** The span of seconds kept for a trade, or null — a trade too long for seconds, or one still open. */
export function secondsSpan(openedAt: number, closedAt: number | null): Readonly<{ from: number; to: number }> | null {
  if (closedAt === null || !(closedAt >= openedAt) || closedAt - openedAt >= SECONDS_TRADE_MS) return null;
  return { from: Math.floor((openedAt - SECONDS_PAD_MS) / 1_000) * 1_000, to: Math.ceil((closedAt + SECONDS_PAD_MS) / 1_000) * 1_000 };
}

const EPS = 1e-9;
const round = (n: number, digits = 2) => {
  const r = Number(n.toFixed(digits));
  return Object.is(r, -0) ? 0 : r;
};

/* ---------------------------------------------------------- the way -- */

/** A moment of the trade's way: the net in dollars, and when. */
export type BookPoint = Readonly<{ usd: number; at: number }>;

export type BookPath = Readonly<{
  /** The net at each bar's close, aligned with the bars given; before the open — 0, after the close — the net. */
  frames: readonly number[];
  /** The most the trade was in profit and in loss on its way, after the fees paid by then; null — no bar held it. */
  best: BookPoint | null;
  worst: BookPoint | null;
  /** The trade's own figures from its fills: price result, fees (paid — above zero), funding (received — above zero), net. */
  price: number;
  fees: number;
  funding: number;
  net: number;
  /** The most held, in coins; the average entry and exit; the coins of the last fill that reduced the position. */
  peak: number;
  entry: number | null;
  exit: number | null;
  lastClose: number;
  /** When the position first grew past its opening fill: the first add; null — none. */
  addedAt: number | null;
}>;

type Held = { pos: number; avg: number; realised: number; fees: number; funding: number };

const valueAt = (s: Held, px: number) => s.realised - s.fees + s.funding + s.pos * (px - s.avg);

/** One fill on what is held: an open or an add moves the average; a reduce realises at it. A part past zero is not this trade's. */
function apply(s: Held, f: BookFill): Readonly<{ reduced: number; added: boolean }> {
  const q = f.side === "buy" ? f.sz : -f.sz;
  if (Math.abs(s.pos) < EPS || Math.sign(q) === Math.sign(s.pos)) {
    const added = Math.abs(s.pos) >= EPS;
    s.avg = (s.avg * Math.abs(s.pos) + f.px * Math.abs(q)) / (Math.abs(s.pos) + Math.abs(q));
    s.pos += q;
    s.fees += f.fee;
    return { reduced: 0, added };
  }
  const closing = Math.min(Math.abs(q), Math.abs(s.pos));
  s.realised += (f.px - s.avg) * closing * Math.sign(s.pos);
  s.fees += f.fee * (closing / Math.abs(q));
  s.pos -= Math.sign(s.pos) * closing;
  if (Math.abs(s.pos) < EPS) s.pos = 0;
  return { reduced: closing, added: false };
}

/**
 * The way of one trade over the bars given (`grain` — a bar's length in ms): the fills from its opening fill to the one
 * that brought it back to flat, the funding paid while it was open. Fills after the trade went flat are not its own.
 */
export function bookPath(input: Readonly<{ fills: readonly BookFill[]; funding?: readonly BookFunding[]; bars: readonly BookBar[]; grain: number }>): BookPath {
  const fills = [...input.fills].sort((a, b) => a.t - b.t);
  const funding = [...(input.funding ?? [])].sort((a, b) => a.t - b.t);
  /* The trade's own fills: from the first to the one that brought it back to flat. */
  const own: BookFill[] = [];
  {
    const probe: Held = { pos: 0, avg: 0, realised: 0, fees: 0, funding: 0 };
    for (const f of fills) {
      own.push(f);
      apply(probe, f);
      if (probe.pos === 0) break;
    }
  }
  const openedAt = own[0]?.t ?? Number.POSITIVE_INFINITY;
  const flatAt = own.length ? own[own.length - 1]!.t : Number.NEGATIVE_INFINITY;
  const s: Held = { pos: 0, avg: 0, realised: 0, fees: 0, funding: 0 };
  const take = (f: BookFill) => void apply(s, f);
  const pay = (p: BookFunding) => {
    if (p.t > openedAt && p.t <= flatAt) s.funding += p.usdc;
  };
  let k = 0;
  let j = 0;
  let best: BookPoint | null = null;
  let worst: BookPoint | null = null;
  const seen = (usd: number, at: number) => {
    if (!best || usd > best.usd + EPS) best = { usd, at };
    if (!worst || usd < worst.usd - EPS) worst = { usd, at };
  };
  const frames: number[] = [];
  for (const [t, , h, l, c] of input.bars) {
    const end = t + input.grain;
    const before = { ...s };
    const changed = k < own.length && own[k]!.t < end;
    while (k < own.length && own[k]!.t < end) {
      const f = own[k++]!;
      while (j < funding.length && funding[j]!.t <= f.t) pay(funding[j++]!);
      take(f);
      if (f.t >= openedAt) seen(valueAt(s, f.px), Math.max(t, Math.floor(f.t / input.grain) * input.grain));
    }
    while (j < funding.length && funding[j]!.t < end) pay(funding[j++]!);
    const states = changed ? [before, s] : [s];
    for (const st of states) {
      if (st.pos === 0) continue;
      seen(valueAt(st, h), t);
      seen(valueAt(st, l), t);
    }
    frames.push(round(valueAt(s, c), 4));
  }
  /* Whatever the bars held, the trade's own figures are its fills'. */
  const all: Held = { pos: 0, avg: 0, realised: 0, fees: 0, funding: 0 };
  let peak = 0;
  let entry: number | null = null;
  let closeValue = 0;
  let closeSize = 0;
  let lastClose = 0;
  let addedAt: number | null = null;
  for (const f of own) {
    const { reduced, added } = apply(all, f);
    if (added && addedAt === null) addedAt = f.t;
    if (reduced > 0) {
      closeValue += f.px * reduced;
      closeSize += reduced;
      lastClose = reduced;
    }
    if (Math.abs(all.pos) > peak) {
      peak = Math.abs(all.pos);
      entry = all.avg;
    }
  }
  for (const p of funding) if (p.t > openedAt && p.t <= flatAt) all.funding += p.usdc;
  /* The money the venue credited, where every fill says it; the prices' own result otherwise. */
  const venue = own.length && own.every((f) => f.pnl !== undefined) ? own.reduce((a, f) => a + f.pnl!, 0) : null;
  const price = venue ?? all.realised;
  const net = price - all.fees + all.funding;
  if (all.pos === 0 && own.length) for (let i = 0; i < frames.length; i += 1) if (input.bars[i]![0] + input.grain > flatAt) frames[i] = round(net, 4);
  const pt = (p: BookPoint | null): BookPoint | null => (p ? { usd: round(p.usd, 2), at: p.at } : null);
  return {
    frames,
    best: pt(best),
    worst: pt(worst),
    price: round(price, 4),
    fees: round(all.fees, 4),
    funding: round(all.funding, 4),
    net: round(net, 4),
    peak,
    entry,
    exit: closeSize > 0 ? closeValue / closeSize : null,
    lastClose,
    addedAt,
  };
}

/** What one fill did to the trade: opened it, added, closed a part, or closed it. */
export type BookFillKind = "open" | "add" | "reduce" | "close";

/** One fill of the trade as its card lists it: what it did, and the result it realised (before its fee; 0 for an open or an add) — the venue's where the fill carries it. */
export type BookFillRow = Readonly<{ t: number; side: "buy" | "sell"; sz: number; px: number; fee: number; kind: BookFillKind; realised: number }>;

/** The trade's own fills, each with what it did and what it realised from the average entry then. */
export function fillRows(fills: readonly BookFill[]): readonly BookFillRow[] {
  const s: Held = { pos: 0, avg: 0, realised: 0, fees: 0, funding: 0 };
  const out: BookFillRow[] = [];
  for (const f of [...fills].sort((a, b) => a.t - b.t)) {
    const was = s.pos;
    const before = s.realised;
    const { reduced } = apply(s, f);
    const kind: BookFillKind = reduced > 0 ? (s.pos === 0 ? "close" : "reduce") : Math.abs(was) < EPS ? "open" : "add";
    out.push({ t: f.t, side: f.side, sz: reduced > 0 ? reduced : f.sz, px: f.px, fee: reduced > 0 ? f.fee * (reduced / f.sz) : f.fee, kind, realised: round(f.pnl ?? s.realised - before, 4) });
    if (s.pos === 0) break;
  }
  return out;
}

/**
 * Parts of a sum as a page shows them, in cents, that add up to the sum shown: each part rounded, then the cents the
 * rounding lost or gained given to the parts it moved most — so «−5.98 − 2.03 − 0.90» never stands over «−8.90».
 */
export function centsThatSum(parts: readonly number[], total: number): readonly number[] {
  const cents = parts.map((p) => p * 100);
  const shown = cents.map((c) => Math.round(c));
  let gap = Math.round(total * 100) - shown.reduce((a, b) => a + b, 0);
  const order = cents.map((c, i) => [c - shown[i]!, i] as const);
  while (gap !== 0 && order.length) {
    order.sort((a, b) => (gap > 0 ? b[0] - a[0] : a[0] - b[0]));
    const [, i] = order.shift()!;
    shown[i] = shown[i]! + Math.sign(gap);
    gap -= Math.sign(gap);
  }
  return shown.map((c) => c / 100);
}

/** A result in the units of the trade's risk; null — no risk known. */
export { rOf } from "./r-multiple.ts";

/** The share of the most the trade was in profit that it kept; null — it never was in profit, or ended in none. */
export const keptShare = (net: number, best: BookPoint | null): number | null => (best && best.usd > EPS && net > 0 ? Math.min(1, round(net / best.usd, 4)) : null);

/* ------------------------------------------------------- after exit -- */

export type AfterExit = Readonly<{
  /** The furthest the price went the trade's way in the bars after the close, and when; null — no bar after it. */
  furthest: Readonly<{ px: number; at: number }> | null;
  /** What the last part closed would have made more had it been held to there (below zero — the price turned). */
  furtherUsd: number | null;
  /** A take-profit that stood to the close and was not reached: when the price got there after, and what it would have made. */
  target: Readonly<{ px: number; at: number; usd: number }> | null;
  /** The stop that stood to the close was hit after it before that take-profit would have been: the close kept money. */
  stopFirst: boolean;
}>;

/**
 * What the price did after the close, in the bars after it: how far it went the trade's way, and whether the take-profit
 * that stood until the close would have filled — and when, and what the last part closed would have made — or the stop
 * that stood would have filled first.
 */
export function afterExit(input: Readonly<{ side: BookSide; closedAt: number; exit: number; lastClose: number; bars: readonly BookBar[]; grain: number; levels?: readonly BookLevel[] }>): AfterExit {
  const dir = input.side === "long" ? 1 : -1;
  const after = input.bars.filter(([t]) => t >= Math.floor(input.closedAt / input.grain) * input.grain + input.grain);
  let furthest: AfterExit["furthest"] = null;
  for (const [t, , h, l] of after) {
    const px = dir > 0 ? h : l;
    if (!furthest || (px - furthest.px) * dir > 0) furthest = { px, at: t };
  }
  const standing = (kind: BookLevel["kind"]) =>
    (input.levels ?? [])
      .filter((v) => v.kind === kind && v.to >= input.closedAt - 1 && v.from <= input.closedAt)
      .sort((a, b) => b.from - a.from)[0] ?? null;
  const tp = standing("take-profit");
  const stop = standing("stop");
  const reach = (px: number, way: 1 | -1) => after.find(([, , h, l]) => (way * dir > 0 ? (dir > 0 ? h >= px : l <= px) : dir > 0 ? l <= px : h >= px))?.[0] ?? null;
  let target: AfterExit["target"] = null;
  let stopFirst = false;
  if (tp && (tp.px - input.exit) * dir > EPS) {
    const at = reach(tp.px, 1);
    const stopAt = stop ? reach(stop.px, -1) : null;
    if (stopAt !== null && (at === null || stopAt <= at)) stopFirst = true;
    else if (at !== null) target = { px: tp.px, at, usd: round((tp.px - input.exit) * dir * input.lastClose, 2) };
  }
  return { furthest, furtherUsd: furthest && input.lastClose > 0 ? round((furthest.px - input.exit) * dir * input.lastClose, 2) : null, target, stopFirst };
}

/** How far the price had to move from the entry for the fees and the funding paid to be covered: in price and in percent. */
export function breakEven(input: Readonly<{ fees: number; funding: number; peak: number; entry: number | null }>): Readonly<{ move: number; pct: number }> | null {
  if (!(input.peak > EPS) || input.entry === null || !(input.entry > 0)) return null;
  const cost = Math.max(0, input.fees - input.funding);
  const move = cost / input.peak;
  return { move, pct: round((move / input.entry) * 100, 4) };
}

/* --------------------------------------------------- plan and facts -- */

/** The plan as the journal weighs it: its stop and target, its size and lot, what it risked. */
export type BookPlan = Readonly<{ stop: number; target: number | null; size: number; lot: number; riskUsd: number }>;

export type BookFactCode =
  | "NO_PLAN"
  | "ADDED"
  | "STOP_NEARER"
  | "STOP_BREAKEVEN"
  | "STOP_FURTHER"
  | "EXIT_STOP"
  | "EXIT_TARGET"
  | "EXIT_LIQUIDATION"
  | "EXIT_EARLY"
  | "EXIT_HAND"
  | "LOSS_OVER_RISK";

export type BookFact = Readonly<{ code: BookFactCode; at: number | null; px: number | null; from: number | null }>;

/** A loss past this many times the plan's risk breaks the plan (the slippage of a stop is not a break): the plan's own measure. */
export const LOSS_OVER_RISK = PLAN.brokenLoss;
/** A stop this close to the entry, as a share of it, stands at break-even: a person sets it at the entry by eye. */
export const BREAKEVEN_NEAR = 0.0005;

/**
 * The facts of a trade against its plan, in time order: an add past the plan's size; each move of the stop — nearer to
 * the price, to the entry or past it (break-even), or further from it; how it ended — by the stop, the take-profit, the
 * venue's liquidation, by hand while a take-profit still stood (early), or by hand; and a loss past the plan's risk.
 * No plan — that fact first, and the rest as the orders say them.
 */
export function planFacts(input: Readonly<{ side: BookSide; entry: number | null; plan: BookPlan | null; peak: number; net: number; end: BookEnd; closedAt: number; addedAt: number | null; levels: readonly BookLevel[] }>): readonly BookFact[] {
  const dir = input.side === "long" ? 1 : -1;
  const out: BookFact[] = [];
  if (!input.plan) out.push({ code: "NO_PLAN", at: null, px: null, from: null });
  if (input.plan && input.addedAt !== null && input.peak > input.plan.size + input.plan.lot / 2) out.push({ code: "ADDED", at: input.addedAt, px: null, from: null });
  const stops = input.levels.filter((v) => v.kind === "stop").sort((a, b) => a.from - b.from);
  for (let i = 1; i < stops.length; i += 1) {
    const was = stops[i - 1]!.px;
    const now = stops[i]!.px;
    if (Math.abs(now - was) < EPS) continue;
    const nearer = (now - was) * dir > 0;
    const code: BookFactCode = !nearer ? "STOP_FURTHER" : input.entry !== null && (now - input.entry) * dir >= -input.entry * BREAKEVEN_NEAR ? "STOP_BREAKEVEN" : "STOP_NEARER";
    out.push({ code, at: stops[i]!.from, px: now, from: was });
  }
  const tpStood = input.levels.some((v) => v.kind === "take-profit" && v.to >= input.closedAt - 1 && v.from <= input.closedAt);
  const end: BookFactCode = input.end === "stop" ? "EXIT_STOP" : input.end === "take-profit" ? "EXIT_TARGET" : input.end === "liquidation" ? "EXIT_LIQUIDATION" : tpStood ? "EXIT_EARLY" : "EXIT_HAND";
  out.push({ code: end, at: input.closedAt, px: null, from: null });
  if (input.plan && input.net < -input.plan.riskUsd * LOSS_OVER_RISK - EPS) out.push({ code: "LOSS_OVER_RISK", at: input.closedAt, px: null, from: null });
  return out.sort((a, b) => (a.at ?? -Infinity) - (b.at ?? -Infinity));
}

/* ------------------------------------------------------ many trades -- */

/** What the summary reads of a closed trade. */
export type BookRow = Readonly<{ coin: string; closedAt: number; net: number; fees: number; funding: number }>;

export type BookDay = Readonly<{ day: string; since: number; count: number; net: number; costs: number }>;

export type BookSummary = Readonly<{
  count: number;
  wins: number;
  losses: number;
  /** Wins out of all trades; null — none. */
  winShare: number | null;
  avgWin: number | null;
  /** Below zero. */
  avgLoss: number | null;
  /** The profit for each dollar of loss; null — no loss yet. */
  perLoss: number | null;
  net: number;
  /** Fees paid (above zero) and funding (received — above zero). */
  fees: number;
  funding: number;
  /** The deepest fall of the running result from its high, from the period's start (at or below zero). */
  drawdown: number;
  /** The running result, after each trade in the order they closed. */
  curve: readonly BookPoint[];
  /** Each local day with a trade, the newest first: the trades, their net and what they cost. */
  days: readonly BookDay[];
  /** The market that made the most and the one that lost the most; null — none. */
  bestCoin: Readonly<{ coin: string; net: number }> | null;
  worstCoin: Readonly<{ coin: string; net: number }> | null;
}>;

/** A local date as `yyyy-mm-dd`, by the device's offset at that moment. */
export function dayKeyOf(at: number, offset: DayOffset): string {
  const minutes = typeof offset === "function" ? offset(at) : offset;
  return new Date(at - minutes * 60_000).toISOString().slice(0, 10);
}

/** The figures of the closed trades given: the period's, as the page chose it. */
export function bookSummary(rows: readonly BookRow[], offset: DayOffset): BookSummary {
  const closed = [...rows].filter((r) => Number.isFinite(r.net)).sort((a, b) => a.closedAt - b.closedAt);
  const wins = closed.filter((r) => r.net > EPS);
  const losses = closed.filter((r) => r.net < -EPS);
  const sum = (xs: readonly BookRow[], f: (r: BookRow) => number) => xs.reduce((s, r) => s + f(r), 0);
  const grossWin = sum(wins, (r) => r.net);
  const grossLoss = sum(losses, (r) => r.net);
  let run = 0;
  let high = 0;
  let drawdown = 0;
  const curve: BookPoint[] = [];
  for (const r of closed) {
    run += r.net;
    high = Math.max(high, run);
    drawdown = Math.min(drawdown, run - high);
    curve.push({ usd: round(run, 2), at: r.closedAt });
  }
  const days = new Map<string, { since: number; count: number; net: number; costs: number }>();
  for (const r of closed) {
    const day = dayKeyOf(r.closedAt, offset);
    const d = days.get(day) ?? { since: dayBounds(r.closedAt, offset).since, count: 0, net: 0, costs: 0 };
    d.count += 1;
    d.net += r.net;
    d.costs += r.fees - r.funding;
    days.set(day, d);
  }
  const coins = new Map<string, number>();
  for (const r of closed) coins.set(r.coin, (coins.get(r.coin) ?? 0) + r.net);
  const byNet = [...coins].sort((a, b) => b[1] - a[1]);
  const top = byNet[0];
  const bottom = byNet[byNet.length - 1];
  return {
    count: closed.length,
    wins: wins.length,
    losses: losses.length,
    winShare: closed.length ? round(wins.length / closed.length, 4) : null,
    avgWin: wins.length ? round(grossWin / wins.length, 2) : null,
    avgLoss: losses.length ? round(grossLoss / losses.length, 2) : null,
    perLoss: losses.length && grossLoss < -EPS ? round(grossWin / -grossLoss, 2) : null,
    net: round(sum(closed, (r) => r.net), 2),
    fees: round(sum(closed, (r) => r.fees), 2),
    funding: round(sum(closed, (r) => r.funding), 2),
    drawdown: round(drawdown, 2),
    curve,
    days: [...days]
      .map(([day, d]) => ({ day, since: d.since, count: d.count, net: round(d.net, 2), costs: round(d.costs, 2) }))
      .sort((a, b) => b.since - a.since),
    bestCoin: top && top[1] > EPS ? { coin: top[0], net: round(top[1], 2) } : null,
    worstCoin: bottom && bottom[1] < -EPS ? { coin: bottom[0], net: round(bottom[1], 2) } : null,
  };
}

/* --------------------------------------------------------- practice -- */

/** A line of the practice account's journal as the journal reads it: numbers as decimal strings, as it keeps them. */
export type PracticeLine = Readonly<{
  id: string;
  coin: string;
  t: number;
  what: string;
  side: "buy" | "sell" | null;
  price: string | null;
  size: string | null;
  fee: string;
  /** The result realised before the fee; for funding, what was received (below zero — paid). */
  realised: string;
  /** The position after the line, signed. */
  after: string;
}>;

const n = (v: string | null | undefined) => (typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN);

/**
 * A trade's figures over all its fills and payments, as they were counted before a kept list was cut to its ends: how
 * many there were, the result before costs, the fees, the funding, the most held, the average entry and exit.
 */
export type BookSums = Readonly<{ fills: number; price: number; fees: number; payments: number; funding: number; peak: number; entry: number | null; exit: number | null }>;

export function bookSums(fills: readonly BookFill[], funding: readonly BookFunding[]): BookSums {
  const p = bookPath({ fills, funding, bars: [], grain: 60_000 });
  return { fills: fills.length, price: p.price, fees: p.fees, payments: funding.length, funding: p.funding, peak: p.peak, entry: p.entry, exit: p.exit };
}

/** The sums of the fills from one count, of the funding from another: each from the copy whose list was taken. */
export const joinSums = (fills: BookSums, funding: BookSums): BookSums => ({ ...fills, payments: funding.payments, funding: funding.funding });

/**
 * A kept trade's money: from its fills and payments — or, where a list was cut to its ends, from the sums counted over
 * all of them (`cut`) — and its funding only where every hour of it was read (`funded`); else none, the result after fees
 * only, as the card and the list say.
 */
export function keptMoney(input: Readonly<{ fills: readonly BookFill[]; funding: readonly BookFunding[]; sums: BookSums | null; funded: boolean }>): Readonly<{ price: number; fees: number; funding: number; net: number; peak: number; entry: number | null; exit: number | null; cut: boolean }> {
  const own = bookSums(input.fills, input.funding);
  const cut = !!input.sums && (input.sums.fills > input.fills.length || input.sums.payments > input.funding.length);
  const from = cut ? input.sums! : own;
  const funding = input.funded ? from.funding : 0;
  return { price: from.price, fees: from.fees, funding, net: round(from.price - from.fees + funding, 4), peak: from.peak, entry: from.entry, exit: from.exit, cut };
}

/** The cents of a list shown under its sum: a whole list in cents that add up to it (`centsThatSum`); a list cut to its ends, each as it is. */
export const listCents = (parts: readonly number[], total: number, whole: boolean): readonly number[] => (whole ? centsThatSum(parts, total) : parts.map((p) => Math.round(p * 100) / 100));

/** What the costs took of the money the period made before them, in whole percent; null — the period made none. */
export const feeShare = (net: number, fees: number): number | null => (net > 0 && fees > 0 ? Math.round((fees / (net + fees)) * 100) : null);

/**
 * A trade's mark in the list: no plan; with a plan — grown past its size. Where a trade was opened is not guessed: a fee
 * of no app is also RXN's own post-only order or TWAP slice.
 */
export type PlanMark = "noPlan" | "added" | null;

export function planMark(input: Readonly<{ plan: Readonly<{ size: number; lot: number }> | null; peak: number }>): PlanMark {
  if (input.plan === null) return "noPlan";
  return input.peak > input.plan.size + input.plan.lot / 2 ? "added" : null;
}

/** Whether the stop was ever moved further from the price than it stood: away from the trade's side. */
export function stopMovedFurther(side: BookSide, levels: readonly BookLevel[]): boolean {
  const dir = side === "long" ? 1 : -1;
  return levels
    .filter((l) => l.kind === "stop")
    .sort((a, b) => a.from - b.from)
    .some((l, i, all) => i > 0 && (l.px - all[i - 1]!.px) * dir < -EPS);
}

/**
 * A practice trade's own fills and funding, from the lines `tradesOf` gave it: a line that crosses zero is two — the part
 * that closes the position before it is the trade it closes, the part that opens the next is the trade it opens — each
 * with its share of the fee; every payment of the trade as it was paid.
 */
export function practiceTradeFills(trade: Readonly<{ side: BookSide; openedAt: number; entries: Iterable<string> }>, lines: ReadonlyMap<string, PracticeLine>): Readonly<{ fills: readonly BookFill[]; funding: readonly BookFunding[] }> {
  const fills: BookFill[] = [];
  const funding: BookFunding[] = [];
  const own = trade.side === "long" ? 1 : -1;
  for (const id of trade.entries) {
    const l = lines.get(id);
    if (!l) continue;
    if (l.what === "funding") {
      const usdc = n(l.realised);
      if (Number.isFinite(usdc)) funding.push({ t: l.t, usdc });
      continue;
    }
    const size = n(l.size);
    const price = n(l.price);
    const fee = n(l.fee);
    const after = n(l.after);
    if (!l.side || !(size > 0) || !(price > 0)) continue;
    const start = Number.isFinite(after) ? after - (l.side === "buy" ? size : -size) : Number.NaN;
    const flips = Math.abs(start) > EPS && Math.abs(after) > EPS && Math.sign(start) !== Math.sign(after);
    /* Of a flip: the part that opens this trade, or the part that closes it. */
    const part = !flips ? size : Math.sign(after) === own && l.t === trade.openedAt ? Math.abs(after) : Math.abs(start);
    fills.push({ t: l.t, px: price, sz: part, side: l.side, fee: (Number.isFinite(fee) ? fee : 0) * (part / size) });
  }
  return { fills, funding };
}

/**
 * The practice account's lines as the sources of `tradesOf` (`journal-trades.ts`): each fill with where the position
 * stood before it (its `after` less its own size), its fee — practice has one fee, counted as the venue's — and its
 * result; each funding line as a payment. A rejected order and a line that does not read are none.
 */
export function practiceSources(lines: readonly PracticeLine[]): readonly TradeSource[] {
  const out: TradeSource[] = [];
  let seq = 0;
  for (const line of [...lines].sort((a, b) => a.t - b.t)) {
    seq += 1;
    if (line.what === "rejected") continue;
    const after = n(line.after);
    if (line.what === "funding") {
      const usdc = n(line.realised);
      if (Number.isFinite(usdc)) out.push({ id: line.id, at: line.t, perps: { type: "funding", coin: line.coin, usdc, size: Number.isFinite(after) ? after : 0, rate: null } });
      continue;
    }
    const size = n(line.size);
    const price = n(line.price);
    const fee = n(line.fee);
    if (!line.side || !(size > 0) || !(price > 0) || !Number.isFinite(after)) continue;
    const signed = line.side === "buy" ? size : -size;
    const start = after - signed;
    const opening = Math.abs(start) < EPS || Math.sign(start) === Math.sign(signed);
    const direction = `${opening ? "Open" : "Close"} ${(opening ? Math.sign(signed) : Math.sign(start)) > 0 ? "Long" : "Short"}`;
    out.push({
      id: line.id,
      at: line.t,
      perps: { type: "fill", coin: line.coin, side: line.side, direction, size, price, startPosition: Math.abs(start) < EPS ? 0 : start, feeHyperliquid: Number.isFinite(fee) ? fee : 0, feeRyntra: 0, closedPnl: Number.isFinite(n(line.realised)) ? n(line.realised) : 0, orderId: seq, tradeId: seq },
    });
  }
  return out;
}
