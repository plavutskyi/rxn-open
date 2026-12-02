/**
 * Plan first: a trade plan in three lines — why I enter · where I'm wrong · how much I risk — the person's own
 * rules for hands, bots and agents alike, four checks beside the buttons, a journal entry for every trade and a mirror of
 * the week. Codes and numbers only: the words are the app's.
 *
 * - **My rules** (`Rules`): the week's budget (the most the week may lose), the risk of one trade, the account's day
 *   limit as it is (`day-limit.ts`), «plan only» (off unless the person turns it on), «warn against the trend» (on), and a
 *   pause after the Guard. Nothing set — everything goes as before: the rules only restrain (`rulesCheck`), and a way
 *   out (a close, a stop, the Guard) never asks them. A rule made stricter holds at once; one made looser waits for the
 *   next day or week (`tighterRules`), as the day limit does. The same rules go into a bot's or an agent's mandate
 *   (`rulesMandate`): the week's budget is its loss limit, one trade's risk its own, the day's loss its own — and the
 *   safety catch's limits as they are (`safety.ts`: trades a day, a pause after a run of losses, strict).
 * - **The week** is the device's: from local midnight on Monday to the next (`weekBounds`), counted as the day is —
 *   closed results less both fees, plus funding, on every dex (`day-limit.ts`, `tallyBetween`). Not read is not zero: with
 *   a budget set and the week unread, nothing is sized and nothing opens.
 * - **The plan** (`makePlan`): the market, the side, why (`trend` · `level` · `news` · `other`, with a line of the
 *   person's own), the stop where the plan is wrong — the Guard's trigger unless the person sets one, the nearer of the
 *   two when both stand — an optional target, and the size: what loses the trade's risk at that stop with both fees and
 *   10 bps of slippage each way, cut to the market's lot. Under Hyperliquid's $10 it is no order: the plan says how much
 *   the smallest one would risk at that stop, never sizes it up.
 * - **Four checks** — warnings, never refusals: against the trend on all three frames (`trendCheck`); a re-entry after
 *   the Guard closed the same market and side at least twice in a few hours (`reentryCheck`); money added on a day the
 *   day's loss limit was already reached (`topUpCheck`); a position held through the night — how far its exit stands,
 *   the night's funding, and the largest move against it of the last 30 nights (`nightCheck`).
 * - **The journal** (`planEntry`): the plan, or none, with the market at the entry — the trend on every frame, the price,
 *   the funding, up to three headlines by id, the replay's id — and a line the person may add later (`notedEntry`).
 * - **The mirror of the week** (`weekMirror`): facts only — with the trend and against it, the plan kept and broken,
 *   entries after the Guard, each a count and what it made after every fee.
 *
 * A trend is what the price did, not a forecast; a plan is the person's, not advice. Pure. Relative imports only:
 * `node --test` imports this module directly.
 */

import type { Bar } from "./backtest.ts";
import { TREND_SLIPPAGE } from "./bots/trend.ts";
import { dayBounds, dayLimitCheck, DAY_LIMIT_NONE, DAY_MS, sameDayLimit, sanitizeDayLimit, tallyBetween, tighterDayLimit, type DayAction, type DayLimit, type DayLimitProblem, type DayOffset, type DayTally } from "./day-limit.ts";
import { holdingCost, type OwnFunding } from "./funding.ts";
import type { PerpFill } from "./info.ts";
import type { JournalTrade, LedgerMove } from "./journal-trades.ts";
import { lotSize } from "./lot.ts";
import { safetyMandate, safetySet, SAFETY_NONE, sameSafety, sanitizeSafety, tighterSafety, type Safety, type SafetyMandate } from "./safety.ts";
import type { MandateInput } from "./mandate.ts";
import { MIN_ORDER_USD, wireSize } from "./market.ts";
import type { ReceiptFill } from "./receipt.ts";
import { TREND_FRAMES, wayOfSide, type TrendBoard, type TrendFrame, type TrendWay } from "./trend.ts";

export type Side = "long" | "short";

const HOUR_MS = 3_600_000;
const EPS = 1e-9;

export const PLAN = {
  /** A trade's risk unless the person says otherwise: a twentieth of the week's budget — $1 of $20. */
  riskShare: 0.05,
  /** Slippage the size reserves on each side of a trade, the trend bot's: 10 bps. */
  slippage: TREND_SLIPPAGE,
  /** The person's own line: at most this many characters. */
  noteMax: 140,
  /** A re-entry: the Guard closed the same market and side at least `reentryGuards` times in the last `reentryHours`. */
  reentryHours: 6,
  reentryGuards: 2,
  /** The night, in local hours: from 22:00 to 08:00; its check from `nightLeadHours` before it. */
  nightFromHour: 22,
  nightToHour: 8,
  nightLeadHours: 4,
  /** Nights the largest overnight move is read over. */
  nightDays: 30,
  /** A plan is broken when its trade lost more than this many times its risk: a stop moved away, or none. */
  brokenLoss: 1.5,
  /** A journal entry belongs to the trade on its market and side opened within this long of it. */
  matchMs: 5 * 60_000,
  /** At most this many headlines an entry keeps. */
  news: 3,
  /** A week's budget and a trade's risk: from a cent to $10 m; a pause: 1 hour to a week. */
  budgetMax: 10_000_000,
  pauseMaxHours: 168,
} as const;

/* ---------------------------------------------------------------- rules -- */

export type Rules = Readonly<{
  /** The most this week may lose, dollars — closed results, both fees and funding; null — no budget. */
  weeklyBudgetUsd: number | null;
  /** The most one trade may lose at its stop, fees and slippage in; null — `PLAN.riskShare` of the week's budget. */
  riskPerTradeUsd: number | null;
  /** The account's day limit (`day-limit.ts`): the one limit a day for hands, algorithms, bots and agents. */
  dayLimit: DayLimit;
  /** An opening needs a plan of its market and side; off unless the person turns it on. */
  planOnly: boolean;
  /** Say so when a plan goes against the trend on all three frames. */
  warnAgainstTrend: boolean;
  /** After the Guard closes a position, its market opens nothing for this many hours; null — no pause. */
  pauseAfterGuardHours: number | null;
  /** The safety catch (`safety.ts`): trades a day, a pause after a run of losses, strict; none unless the person sets them. */
  safety: Safety;
}>;

