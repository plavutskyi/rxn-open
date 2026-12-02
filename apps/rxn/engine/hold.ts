/**
 * «Hold this plan for me»: a person's trade plan (`plan.ts` — why I enter · where I'm wrong · where I take, sized
 * from the risk at the stop) handed in one tap to a bot, which then does exactly that plan and nothing past it, inside the
 * person's own rules.
 *
 * - **The plan becomes a mandate** (`holdOf`): the bot's parameters are the plan's own — its market and side, its stop,
 *   its take, its size and its risk — and a mandate of version 2 (`mandate.ts`) is drawn from them: one market, the stop
 *   as its stop line, one trade's risk the plan's, the worst case (the plan's risk, a gap past the stop, the funding of its
 *   horizon) inside the loss limit, and the loss limit inside what the week's budget has left (`rulesMandate`). The loss
 *   limit is also at least a twentieth of what the position is worth (a mandate holds at most `MANDATE.notionalPerLoss` ×
 *   its loss limit): a tight stop sizes a position past twenty times the week left even where its worst case fits —
 *   `NOTIONAL`, not `WEEK_LEFT`. The rules are asked as an order of the person's own would ask them (`rulesCheck`): the
 *   day's limit, the week's budget, the pause after the Guard. Nothing is set — the plan alone bounds it.
 * - **Its time**: it waits `HOLD.entryMs` for its entry and holds `HOLD.holdMs` at most — and, with a weekly budget, never
 *   past the end of the week that budget is for (`week.until`): a plan held late in the week has only the rest of it.
 * - **The leverage** is the lowest whole one, from 1×, at which the free money backs the position and the Guard — at
 *   `HOLD.guardWay` of the way to the liquidation — stands beyond the stop: the plan's stop is met first. Never above the bot's
 *   ceiling, the market's or the person's daily limit's.
 * - **It enters once, by the plan's condition** (`holdStep`): at once; «when the trend agrees» — the 1-hour and 4-hour
 *   lights both go the plan's way (`trend.ts`), for a plan made on the trend; or at a price. Only while the price stands
 *   between the stop and the take, the market is flat, and the rules let an opening go — and sized again at the price of
 *   the entry, never above the plan's size nor its risk. The price at the stop before the entry ends it with nothing
 *   opened; no entry within `HOLD.entryMs` ends it too.
 * - **It holds what it entered**: the stop and the take on the book from the fill, put back where they went missing, the
 *   Guard on. A price past the stop with the position still open is closed at the market — the plan was wrong; past the
 *   take, the same — the plan is done. It never adds, never moves the stop, never enters again.
 * - **It ends** when the plan is done (the take), wrong (the stop), the Guard closed it, the position was changed or closed
 *   by hand, its time ran out — or the person cancelled it. Once it holds a position, an end leaves that position with its
 *   stop and take on the book: the person's again.
 * - **Every order is asked** (`holdOrderProblem`): the mandate's own checks (`orderProblem`), then the plan's — once, before
 *   its entry window closes, its side, at most its size, at its stop, at most its leverage, short of its take, by its
 *   price condition, at most its risk. A way out always goes. «When the trend agrees» is the runner's to read (`holdStep`):
 *   an order carries no lights, so the order check cannot ask it.
 *
 * The same parameters and mandate serve a bot and an agent: what runs it is the caller's (Demo's paper book here). Live has
 * no host yet (`PILOT_HOSTS.plan` is empty): it waits for an executor and a signer that asks `holdOrderProblem` before every
 * order, and for prices put on the venue's grid — the stop is kept as typed and compared exactly, and an order's risk is
 * counted at its limit price. A gap or an outage can lose more than the plan's risk: the
 * mandate's loss limit counts a gap past the stop, and the words a person reads say «more in a gap».
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { dexOf, marketNameAllowed } from "./allow.ts";
import type { DayTally } from "./day-limit.ts";
import { lotSize } from "./lot.ts";
import { BOT_RULES, draftMandate, fundingAllowance, launchProblem, MANDATE, mandateProblem, orderProblem, orderRiskUsd, paramsHash, type ActiveRun, type BotOrder, type LaunchRisk, type MandateNetwork, type MandateProblem, type MandateV2, type Revoked, type RunUsage, type Venue } from "./mandate.ts";
import { isolatedLiquidationPrice, MIN_ORDER_USD, wireSize } from "./market.ts";
import { lossPerCoin, PLAN, PLAN_WHYS, rulesCheck, rulesMandate, tradeRisk, type GuardExit, type Plan, type PlanWhy, type Rules, type RulesProblem, type RulesVerdict, type Side, type WeekStanding } from "./plan.ts";
import { wayOfSide, type TrendBoard, type TrendFrame } from "./trend.ts";

export const HOLD_VERSION = 1;

const HOUR_MS = 3_600_000;
const EPS = 1e-9;

export const HOLD = {
  /** It waits for its entry this long at most: a plan is for the trade at hand. */
  entryMs: 24 * HOUR_MS,
  /** It holds at most the mandate's own default length — never past the week its budget is for. */
  holdMs: MANDATE.defaultMs,
  /** The Guard stands this share of the way from the entry to the liquidation: the stop must stand nearer. */
  guardWay: 0.8,
  /** Of the free money, at most this share backs the position: the rest pays its fees. */
  marginShare: 0.9,
  /** «When the trend agrees»: these frames both go the plan's way. */
  trendFrames: ["1h", "4h"] as readonly TrendFrame[],
} as const;

