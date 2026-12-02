/**
 * The grid leads its own range. When the price leaves it, the grid neither stops nor waits for a
 * person: it lays the range again around the new price, inside the mandate the person signed at the start — the same
 * orders of the same dollars, the same loss ceiling for all ranges together, the stop a step past the range. Practice,
 * the live grid (`lib/trading/algo/grid-store.ts`, behind `RXN_GRID_FOLLOW`) and the desktop executor call the
 * one function here, `gridFollow`: the state and the price now in, one action and the next state out.
 *
 * - **Out of the far end** (a long grid above its range, a short one below): the grid holds nothing there — every pair
 *   closed on the way. Once the price has stayed past that end for the pause, the range moves around it: the same lines,
 *   spacing and width, the same dollars an order, the same number of orders at most, the same loss ceiling.
 * - **Out at the stop** (a long grid below, a short one above): the stop goes first, at once — every order off and what
 *   the grid holds closed at the market, reduce-only. A new range comes after the pause, and only if the loss ceiling has
 *   anything left. Nothing left, or too little for one order: the grid ends.
 * - **Every new range only from what is left** of the loss ceiling, whichever way the price left: its largest position
 *   cut, order by order, until its worst case (to its own stop line, the fees, a gap, a day of funding) fits that
 *   leftover. A range cut after a stop stays cut at the far end while the loss is not won back. At a leverage whose
 *   liquidation comes before the stop line (`grid-liquidation.ts`) the stop never fires: the worst is then the
 *   margin of the orders filled by then, the fees to open in and the funding — of every way the price can run through the
 *   new range from where it is, the one that loses the most.
 * - **Only its own**: it closes what its own slots hold and no more, and once it
 *   is flat after a close it asked for — or its own slots are counted at nothing with nothing of it resting — a position on
 *   its market is someone else's: it ends (`OUTSIDE`) and closes none of it. A move waits for its own slots to be flat —
 *   its close counted — as well as the account, and for its close read whole in its fills (`settled`).
 * - **Its loss limit inside a range** closes what it holds too, at once, as the stop does — then it ends (`LOSS`).
 * - **Against the saw** (the price back and forth over the line): the far end moves only after the price has stayed past
 *   it for `pauseMs` — a poke that comes back is no exit; after a stop the new range waits as long. Moves in any 24 hours
 *   are capped (`perDay`): at the cap the grid waits where it is and says until when; the stop still goes at once.
 * - **Every move is a row** (`FollowMove`): when, which way, whether the stop went first, the range before and after, the
 *   loss still allowed and the share of the budget it holds — kept on the grid, said on its panel in one sentence.
 *
 * What a grid's lines are is the app's (`lib/trading/algo/grid.ts`, handed in as `FollowRules`): the engine imports
 * nothing of the app. The worst case is the engine's own (`mandate.ts`, `entriesRisk`, `fundingAllowance`). The margin
 * floor inside a range stays the grid's own stop (`gridStopReason`); its loss limit there is this one's: what it holds is
 * closed first. Pure. Relative imports only: `node --test` imports this directly.
 */

import { gridWorst } from "./grid-liquidation.ts";
import { entriesRisk, fundingAllowance, gridEntries } from "./mandate.ts";
import { wirePrice } from "./market.ts";

/** The rules a grid follows its range by when the mandate names none. */
export const GRID_RANGE = {
  /** How long the price stays past the far end before the range moves; after a stop, how long the new range waits. */
  pauseMs: 15 * 60_000,
  /** Moves in any 24 hours at most. */
  perDay: 6,
  dayMs: 24 * 3_600_000,
  /** The moves a grid keeps written down, newest last: what its panel and journal show. */
  kept: 50,
  /** The hours of funding a new range's worst case counts against its whole position: a day — the span its moves are capped over. */
  fundingHours: 24,
} as const;

export type FollowSide = "long" | "short";
export type FollowSpacing = "arithmetic" | "geometric";
export type FollowRange = Readonly<{ lower: number; upper: number }>;