/** What a person who never set a rule has: everything goes as before, and the trend is said. */
export const RULES_DEFAULT: Rules = { weeklyBudgetUsd: null, riskPerTradeUsd: null, dayLimit: DAY_LIMIT_NONE, planOnly: false, warnAgainstTrend: true, pauseAfterGuardHours: null, safety: SAFETY_NONE };

const rec = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const numberOf = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};
/** Dollars within their range, to the cent: past an end, that end — a rule set too strict stays strict. */
const dollars = (value: unknown, max: number): number | null => {
  const n = numberOf(value);
  return n === null ? null : Math.min(max, Math.max(0.01, Math.round(n * 100) / 100));
};
const floorCents = (n: number): number => Math.floor(n * 100 + EPS) / 100;

/** Rules as the device kept them, or as a form typed them: an empty, zero or unreadable field is «not set». */
export function sanitizeRules(raw: unknown): Rules {
  const v = rec(raw);
  const budget = dollars(v.weeklyBudgetUsd, PLAN.budgetMax);
  const risk = dollars(v.riskPerTradeUsd, PLAN.budgetMax);
  const pause = numberOf(v.pauseAfterGuardHours);
  return {
    weeklyBudgetUsd: budget,
    riskPerTradeUsd: risk === null ? null : budget === null ? risk : Math.min(risk, budget),
    dayLimit: sanitizeDayLimit(v.dayLimit),
    planOnly: v.planOnly === true,
    warnAgainstTrend: v.warnAgainstTrend !== false,
    pauseAfterGuardHours: pause === null ? null : Math.min(PLAN.pauseMaxHours, Math.max(1, Math.round(pause))),
    safety: sanitizeSafety(v.safety),
  };
}

/** Whether any rule restrains: a budget, a trade's risk, a day limit, «plan only», a pause or the safety catch's own. */
export function rulesSet(rules: Rules): boolean {
  const d = rules.dayLimit;
  return rules.weeklyBudgetUsd !== null || rules.riskPerTradeUsd !== null || d.lossUsd !== null || d.volumeUsd !== null || d.leverage !== null || rules.planOnly || rules.pauseAfterGuardHours !== null || safetySet(rules.safety);
}

export function sameRules(a: Rules, b: Rules): boolean {
  return a.weeklyBudgetUsd === b.weeklyBudgetUsd && a.riskPerTradeUsd === b.riskPerTradeUsd && sameDayLimit(a.dayLimit, b.dayLimit) && a.planOnly === b.planOnly && a.warnAgainstTrend === b.warnAgainstTrend && a.pauseAfterGuardHours === b.pauseAfterGuardHours && sameSafety(a.safety, b.safety);
}

const smaller = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));
const longer = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.max(a, b));

/**
 * What holds now when a person changes the rules: each restraint the stricter of the old and the new — a smaller budget
 * and risk, «plan only» once on, the longer pause, the day limit's own (`tighterDayLimit`), the safety catch's own
 * (`tighterSafety`). A looser rule holds from the next week (the day limit: the next day). Whether the trend is said is a
 * warning, not a restraint: it changes at once.
 */
export function tighterRules(kept: Rules, next: Rules): Rules {
  return {
    weeklyBudgetUsd: smaller(kept.weeklyBudgetUsd, next.weeklyBudgetUsd),
    riskPerTradeUsd: smaller(tradeRisk(kept), tradeRisk(next)),
    dayLimit: tighterDayLimit(kept.dayLimit, next.dayLimit),
    planOnly: kept.planOnly || next.planOnly,
    warnAgainstTrend: next.warnAgainstTrend,
    pauseAfterGuardHours: longer(kept.pauseAfterGuardHours, next.pauseAfterGuardHours),
    safety: tighterSafety(kept.safety, next.safety),
  };
}

/** One trade's risk by the rules: the person's own, else `PLAN.riskShare` of the week's budget; null with neither. */
export function tradeRisk(rules: Rules): number | null {
  if (rules.riskPerTradeUsd !== null) return rules.riskPerTradeUsd;
  return rules.weeklyBudgetUsd === null ? null : Math.max(0.01, floorCents(rules.weeklyBudgetUsd * PLAN.riskShare));
}

/* ----------------------------------------------------------------- week -- */

const offsetAt = (offset: DayOffset, t: number): number => (typeof offset === "function" ? offset(t) : offset);
/** The local date of a moment, as a count of days since 1 Jan 1970 (a Thursday). */
const dateOf = (t: number, offset: DayOffset): number => Math.floor((t - offsetAt(offset, t) * 60_000) / DAY_MS);

/** The week a moment falls in: from local midnight on its Monday to the next Monday's — whole local days (`dayBounds`). */
export function weekBounds(now: number, offset: DayOffset): Readonly<{ since: number; until: number }> {
  const day = dayBounds(now, offset);
  const weekday = (((dateOf((day.since + day.until) / 2, offset) + 3) % 7) + 7) % 7;
  let since = day.since;
  for (let i = 0; i < weekday; i += 1) since = dayBounds(since - 1, offset).since;
  let until = day.until;
  for (let i = weekday; i < 6; i += 1) until = dayBounds(until, offset).until;
  return { since, until };
}

/** What the account came to this week: the day's count over the week (`tallyBetween`). */
export function weekTally(fills: readonly PerpFill[], funding: readonly OwnFunding[], now: number, offset: DayOffset): DayTally {
  const { since, until } = weekBounds(now, offset);
  return tallyBetween(fills, funding, since, until);
}

/** The week's budget as the person reads it. */
export type WeekStanding = Readonly<{
  since: number;
  until: number;
  /** A budget is set. */
  set: boolean;
  /** The week's fills are read for this week (always true with no budget). */
  read: boolean;
  budgetUsd: number | null;
  /** What the week came to so far; null — not read. */
  resultUsd: number | null;
  /** What it may still lose; null — no budget or not read. */
  lossLeftUsd: number | null;
  /** The budget is spent: nothing opens until `until`. */
  reached: boolean;
}>;