/* ---------------------------------------------------------------- entry -- */

/** When the bot enters: at once; when the trend agrees; or at a price — a long at or under it, a short at or over it. */
export type HoldEntry = Readonly<{ kind: "now" }> | Readonly<{ kind: "trend" }> | Readonly<{ kind: "price"; price: number }>;

/** The plan's own condition: «when the trend agrees» for a plan made on the trend; at once for any other reason. */
export const entryOfPlan = (why: PlanWhy): HoldEntry => (why === "trend" ? { kind: "trend" } : { kind: "now" });

const below = (side: Side, a: number, b: number) => (side === "long" ? a < b : a > b);

/** Whether the trend agrees with a side: every frame of `HOLD.trendFrames` read and going its way. */
export function trendAgrees(side: Side, board: TrendBoard | null): boolean {
  if (!board) return false;
  const want = wayOfSide(side);
  return HOLD.trendFrames.every((f) => board[f]?.way === want);
}

/* ---------------------------------------------------------- parameters -- */

/** The bot's parameters: the plan as it holds it. Their sha256 is the mandate's `paramsHash`. */
export type HoldParams = Readonly<{
  version: 1;
  coin: string;
  szDecimals: number;
  side: Side;
  why: PlanWhy;
  entry: HoldEntry;
  /** Where the plan is wrong: the stop on the book, and the mandate's stop line. */
  stop: number;
  target: number | null;
  /** The most it enters, in coins: the plan's size. */
  size: number;
  /** The most its one trade may lose at the stop, both fees and the slippage in: the plan's risk. */
  riskUsd: number;
  /** A taker's fee of one fill, as a fraction, as the plan counted it. */
  takerRate: number;
  leverage: number;
  /** The plan it holds: the price and the moment it was made at. */
  planPrice: number;
  madeAt: number;
  /** Its entry may come until then; it holds until `holdUntil` at most. */
  entryUntil: number;
  holdUntil: number;
}>;

/** The size the bot enters with at a price: the plan's, or less where the stop stands farther — never more than either. */
export function holdSizeAt(p: Pick<HoldParams, "side" | "stop" | "size" | "riskUsd" | "takerRate" | "szDecimals">, price: number): number {
  if (!(price > 0) || !below(p.side, p.stop, price)) return 0;
  const byRisk = p.riskUsd / lossPerCoin(price, p.stop, p.takerRate);
  return Number(wireSize(Math.min(p.size, byRisk), p.szDecimals));
}

/** The most the position may be worth: a long's at the plan's price (above it the risk shrinks the size), a short's at its stop. */
export const holdNotional = (side: Side, planPrice: number, stop: number, size: number): number => size * (side === "long" ? planPrice : Math.max(planPrice, stop));

/**
 * The worst case before the start: the plan's risk to its stop (fees and slippage in), a gap past the stop on all it
 * may hold (`MANDATE.gapBps`), and the funding of its horizon against it at 1.5 × the rate given (`fundingAllowance`).
 */
