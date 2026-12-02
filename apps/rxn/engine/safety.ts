/**
 * The safety catch: limits the order path itself holds, whatever proposed the order — the person's own hand,
 * a bot, an agent — so that one trade does not eat ten good ones. No model is asked: every limit is counted here, from the
 * account's own fills and the order as it would go, at once and on this device.
 *
 * - **The limits.** One trade's risk (the rule's own, `plan.ts` `tradeRisk`): what the order loses at its stop, the
 *   Guard's trigger, or — with neither — the margin it puts up (isolated) or the whole account (cross). The most trades a
 *   day (`tradesPerDay`): trades opened from flat since local midnight, on every dex, by any app. A pause after a run of
 *   losses (`lossStreak` in a row, then `streakPauseHours` with nothing new): each further loss in the run starts it again.
 * - **The warnings.** An order that opens more than the trade that just lost today (`SIZE_UP`): the urge to win it back.
 *   A flip opens only its part past the position it closes (`openingValueUsd`). Money added to a position that is losing
 *   now (`ADD_TO_LOSER`).
 * - **A loss is a loss past the fees.** A trade that came back about even before fees ends a little below zero after them,
 *   and one in and out at the market ends below by the spread too: within its fees and a basis point of its worth
 *   (`SAFETY.evenShare`), it is not one of a run's losses (`lostTrade`). A position just entered shows the spread as a
 *   small minus: adding to it is not adding to a loser until it is down more than a round trip's fees (`roundTripUsd`).
 * - **Faster than the reads.** An order sent from this device that opens a trade counts toward the day at once, before
 *   its fills are read (`SafetyBook.sent`); a trade the fills still show open while the account is flat closed with a
 *   result not read yet — strict waits for it where it could start the pause (`SafetyInput.positions`).
 * - **Strict.** Off: each finding is said beside the button and the order goes. On: a new order that adds risk and breaks
 *   any limit or warning does not go — and neither does one whose facts are not read (not read is not zero).
 * - **A way out always goes.** A close, a reduce, a stop or a take-profit, the Guard and «Panic» (`opens` false) are never
 *   asked anything here.
 *
 * What it does not do, said on the screen too: a limit does not cap the loss itself — slippage and a liquidation can take
 * more than the stop — and it holds only orders sent through RXN; an order placed in another app with the same wallet is
 * not stopped (its fills still count toward the day). The day's loss limit is `day-limit.ts`'s and stays there.
 *
 * Pure: no clock, no store, no network, no words. Relative imports only: `node --test` imports this module directly.
 */

import { dayBounds, type DayOffset } from "./day-limit.ts";
import { dexOfCoin } from "./dexes.ts";
import type { PerpFill } from "./info.ts";
import { fillRecordOf, tradesOf } from "./journal-trades.ts";

export type Side = "long" | "short";

const HOUR_MS = 3_600_000;
const EPS = 1e-9;

export const SAFETY = {
  /** The most trades a day a person may set: 1 to 100. */
  tradesMax: 100,
  /** Losses in a row before a pause: 2 to 10. */
  streakMin: 2,
  streakMax: 10,
  /** The pause after the run, hours: 1 hour to a week; one hour unless the person says otherwise. */
  pauseDefaultHours: 1,
  pauseMaxHours: 168,
  /** An order is «larger» than the trade that lost when it is worth more than this share above it: prices move. */
  sizeUpTolerance: 0.1,
  /**
   * A closed trade within this share of its worth below even after its fees is even, not a loss: one basis point, about
   * the spread a trade in and out at the market pays on a liquid market.
   */
  evenShare: 0.0001,
  /** One fill's taker fee where the page does not say its own: Hyperliquid's base rate. */
  takerRateDefault: 0.00045,
} as const;

/* ---------------------------------------------------------------- rules -- */

