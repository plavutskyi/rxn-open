/**
 * Earnings Guard: before a company's report — a date from RXN's calendar with its
 * source — it only makes the person's own position on that stock's HIP-3 perp safer, in the one way the person chose:
 *
 * - **reduce** — down to N× of the margin behind it now (`reduceTo` of the playbook, the card's own «Reduce to N×»);
 * - **close** — all of it;
 * - **protect** — a reduce-only stop on the exchange this far from the price, only nearer than the stop it has
 *   (`stopCheck`: never looser, never past the liquidation, never where it fires at once).
 *
 * The rules it never breaks:
 * - **No fresh date, nothing done.** A report without its source, from a calendar read gone stale (30 days, the
 *   calendar's own `earningsFreshDays`), or already under way is not a date (`reportProblem`). The guard waits and says
 *   why; it never acts on a guessed day. A date that moves is followed: a new key, a new wait.
 * - **It never opens, never adds, never turns a position.** Every order is reduce-only and no larger than what is held;
 *   the mandate refuses anything else (`orderProblem`, `BOT_RULES.earnings.reduceOnly`).
 * - **Only before the risk starts.** It acts from `leadHours` before the report's risk starts (`start` — for a report after
 *   the close, that close; before the open or on a day without a time, the close before it: the company may publish at any
 *   hour of the night, and a HIP-3 perp trades through it) and never after: a cut after the news is a loss locked in, not
 *   a guard.
 * - **IOC with a cap** — a close takes the book within 0.5 % of the mark; what did not fill is tried again a minute later,
 *   three times at most. A stop is a trigger on Hyperliquid, there with the page closed.
 *
 * Where it loses, said before the start: a gap after the report — a stop fires at the market and may fill far past its
 * price; a cut position misses a jump the person's way. And the fees and the slippage of its own close.
 *
 * Pure: the report, the position and the price in, its actions out — the same in Practice, the test on history and live.
 * Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice, wireSize } from "../market.ts";
import { reduceTo, stopCheck, type PlaybookSide } from "../playbook.ts";
import type { LaunchRisk } from "../mandate.ts";

export const EARNINGS_GUARD_VERSION = 1;
export const EARNINGS_GUARD = {
  actions: ["reduce", "close", "protect"] as const,
  /** How long before the risk starts it acts: the card's own lead (24 h), the morning of it, or the last hours. */
  leadHours: [24, 6, 2] as const,
  /** «Reduce to N×»: from 1× to the calendar's advice through a report (3×, `CALENDAR.leverage.earnings`). */
  capMin: 1,
  capMax: 3,
  /** «Protect»: a stop from 0.5 % to 10 % from the price. */
  stopShareMin: 0.005,
  stopShareMax: 0.1,
  /** A calendar read older than this has no dates (the calendar's own `earningsFreshDays`). */
  freshDays: 30,
  /** An IOC close takes the book at most this far from the mark. */
  band: 0.005,
  /** An IOC that did not fill is tried again after a minute, three times at most. */
  retryMs: 60_000,
  tries: 3,
} as const;

export type GuardAction = (typeof EARNINGS_GUARD.actions)[number];

export type GuardParams = Readonly<{
  /** The stock's HIP-3 perp: «xyz:NVDA». */
  coin: string;
  szDecimals: number;
  action: GuardAction;
  /** «reduce»: the leverage it comes down to. */
  cap: number;
  /** «protect»: how far from the price the stop stands, a share. */
  stopShare: number;
  leadHours: number;
}>;

/** A report as the calendar has it: when it lands, when its risk starts, when the price can jump, from what and when read. */
export type ReportDate = Readonly<{
  symbol: string;
  /** The report's moment (before the open — 9:30 ET; after the close — 16:00 ET; a day — its first minute). */
  at: number;
  /** When its risk starts (the playbook's `startOf`). */
  start: number;
  /** When the price can jump on the stock's own exchange, in order (the playbook's `momentsOf`). */
  moments: readonly number[];
  /** Its source — the calendar's id («nasdaq») — and when that source was read. */
  source: string;
  readAt: number;
}>;