export function holdRisk(input: Readonly<{ side: Side; planPrice: number; stop: number; size: number; riskUsd: number; fundingHourly: number; hours: number }>): LaunchRisk {
  const notional = holdNotional(input.side, input.planPrice, input.stop, input.size);
  const toStop = Math.min(input.riskUsd, Math.abs(input.planPrice - input.stop) * input.size);
  const fees = Math.max(0, input.riskUsd - toStop);
  const gap = (input.stop * input.size * MANDATE.gapBps) / 10_000;
  const funding = fundingAllowance({ side: input.side, ratePerHour: input.fundingHourly, hours: input.hours, notional });
  return { usd: input.riskUsd + gap + funding, toStop, fees, gap, funding, notional, coins: input.size };
}

/**
 * The lowest whole leverage, from the bot's own, at which `freeUsd` backs the position (`HOLD.marginShare` of it) and the
 * Guard stands beyond the stop; `MARGIN` — none up to `cap` is backed; `GUARD` — at the leverage the money needs, the Guard
 * (or the liquidation) would be met before the stop.
 */
export function holdLeverage(input: Readonly<{ side: Side; price: number; stop: number; size: number; notional: number; freeUsd: number; marketMax: number; cap: number }>): Readonly<{ leverage: number; problem: null }> | Readonly<{ leverage: null; problem: "MARGIN" | "GUARD" }> {
  const from = BOT_RULES.plan.leverage;
  const cap = Math.floor(Math.min(input.cap, input.marketMax, BOT_RULES.plan.maxLeverage));
  for (let leverage = from; leverage <= cap; leverage += 1) {
    if (input.notional / leverage > input.freeUsd * HOLD.marginShare + EPS) continue;
    const liquidation = isolatedLiquidationPrice({ side: input.side, entry: input.price, size: input.size, margin: (input.price * input.size) / leverage, maxLeverage: input.marketMax });
    if (liquidation !== null) {
      const guard = input.price - (input.price - liquidation) * HOLD.guardWay;
      if (!below(input.side, guard, input.stop)) return { leverage: null, problem: "GUARD" };
    }
    return { leverage, problem: null };
  }
  return { leverage: null, problem: "MARGIN" };
}

/* ------------------------------------------------------------- the hold -- */

export type HoldProblem =
  /** The plan is not one to hold: no size, a stop or a take on the wrong side, a reason not of the plan's. */
  | "PLAN"
  /** A market of a HIP-3 dex, or one the engine does not list: the bot trades Hyperliquid's own perps. */
  | "MARKET"
  /** No price now, or the price already at the stop: the plan is wrong before it starts. */
  | "PRICE"
  /** The plan risks more than one trade may by the rules as they stand now. */
  | "RISK"
  /** Its worst case — a gap past the stop and the funding in — needs more than the week's budget has left. */
  | "WEEK_LEFT"
  /**
   * The worst case fits what the week has left; the position does not: a mandate holds at most `MANDATE.notionalPerLoss` ×
   * its loss limit, and a tight stop sizes the plan past that. A wider stop or less risk makes it smaller.
   */
  | "NOTIONAL"
  /** No leverage up to the ceiling is backed by the free money. */
  | "MARGIN"
  /** At the leverage the money needs, the Guard would close it before the stop. */
  | "GUARD"
  /** The funding of the market is not read: the worst case cannot be counted. */
  | "FUNDING"
  /** The rules hold an opening now (`rulesCheck`): the day's limit, the week's budget, the pause after the Guard. */
  | RulesProblem
  /** The mandate refuses the start (`launchProblem`): `mandate` says why. */
  | "MANDATE";

export type HoldInput = Readonly<{
  plan: Plan;
  szDecimals: number;
  /** When it enters; the plan's own condition by default (`entryOfPlan`). */
  entry?: HoldEntry | null;
  rules: Rules;
  week: WeekStanding;
  /** The account's day as the day limit counts it. */
  day: DayTally | null;
  /** The Guard's closes, for the pause after the Guard. */
  exits: readonly GuardExit[];
  /** The price now: the middle of the book. */
  price: number | null;
  takerRate: number;
  marketMaxLeverage: number;
  /** The money free to back an isolated position. */
  freeUsd: number;
  /** The funding rate an hour, its 30-day average; null — not read. */
  fundingHourly: number | null;
  /** Where it runs and under whose key. */
  account: string;
  agent: string;
  network: MandateNetwork;
  chainId: number;
  runId: string;
  keyValidUntil: number;
  runs: readonly ActiveRun[];
  revoked: Revoked;
  accountValueUsd: number;
  /** The person holds a position or an order on the plan's market. */
  personOnMarket?: boolean;
  on?: Venue;
  now: number;
}>;