/** A grid's plan as the app lays it out (`lib/trading/algo/grid.ts`, `GridPlan`): the fields the engine counts from. */
export type FollowPlan = Readonly<{ side: FollowSide; lines: readonly number[]; size: number; cap: number; szDecimals: number; stopBelow: number; stopAbove: number }>;

/** The app's own arithmetic: the grid laid out on a range around the price, or null when it cannot be. `cap` — coins at most; null — every slot. */
export type FollowRules<P extends FollowPlan> = Readonly<{ plan(range: FollowRange & Readonly<{ cap: number | null }>, price: number): P | null }>;

/** What the person signed at the start, and every range keeps. */
export type FollowTerms = Readonly<{
  side: FollowSide;
  spacing: FollowSpacing;
  /** The range's half-width as a share of its middle: (upper − lower) / (upper + lower). */
  width: number;
  /** Orders the grid may hold filled at once: the first range's cap in orders. */
  slots: number;
  /** Dollars each opening order is worth at least, at its own price: every range the same. */
  perOrderUsd: number;
  /** The loss the grid stops at, every range together, in dollars. */
  maxLoss: number;
  /** One fill's whole fee, as fractions: an order that rests, and the stop's close at the market. */
  rates: Readonly<{ maker: number; taker: number }>;
  pauseMs: number;
  perDay: number;
  /**
   * The leverage it runs at, isolated, and the market's own maximum: a new range's worst counts where its whole
   * position is liquidated. Left out (terms kept before) — the worst is counted to the stop alone.
   */
  leverage?: number;
  maxLeverage?: number;
}>;

/** One move of the range: the journal's row and the panel's sentence. */
export type FollowMove = Readonly<{
  at: number;
  /** The way the price left: `up` or `down`. */
  way: "up" | "down";
  /** The stop closed what the grid held before the move (the price left on the stop's side). */
  stopped: boolean;
  from: FollowRange;
  to: FollowRange;
  /** The loss still allowed when the new range began, every range together, in dollars. */
  lossLeft: number;
  /** The new range's orders at most, and the budget's: the same — or fewer, cut to fit what is left of the loss. */
  orders: number;
  of: number;
  /** `orders` of `of`: 1 — the same; below — cut. */
  share: number;
}>;

export type FollowState = Readonly<{
  /** When the price was first seen past the far end, still there; null — inside. */
  outside: number | null;
  /** When the grid asked to take its orders off and close what it holds, for a move; null — it has not. */
  closing: number | null;
  /** When the stop went: the new range waits for the pause from here; null — no stop under way. */
  stopped: number | null;
  /**
   * When the grid was first seen flat and clear after the close it asked for: a position on its market from then on is
   * not its own — it ends (`OUTSIDE`) and closes none of it; null — not flat yet, or no close asked.
   */
  flat: number | null;
  /** When its result reached its loss limit inside a range: what it holds closed, then it ends (`LOSS`); null — not. */
  lost: number | null;
  /** The last moves, oldest first (`GRID_RANGE.kept` at most), and how many in all. */
  moves: readonly FollowMove[];
  count: number;
}>;

/** What the grid reads now. */
export type FollowTick = Readonly<{
  now: number;
  /** The price: the mark live, the last price on paper, a candle's close on history. */
  price: number | null;
  /** A candle's low and high, on history: the stop reads the one past its line. The price, when none. */
  low?: number | null;
  high?: number | null;
  /** The grid's whole result so far, every range: closed pairs, what left outside, the open position, funding, less every fee. */
  net: number;
  /** Coins the account holds on its market now, unsigned, and the grid's orders still resting. */
  held: number;
  resting: number;
  /**
   * Coins the grid's own slots hold, unsigned, as counted from its fills: a move waits until they are none — its close
   * counted, not only gone from the account. Null — its fills not read since it went flat on the account: no move on a
   * guess. Left out (history, where the position is the grid's alone) — `held` stands for it.
   */
  own?: number | null;
  /**
   * Its own closes read whole in its fills — their fees and result counted. False: the close is not over yet, and no new
   * range comes until it is. Left out (paper, history, where every fill is known at once) — read.
   */
  settled?: boolean;
  /** The market's funding an hour now, as a fraction (above zero — longs pay): a new range's worst case counts a day of it. */
  funding?: number | null;
}>;