export type ReportProblem = "NO_DATE" | "NO_SOURCE" | "STALE" | "UNDER_WAY";

/** Why a report is not a date the guard acts on — or null. */
export function reportProblem(report: ReportDate | null, now: number): ReportProblem | null {
  if (!report || !Number.isFinite(report.at) || !Number.isFinite(report.start) || report.moments.length === 0) return "NO_DATE";
  if (!report.source) return "NO_SOURCE";
  if (!Number.isFinite(report.readAt) || now - report.readAt > EARNINGS_GUARD.freshDays * 86_400_000 || report.readAt > now + 86_400_000) return "STALE";
  if (now >= report.start) return "UNDER_WAY";
  return null;
}

/** The report's key: its moment — a date that moves is another report. */
export const reportKey = (r: Pick<ReportDate, "symbol" | "at">) => `${r.symbol}:${r.at}`;

/** When the guard acts: from `leadHours` before the report's risk starts, until it starts. */
export function guardWindow(p: Pick<GuardParams, "leadHours">, r: Pick<ReportDate, "start">): Readonly<{ from: number; until: number }> {
  return { from: r.start - p.leadHours * 3_600_000, until: r.start };
}

export type GuardProblem = "MARKET" | "ACTION" | "CAP" | "STOP_SHARE" | "LEAD";

/** Why the guard cannot run as set — or null. A stock's perp of a HIP-3 dex only: crypto has no report. */
export function guardProblem(p: GuardParams): GuardProblem | null {
  if (!p.coin.includes(":")) return "MARKET";
  if (!(EARNINGS_GUARD.actions as readonly string[]).includes(p.action)) return "ACTION";
  if (p.action === "reduce" && !(Number.isInteger(p.cap) && p.cap >= EARNINGS_GUARD.capMin && p.cap <= EARNINGS_GUARD.capMax)) return "CAP";
  if (p.action === "protect" && !(p.stopShare >= EARNINGS_GUARD.stopShareMin && p.stopShare <= EARNINGS_GUARD.stopShareMax)) return "STOP_SHARE";
  if (!(EARNINGS_GUARD.leadHours as readonly number[]).includes(p.leadHours)) return "LEAD";
  return null;
}

/** The person's position as the guard reads it: never signed size, the margin behind it, their own stop if any. */
export type GuardPosition = Readonly<{ side: PlaybookSide; size: number; entry: number | null; backing: number | null; liquidation: number | null; stop: number | null }>;

/**
 * The guard's worst case — what its own actions may cost: the whole position closed at the edge of its band, with the
 * taker's fee. Not the position's own loss: that is the person's, held before the guard and after it.
 */
export function guardRisk(position: Pick<GuardPosition, "size">, mark: number, takerRate: number): LaunchRisk {
  const notional = Math.max(0, position.size) * Math.max(0, mark);
  const fees = notional * Math.max(0, takerRate);
  const gap = notional * EARNINGS_GUARD.band;
  return { usd: fees + gap, toStop: 0, fees, gap, funding: 0, notional: 0, coins: 0 };
}

/** The limit of the guard's IOC close: the mark moved against it by its band (`EARNINGS_GUARD.band`), as a price Hyperliquid takes. */
export function guardLimit(exit: "buy" | "sell", mark: number, szDecimals: number): string {
  return wirePrice(exit === "sell" ? mark * (1 - EARNINGS_GUARD.band) : mark * (1 + EARNINGS_GUARD.band), szDecimals);
}

/**
 * Whether a close keeps to the guard's band of the mark now — what its signer holds it to (`pilot-sign.ts`): a sell no
 * lower, a buy no higher, than the guard's own limit on that mark (`guardLimit`, rounded as Hyperliquid takes it). Nearer
 * the mark goes; further never — its worst case is its fee and this band (`guardRisk`).
 */