export type HoldResult =
  | Readonly<{ ok: true; params: HoldParams; mandate: MandateV2; risk: LaunchRisk }>
  | Readonly<{ ok: false; problem: HoldProblem; resetsAt: number | null; mandate: MandateProblem | null }>;

const refuse = (problem: HoldProblem, more: Partial<{ resetsAt: number | null; mandate: MandateProblem | null }> = {}): HoldResult => ({ ok: false, problem, resetsAt: more.resetsAt ?? null, mandate: more.mandate ?? null });
const ceilCents = (n: number): number => Math.ceil(n * 100 - EPS) / 100;
const floorCents = (n: number): number => Math.floor(n * 100 + EPS) / 100;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Whether a plan can be held as it is: a size of at least a lot, its stop and take on their sides of its price. */
export function planHoldable(plan: Plan): boolean {
  if (!PLAN_WHYS.includes(plan.why) || !(plan.price > 0) || !(plan.size > 0) || !(plan.riskUsd > 0) || !(plan.stop > 0)) return false;
  if (!below(plan.side, plan.stop, plan.price)) return false;
  return plan.target === null || (plan.target > 0 && below(plan.side, plan.price, plan.target));
}

/**
 * A plan handed to a bot: its parameters and its mandate, ready to sign (live) or to run (Demo) — or why not. The rules
 * are asked as for an order of the person's own that opens; the mandate's own start is asked last (`launchProblem`).
 */
export function holdOf(input: HoldInput): HoldResult {
  const { plan, rules, now } = input;
  if (!planHoldable(plan) || !(input.szDecimals >= 0)) return refuse("PLAN");
  if (!marketNameAllowed(plan.coin) || (dexOf(plan.coin) !== "" && !BOT_RULES.plan.dexes)) return refuse("MARKET");
  const price = input.price;
  if (!finite(price) || !(price > 0) || !below(plan.side, plan.stop, price)) return refuse("PRICE");
  const ruleRisk = tradeRisk(rules);
  if (ruleRisk !== null && plan.riskUsd > ruleRisk + EPS) return refuse("RISK");
  const verdict = rulesCheck({ rules, action: { opens: true, coin: plan.coin, side: plan.side, size: plan.size, valueUsd: plan.notionalUsd }, plan, day: input.day, week: input.week, exits: input.exits, now });
  if (!verdict.ok) return refuse(verdict.problem ?? "MANDATE", { resetsAt: verdict.resetsAt });
  if (!finite(input.fundingHourly)) return refuse("FUNDING");

  const holdUntil = Math.min(now + HOLD.holdMs, input.week.set ? input.week.until : Infinity, input.keyValidUntil);
  const notional = holdNotional(plan.side, plan.price, plan.stop, plan.size);
  const risk = holdRisk({ side: plan.side, planPrice: plan.price, stop: plan.stop, size: plan.size, riskUsd: plan.riskUsd, fundingHourly: input.fundingHourly, hours: Math.max(0, holdUntil - now) / HOUR_MS });
  /* The loss limit: the worst case, and a twentieth of what it may hold (what a mandate may hold is 20 × its loss limit) — inside what the rules leave. */
  const maxLossUsd = ceilCents(Math.max(risk.usd, notional / MANDATE.notionalPerLoss));
  const room = rulesMandate(rules, input.week);
  if (rules.weeklyBudgetUsd !== null) {
    /* The worst case itself past what the week has left: the gap and the funding are what it needs. */
    if (room === null || ceilCents(risk.usd) > room.maxLossUsd + EPS) return refuse("WEEK_LEFT");
    /* The worst case fits and the position's twentieth does not: the size, not the gap, is what is too large. */
    if (maxLossUsd > room.maxLossUsd + EPS) return refuse("NOTIONAL");
  }

  const lev = holdLeverage({ side: plan.side, price: plan.price, stop: plan.stop, size: plan.size, notional, freeUsd: input.freeUsd, marketMax: input.marketMaxLeverage, cap: rules.dayLimit.leverage ?? Infinity });
  if (lev.leverage === null) return refuse(lev.problem);

  const params: HoldParams = {
    version: HOLD_VERSION,
    coin: plan.coin,
    szDecimals: input.szDecimals,
    side: plan.side,
    why: plan.why,
    entry: input.entry ?? entryOfPlan(plan.why),
    stop: plan.stop,
    target: plan.target,
    size: plan.size,
    riskUsd: plan.riskUsd,
    takerRate: input.takerRate,
    leverage: lev.leverage,
    planPrice: plan.price,
    madeAt: plan.madeAt,
    entryUntil: Math.min(now + HOLD.entryMs, holdUntil),
    holdUntil,
  };
  if (params.entry.kind === "price" && !(finite(params.entry.price) && params.entry.price > 0 && below(plan.side, plan.stop, params.entry.price) && (plan.target === null || below(plan.side, params.entry.price, plan.target)))) return refuse("PLAN");

  const day = rules.dayLimit.lossUsd;
  const mandate = draftMandate({
    account: input.account,
    agent: input.agent,
    network: input.network,
    chainId: input.chainId,
    runId: input.runId,
    strategy: { id: "plan", version: HOLD_VERSION, paramsHash: paramsHash(params) },
    maxLossUsd,
    stopLine: plan.stop,
    markets: [plan.coin],
    now,
    keyValidUntil: input.keyValidUntil,
    riskPerTradeUsd: Math.min(ceilCents(plan.riskUsd), maxLossUsd),
    dailyLossUsd: day === null ? maxLossUsd : Math.max(0.01, floorCents(Math.min(day, maxLossUsd))),
    maxNotionalUsd: Math.min(ceilCents(notional), floorCents(maxLossUsd * MANDATE.notionalPerLoss)),
    maxLeverage: lev.leverage,
    leverageConfirmed: lev.leverage > BOT_RULES.plan.leverage,
    validUntil: holdUntil,
  });
  const own = mandateProblem(mandate);
  if (own) return refuse("MANDATE", { mandate: own });
  const start = launchProblem(mandate, { risk, runs: input.runs, revoked: input.revoked, accountValueUsd: input.accountValueUsd, now, personOnMarket: input.personOnMarket ?? false, on: input.on });
  if (start) return refuse("MANDATE", { mandate: start });
  return { ok: true, params, mandate, risk };
}