/** Over: the loss ceiling used up, too little of it for one order, no range fits — or a position on its market not its own. */
export type FollowEnd = "LOSS" | "SPENT" | "NO_RANGE" | "OUTSIDE";

export type FollowAction<P extends FollowPlan = FollowPlan> =
  /** Inside the range: the grid trades on. */
  | Readonly<{ kind: "stay" }>
  /** Past the far end, or stopped: waiting for the pause, or for the day's cap to free a move, until `until`. */
  | Readonly<{ kind: "wait"; why: "PAUSE" | "DAY"; until: number }>
  /**
   * Every order off and what it holds closed at the market, reduce-only — the stop, the way clear for a move, or its loss
   * limit reached. The caller closes no more than the grid's own slots hold.
   */
  | Readonly<{ kind: "close"; why: "STOP" | "MOVE" | "LOSS" }>
  /** The new range: its plan, from the app's own arithmetic, and the row of it. Its slots start afresh. */
  | Readonly<{ kind: "move"; plan: P; move: FollowMove }>
  /** Over: the loss ceiling used up, too little of it left for one order, no range fits around the price, or a position not its own. */
  | Readonly<{ kind: "end"; why: FollowEnd }>;

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** A grid's follow before its first move. */
export function followStart(): FollowState {
  return { outside: null, closing: null, stopped: null, flat: null, lost: null, moves: [], count: 0 };
}

/**
 * The terms a grid follows by, from its first plan and the person's start: its width, its orders at most, the loss
 * ceiling, the fees the worst case is counted with — and the pause and the day's cap, the engine's unless named.
 */
export function followTerms(plan: FollowPlan, args: Readonly<{ spacing: FollowSpacing; perOrderUsd: number; maxLoss: number; rates: Readonly<{ maker: number; taker: number }>; pauseMs?: number; perDay?: number; leverage?: number; maxLeverage?: number }>): FollowTerms {
  const lower = plan.lines[0]!;
  const upper = plan.lines[plan.lines.length - 1]!;
  const slots = plan.lines.length - 1;
  const held = Math.max(1, Math.min(slots, Math.floor(plan.cap / plan.size + 1e-9)));
  return {
    side: plan.side,
    spacing: args.spacing,
    width: (upper - lower) / (upper + lower),
    slots: held,
    perOrderUsd: args.perOrderUsd,
    maxLoss: Math.max(0, args.maxLoss),
    rates: { maker: Math.max(0, args.rates.maker), taker: Math.max(0, args.rates.taker) },
    pauseMs: Math.max(0, args.pauseMs ?? GRID_RANGE.pauseMs),
    perDay: Math.max(1, Math.floor(args.perDay ?? GRID_RANGE.perDay)),
    ...isolatedOf(args),
  };
}

/** The leverage and the market's maximum a grid's worst is counted at — none when either is not a figure above zero. */
function isolatedOf(from: Readonly<{ leverage?: unknown; maxLeverage?: unknown }>): Readonly<{ leverage: number; maxLeverage: number }> | Record<string, never> {
  return positive(from.leverage) && positive(from.maxLeverage) ? { leverage: from.leverage, maxLeverage: from.maxLeverage } : {};
}

/**
 * The range of the same width around a price, on the venue's tick: equal dollars either side for equal-$ lines, the same
 * ratio of its ends with the price at their geometric middle for equal-% ones.
 */
export function rangeAround(price: number, terms: Pick<FollowTerms, "width" | "spacing">, szDecimals: number): FollowRange {
  const w = Math.min(0.9, Math.max(1e-6, terms.width));
  if (terms.spacing === "geometric") {
    const ratio = Math.sqrt((1 + w) / (1 - w));
    return { lower: Number(wirePrice(price / ratio, szDecimals)), upper: Number(wirePrice(price * ratio, szDecimals)) };
  }
  return { lower: Number(wirePrice(price * (1 - w), szDecimals)), upper: Number(wirePrice(price * (1 + w), szDecimals)) };
}