/** The week's budget against the week's tally (`weekTally`); a tally of another week says nothing of this one. */
export function weekStanding(rules: Rules, tally: DayTally | null | undefined, now: number, offset: DayOffset): WeekStanding {
  const { since, until } = weekBounds(now, offset);
  const budget = rules.weeklyBudgetUsd;
  const ours = tally && tally.since === since && tally.until === until ? tally : null;
  if (budget === null) return { since, until, set: false, read: true, budgetUsd: null, resultUsd: ours?.result ?? null, lossLeftUsd: null, reached: false };
  if (!ours) return { since, until, set: true, read: false, budgetUsd: budget, resultUsd: null, lossLeftUsd: null, reached: false };
  return { since, until, set: true, read: true, budgetUsd: budget, resultUsd: ours.result, lossLeftUsd: Math.max(0, budget + ours.result), reached: ours.result <= -budget + EPS };
}

/* -------------------------------------------------------- the mandate -- */

/**
 * The rules as a mandate's limits (`mandate.ts`, `draftMandate`), the same names; `leverageCap` — never above the bot's own;
 * and the safety catch's limits where the person set them (`safetyMandate`): the run keeps them as the person's hand does.
 */
export type RulesMandate = Readonly<Pick<MandateInput, "maxLossUsd" | "riskPerTradeUsd"> & Partial<Pick<MandateInput, "dailyLossUsd" | "validUntil">> & { leverageCap: number | null } & SafetyMandate>;

/**
 * What a bot's or an agent's mandate takes from the rules: its loss limit is what the week may still lose, one trade's
 * risk and the day's loss within it, and it lasts to the week's end. With no week given, the whole budget and the
 * mandate's own length. Null with no budget, a week given but not read (not read is not zero), or nothing left: such a
 * run has nothing it may lose.
 */
export function rulesMandate(rules: Rules, week?: WeekStanding | null): RulesMandate | null {
  if (rules.weeklyBudgetUsd === null) return null;
  if (week && (!week.read || week.lossLeftUsd === null)) return null;
  const left = week ? week.lossLeftUsd! : rules.weeklyBudgetUsd;
  const maxLossUsd = floorCents(Math.min(left, rules.weeklyBudgetUsd));
  if (!(maxLossUsd > 0)) return null;
  const risk = tradeRisk(rules)!;
  const day = rules.dayLimit.lossUsd;
  return {
    maxLossUsd,
    riskPerTradeUsd: floorCents(Math.min(risk, maxLossUsd)),
    ...(day === null ? {} : { dailyLossUsd: floorCents(Math.min(day, maxLossUsd)) }),
    ...(week ? { validUntil: week.until } : {}),
    leverageCap: rules.dayLimit.leverage,
    ...safetyMandate(rules.safety),
  };
}

/* ----------------------------------------------------------------- plan -- */

export type PlanWhy = "trend" | "level" | "news" | "other";
export const PLAN_WHYS: readonly PlanWhy[] = ["trend", "level", "news", "other"];

/** The person's own line: one line, trimmed, at most `PLAN.noteMax` characters; empty — none. */
export function cleanNote(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const line = text.replace(/\s+/g, " ").trim();
  return line === "" ? null : [...line].slice(0, PLAN.noteMax).join("");
}

export type Plan = Readonly<{
  version: 1;
  coin: string;
  side: Side;
  why: PlanWhy;
  note: string | null;
  /** The price the plan was made at: the middle of the book. */
  price: number;
  /** Where the plan is wrong: the stop it is sized to, and whose — the person's or the Guard's. */
  stop: number;
  stopFrom: "own" | "guard";
  target: number | null;
  /** Coins, cut to the lot; the lot itself. */
  size: number;
  lot: number;
  notionalUsd: number;
  /** What it loses at the stop: the move, both fees and the slippage. */
  riskUsd: number;
  /** What it makes at the target after the same costs; null — no target. */
  rewardUsd: number | null;
  /** The week's budget and what it had left when the plan was made; null — no budget. */
  budgetUsd: number | null;
  budgetLeftUsd: number | null;
  madeAt: number;
}>;

export type PlanProblem =
  /** No price to plan at. */
  | "NO_PRICE"
  /** No stop: none set and the Guard cannot stand. */
  | "NO_STOP"
  /** The stop is on the wrong side of the price: above it for a long, under it for a short. */
  | "STOP_SIDE"
  /** The target is on the wrong side: under the price for a long, above it for a short. */
  | "TARGET_SIDE"
  /** Why is not one of `PLAN_WHYS`. */
  | "WHY"
  /** No budget and no risk said for this trade. */
  | "NO_BUDGET"
  /** A budget is set and this week's fills are not read. */
  | "WEEK_UNREAD"
  /** This week's budget is spent. */
  | "WEEK_SPENT"
  /** At this stop the risk buys less than Hyperliquid's $10: `minRiskUsd` says what the smallest order would risk. */
  | "BELOW_MINIMUM";

export type PlanInput = Readonly<{
  coin: string;
  szDecimals: number;
  side: Side;
  why: PlanWhy;
  note?: string | null;
  /** The middle of the book now. */
  price: number;
  /** The person's own stop; null — the Guard's. */
  stop?: number | null;
  /** The Guard's trigger for this side and leverage (`guardPlace`); null — it cannot stand. */
  guard: number | null;
  target?: number | null;
  /** A taker's fee of one fill, as a fraction: Hyperliquid's and RXN's. */
  takerRate: number;
  rules: Rules;
  week: WeekStanding;
  /** Dollars the person chose to risk on this trade; never above the rule's own risk, when set, nor what the week has left. */
  riskUsd?: number | null;
  /** The most the order may be worth (the margin free times the leverage); null — no cap here. */
  maxNotionalUsd?: number | null;
  now: number;
}>;

export type PlanResult = Readonly<{
  plan: Plan | null;
  problem: PlanProblem | null;
  /** The risk the plan was allowed: the trade's, within the week's. */
  riskAllowedUsd: number | null;
  /** The person's stop stood past the Guard's trigger: the Guard fires first, so the plan is sized to it. */
  guardFirst: boolean;
  /** With `BELOW_MINIMUM`: what an order of $10 risks at this stop. */
  minRiskUsd: number | null;
}>;