/** Whether parameters are the ones a mandate was drawn for: the plan bot's, by their sha256, on its one market. */
export function holdMatches(params: HoldParams, mandate: MandateV2): boolean {
  return mandate.strategy.id === "plan" && mandate.strategy.paramsHash === paramsHash(params) && mandate.markets.length === 1 && mandate.markets[0] === params.coin && mandate.stopLine === params.stop;
}

/* ------------------------------------------------------------- the run -- */

export type HoldEnd =
  /** The take: the plan is done. */
  | "DONE"
  /** The stop — or the price at it before the entry: the plan was wrong. */
  | "WRONG"
  /** The Guard closed the position before the stop. */
  | "GUARD"
  /** No entry came in time. */
  | "PASSED"
  /** The person cancelled it. */
  | "CANCELLED"
  /** The position was closed outside the bot. */
  | "CLOSED"
  /** The position was added to or turned outside the bot: the plan is no longer the bot's. */
  | "CHANGED"
  | "LIQUIDATED"
  /** Its time ran out while it held: the position stays with its stop and take. */
  | "EXPIRED"
  /** The mandate stopped it: its loss limit, or an order it refused for good. */
  | "MANDATE";

export type HoldState = Readonly<{
  phase: "waiting" | "holding" | "over";
  /** What it entered, once it did. */
  entered: Readonly<{ price: number; size: number; at: number }> | null;
  end: HoldEnd | null;
  endedAt: number | null;
}>;

export const HOLD_START: HoldState = { phase: "waiting", entered: null, end: null, endedAt: null };

/** What the bot sees at a moment. */
export type HoldSee = Readonly<{
  now: number;
  /** The price now: the mark while fresh, else the last trade; null — not read. */
  price: number | null;
  /** The three lights; null — not read. */
  board: TrendBoard | null;
  /** What the market holds now, in coins, signed: above zero — long; 0 — flat. */
  position: number;
  /** The plan's stop and take stand on the book. */
  stopOn: boolean;
  takeOn: boolean;
  /** The rules on an opening now (`rulesCheck`). */
  verdict: RulesVerdict;
  /** An entry or a close of its own is on its way: nothing new until it is seen. */
  pending: boolean;
}>;