export function guardLimitHeld(input: Readonly<{ isBuy: boolean; price: number; mark: number; szDecimals: number }>): boolean {
  if (!(input.price > 0 && input.mark > 0)) return false;
  const edge = input.isBuy ? input.mark * (1 + EARNINGS_GUARD.band) : input.mark * (1 - EARNINGS_GUARD.band);
  const wire = Number(guardLimit(input.isBuy ? "buy" : "sell", input.mark, input.szDecimals));
  return input.isBuy ? input.price <= Math.max(edge, wire) * (1 + 1e-12) : input.price >= Math.min(edge, wire) * (1 - 1e-12);
}

/** «Protect»: the stop's trigger, `stopShare` from the mark on the losing side, as a price Hyperliquid takes. */
export function guardStopAt(side: PlaybookSide, mark: number, stopShare: number, szDecimals: number): number {
  return Number(wirePrice(side === "long" ? mark * (1 - stopShare) : mark * (1 + stopShare), szDecimals));
}

export type GuardStatus = "waiting" | "acting" | "done" | "passed" | "gone";

export type GuardState = Readonly<{
  status: GuardStatus;
  /** The report it waits for or acted on. */
  key: string | null;
  /** The last reason it did nothing, said once. */
  idle: ReportProblem | null;
  tries: number;
  lastTry: number | null;
  /** What it did: coins closed, the stop it put. */
  closed: number;
  stop: number | null;
  /** «reduce» or «protect» found nothing to do: the position was within it already. */
  within: boolean;
}>;

export const guardStart = (): GuardState => ({ status: "waiting", key: null, idle: null, tries: 0, lastTry: null, closed: 0, stop: null, within: false });

export type GuardStepAction =
  | Readonly<{ kind: "idle"; why: ReportProblem }>
  | Readonly<{ kind: "wait"; key: string; from: number; until: number }>
  | Readonly<{ kind: "close"; side: "buy" | "sell"; size: string; limit: string; whole: boolean }>
  | Readonly<{ kind: "stop"; side: "buy" | "sell"; size: string; trigger: string }>
  | Readonly<{ kind: "within"; why: "CAP" | "STOP" }>
  | Readonly<{ kind: "passed" }>
  | Readonly<{ kind: "gone" }>;

export type GuardQuote = Readonly<{ now: number; mark: number | null; report: ReportDate | null; position: GuardPosition | null; exitRate: number }>;

/**
 * What the guard does now. Waiting — the report's date checked and its window counted; in the window — its one
 * action, an IOC close tried again a minute later while it did not fill; past the first moment of the jump without having
 * acted — nothing, it says it passed; the position gone (closed by the person, a stop, a liquidation) — it is over.
 */