const refuse = (problem: PlanProblem, more: Partial<PlanResult> = {}): PlanResult => ({ plan: null, problem, riskAllowedUsd: null, guardFirst: false, minRiskUsd: null, ...more });
const below = (side: Side, a: number, b: number) => (side === "long" ? a < b : a > b);

/** What one coin loses from the price to a stop: the move, and both fills' fees and slippage. */
export const lossPerCoin = (price: number, stop: number, takerRate: number): number => Math.abs(price - stop) + (price + stop) * (takerRate + PLAN.slippage);

/** A plan from the person's three lines and the rules: sized, or why not. */
export function makePlan(input: PlanInput): PlanResult {
  const { side, price } = input;
  if (!(Number.isFinite(price) && price > 0)) return refuse("NO_PRICE");
  if (!PLAN_WHYS.includes(input.why)) return refuse("WHY");
  const guard = typeof input.guard === "number" && input.guard > 0 && below(side, input.guard, price) ? input.guard : null;
  const own = typeof input.stop === "number" && Number.isFinite(input.stop) ? input.stop : null;
  if (own !== null && !(own > 0 && below(side, own, price))) return refuse("STOP_SIDE");
  if (own === null && guard === null) return refuse("NO_STOP");
  // The nearer of the two fires first: a person's stop past the Guard is never reached.
  const guardFirst = own !== null && guard !== null && below(side, own, guard);
  const stop = own === null || guardFirst ? guard! : own;
  const target = typeof input.target === "number" && Number.isFinite(input.target) ? input.target : null;
  if (target !== null && !(target > 0 && below(side, price, target))) return refuse("TARGET_SIDE");

  const { rules, week } = input;
  // A risk said for this trade stays within the rule's own, when the person set one.
  let allowed = typeof input.riskUsd === "number" && Number.isFinite(input.riskUsd) && input.riskUsd > 0 ? Math.min(input.riskUsd, rules.riskPerTradeUsd ?? Infinity) : tradeRisk(rules);
  if (allowed === null) return refuse("NO_BUDGET");
  if (week.set) {
    if (!week.read || week.lossLeftUsd === null) return refuse("WEEK_UNREAD");
    if (week.reached || !(week.lossLeftUsd > EPS)) return refuse("WEEK_SPENT");
    allowed = Math.min(allowed, week.lossLeftUsd);
  }
  const perCoin = lossPerCoin(price, stop, input.takerRate);
  const lot = lotSize(input.szDecimals);
  const cap = typeof input.maxNotionalUsd === "number" && input.maxNotionalUsd > 0 ? input.maxNotionalUsd / price : Infinity;
  const size = Number(wireSize(Math.min(allowed / perCoin, cap), input.szDecimals));
  if (!(size * price >= MIN_ORDER_USD - EPS)) {
    const least = Math.ceil(MIN_ORDER_USD / price / lot - EPS) * lot;
    return refuse("BELOW_MINIMUM", { riskAllowedUsd: allowed, guardFirst, minRiskUsd: least * perCoin });
  }
  const rewardUsd = target === null ? null : size * (Math.abs(target - price) - (price + target) * (input.takerRate + PLAN.slippage));
  return {
    plan: {
      version: 1,
      coin: input.coin,
      side,
      why: input.why,
      note: cleanNote(input.note),
      price,
      stop,
      stopFrom: stop === own ? "own" : "guard",
      target,
      size,
      lot,
      notionalUsd: size * price,
      riskUsd: size * perCoin,
      rewardUsd,
      budgetUsd: rules.weeklyBudgetUsd,
      budgetLeftUsd: week.set ? week.lossLeftUsd : null,
      madeAt: input.now,
    },
    problem: null,
    riskAllowedUsd: allowed,
    guardFirst,
    minRiskUsd: null,
  };
}

/* --------------------------------------------------------- the Guard -- */

/** A position the Guard closed: its market and side, when, and what it came to after both fees. */
export type GuardExit = Readonly<{ coin: string; side: Side; at: number; netUsd: number }>;

/**
 * The Guard's closes from receipts' fills (`receipt.ts`, `by: "guard"`), one an order: a sell closed a long, a buy a
 * short; when — its first fill; what — its closed results less both fees. Oldest first.
 */
export function guardExitsOf(fills: readonly ReceiptFill[]): readonly GuardExit[] {
  const byOrder = new Map<string, { coin: string; side: Side; at: number; netUsd: number }>();
  for (const f of fills) {
    if (f.by !== "guard") continue;
    const key = `${f.coin}|${f.key}`;
    const net = f.closedPnl - f.fee - f.builderFee;
    const one = byOrder.get(key);
    if (one) {
      one.at = Math.min(one.at, f.time);
      one.netUsd += net;
    } else byOrder.set(key, { coin: f.coin, side: f.side === "sell" ? "long" : "short", at: f.time, netUsd: net });
  }
  return [...byOrder.values()].sort((a, b) => a.at - b.at);
}

/* --------------------------------------------------------------- checks -- */

/** Against the trend: every frame read and every one the other way. */
export type TrendCheck = Readonly<{ code: "AGAINST_TREND"; side: Side; ways: Readonly<Record<TrendFrame, TrendWay>>; adx: Readonly<Record<TrendFrame, number>> }>;

/** A long while all three frames go down, a short while all three go up; null otherwise — or with a frame not read. */
export function trendCheck(side: Side, board: TrendBoard): TrendCheck | null {
  const against = wayOfSide(side) === "up" ? "down" : "up";
  if (!TREND_FRAMES.every((f) => board[f]?.way === against)) return null;
  const ways = { "1h": against, "4h": against, "1d": against } as const;
  return { code: "AGAINST_TREND", side, ways, adx: { "1h": board["1h"]!.adx, "4h": board["4h"]!.adx, "1d": board["1d"]!.adx } };
}