export type HoldAction =
  | Readonly<{ kind: "enter"; side: Side; size: number; price: number; stop: number; take: number | null }>
  | Readonly<{ kind: "exits"; stop: number; take: number | null }>
  | Readonly<{ kind: "exit"; why: "WRONG" | "DONE" }>
  | Readonly<{ kind: "end"; why: HoldEnd }>;

/** Why it does not enter yet. */
export type HoldWait = "READ" | "FLAT" | "TAKE" | "TREND" | "PRICE" | "RULES" | "MINIMUM" | "SENT";

export type HoldStep = Readonly<{ state: HoldState; actions: readonly HoldAction[]; wait: HoldWait | null }>;

const over = (s: HoldState, why: HoldEnd, now: number): HoldState => ({ ...s, phase: "over", end: why, endedAt: now });

/** One look at the market: what the bot does now — enter, put its exits back, close, or end — or why it waits. */
export function holdStep(p: HoldParams, s: HoldState, see: HoldSee): HoldStep {
  const none = (wait: HoldWait | null = null): HoldStep => ({ state: s, actions: [], wait });
  const end = (why: HoldEnd): HoldStep => ({ state: over(s, why, see.now), actions: [{ kind: "end", why }], wait: null });
  if (s.phase === "over") return none();
  const price = see.price !== null && Number.isFinite(see.price) && see.price > 0 ? see.price : null;

  if (s.phase === "waiting") {
    if (see.now >= p.entryUntil) return end("PASSED");
    if (see.pending) return none("SENT");
    if (price === null) return none("READ");
    /* The price at the stop before the entry: the plan is wrong before it starts — nothing opens. */
    if (!below(p.side, p.stop, price)) return end("WRONG");
    if (Math.abs(see.position) > EPS) return none("FLAT");
    if (p.target !== null && !below(p.side, price, p.target)) return none("TAKE");
    if (p.entry.kind === "trend" && !trendAgrees(p.side, see.board)) return none(see.board ? "TREND" : "READ");
    if (p.entry.kind === "price" && below(p.side, p.entry.price, price)) return none("PRICE");
    if (!see.verdict.ok) return none("RULES");
    const size = holdSizeAt(p, price);
    if (!(size * price >= MIN_ORDER_USD - EPS)) return none("MINIMUM");
    return { state: s, actions: [{ kind: "enter", side: p.side, size, price, stop: p.stop, take: p.target }], wait: null };
  }

  /* Holding. */
  const held = s.entered;
  if (!held) return end("CLOSED");
  if (see.pending) return none("SENT");
  if (Math.abs(see.position) <= EPS) return end("CLOSED");
  const lot = lotSize(p.szDecimals);
  const mine = p.side === "long" ? see.position > 0 : see.position < 0;
  if (!mine || Math.abs(see.position) > held.size + lot / 2) return end("CHANGED");
  if (see.now >= p.holdUntil) return end("EXPIRED");
  if (price !== null && !below(p.side, p.stop, price)) return { state: s, actions: [{ kind: "exit", why: "WRONG" }], wait: null };
  if (price !== null && p.target !== null && !below(p.side, price, p.target)) return { state: s, actions: [{ kind: "exit", why: "DONE" }], wait: null };
  if (!see.stopOn || (p.target !== null && !see.takeOn)) return { state: s, actions: [{ kind: "exits", stop: p.stop, take: p.target }], wait: null };
  return none();
}

/** The entry filled: what it holds from now on. An entry seen after the end is not the bot's. */
export function holdEntered(s: HoldState, fill: Readonly<{ price: number; size: number; at: number }>): HoldState {
  if (s.phase !== "waiting" || !(fill.price > 0 && fill.size > 0)) return s;
  return { ...s, phase: "holding", entered: { price: fill.price, size: fill.size, at: fill.at } };
}

/** How a held position closed: its stop, its take, the Guard, a liquidation, by hand, or the bot's own exit and why. */
export type HoldClose = "stop" | "take" | "guard" | "liquidation" | "hand" | Readonly<{ own: "WRONG" | "DONE" }>;

/** The position closed: the plan's end as it came. */
export function holdClosed(s: HoldState, how: HoldClose, now: number): HoldState {
  if (s.phase !== "holding") return s;
  const why: HoldEnd = typeof how === "object" ? how.own : how === "stop" ? "WRONG" : how === "take" ? "DONE" : how === "guard" ? "GUARD" : how === "liquidation" ? "LIQUIDATED" : "CLOSED";
  return over(s, why, now);
}