export function guardStep(p: GuardParams, s: GuardState, q: GuardQuote): Readonly<{ state: GuardState; actions: readonly GuardStepAction[] }> {
  if (s.status === "done" || s.status === "passed" || s.status === "gone") return { state: s, actions: [] };
  const pos = q.position;
  if (!pos || !(pos.size > 0)) {
    /* Closed before the guard acted, or by its own close: either way nothing is left to guard. */
    return { state: { ...s, status: s.closed > 0 ? "done" : "gone" }, actions: s.closed > 0 ? [] : [{ kind: "gone" }] };
  }
  const problem = reportProblem(q.report, q.now);
  /* Its report's risk under way: what it did stands; if it did nothing it says so — it never cuts after the news. */
  if (problem === "UNDER_WAY" && s.key !== null && s.key === reportKey(q.report!)) {
    const did = s.closed > 0 || s.stop !== null;
    return { state: { ...s, status: did ? "done" : "passed" }, actions: did ? [] : [{ kind: "passed" }] };
  }
  if (problem) return problem === s.idle ? { state: s, actions: [] } : { state: { ...s, idle: problem }, actions: [{ kind: "idle", why: problem }] };
  const report = q.report!;
  const key = reportKey(report);
  const window = guardWindow(p, report);
  /* A date that moved is another report: the wait starts again, nothing done for the old one is carried over. */
  let st: GuardState = s.key === key ? { ...s, idle: null } : { ...guardStart(), key };
  if (q.now < window.from) return st.key === s.key && s.idle === null ? { state: st, actions: [] } : { state: st, actions: [{ kind: "wait", key, from: window.from, until: window.until }] };
  const mark = q.mark;
  if (mark === null || !(mark > 0)) return { state: st, actions: [] };
  const exit = pos.side === "long" ? "sell" : "buy";
  if (p.action === "protect") {
    const trigger = guardStopAt(pos.side, mark, p.stopShare, p.szDecimals);
    const check = stopCheck({ side: pos.side, size: pos.size, entry: pos.entry, prices: [mark], liquidation: pos.liquidation, current: pos.stop, stop: trigger, exitRate: q.exitRate });
    if (check.problem === "LOOSER") return { state: { ...st, status: "done", within: true }, actions: [{ kind: "within", why: "STOP" }] };
    if (check.problem) return { state: { ...st, status: "passed" }, actions: [{ kind: "passed" }] };
    return { state: { ...st, status: "done", stop: trigger }, actions: [{ kind: "stop", side: exit, size: wireSize(pos.size, p.szDecimals), trigger: wirePrice(trigger, p.szDecimals) }] };
  }
  /* An IOC sent and not filled: a minute before the next, three in all. */
  if (st.status === "acting" && st.lastTry !== null && q.now - st.lastTry < EARNINGS_GUARD.retryMs) return { state: st, actions: [] };
  if (st.tries >= EARNINGS_GUARD.tries) return { state: { ...st, status: st.closed > 0 ? "done" : "passed" }, actions: st.closed > 0 ? [] : [{ kind: "passed" }] };
  let size: number;
  let whole: boolean;
  if (p.action === "close") {
    size = pos.size;
    whole = true;
  } else {
    const cut = reduceTo({ size: pos.size, mark, backing: pos.backing, cap: p.cap, szDecimals: p.szDecimals });
    if (!cut) {
      /* Its margin not known: it does not guess a cut, and waits for it. */
      if (pos.backing === null || !(pos.backing > 0)) return { state: st, actions: [] };
      /* At or under N× already — or cut there by its own close. */
      return { state: { ...st, status: "done", within: st.closed === 0 }, actions: st.closed > 0 ? [] : [{ kind: "within", why: "CAP" }] };
    }
    size = Number(cut.closeSize);
    whole = cut.whole;
  }
  const coins = Number(wireSize(Math.min(size, pos.size), p.szDecimals));
  /* Under Hyperliquid's $10 a part cannot go alone: the whole goes, which only makes it safer. */
  const all = whole || coins * mark < MIN_ORDER_USD || pos.size - coins <= 0 || (pos.size - coins) * mark < MIN_ORDER_USD;
  const close = all ? pos.size : coins;
  const limit = guardLimit(exit, mark, p.szDecimals);
  st = { ...st, status: "acting", tries: st.tries + 1, lastTry: q.now };
  return { state: st, actions: [{ kind: "close", side: exit, size: wireSize(close, p.szDecimals), limit, whole: all }] };
}

/** A fill of the guard's close: counted; once it holds no more than the cut was to leave, it is done. */
export function guardFilled(s: GuardState, fill: Readonly<{ size: number }>, left: number, target: number): GuardState {
  const closed = s.closed + Math.max(0, fill.size);
  return { ...s, closed, status: left <= target + 1e-12 ? "done" : s.status };
}

// ---------- The test on history: every US close of the last 30 days stands in for a report ----------

export type GuardNight = Readonly<{
  /** The US close and the open after it. */
  close: number;
  open: number;
}>;