/** The moves of the 24 hours before `now`. */
export function movesInDay(state: FollowState, now: number): readonly FollowMove[] {
  return state.moves.filter((m) => now - m.at < GRID_RANGE.dayMs);
}

/** The loss still allowed: the ceiling less what the grid is down now, every range together; never below zero. */
export function lossLeft(maxLoss: number, net: number): number {
  return Math.max(0, maxLoss - Math.max(0, -net));
}

/**
 * The worst case of a grid holding `n` orders at most to its stop line: the way there, every fee, a gap, and a day of the
 * market's funding against that position (`entriesRisk`, `fundingAllowance`; `funding` an hour, above zero — longs pay).
 * With its leverage (`isolated`): every way the price can run through the range from `price` (none — from any
 * line), each liquidated before the stop line losing all its orders put up by then — the margin, the fees to open in, the
 * funding — and the worst of them (`grid-liquidation.ts`, `gridWorst`).
 */
export function followWorst(plan: FollowPlan, n: number, rates: Readonly<{ maker: number; taker: number }>, funding: number = 0, isolated?: Readonly<{ leverage?: number; maxLeverage?: number }>, price: number | null = null): number | null {
  const entries = gridEntries({ side: plan.side, lines: plan.lines, size: plan.size, cap: plan.cap }).slice(0, Math.max(0, n));
  if (entries.length === 0) return 0;
  const stopLine = plan.side === "long" ? plan.stopBelow : plan.stopAbove;
  /* A day of funding against the orders a way holds, and the way to the stop with every fee and a gap: the mandate's count. */
  const fundingOf = (notional: number) => (finite(funding) ? fundingAllowance({ side: plan.side, ratePerHour: funding, hours: GRID_RANGE.fundingHours, notional }) : 0);
  const toStop = (held: readonly Readonly<{ price: number; size: number }>[]) => entriesRisk({ side: plan.side, entries: held, stopLine, entryRate: rates.maker, exitRate: rates.taker, fundingUsd: fundingOf(held.reduce((sum, e) => sum + e.price * e.size, 0)) })?.usd ?? null;
  const lever = isolated ? isolatedOf(isolated) : {};
  if (!("leverage" in lever)) return toStop(entries);
  const worst = gridWorst({ side: plan.side, lines: plan.lines, size: plan.size, held: entries.length, price, stopLine, leverage: lever.leverage, maxLeverage: lever.maxLeverage, entryRate: rates.maker, fundingShare: fundingOf(1) }, toStop).worst;
  return worst && Number.isFinite(worst.loss) ? worst.loss : null;
}

/**
 * The new range around the price: the same width and orders at most, cut — on every move, whichever way the price left —
 * until its worst case fits what is left of the loss. Null with why when none can be laid.
 */
export function nextRange<P extends FollowPlan>(args: Readonly<{ terms: FollowTerms; plan: FollowPlan; price: number; left: number; rules: FollowRules<P>; funding?: number | null }>): Readonly<{ ok: true; plan: P; orders: number; share: number }> | Readonly<{ ok: false; why: FollowEnd }> {
  const { terms, price } = args;
  const range = rangeAround(price, terms, args.plan.szDecimals);
  const full = args.rules.plan({ ...range, cap: null }, price);
  if (!full) return { ok: false, why: "NO_RANGE" };
  const slots = full.lines.length - 1;
  let n = Math.min(terms.slots, slots);
  /* Only from what is left: the largest position cut, order by order, until its worst case fits. */
  const funding = finite(args.funding) ? args.funding : 0;
  while (n > 0) {
    const worst = followWorst({ ...full, cap: full.size * n }, n, terms.rates, funding, terms, price);
    if (worst !== null && worst <= args.left + 1e-9) break;
    n -= 1;
  }
  if (n === 0) return { ok: false, why: "SPENT" };
  const plan = n >= slots ? full : args.rules.plan({ ...range, cap: Number((full.size * n).toFixed(full.szDecimals + 2)) }, price);
  if (!plan) return { ok: false, why: "NO_RANGE" };
  return { ok: true, plan, orders: n, share: n / Math.max(1, terms.slots) };
}