/** The person cancels it: over now; what it holds stays with its stop and take. */
export const holdCancel = (s: HoldState, now: number): HoldState => (s.phase === "over" ? s : over(s, "CANCELLED", now));

/* ------------------------------------------------------------ an order -- */

/**
 * Whether an order of the plan's bot may go: the mandate's own checks first (`orderProblem`), then the plan's — once,
 * before its entry window closes (`entryUntil`, as `holdStep` ends the wait), on its side, at most its size, with its stop,
 * at most its leverage, short of its take (a long under it, a short over it), by its price condition (a long at or under
 * the price, a short at or over it), at most its risk. A way out always goes while the mandate stands. The trend
 * condition is not asked here: an order carries no lights — the runner reads them (`holdStep`).
 */
export function holdOrderProblem(p: HoldParams, m: MandateV2, s: HoldState, order: BotOrder, usage: RunUsage, now: number, revoked: Revoked, on?: Venue): MandateProblem | null {
  const own = orderProblem(m, order, usage, now, revoked, on);
  if (own) return own;
  if (order.reduces) return null;
  if (!holdMatches(p, m)) return { code: "PLAN", words: "These are not the parameters the mandate was signed for." };
  if (s.phase !== "waiting" || s.entered) return { code: "PLAN_ONCE", words: "The plan enters once: it never adds or enters again." };
  if (now >= p.entryUntil) return { code: "PLAN_TIME", words: "The plan's time to enter is over: nothing opens." };
  if ((order.side === "buy") !== (p.side === "long")) return { code: "PLAN_SIDE", words: `The plan is a ${p.side}.` };
  if (order.size > p.size + lotSize(p.szDecimals) / 2) return { code: "PLAN_SIZE", words: `The plan enters ${p.size} at most.` };
  if (order.stop !== p.stop) return { code: "PLAN_STOP", words: `The plan's stop is ${p.stop}.` };
  if (order.leverage > p.leverage) return { code: "LEVERAGE", words: `The plan runs at ${p.leverage}×.` };
  if (p.target !== null && !below(p.side, order.price, p.target)) return { code: "PLAN_TAKE", words: `The plan takes at ${p.target}: no entry at or past it.` };
  if (p.entry.kind === "price" && below(p.side, p.entry.price, order.price)) return { code: "PLAN_PRICE", words: `The plan enters at ${p.entry.price} or ${p.side === "long" ? "lower" : "higher"}.` };
  const risk = orderRiskUsd(order.price, p.stop, order.size, order.exitRate);
  if (risk > p.riskUsd + 1e-6) return { code: "PLAN_RISK", words: `This entry risks $${risk.toFixed(2)}; the plan risks $${p.riskUsd.toFixed(2)}.` };
  return null;
}

/* ------------------------------------------------------------ in words -- */

/** What a person reads in one line before and while it holds: the numbers; the page writes them in its language. */
export function holdTerms(p: HoldParams, m: MandateV2) {
  return {
    coin: p.coin,
    side: p.side,
    entry: p.entry,
    stop: p.stop,
    target: p.target,
    size: p.size,
    riskUsd: p.riskUsd,
    leverage: p.leverage,
    maxLossUsd: m.maxLossUsd,
    entryUntil: p.entryUntil,
    holdUntil: p.holdUntil,
  };
}

/** What the bot realised, paid in fees and received in funding (above zero) or paid (below), since its entry. */
export type HoldBooks = Readonly<{ realised: number; fees: number; funding: number }>;
export const NO_BOOKS: HoldBooks = { realised: 0, fees: 0, funding: 0 };

/** What the bot came to after every fee and funding; a position still open counted at the mark (`size` signed). */
export function holdNet(books: HoldBooks, open: Readonly<{ size: number; entry: number; mark: number | null }> | null): number {
  const unrealised = open && open.mark !== null ? (open.mark - open.entry) * open.size : 0;
  return books.realised - books.fees + books.funding + unrealised;
}

/** The slippage the plan counts on each side: the plan's own (`PLAN.slippage`) — the same the mandate counts on an order. */
export const HOLD_SLIPPAGE = PLAN.slippage;