export type Safety = Readonly<{
  /** The most trades a day: trades opened from flat since local midnight; null — no limit. */
  tradesPerDay: number | null;
  /** After this many losing trades in a row, nothing new opens for `streakPauseHours`; null — no pause. */
  lossStreak: number | null;
  /** The pause after the run, hours (one unless set; said only with `lossStreak`). */
  streakPauseHours: number;
  /** A broken limit or warning stops a new order that adds risk; off unless the person turns it on. */
  strict: boolean;
}>;

/** What a person who never set it has: nothing restrains, the warnings are said. */
export const SAFETY_NONE: Safety = { tradesPerDay: null, lossStreak: null, streakPauseHours: SAFETY.pauseDefaultHours, strict: false };

const rec = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const whole = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};
const within = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/**
 * The safety rules as the device kept them or a form typed them: an empty, zero or unreadable field is «not set»; past an
 * end, that end — a limit typed too strict stays strict. The pause stands at its default while no run is set.
 */
export function sanitizeSafety(raw: unknown): Safety {
  const v = rec(raw);
  const trades = whole(v.tradesPerDay);
  const streak = whole(v.lossStreak);
  const pause = whole(v.streakPauseHours);
  return {
    tradesPerDay: trades === null ? null : within(trades, 1, SAFETY.tradesMax),
    lossStreak: streak === null ? null : within(streak, SAFETY.streakMin, SAFETY.streakMax),
    streakPauseHours: streak === null || pause === null ? SAFETY.pauseDefaultHours : within(pause, 1, SAFETY.pauseMaxHours),
    strict: v.strict === true,
  };
}

/** Whether anything here restrains: a limit of trades, a run of losses, or strict. The warnings alone do not. */
export function safetySet(s: Safety): boolean {
  return s.tradesPerDay !== null || s.lossStreak !== null || s.strict;
}

export function sameSafety(a: Safety, b: Safety): boolean {
  return a.tradesPerDay === b.tradesPerDay && a.lossStreak === b.lossStreak && a.streakPauseHours === b.streakPauseHours && a.strict === b.strict;
}

const fewer = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

/**
 * The run and its pause are one rule, taken whole: the new one holds at once when it stops at least as soon and pauses at
 * least as long (or none was set); otherwise the kept one holds until the looser may — never a mix of the two, which
 * would be stricter than either («5 losses, 24 h» and «2 losses, 1 h» are not «2 losses, 24 h»).
 */
function tighterRun(kept: Safety, next: Safety): Pick<Safety, "lossStreak" | "streakPauseHours"> {
  const keptRun = { lossStreak: kept.lossStreak, streakPauseHours: kept.lossStreak === null ? SAFETY.pauseDefaultHours : kept.streakPauseHours };
  const nextRun = { lossStreak: next.lossStreak, streakPauseHours: next.lossStreak === null ? SAFETY.pauseDefaultHours : next.streakPauseHours };
  if (next.lossStreak === null) return keptRun;
  if (kept.lossStreak === null) return nextRun;
  return next.lossStreak <= kept.lossStreak && next.streakPauseHours >= kept.streakPauseHours ? nextRun : keptRun;
}

/**
 * What holds now when the person changes them: each the stricter of the old and the new — fewer trades, strict once on,
 * the run and its pause as one rule (`tighterRun`). The looser waits, as every rule of «My rules» does.
 */
export function tighterSafety(kept: Safety, next: Safety): Safety {
  return {
    tradesPerDay: fewer(kept.tradesPerDay, next.tradesPerDay),
    ...tighterRun(kept, next),
    strict: kept.strict || next.strict,
  };
}

/** The safety rules a bot's or an agent's mandate carries: only what is set, so a mandate with none says nothing new. */
export type SafetyMandate = Readonly<{ tradesPerDay?: number; lossStreak?: number; streakPauseHours?: number; strict?: true }>;

export function safetyMandate(s: Safety): SafetyMandate {
  return {
    ...(s.tradesPerDay === null ? {} : { tradesPerDay: s.tradesPerDay }),
    ...(s.lossStreak === null ? {} : { lossStreak: s.lossStreak, streakPauseHours: s.streakPauseHours }),
    ...(s.strict ? { strict: true as const } : {}),
  };
}

/* --------------------------------------------------------------- trades -- */