/** A re-entry after the Guard: how many times it closed this market and side in the window, when, and what that cost. */
export type ReentryCheck = Readonly<{ code: "REENTRY_AFTER_GUARD"; coin: string; side: Side; exits: number; hours: number; firstAt: number; lastAt: number; netUsd: number }>;

/** The Guard closed `coin` on this `side` at least `least` times from `hours` ago up to `now`; null otherwise. */
export function reentryCheck(coin: string, side: Side, exits: readonly GuardExit[], now: number, hours: number = PLAN.reentryHours, least: number = PLAN.reentryGuards): ReentryCheck | null {
  const from = now - hours * HOUR_MS;
  const these = exits.filter((e) => e.coin === coin && e.side === side && e.at >= from && e.at <= now);
  if (these.length < least) return null;
  return { code: "REENTRY_AFTER_GUARD", coin, side, exits: these.length, hours, firstAt: Math.min(...these.map((e) => e.at)), lastAt: Math.max(...these.map((e) => e.at)), netUsd: these.reduce((s, e) => s + e.netUsd, 0) };
}

/** Money added on a day the day's loss limit was already reached: the deposits after it, and one about to be made. */
export type TopUpCheck = Readonly<{ code: "TOPUP_AFTER_LIMIT"; lossLimitUsd: number; dayResultUsd: number; deposits: number; depositsUsd: number; pendingUsd: number; resetsAt: number }>;

export type TopUpInput = Readonly<{
  limit: DayLimit;
  /** The day's fills and funding, as the day limit reads them. */
  fills: readonly PerpFill[];
  funding: readonly OwnFunding[];
  /** Money in and out of the account (`parseLedger`): only deposits count. */
  ledger: readonly LedgerMove[];
  /** A deposit the person is about to make, dollars; 0 — none. */
  pendingUsd?: number;
  now: number;
  offset: DayOffset;
}>;

/**
 * Each of today's deposits that came once the day had already lost its limit (the day's count up to that moment), and
 * one about to be made while it has; null with no loss limit or no such money.
 */
export function topUpCheck(input: TopUpInput): TopUpCheck | null {
  const loss = input.limit.lossUsd;
  if (loss === null) return null;
  const { since, until } = dayBounds(input.now, input.offset);
  const reachedAt = (t: number) => tallyBetween(input.fills, input.funding, since, t).result <= -loss + EPS;
  const after = input.ledger.filter((m) => m.type === "deposit" && m.time >= since && m.time <= input.now && m.usdc > 0 && reachedAt(m.time));
  const result = tallyBetween(input.fills, input.funding, since, Math.min(until, input.now + 1)).result;
  const pending = (input.pendingUsd ?? 0) > 0 && result <= -loss + EPS ? input.pendingUsd! : 0;
  if (after.length === 0 && pending === 0) return null;
  return { code: "TOPUP_AFTER_LIMIT", lossLimitUsd: loss, dayResultUsd: result, deposits: after.length, depositsUsd: after.reduce((s, m) => s + m.usdc, 0), pendingUsd: pending, resetsAt: until };
}

/** A position through the night: where its exit stands, the night's funding, and the largest night of the last 30. */
export type NightCheck = Readonly<{
  code: "OVERNIGHT";
  /** The night ahead, local: from its start (now, inside it) to its end; its hours. */
  from: number;
  until: number;
  hours: number;
  /** How far the Guard's trigger stands from the price, a share of it; null — none. */
  guardShare: number | null;
  /** The exit that fires first — the Guard's or the stop — how far, a share of the price, and what the position loses there before fees. */
  exitBy: "guard" | "stop" | null;
  exitShare: number | null;
  exitLossUsd: number | null;
  /** The night's funding at this hour's rate: above zero — the position pays. */
  fundingUsd: number | null;
  /** The largest move against this side in one night of the last `PLAN.nightDays`, a share of that night's open, and the night it was. */
  worstShare: number | null;
  worstAt: number | null;
  /** The largest move either way in one of those nights. */
  widestShare: number | null;
  /** Whole nights read. */
  nights: number;
  /** That night's move would have reached the exit. */
  reachesExit: boolean;
}>;

export type NightInput = Readonly<{
  side: Side;
  /** The price it is entered or marked at, and its size in coins. */
  price: number;
  size: number;
  guard: number | null;
  stop: number | null;
  /** This hour's funding rate, per hour; null — not read. */
  fundingHourly: number | null;
  /** Hourly candles of the market, oldest first: the last `PLAN.nightDays` days at least. */
  hours: readonly Bar[];
  now: number;
  offset: DayOffset;
}>;

const localHour = (t: number, offset: DayOffset): number => {
  const local = t - offsetAt(offset, t) * 60_000;
  return Math.floor((((local % DAY_MS) + DAY_MS) % DAY_MS) / HOUR_MS);
};
const inNight = (t: number, offset: DayOffset): boolean => {
  const h = localHour(t, offset);
  return h >= PLAN.nightFromHour || h < PLAN.nightToHour;
};
/** The next local hour after `t`, in ms: every hour of the device's clock, half-hour zones too. */
const nextLocalHour = (t: number, offset: DayOffset): number => {
  const off = offsetAt(offset, t) * 60_000;
  return (Math.floor((t - off) / HOUR_MS) + 1) * HOUR_MS + off;
};

/** The night ahead of `now`, local: the one it is in, or the next. */
export function nightAhead(now: number, offset: DayOffset): Readonly<{ from: number; until: number }> {
  let from = now;
  for (let i = 0; i < 26 && !inNight(from, offset); i += 1) from = nextLocalHour(from, offset);
  let until = nextLocalHour(from, offset);
  for (let i = 0; i < 26 && inNight(until, offset); i += 1) until = nextLocalHour(until, offset);
  return { from, until };
}

/** The night a candle of the night belongs to: the local date it began on. */
const nightOf = (t: number, offset: DayOffset): number => Math.floor((t - offsetAt(offset, t) * 60_000 - PLAN.nightFromHour * HOUR_MS) / DAY_MS);