/**
 * One step of a grid that leads its range: the state and what the grid reads now in, one action and the next state out.
 * The caller does the action — takes orders off, closes, lays the new plan with fresh slots — and calls again next tick.
 */
export function gridFollow<P extends FollowPlan>(input: Readonly<{ terms: FollowTerms; state: FollowState; plan: FollowPlan; tick: FollowTick; rules: FollowRules<P> }>): Readonly<{ action: FollowAction<P>; state: FollowState }> {
  const { terms, plan, tick, rules } = input;
  let state = input.state;
  const price = tick.price;
  if (!positive(price)) return { action: { kind: "stay" }, state };
  const now = finite(tick.now) ? tick.now : 0;
  const lot = 10 ** -plan.szDecimals;
  const heldNone = !(Math.abs(tick.held) > lot / 2);
  /* Its own slots: none — its close counted; null — not read since: no move on a guess; left out — what the account holds. */
  const ownNone = tick.own === undefined ? heldNone : tick.own !== null && !(Math.abs(tick.own) > lot / 2);
  const clear = heldNone && ownNone && !(tick.resting > 0);
  /* Its own slots counted at nothing and nothing of it resting, yet the account holds coins there: not the grid's. */
  const othersOnly = tick.own !== undefined && tick.own !== null && ownNone && !heldNone && !(tick.resting > 0);
  /* Its last close not read in its fills yet: the close is not over, and no new range comes. */
  const unread = tick.settled === false;
  const long = plan.side === "long";
  const low = positive(tick.low) ? Math.min(tick.low, price) : price;
  const high = positive(tick.high) ? Math.max(tick.high, price) : price;
  const atStop = long ? low < plan.stopBelow : high > plan.stopAbove;
  const pastFar = long ? price > plan.stopAbove : price < plan.stopBelow;
  const left = lossLeft(terms.maxLoss, tick.net);
  /* Its loss limit, as the app's own LOSS reads it (`gridStopReason`): a limit of nothing stops nothing. */
  const lostNow = positive(terms.maxLoss) && finite(tick.net) && tick.net <= -terms.maxLoss;

  const dayWait = (): FollowAction<P> | null => {
    const day = movesInDay(state, now);
    return day.length >= terms.perDay ? { kind: "wait", why: "DAY", until: day[day.length - terms.perDay]!.at + GRID_RANGE.dayMs } : null;
  };
  const move = (stopped: boolean): Readonly<{ action: FollowAction<P>; state: FollowState }> => {
    const next = nextRange({ terms, plan, price, left, rules, funding: tick.funding });
    if (!next.ok) return { action: { kind: "end", why: next.why }, state };
    const row: FollowMove = {
      at: now,
      way: stopped ? (long ? "down" : "up") : long ? "up" : "down",
      stopped,
      from: { lower: plan.lines[0]!, upper: plan.lines[plan.lines.length - 1]! },
      to: { lower: next.plan.lines[0]!, upper: next.plan.lines[next.plan.lines.length - 1]! },
      lossLeft: left,
      orders: next.orders,
      of: terms.slots,
      share: next.share,
    };
    return { action: { kind: "move", plan: next.plan, move: row }, state: { outside: null, closing: null, stopped: null, flat: null, lost: null, moves: [...state.moves, row].slice(-GRID_RANGE.kept), count: state.count + 1 } };
  };

  /* A stop or a move under way: the orders off and the position closed first, then the pause, the day, the new range. */
  if (state.stopped !== null || state.closing !== null) {
    /* A move's close that meets the stop's side becomes the stop: the new range then comes only from what is left. */
    if (state.stopped === null && atStop) state = { ...state, stopped: now };
    const stopped = state.stopped !== null;
    /*
     * Flat after its close, or its own slots counted at nothing with nothing of it resting: what the account holds there is
     * someone else's. It ends, and closes none of it.
     */
    if ((state.flat !== null && !heldNone) || othersOnly) return { action: { kind: "end", why: "OUTSIDE" }, state };
    const closing: FollowAction<P> = { kind: "close", why: state.lost !== null ? "LOSS" : stopped ? "STOP" : "MOVE" };
    if (!clear) return { action: closing, state };
    if (state.flat === null) state = { ...state, flat: now };
    if (state.lost !== null) return { action: { kind: "end", why: "LOSS" }, state };
    if (stopped) {
      if (!(left > 0)) return { action: { kind: "end", why: "LOSS" }, state };
      const until = state.stopped! + terms.pauseMs;
      if (now < until) return { action: { kind: "wait", why: "PAUSE", until }, state };
    }
    const day = dayWait();
    if (day) return { action: day, state };
    if (unread) return { action: closing, state };
    return move(stopped);
  }

  /* The stop's side: at once, whatever the pause or the day — every order off, what it holds closed. */
  if (atStop) {
    state = { ...state, outside: null, closing: now, stopped: now };
    return { action: { kind: "close", why: "STOP" }, state };
  }

  /* Its loss limit inside the range: as the stop — every order off, what it holds closed — and then it ends. */
  if (lostNow) {
    state = { ...state, outside: null, closing: now, lost: now };
    return { action: { kind: "close", why: "LOSS" }, state };
  }

  /* The far end: once the price has stayed past it for the pause, and the day allows a move. */
  if (pastFar) {
    const since = state.outside ?? now;
    state = state.outside === since ? state : { ...state, outside: since };
    if (now - since < terms.pauseMs) return { action: { kind: "wait", why: "PAUSE", until: since + terms.pauseMs }, state };
    const day = dayWait();
    if (day) return { action: day, state };
    if (!clear || unread) return { action: { kind: "close", why: "MOVE" }, state: { ...state, closing: now } };
    return move(false);
  }

  /* Inside the range: a poke past the far end that came back is no exit. */
  if (state.outside !== null) state = { ...state, outside: null };
  return { action: { kind: "stay" }, state };
}