/** A trade as the safety catch reads it: a position from flat back to flat (`journal-trades.ts`). */
export type SafetyTrade = Readonly<{
  coin: string;
  side: Side;
  openedAt: number;
  /** Null while it is still open. */
  closedAt: number | null;
  /** Its first fill read did not start from flat: it opened before the fills read. */
  partial: boolean;
  /** What it made after both fees. The fills carry no funding: none is counted here. */
  netUsd: number;
  /** Both fees it paid, dollars: what a trade about even before fees ends below zero by. */
  feesUsd: number;
  /** The largest it grew, at its average entry, dollars. */
  valueUsd: number;
}>;

/** The account's fills as trades, oldest first by when each opened. */
export function safetyTradesOf(fills: readonly PerpFill[]): readonly SafetyTrade[] {
  const trades = tradesOf(fills.map((f, i) => ({ id: `${f.orderId}:${f.tradeId}:${f.time}:${i}`, at: f.time, perps: fillRecordOf(f) })));
  return trades
    .map((t) => ({ coin: t.coin, side: t.side, openedAt: t.openedAt, closedAt: t.closedAt, partial: t.partial, netUsd: t.net, feesUsd: t.feeHyperliquid + t.feeRyntra, valueUsd: t.entryPrice === null ? 0 : t.size * t.entryPrice }))
    .sort((a, b) => a.openedAt - b.openedAt);
}

/** An order sent from this device that opens a trade, its fills not read yet: when it was sent, on this device's clock. */
export type SafetySent = Readonly<{ coin: string; side: Side; at: number }>;

/**
 * The trades as read: none (null) — the fills are not read yet; `wholeSince` — from when they are whole (the reader got
 * fewer fills than it asked for: null, the whole history; else the oldest fill it holds); `sent` — orders this device sent
 * that open a trade and are not in those fills yet: each one of the day's trades already.
 */
export type SafetyBook = Readonly<{ trades: readonly SafetyTrade[] | null; wholeSince: number | null; sent?: readonly SafetySent[] }>;

/** Trades opened from flat within the day: a trade opened before the fills read is not one of the day's. */
export function tradesOpenedBetween(trades: readonly SafetyTrade[], since: number, until: number): number {
  return trades.filter((t) => !t.partial && t.openedAt >= since && t.openedAt < until).length;
}

const positiveOr0 = (n: number | null | undefined): number => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

/**
 * Whether a closed trade is a loss: it lost more than both its fees and a basis point of its worth (`SAFETY.evenShare`) —
 * a trade about even before fees, or one in and out at the market that lost only the spread, is not. With neither fees
 * nor worth said, any minus is.
 */
export function lostTrade(t: Readonly<{ netUsd: number; feesUsd?: number | null; valueUsd?: number | null }>): boolean {
  return t.netUsd < -positiveOr0(t.feesUsd) - positiveOr0(t.valueUsd) * SAFETY.evenShare - EPS;
}

/** The run of losses up to now: how many closed trades in a row lost, newest back, and when the newest of them closed. */
export function lossRun(trades: readonly SafetyTrade[], now: number): Readonly<{ losses: number; lastAt: number | null }> {
  const closed = trades.filter((t) => t.closedAt !== null && t.closedAt <= now).sort((a, b) => b.closedAt! - a.closedAt!);
  let losses = 0;
  for (const t of closed) {
    if (!lostTrade(t)) break;
    losses += 1;
  }
  return { losses, lastAt: losses > 0 ? closed[0]!.closedAt : null };
}

/**
 * What the account holds now: its positions on every dex whose account is read (`dexes`: "" — Hyperliquid's own perps,
 * else a HIP-3 dex's name), signed.
 */
export type SafetyHeld = Readonly<{ positions: readonly Readonly<{ coin: string; size: number }>[]; dexes: readonly string[] }>;

/**
 * Trades the fills still show open while the account holds nothing on their side of that market: closed, their result
 * not read yet. Only on a dex whose account is read; null — the account not read: none is known.
 */