export type NightResult = Readonly<{
  close: number;
  open: number;
  /** The price when the guard would have acted, and an hour after the open. */
  acted: number;
  after: number;
  /** The move across the night, a share; above zero — up. */
  move: number;
  /** What the night did to the position held whole, and with the guard's action: fees and slippage of its close in. */
  held: number;
  guarded: number;
}>;

export type GuardTest = Readonly<{
  nights: readonly NightResult[];
  heldTotal: number;
  guardedTotal: number;
  /** The worst night, held and guarded. */
  heldWorst: number;
  guardedWorst: number;
  /** What the guard's closes and stops cost in fees and slippage, all nights. */
  cost: number;
}>;

/**
 * The guard on history, as no report date of the past is kept: every US close in the candles stands in for a report
 * after the close — the guard acts `leadHours` before it at that hour's open, the night's move is measured to an hour
 * after the next open, and the position held whole is set beside the one the guard left. A report's own jump is often
 * larger than a night's: the page says so. Hourly candles; `slippageBps` on its close.
 */
export function guardTest(input: Readonly<{ p: GuardParams; bars: readonly Readonly<{ t: number; o: number; h: number; l: number; c: number }>[]; nights: readonly GuardNight[]; side: PlaybookSide; usd: number; leverage: number; takerRate: number; slippageBps: number }>): GuardTest {
  const bars = [...input.bars].sort((a, b) => a.t - b.t);
  const hour = 3_600_000;
  const at = (t: number) => bars.find((b) => b.t <= t && t < b.t + hour) ?? null;
  const dir = input.side === "long" ? 1 : -1;
  const out: NightResult[] = [];
  let cost = 0;
  for (const night of input.nights) {
    const actBar = at(night.close - input.p.leadHours * hour);
    const afterBar = at(night.open + hour);
    if (!actBar || !afterBar) continue;
    const acted = actBar.o;
    const after = afterBar.o;
    const size = input.usd / acted;
    const backing = input.usd / Math.max(1, input.leverage);
    const held = (after - acted) * size * dir;
    let guarded = held;
    const slip = (input.slippageBps / 10_000) * acted;
    if (input.p.action === "close" || input.p.action === "reduce") {
      const cut = input.p.action === "close" ? size : (reduceTo({ size, mark: acted, backing, cap: input.p.cap, szDecimals: 6 })?.closeSize ?? "0");
      const closed = Math.min(size, Number(cut));
      const fee = closed * (acted - slip * dir) * input.takerRate + closed * slip;
      cost += fee;
      guarded = (after - acted) * (size - closed) * dir - fee;
    } else {
      /* A stop through the night: hit if the candles between reach it; it fills at its trigger — or, opened past it, at the open. */
      const trigger = input.side === "long" ? acted * (1 - input.p.stopShare) : acted * (1 + input.p.stopShare);
      let fill: number | null = null;
      for (const b of bars) {
        if (b.t < actBar.t || b.t > afterBar.t) continue;
        const gapped = input.side === "long" ? b.o <= trigger : b.o >= trigger;
        if (gapped) fill = b.o;
        else if (input.side === "long" ? b.l <= trigger : b.h >= trigger) fill = trigger;
        if (fill !== null) break;
      }
      if (fill !== null) {
        const exitPx = fill - slip * dir;
        const fee = size * exitPx * input.takerRate + size * slip;
        cost += fee;
        guarded = (exitPx - acted) * size * dir - size * exitPx * input.takerRate;
      }
    }
    out.push({ close: night.close, open: night.open, acted, after, move: after / acted - 1, held, guarded });
  }
  return {
    nights: out,
    heldTotal: out.reduce((s, n) => s + n.held, 0),
    guardedTotal: out.reduce((s, n) => s + n.guarded, 0),
    heldWorst: out.reduce((w, n) => Math.min(w, n.held), 0),
    guardedWorst: out.reduce((w, n) => Math.min(w, n.guarded), 0),
    cost,
  };
}