/** A kept follow read back, or null when it is not one: its terms and state checked figure by figure. */
export function parseFollow(raw: unknown): Readonly<{ terms: FollowTerms; state: FollowState }> | null {
  const f = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const t = f?.terms && typeof f.terms === "object" ? (f.terms as Record<string, unknown>) : null;
  const s = f?.state && typeof f.state === "object" ? (f.state as Record<string, unknown>) : null;
  if (!t || !s) return null;
  const rates = t.rates && typeof t.rates === "object" ? (t.rates as Record<string, unknown>) : null;
  if ((t.side !== "long" && t.side !== "short") || (t.spacing !== "arithmetic" && t.spacing !== "geometric")) return null;
  if (!positive(t.width) || !positive(t.slots) || !positive(t.perOrderUsd) || !finite(t.maxLoss) || !rates || !finite(rates.maker) || !finite(rates.taker) || !finite(t.pauseMs) || !positive(t.perDay)) return null;
  const when = (v: unknown) => v === null || finite(v);
  /* `flat` and `lost` came later: a follow kept before has neither. */
  const flat = s.flat === undefined ? null : s.flat;
  const lost = s.lost === undefined ? null : s.lost;
  if (!when(s.outside) || !when(s.closing) || !when(s.stopped) || !when(flat) || !when(lost) || !finite(s.count) || !Array.isArray(s.moves)) return null;
  const range = (r: unknown) => Boolean(r && typeof r === "object" && positive((r as FollowRange).lower) && positive((r as FollowRange).upper));
  const moves = s.moves.filter((m): m is FollowMove => Boolean(m && typeof m === "object" && finite(m.at) && (m.way === "up" || m.way === "down") && typeof m.stopped === "boolean" && range(m.from) && range(m.to) && finite(m.lossLeft) && finite(m.orders) && finite(m.of) && finite(m.share)));
  if (moves.length !== s.moves.length) return null;
  /* `leverage` and `maxLeverage` came later: kept only as figures above zero, both or neither. */
  const terms = { ...(t as FollowTerms) } as Record<string, unknown>;
  delete terms.leverage;
  delete terms.maxLeverage;
  Object.assign(terms, isolatedOf(t));
  return { terms: terms as FollowTerms, state: { outside: s.outside as number | null, closing: s.closing as number | null, stopped: s.stopped as number | null, flat: flat as number | null, lost: lost as number | null, moves, count: s.count as number } };
}