export function closedUnread(trades: readonly SafetyTrade[], held: SafetyHeld | null | undefined): number {
  if (!held) return 0;
  const { positions, dexes } = held;
  return trades.filter((t) => {
    if (t.closedAt !== null || !dexes.includes(dexOfCoin(t.coin))) return false;
    const held = positions.find((p) => p.coin === t.coin && Math.abs(p.size) > EPS);
    return !held || (held.size > 0) !== (t.side === "long");
  }).length;
}

/**
 * The longest run of losing trades among closed ones, oldest first by close: how many in a row, what the run lost after
 * every fee, and when its last loss closed. Null with no loss at all. What a journal's «make it a rule» starts from: a
 * loss as the safety catch counts one (`lostTrade`).
 */
export function worstLossRun(trades: readonly Readonly<{ closedAt: number | null; netUsd: number; feesUsd?: number | null; valueUsd?: number | null }>[]): Readonly<{ losses: number; netUsd: number; lastAt: number }> | null {
  const closed = trades.filter((t) => t.closedAt !== null).sort((a, b) => a.closedAt! - b.closedAt!);
  let best: { losses: number; netUsd: number; lastAt: number } | null = null;
  let run = { losses: 0, netUsd: 0 };
  for (const t of closed) {
    if (lostTrade(t)) {
      run = { losses: run.losses + 1, netUsd: run.netUsd + t.netUsd };
      if (!best || run.losses > best.losses || (run.losses === best.losses && run.netUsd < best.netUsd)) best = { ...run, lastAt: t.closedAt! };
    } else run = { losses: 0, netUsd: 0 };
  }
  return best;
}

/**
 * The pause a run of losses suggests: the largest of the screen's choices (`choices`) below the run — so the next such run
 * stops before it is as long — or none for a run shorter than three, where a pause would stop every other trade.
 */
export function suggestedLossStreak(losses: number, choices: readonly number[] = [2, 3, 5]): number | null {
  if (!(losses >= 3)) return null;
  const below = choices.filter((n) => n >= SAFETY.streakMin && n < losses);
  return below.length ? Math.max(...below) : null;
}

/* ---------------------------------------------------------------- order -- */

/** What an order's worst case is, as its quote says it: at its stop, at the Guard's trigger, its margin, or the account. */
export type SafetyRisk = Readonly<{ usd: number | null; kind: "stop" | "guard" | "margin" | "account" }>;

export type SafetyOrder = Readonly<{
  coin: string;
  side: Side;
  /** Whether it adds risk: a close, a reduce, a stop, a take-profit, the Guard and «Panic» do not. */
  opens: boolean;
  /** Coins and dollars it opens; null — not known. */
  size: number | null;
  valueUsd: number | null;
  /** The position held on its market, signed (above zero — long), what it shows now and what it is worth; null — not read. */
  held: Readonly<{ size: number; pnlUsd: number | null; valueUsd?: number | null }> | null;
  /** Its worst case; null — not priced. */
  risk: SafetyRisk | null;
}>;

/** Whether an order starts a trade: from flat, or past the position it works against (a flip). Unknown — it may. */
export function startsTrade(order: Pick<SafetyOrder, "side" | "size" | "held">): boolean {
  const held = order.held;
  if (held === null) return true;
  if (Math.abs(held.size) <= EPS) return true;
  const against = (held.size > 0) !== (order.side === "long");
  return against && order.size !== null && order.size > Math.abs(held.size) + EPS;
}

/**
 * What an order opens, in dollars: all its worth — or, against a position, only the part past it (a flip: twice the
 * position opens one position's worth, the other half closes). Null — its worth not known.
 */
export function openingValueUsd(order: Pick<SafetyOrder, "side" | "size" | "valueUsd" | "held">): number | null {
  const { valueUsd, size, held } = order;
  if (valueUsd === null) return null;
  if (held === null || Math.abs(held.size) <= EPS || (held.size > 0) === (order.side === "long")) return valueUsd;
  if (size === null || !(size > EPS)) return valueUsd;
  return (valueUsd * Math.max(0, size - Math.abs(held.size))) / size;
}