/** The whole nights of the last `days` before `now` in hourly candles: each one's open, high and low. */
export function nightsOf(hours: readonly Bar[], now: number, offset: DayOffset, days: number = PLAN.nightDays): readonly Readonly<{ night: number; at: number; o: number; h: number; l: number }>[] {
  const length = 24 - PLAN.nightFromHour + PLAN.nightToHour;
  const groups = new Map<number, Bar[]>();
  for (const b of hours) {
    if (b.t < now - days * DAY_MS || b.t + HOUR_MS > now || !inNight(b.t, offset)) continue;
    const key = nightOf(b.t, offset);
    const list = groups.get(key) ?? [];
    list.push(b);
    groups.set(key, list);
  }
  const out: { night: number; at: number; o: number; h: number; l: number }[] = [];
  for (const [night, list] of groups) {
    list.sort((a, b) => a.t - b.t);
    const first = list[0]!;
    const last = list.at(-1)!;
    // A whole night: from its first hour to its last — one hour less or more where the clocks change.
    if (localHour(first.t, offset) !== PLAN.nightFromHour || localHour(last.t, offset) !== PLAN.nightToHour - 1 || list.length < length - 1) continue;
    out.push({ night, at: first.t, o: first.o, h: Math.max(...list.map((b) => b.h)), l: Math.min(...list.map((b) => b.l)) });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * A position held through the night: from `PLAN.nightLeadHours` before the local night and inside it — how far its exit
 * stands, the night's funding at this hour's rate, and the largest move against its side in one of the last
 * `PLAN.nightDays` nights. Null earlier in the day.
 */
export function nightCheck(input: NightInput): NightCheck | null {
  const { side, price, now, offset } = input;
  if (!(price > 0)) return null;
  const { from, until } = nightAhead(now, offset);
  if (from - now > PLAN.nightLeadHours * HOUR_MS) return null;
  const hours = (until - from) / HOUR_MS;
  const valid = (p: number | null) => (typeof p === "number" && p > 0 && below(side, p, price) ? p : null);
  const guard = valid(input.guard);
  const stop = valid(input.stop);
  const exit = guard === null ? stop : stop === null ? guard : below(side, stop, guard) ? guard : stop;
  const exitBy = exit === null ? null : exit === guard ? "guard" : "stop";
  const share = (p: number | null) => (p === null ? null : Math.abs(price - p) / price);
  const nights = nightsOf(input.hours, now, offset);
  let worstShare: number | null = null;
  let worstAt: number | null = null;
  let widestShare: number | null = null;
  for (const n of nights) {
    const down = 1 - n.l / n.o;
    const up = n.h / n.o - 1;
    const against = side === "long" ? down : up;
    if (worstShare === null || against > worstShare) {
      worstShare = against;
      worstAt = n.at;
    }
    widestShare = Math.max(widestShare ?? 0, down, up);
  }
  const exitShare = share(exit);
  return {
    code: "OVERNIGHT",
    from,
    until,
    hours,
    guardShare: share(guard),
    exitBy,
    exitShare,
    exitLossUsd: exit === null ? null : Math.abs(price - exit) * Math.abs(input.size),
    fundingUsd: input.fundingHourly === null ? null : holdingCost(side, price * Math.abs(input.size), input.fundingHourly, hours),
    worstShare,
    worstAt,
    widestShare,
    nights: nights.length,
    reachesExit: exitShare !== null && worstShare !== null && worstShare >= exitShare - EPS,
  };
}

export type PlanCheck = TrendCheck | ReentryCheck | TopUpCheck | NightCheck;
export type PlanCheckCode = PlanCheck["code"];
export const PLAN_CHECK_CODES: readonly PlanCheckCode[] = ["AGAINST_TREND", "REENTRY_AFTER_GUARD", "TOPUP_AFTER_LIMIT", "OVERNIGHT"];

/** Every check of an opening at once, in `PLAN_CHECK_CODES` order; against the trend only while the rules say so. */
export function planChecks(input: Readonly<{ rules: Rules; coin: string; side: Side; board: TrendBoard; exits: readonly GuardExit[]; topUp: Omit<TopUpInput, "limit" | "now"> | null; night: Omit<NightInput, "side" | "now"> | null; now: number }>): readonly PlanCheck[] {
  const out: PlanCheck[] = [];
  const trend = input.rules.warnAgainstTrend ? trendCheck(input.side, input.board) : null;
  if (trend) out.push(trend);
  const again = reentryCheck(input.coin, input.side, input.exits, input.now);
  if (again) out.push(again);
  const topUp = input.topUp ? topUpCheck({ ...input.topUp, limit: input.rules.dayLimit, now: input.now }) : null;
  if (topUp) out.push(topUp);
  const night = input.night ? nightCheck({ ...input.night, side: input.side, now: input.now }) : null;
  if (night) out.push(night);
  return out;
}

/* ---------------------------------------------------------- the rules -- */

export type RulesProblem =
  | DayLimitProblem
  /** The week's budget is spent. */
  | "WEEK_BUDGET"
  /** A budget is set and this week's fills are not read. */
  | "WEEK_UNREAD"
  /** The Guard closed this market less than the pause ago. */
  | "GUARD_PAUSE"
  /** «Plan only»: no plan of this market and side. */
  | "PLAN_REQUIRED"
  /** «Plan only»: the order is larger than its plan. */
  | "PLAN_SIZE";

export type RulesVerdict = Readonly<{ ok: boolean; problem: RulesProblem | null; resetsAt: number | null }>;

const GO: RulesVerdict = { ok: true, problem: null, resetsAt: null };

/**
 * The one check before an action that adds risk, by hand, algorithm, bot or agent: it goes, or why not — the day limit
 * first (`dayLimitCheck`), then the week's budget, the pause after the Guard, and «plan only». A way out (`opens` false)
 * always goes; no rule set — everything goes, as before.
 */
export function rulesCheck(input: Readonly<{ rules: Rules; action: DayAction & Readonly<{ coin: string; side: Side; size?: number | null }>; plan: Plan | null; day: DayTally | null | undefined; week: WeekStanding; exits: readonly GuardExit[]; now: number }>): RulesVerdict {
  const { rules, action, now } = input;
  if (!action.opens) return GO;
  const day = dayLimitCheck(rules.dayLimit, input.day, action, now);
  if (!day.ok) return { ok: false, problem: day.problem, resetsAt: day.resetsAt };
  if (input.week.set && !input.week.read) return { ok: false, problem: "WEEK_UNREAD", resetsAt: null };
  if (input.week.set && input.week.reached) return { ok: false, problem: "WEEK_BUDGET", resetsAt: input.week.until };
  const pause = rules.pauseAfterGuardHours;
  if (pause !== null) {
    const last = input.exits.filter((e) => e.coin === action.coin && e.at <= now).reduce<number | null>((t, e) => (t === null ? e.at : Math.max(t, e.at)), null);
    if (last !== null && now < last + pause * HOUR_MS) return { ok: false, problem: "GUARD_PAUSE", resetsAt: last + pause * HOUR_MS };
  }
  if (rules.planOnly) {
    const plan = input.plan;
    if (!plan || plan.coin !== action.coin || plan.side !== action.side) return { ok: false, problem: "PLAN_REQUIRED", resetsAt: null };
    if (typeof action.size === "number" && action.size > plan.size + plan.lot / 2) return { ok: false, problem: "PLAN_SIZE", resetsAt: null };
  }
  return GO;
}

/* -------------------------------------------------------- the journal -- */

/** The market on one frame at the entry: its way and how strongly (`trend.ts`); null — not read. */
export type EntryTrend = Readonly<Record<TrendFrame, Readonly<{ way: TrendWay; adx: number }> | null>>;

export type PlanEntry = Readonly<{
  version: 1;
  /** The market, the side and the moment: one entry a trade. */
  id: string;
  at: number;
  coin: string;
  side: Side;
  /** The plan it was opened with; null — none. */
  plan: Plan | null;
  /** The market at the entry: the price, this hour's funding rate, the trend on every frame. */
  price: number;
  fundingHourly: number | null;
  trend: EntryTrend;
  /** Up to three headlines, by id, the newest first. */
  news: readonly string[];
  /** The replay of the trade, by id; null — none yet. */
  replay: string | null;
  /** The checks that stood at the entry. */
  checks: readonly PlanCheckCode[];
  /** The person's own line, added at any time. */
  note: string | null;
}>;

const ID = /^[A-Za-z0-9:_.-]{1,96}$/;
const idOrNull = (v: unknown): string | null => (typeof v === "string" && ID.test(v) ? v : null);
const coinOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9:@/_-]{1,32}$/.test(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The trend on every frame as the entry keeps it. */
export const entryTrendOf = (board: TrendBoard): EntryTrend => ({
  "1h": board["1h"] ? { way: board["1h"].way, adx: board["1h"].adx } : null,
  "4h": board["4h"] ? { way: board["4h"].way, adx: board["4h"].adx } : null,
  "1d": board["1d"] ? { way: board["1d"].way, adx: board["1d"].adx } : null,
});

/** The entry a trade writes at its fill: what the person planned, and what the market was. */
export function planEntry(input: Readonly<{ coin: string; side: Side; at: number; plan: Plan | null; price: number; fundingHourly: number | null; board: TrendBoard; news?: readonly string[]; replay?: string | null; checks?: readonly PlanCheck[] | readonly PlanCheckCode[] }>): PlanEntry {
  const codes = (input.checks ?? []).map((c) => (typeof c === "string" ? c : c.code));
  return {
    version: 1,
    id: `${input.coin}:${input.side}:${input.at}`,
    at: input.at,
    coin: input.coin,
    side: input.side,
    plan: input.plan && input.plan.coin === input.coin && input.plan.side === input.side ? input.plan : null,
    price: input.price,
    fundingHourly: finite(input.fundingHourly) ? input.fundingHourly : null,
    trend: entryTrendOf(input.board),
    news: [...new Set((input.news ?? []).map(idOrNull).filter((v): v is string => v !== null))].slice(0, PLAN.news),
    replay: idOrNull(input.replay),
    checks: PLAN_CHECK_CODES.filter((c) => codes.includes(c)),
    note: null,
  };
}

/** The entry with the person's line; an empty one takes it away. */
export const notedEntry = (entry: PlanEntry, note: unknown): PlanEntry => ({ ...entry, note: cleanNote(note) });

/** The entry with its replay, once there is one. */
export const replayedEntry = (entry: PlanEntry, replay: unknown): PlanEntry => ({ ...entry, replay: idOrNull(replay) });

const sideOk = (v: unknown): v is Side => v === "long" || v === "short";
const wayOk = (v: unknown): v is TrendWay => v === "up" || v === "down" || v === "flat";

function planOf(raw: unknown): Plan | null {
  const p = rec(raw);
  const nums = ["price", "stop", "size", "lot", "notionalUsd", "riskUsd", "madeAt"] as const;
  if (p.version !== 1 || !coinOk(p.coin) || !sideOk(p.side) || !PLAN_WHYS.includes(p.why as PlanWhy) || !nums.every((k) => finite(p[k]) && (p[k] as number) >= 0)) return null;
  if (p.stopFrom !== "own" && p.stopFrom !== "guard") return null;
  const orNull = (v: unknown) => (finite(v) ? v : null);
  return {
    version: 1,
    coin: p.coin,
    side: p.side,
    why: p.why as PlanWhy,
    note: cleanNote(p.note),
    price: p.price as number,
    stop: p.stop as number,
    stopFrom: p.stopFrom,
    target: orNull(p.target),
    size: p.size as number,
    lot: p.lot as number,
    notionalUsd: p.notionalUsd as number,
    riskUsd: p.riskUsd as number,
    rewardUsd: orNull(p.rewardUsd),
    budgetUsd: orNull(p.budgetUsd),
    budgetLeftUsd: orNull(p.budgetLeftUsd),
    madeAt: p.madeAt as number,
  };
}

/** An entry as the device kept it, read back: one it cannot read whole is none — never half an entry. */
export function sanitizePlanEntry(raw: unknown): PlanEntry | null {
  const e = rec(raw);
  if (e.version !== 1 || !coinOk(e.coin) || !sideOk(e.side) || !finite(e.at) || !finite(e.price)) return null;
  const plan = e.plan === null ? null : planOf(e.plan);
  if (e.plan !== null && plan === null) return null;
  const t = rec(e.trend);
  const frame = (v: unknown) => {
    const f = rec(v);
    return wayOk(f.way) && finite(f.adx) ? { way: f.way, adx: f.adx } : null;
  };
  const checks = Array.isArray(e.checks) ? e.checks : [];
  return {
    version: 1,
    id: `${e.coin}:${e.side}:${e.at}`,
    at: e.at,
    coin: e.coin,
    side: e.side,
    plan: plan && plan.coin === e.coin && plan.side === e.side ? plan : null,
    price: e.price,
    fundingHourly: finite(e.fundingHourly) ? e.fundingHourly : null,
    trend: { "1h": frame(t["1h"]), "4h": frame(t["4h"]), "1d": frame(t["1d"]) },
    news: (Array.isArray(e.news) ? e.news : []).map(idOrNull).filter((v): v is string => v !== null).slice(0, PLAN.news),
    replay: idOrNull(e.replay),
    checks: PLAN_CHECK_CODES.filter((c) => checks.includes(c)),
    note: cleanNote(e.note),
  };
}

/* --------------------------------------------------------- the mirror -- */

/** How the trade stood to the trend at its entry: with it on all three frames, against it on all three, mixed, or not read. */
export type EntryAlignment = "with" | "against" | "mixed" | "unread";

export function alignmentOf(side: Side, trend: EntryTrend): EntryAlignment {
  const ways = TREND_FRAMES.map((f) => trend[f]?.way ?? null);
  if (ways.some((w) => w === null)) return "unread";
  const mine = wayOfSide(side);
  if (ways.every((w) => w === mine)) return "with";
  if (ways.every((w) => w !== "flat" && w !== mine)) return "against";
  return "mixed";
}

/** What broke a plan: the position grew past its size, or the trade lost more than `PLAN.brokenLoss` times its risk. */
export type PlanBreak = "ADDED" | "LOSS_OVER_RISK";

/** A closed trade against its plan: kept, or what broke it. */
export function planBreaks(plan: Plan, trade: Pick<JournalTrade, "size" | "net">): readonly PlanBreak[] {
  const out: PlanBreak[] = [];
  if (trade.size > plan.size + plan.lot / 2) out.push("ADDED");
  if (trade.net < -plan.riskUsd * PLAN.brokenLoss - EPS) out.push("LOSS_OVER_RISK");
  return out;
}

/** The entry a trade was opened with: its market and side, the nearest within `PLAN.matchMs`; each entry once. */
export function entriesOfTrades(trades: readonly Pick<JournalTrade, "id" | "coin" | "side" | "openedAt">[], entries: readonly PlanEntry[]): ReadonlyMap<string, PlanEntry> {
  const out = new Map<string, PlanEntry>();
  const used = new Set<string>();
  for (const trade of [...trades].sort((a, b) => a.openedAt - b.openedAt)) {
    let best: PlanEntry | null = null;
    for (const e of entries) {
      if (used.has(e.id) || e.coin !== trade.coin || e.side !== trade.side || Math.abs(e.at - trade.openedAt) > PLAN.matchMs) continue;
      if (!best || Math.abs(e.at - trade.openedAt) < Math.abs(best.at - trade.openedAt)) best = e;
    }
    if (best) {
      out.set(trade.id, best);
      used.add(best.id);
    }
  }
  return out;
}

export type MirrorBucket = Readonly<{ count: number; netUsd: number }>;

export type Mirror = Readonly<{
  since: number;
  until: number;
  /** Trades closed this week, and what they made after every fee and the funding. */
  closed: MirrorBucket;
  /** Trades opened this week and still open: not counted below until they close. */
  open: number;
  trend: Readonly<Record<EntryAlignment, MirrorBucket>>;
  /** The plan kept, broken, or none. */
  kept: MirrorBucket;
  broken: MirrorBucket;
  unplanned: MirrorBucket;
  /** What broke the broken ones: a trade can break both ways. */
  breaks: Readonly<Record<PlanBreak, number>>;
  /** Opened after the Guard closed its market and side at least twice in a few hours (`reentryCheck`). */
  afterGuard: MirrorBucket;
}>;

const bucket = () => ({ count: 0, netUsd: 0 });

/**
 * The week in facts: every trade closed in it — with the trend or against it, by its plan or not, and the ones opened
 * after the Guard — each a count and what it made. `trades` — the journal's (`journal.ts`, `tradesOf`); `exits` — the
 * Guard's (`guardExitsOf`).
 */
export function weekMirror(input: Readonly<{ entries: readonly PlanEntry[]; trades: readonly JournalTrade[]; exits: readonly GuardExit[]; now: number; offset: DayOffset }>): Mirror {
  const { since, until } = weekBounds(input.now, input.offset);
  const closed = input.trades.filter((t) => t.closedAt !== null && t.closedAt >= since && t.closedAt < until);
  const open = input.trades.filter((t) => t.closedAt === null && t.openedAt >= since && t.openedAt < until).length;
  const matched = entriesOfTrades(closed, input.entries);
  const all = bucket();
  const trend = { with: bucket(), against: bucket(), mixed: bucket(), unread: bucket() };
  const kept = bucket();
  const broken = bucket();
  const unplanned = bucket();
  const breaks = { ADDED: 0, LOSS_OVER_RISK: 0 };
  const afterGuard = bucket();
  const add = (b: { count: number; netUsd: number }, net: number) => {
    b.count += 1;
    b.netUsd += net;
  };
  for (const t of closed) {
    add(all, t.net);
    const entry = matched.get(t.id) ?? null;
    add(trend[entry ? alignmentOf(t.side, entry.trend) : "unread"], t.net);
    if (!entry?.plan) add(unplanned, t.net);
    else {
      const why = planBreaks(entry.plan, t);
      add(why.length ? broken : kept, t.net);
      for (const b of why) breaks[b] += 1;
    }
    if (reentryCheck(t.coin, t.side, input.exits.filter((e) => e.at < t.openedAt), t.openedAt)) add(afterGuard, t.net);
  }
  return { since, until, closed: all, open, trend, kept, broken, unplanned, breaks, afterGuard };
}