/* ---------------------------------------------------------------- check -- */

export type SafetyFinding =
  /** The order's worst case is above one trade's risk; `riskUsd` null — the whole account, unknown how much. */
  | Readonly<{ code: "RISK_OVER"; riskUsd: number | null; limitUsd: number; kind: SafetyRisk["kind"] }>
  /** Today already opened `count` trades of the `limit`. */
  | Readonly<{ code: "TRADES_DAY"; count: number; limit: number; resetsAt: number }>
  /** The last `losses` trades lost in a row: nothing new until `resetsAt`. */
  | Readonly<{ code: "LOSS_STREAK"; losses: number; limit: number; resetsAt: number }>
  /** Opens more than the trade that lost today: `valueUsd` — what it opens (a flip's part past the position). */
  | Readonly<{ code: "SIZE_UP"; valueUsd: number; lastUsd: number; lastNetUsd: number }>
  /** More of a position that is losing now. */
  | Readonly<{ code: "ADD_TO_LOSER"; side: Side; pnlUsd: number }>
  /** Strict, and what it needs is not read: the trades (said first), the position, or the order's price. */
  | Readonly<{ code: "UNREAD"; what: SafetyUnread }>;

/** What strict waits to read, the trades first: what the person is told it waits for. */
export type SafetyUnread = "trades" | "position" | "price";
const UNREAD_ORDER: readonly SafetyUnread[] = ["trades", "position", "price"];

export type SafetyCode = SafetyFinding["code"];
export const SAFETY_CODES: readonly SafetyCode[] = ["RISK_OVER", "TRADES_DAY", "LOSS_STREAK", "SIZE_UP", "ADD_TO_LOSER", "UNREAD"];

export type SafetyVerdict = Readonly<{
  /** The order may go: always off strict; on it, only with nothing found. */
  ok: boolean;
  strict: boolean;
  /** What was found, in `SAFETY_CODES` order: words beside the button off strict, the reason it waits on. */
  findings: readonly SafetyFinding[];
  /** When a stop lifts by itself: the latest of the findings' own moments — null when one of them has none. */
  resetsAt: number | null;
}>;

const GO: SafetyVerdict = { ok: true, strict: false, findings: [], resetsAt: null };

export type SafetyInput = Readonly<{
  safety: Safety;
  /** One trade's risk by the rules (`plan.ts` `tradeRisk`); null — none. */
  riskLimitUsd: number | null;
  order: SafetyOrder;
  book: SafetyBook;
  now: number;
  offset: DayOffset;
  /** One fill's taker fee on the order's market, as a share; none — Hyperliquid's base rate. */
  takerRate?: number | null;
  /** What the account holds now on every dex read, signed; null or none — not read. */
  positions?: SafetyHeld | null;
}>;

/**
 * What a round trip of a position costs in fees, dollars: its worth (or its coins at the order's price) at a taker's rate,
 * in and out. Null — its worth is not known.
 */
export function roundTripUsd(held: Readonly<{ size: number; valueUsd?: number | null }>, order: Pick<SafetyOrder, "size" | "valueUsd">, takerRate: number | null | undefined): number | null {
  const rate = typeof takerRate === "number" && Number.isFinite(takerRate) && takerRate >= 0 ? takerRate : SAFETY.takerRateDefault;
  const price = order.size !== null && order.size > 0 && order.valueUsd !== null && order.valueUsd > 0 ? order.valueUsd / order.size : null;
  const worth = typeof held.valueUsd === "number" && Number.isFinite(held.valueUsd) ? Math.abs(held.valueUsd) : price !== null ? Math.abs(held.size) * price : null;
  return worth === null ? null : worth * rate * 2;
}

/**
 * The one check of an order that adds risk, wherever it is sent from: what the limits and warnings find, and whether it
 * may go. A way out goes before anything is asked. Off strict it always goes and the findings are words; on strict any
 * finding holds it, and so does a fact it needs that is not read.
 */
export function safetyCheck(input: SafetyInput): SafetyVerdict {
  const { safety, order, book, now } = input;
  if (!order.opens) return GO;
  const strict = safety.strict;
  const found: SafetyFinding[] = [];
  let unread: SafetyUnread | null = null;
  const wants = (what: SafetyUnread) => {
    if (unread === null || UNREAD_ORDER.indexOf(what) < UNREAD_ORDER.indexOf(unread)) unread = what;
  };
  const day = dayBounds(now, input.offset);
  const starts = startsTrade(order);
  const trades = book.trades;

  const limit = input.riskLimitUsd;
  if (limit !== null && limit > 0) {
    const risk = order.risk;
    if (risk === null || (risk.usd === null && risk.kind !== "account")) wants("price");
    else if (risk.usd === null || risk.usd > limit + EPS) found.push({ code: "RISK_OVER", riskUsd: risk.usd, limitUsd: limit, kind: risk.kind });
  }

  if (safety.tradesPerDay !== null && starts) {
    if (trades === null) wants("trades");
    else {
      const sent = (book.sent ?? []).filter((x) => x.at >= day.since && x.at < day.until).length;
      const count = tradesOpenedBetween(trades, day.since, day.until) + sent;
      if (count >= safety.tradesPerDay) found.push({ code: "TRADES_DAY", count, limit: safety.tradesPerDay, resetsAt: day.until });
      else if (book.wholeSince !== null && book.wholeSince > day.since) wants("trades");
    }
  }

  if (safety.lossStreak !== null) {
    if (trades === null) wants("trades");
    else {
      const run = lossRun(trades, now);
      const until = run.lastAt === null ? null : run.lastAt + safety.streakPauseHours * HOUR_MS;
      if (run.losses >= safety.lossStreak && until !== null && now < until) found.push({ code: "LOSS_STREAK", losses: run.losses, limit: safety.lossStreak, resetsAt: until });
      /* A trade just closed, its result not read: strict waits for it where one more loss would start the pause. */
      else if (strict) {
        const unseen = closedUnread(trades, input.positions);
        if (unseen > 0 && run.losses + unseen >= safety.lossStreak) wants("trades");
      }
    }
  }

  /* A flip is measured by what it opens, never by the part that closes the position it works against. */
  const opening = starts ? openingValueUsd(order) : null;
  if (opening !== null && trades !== null) {
    const last = trades.filter((t) => t.closedAt !== null && t.closedAt >= day.since && t.closedAt <= now).sort((a, b) => b.closedAt! - a.closedAt!)[0];
    if (last && lostTrade(last) && last.valueUsd > 0 && opening > last.valueUsd * (1 + SAFETY.sizeUpTolerance) + EPS) found.push({ code: "SIZE_UP", valueUsd: opening, lastUsd: last.valueUsd, lastNetUsd: last.netUsd });
  }
  if (strict && trades === null) wants("trades");
  if (strict && starts && order.valueUsd === null) wants("price");

  const held = order.held;
  if (held !== null && Math.abs(held.size) > EPS && (held.size > 0) === (order.side === "long")) {
    /* The spread of a position just entered is not a loss: down more than a round trip's fees is. */
    const fees = roundTripUsd(held, order, input.takerRate) ?? 0;
    if (held.pnlUsd !== null && held.pnlUsd < -fees - EPS) found.push({ code: "ADD_TO_LOSER", side: order.side, pnlUsd: held.pnlUsd });
    else if (held.pnlUsd === null && strict) wants("position");
  }
  if (strict && held === null) wants("position");

  const findings: SafetyFinding[] = strict && unread !== null ? [...found, { code: "UNREAD", what: unread }] : found;
  findings.sort((a, b) => SAFETY_CODES.indexOf(a.code) - SAFETY_CODES.indexOf(b.code));
  const moments = findings.map((f) => ("resetsAt" in f ? f.resetsAt : null));
  const resetsAt = moments.length > 0 && moments.every((m) => m !== null) ? Math.max(...(moments as number[])) : null;
  return { ok: !strict || findings.length === 0, strict, findings, resetsAt };
}
