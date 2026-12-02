/**
 * The ladder bot live on Hyperliquid's outcome markets (HIP-4): the sums. The same ladder as in Demo
 * (`bots/ladder.ts`) — resting buys on both sides of one outcome, a cent apart, from each side's best bid down, each about
 * the step's dollars in whole shares; everything off a minute before the close; what was bought held to the result — with
 * one difference that matters on real money: RXN's fee on a buy is not this module's number. It is handed in (`rate`), the
 * same rate the event's ticket quotes and sends for the same order — a post-only limit buy — so the bot and the ticket
 * can never say two fees, whatever the fee becomes.
 *
 * What holds, as in Demo (`bots/ladder.ts` says why each one):
 *
 * - **Never across the book** — a rung rests at its side's best bid or under it: post-only.
 * - **A pair never locks in a loss** — a Yes and a No the run holds or rests cost less than the dollar a pair pays, after
 *   Hyperliquid's fee on a win's payout and RXN's fee on both buys (`hlPairCap`).
 * - **Never over the budget** — what it bought and what rests, fees in, never pass the budget; nearest the book first.
 * - **Two sides or none**, **sides even in dollars**, **each rung buys once**, **nothing new near the end**.
 * - **Hyperliquid's least order** — every rung is at least {@link HL_LADDER.leastOrderUsd} at its own price, in whole
 *   shares (`ladderShares` raises a rung to the share), so the venue takes each order as it is.
 *
 * The plan is the Demo engine's plan, step for step, with the fee a parameter: at Demo's own rate it gives Demo's plan
 * exactly (`predict-ladder-hl.test.mjs`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import {
  LADDER,
  ladderKey,
  ladderSettleRate,
  ladderShares,
  ladderTops,
  type LadderCancel,
  type LadderCancelWhy,
  type LadderFill,
  type LadderInput,
  type LadderParams,
  type LadderPlace,
  type LadderPlan,
  type LadderResting,
  type LadderResult,
  type LadderSide,
  type LadderTop,
} from "./bots/ladder.ts";
import { MIN_ORDER_USD } from "./market.ts";

/** The ladder's own words, said once for the live run's modules: they reach the ladder through this module only. */
export type { LadderFill, LadderResting, LadderSide, LadderTop } from "./bots/ladder.ts";

export const HL_LADDER = {
  /** Hyperliquid's least order on an outcome: 10 of the quote token, at the price the order names. */
  leastOrderUsd: MIN_ORDER_USD,
  /** The step sums a person picks from: each rung buys about this much, in whole shares. */
  steps: [10, 25, 50] as const,
  /** Everything comes off this long before the close; nothing is placed after it. */
  stopBeforeMs: LADDER.stopBeforeMinMs,
  /** A run starts only on a market with at least this long before its last minute. */
  leadMs: 5 * 60_000,
  /** How often the bot looks at the book and its orders. */
  everyMs: LADDER.requoteMs,
  /** The most orders one look sends: the rest go at the next looks. */
  placesPerLook: 6,
  /** The largest budget a run takes. */
  maxBudgetUsd: 5_000,
} as const;

export type HlLadderParams = LadderParams & Readonly<{ rate: number }>;

const positive = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const TICKS = Math.round(1 / LADDER.tick);
const ticksOf = (price: number) => Math.round(price * TICKS);
const priceOf = (ticks: number) => ticks / TICKS;
const rateOf = (rate: number) => (Number.isFinite(rate) && rate > 0 ? rate : 0);

/** What `shares` at `price` take from the budget: the shares and RXN's fee at `rate`. */
export function hlCost(price: number, shares: number, rate: number): number {
  return price * shares * (1 + rateOf(rate));
}

/** The most a Yes rung and a No rung may cost together: under what a pair pays after settlement and RXN's fee on both buys. */
export function hlPairCap(feeScale: number | null, rate: number): number {
  return (1 - ladderSettleRate(feeScale)) / (1 + rateOf(rate));
}

/** Every price the ladder may rest at, lowest first, in ticks. */
function grid(p: Pick<LadderParams, "step" | "low" | "high">): readonly number[] {
  const step = ticksOf(p.step);
  const out: number[] = [];
  for (let t = ticksOf(p.low); t <= ticksOf(p.high) && out.length <= LADDER.rungsMax; t += step) out.push(t);
  return out;
}

/** The most one rung can take from the budget, fees in: whole shares raised to the share — $10 at 99¢ is 11 shares, $10.89. */
export function hlRungMaxUsd(p: Pick<HlLadderParams, "step" | "low" | "high" | "orderUsd" | "rate">): number {
  if (!positive(p.step) || ticksOf(p.step) < 1 || !positive(p.low) || !positive(p.high) || !positive(p.orderUsd)) return 0;
  let most = 0;
  for (const t of grid(p)) most = Math.max(most, hlCost(priceOf(t), ladderShares(p.orderUsd, priceOf(t)), p.rate));
  return most;
}

export type HlLadderProblem = "STEP" | "BOUNDS" | "TOO_MANY" | "BELOW_MINIMUM" | "BUDGET" | "DAY_BUDGET" | "STOP_BEFORE" | "TOO_MUCH";

/** Why a ladder cannot run as set, or null — Demo's reasons, at the fee handed in, and a budget past the most a run takes. */
export function hlLadderProblem(p: HlLadderParams): HlLadderProblem | null {
  if (!positive(p.step) || ticksOf(p.step) < 1 || Math.abs(p.step * TICKS - ticksOf(p.step)) > 1e-6) return "STEP";
  if (!positive(p.low) || !positive(p.high) || p.low < LADDER.priceMin - 1e-12 || p.high > LADDER.priceMax + 1e-12 || p.low > p.high) return "BOUNDS";
  if (grid(p).length > LADDER.rungsMax) return "TOO_MANY";
  if (!positive(p.orderUsd) || p.orderUsd < HL_LADDER.leastOrderUsd - 1e-9) return "BELOW_MINIMUM";
  if (!positive(p.marketBudgetUsd) || p.marketBudgetUsd < 2 * hlRungMaxUsd(p) - 1e-9) return "BUDGET";
  if (p.marketBudgetUsd > HL_LADDER.maxBudgetUsd + 1e-9) return "TOO_MUCH";
  if (!positive(p.dayBudgetUsd) || p.dayBudgetUsd < p.marketBudgetUsd - 1e-9) return "DAY_BUDGET";
  if (!Number.isFinite(p.stopBeforeMs) || p.stopBeforeMs < LADDER.stopBeforeMinMs) return "STOP_BEFORE";
  return null;
}

/**
 * A live ladder from the person's two numbers — the budget and the step — on every cent from 1¢ to 99¢, the budget for
 * this market alone, everything off a minute before the close; `rate` — RXN's fee on the bot's buy, the ticket's.
 */
export function hlLadderParams(input: Readonly<{ market: LadderParams["market"]; budgetUsd: number; stepUsd: number; rate: number }>): HlLadderParams {
  return { market: input.market, step: 0.01, low: 0.01, high: 0.99, orderUsd: input.stepUsd, marketBudgetUsd: input.budgetUsd, dayBudgetUsd: input.budgetUsd, stopBeforeMs: HL_LADDER.stopBeforeMs, hold: "settlement", rate: rateOf(input.rate) };
}

/** The least budget a ladder of this step runs on: its dearest rung on each side, fees in, rounded up to the cent. */
export function hlMinBudget(stepUsd: number, rate: number): number {
  return Math.ceil(2 * hlRungMaxUsd(hlLadderParams({ market: { yes: "", no: "", feeScale: null }, budgetUsd: 0, stepUsd, rate })) * 100 - 1e-9) / 100;
}

/** What rests holds of the budget, fees in. */
export function hlRestingUsd(resting: readonly LadderResting[], rate: number): number {
  return resting.reduce((sum, o) => sum + (positive(o.price) && positive(o.shares) ? hlCost(o.price, o.shares, rate) : 0), 0);
}

/** What the fills took, fees in. */
export function hlSpent(fills: readonly LadderFill[], rate: number): number {
  return fills.reduce((sum, f) => sum + (positive(f.price) && positive(f.shares) ? hlCost(f.price, f.shares, rate) : 0), 0);
}

/** What the budget still holds after what was bought and what rests. */
export function hlLeft(p: Pick<HlLadderParams, "marketBudgetUsd" | "dayBudgetUsd">, taken: Readonly<{ spentUsd: number; restingUsd: number; dayElsewhereUsd?: number }>): number {
  const here = (positive(taken.spentUsd) ? taken.spentUsd : 0) + (positive(taken.restingUsd) ? taken.restingUsd : 0);
  const elsewhere = positive(taken.dayElsewhereUsd) ? taken.dayElsewhereUsd : 0;
  return Math.max(0, Math.min(p.marketBudgetUsd - here, p.dayBudgetUsd - elsewhere - here));
}

/** The highest tick a side's rung may rest at: its best bid, always a tick under its ask; with no bid — a step under the ask. */
function ceilingOf(top: LadderTop, step: number): number | null {
  const share = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1;
  const bid = share(top.bid) ? ticksOf(top.bid) : null;
  const ask = share(top.ask) ? ticksOf(top.ask) : null;
  if (bid !== null) return ask !== null ? Math.min(bid, ask - 1) : bid;
  return ask !== null ? ask - step : null;
}

/** Each side's rungs, nearest its book first, as ticks — under its bid, within the bounds, and under what a pair pays. */
function sidesOf(p: HlLadderParams, inputTops: LadderInput["tops"], fills: readonly LadderFill[]): Readonly<{ yes: readonly number[]; no: readonly number[] }> {
  const tops = ladderTops(inputTops);
  const step = ticksOf(p.step);
  const prices = grid(p);
  const under = (ceiling: number | null) => (ceiling === null ? [] : prices.filter((t) => t <= ceiling).reverse());
  let yes = under(ceilingOf(tops.yes, step));
  let no = under(ceilingOf(tops.no, step));
  const cap = hlPairCap(p.market.feeScale, p.rate) * TICKS;
  const dearest = { yes: 0, no: 0 };
  for (const f of fills) if (positive(f.price) && positive(f.shares)) dearest[f.side] = Math.max(dearest[f.side], ticksOf(f.price));
  yes = yes.filter((t) => t + dearest.no <= cap + 1e-6);
  no = no.filter((t) => t + dearest.yes <= cap + 1e-6);
  while (yes.length > 0 && no.length > 0 && yes[0]! + no[0]! > cap + 1e-6) {
    if (yes[0]! >= no[0]!) yes = yes.slice(1);
    else no = no.slice(1);
  }
  return { yes, no };
}

/**
 * What the ladder does now — which orders stay, which come off, which rungs are placed — at the fee handed in. Demo's
 * `ladderPlan` step for step: the same book, orders and fills give the same plan, asked again before its orders are
 * placed it asks for the same keys, never for more.
 */
export function hlLadderPlan(p: HlLadderParams, input: LadderInput): LadderPlan {
  const rate = p.rate;
  const spentUsd = hlSpent(input.fills, rate);
  const left = (restingUsd: number) => hlLeft(p, { spentUsd, restingUsd, dayElsewhereUsd: input.dayElsewhereUsd });
  const off = (phase: LadderPlan["phase"], why: LadderCancelWhy, wait: LadderPlan["wait"] = null): LadderPlan => ({ phase, wait, place: [], cancel: input.resting.map((o) => ({ id: o.id, why })), spentUsd, restingUsd: 0, leftUsd: left(0) });
  if (input.settled || (input.msToClose !== null && input.msToClose <= 0)) return off("settled", "SETTLED");
  if (hlLadderProblem(p) !== null) return off("waiting", "STOPPED");
  if (input.msToClose === null || !Number.isFinite(input.msToClose)) return off("waiting", "STOPPED");
  if (input.msToClose <= p.stopBeforeMs) return off("closing", "CLOSING");

  const elsewhereUsd = positive(input.dayElsewhereUsd) ? input.dayElsewhereUsd : 0;
  const { yes, no } = sidesOf(p, input.tops, input.fills);
  if (yes.length === 0 && no.length === 0) return off("waiting", "MOVED", "NO_PRICE");
  if (yes.length === 0 || no.length === 0) return off("waiting", "ONE_SIDED", "ONE_SIDED");
  const filled = new Map<string, number>();
  for (const f of input.fills) if (positive(f.price) && positive(f.shares)) filled.set(ladderKey(f.side, f.price), (filled.get(ladderKey(f.side, f.price)) ?? 0) + f.shares);
  const standing = new Map<string, LadderResting>();
  const cancel: LadderCancel[] = [];
  for (const o of input.resting) {
    const key = ladderKey(o.side, o.price);
    if (standing.has(key) || !positive(o.shares)) cancel.push({ id: o.id, why: "DUPLICATE" });
    else standing.set(key, o);
  }
  const rung = (side: LadderSide, ticks: number) => {
    const price = priceOf(ticks);
    const key = ladderKey(side, price);
    const mine = standing.get(key);
    const want = ladderShares(p.orderUsd, price) - (filled.get(key) ?? 0);
    if (want <= 0 || (!mine && want * price < MIN_ORDER_USD - 1e-9)) return null;
    const shares = mine ? mine.shares : want;
    return { key, price, mine, shares, usd: hlCost(price, shares, rate) };
  };
  const fits = (usd: number, restingUsd: number) => spentUsd + restingUsd + usd <= p.marketBudgetUsd + 1e-9 && elsewhereUsd + spentUsd + restingUsd + usd <= p.dayBudgetUsd + 1e-9;
  if (filled.size === 0) {
    const first = [rung("yes", yes[0]!), rung("no", no[0]!)];
    if (first[0] && first[1] && !fits(first[0].usd + first[1].usd, 0)) return off("waiting", "BUDGET", "BUDGET");
  }

  const place: LadderPlace[] = [];
  const kept = new Set<string>();
  const wanted = new Map<string, LadderCancelWhy>();
  let restingUsd = 0;
  let full = false;
  const money = { yes: hlSpent(input.fills.filter((f) => f.side === "yes"), rate), no: hlSpent(input.fills.filter((f) => f.side === "no"), rate) };
  const ahead = hlRungMaxUsd(p);
  const lists = { yes, no } as const;
  const next = { yes: 0, no: 0 };
  const held = { yes: false, no: false };
  for (let moved = true; moved && !full; ) {
    moved = false;
    for (const side of ["yes", "no"] as const) {
      if (full) break;
      const other = side === "yes" ? "no" : "yes";
      const list = lists[side];
      while (next[side] < list.length && rung(side, list[next[side]]!) === null) wanted.set(ladderKey(side, priceOf(list[next[side]++]!)), "BUDGET");
      if (next[side] >= list.length) continue;
      const r = rung(side, list[next[side]]!)!;
      if (money[side] + r.usd > money[other] + ahead + 1e-9) {
        held[side] = true;
        continue;
      }
      held[side] = false;
      if (!fits(r.usd, restingUsd)) {
        full = true;
        break;
      }
      wanted.set(r.key, "BUDGET");
      next[side] += 1;
      money[side] += r.usd;
      restingUsd += r.usd;
      moved = true;
      if (r.mine) kept.add(r.mine.id);
      else place.push({ key: r.key, side, coin: side === "yes" ? p.market.yes : p.market.no, price: r.price, shares: r.shares, usd: r.usd });
    }
  }
  for (const side of ["yes", "no"] as const) for (let i = next[side]; i < lists[side].length; i += 1) wanted.set(ladderKey(side, priceOf(lists[side][i]!)), !full && held[side] ? "BALANCE" : "BUDGET");
  for (const [key, o] of standing) if (!kept.has(o.id)) cancel.push({ id: o.id, why: wanted.get(key) ?? "MOVED" });
  const phase = place.length > 0 || kept.size > 0 ? "quoting" : "waiting";
  return { phase, wait: null, place, cancel, spentUsd, restingUsd, leftUsd: left(restingUsd) };
}

/* ------------------------------------------------------------------ before the start */

export type HlPreview = Readonly<{
  /** Why it cannot start on this book, or null. «ONE_SIDED» — one side at 99¢ and over leaves the other no room. */
  problem: HlLadderProblem | "ONE_SIDED" | "NO_PRICE" | null;
  /** The orders the first look places, each side's count, and what they hold of the budget, fees in. */
  place: readonly LadderPlace[];
  yes: number;
  no: number;
  firstUsd: number;
  /** The most the run can ever spend: its budget, fees in — every order bought and the side lost. */
  maxUsd: number;
  /** The most orders it can ever have bought: each costs at least the step. */
  maxBought: number;
  /** The most one order takes, fees in: whole shares raised to the share. */
  rungMaxUsd: number;
  /** RXN's fee at most, on the whole budget at the ticket's rate: total = cost × (1 + rate). */
  rxnFeeMaxUsd: number;
  /** Hyperliquid's fee on a winning share's dollar at settlement; a buy pays it none. */
  settleRate: number;
}>;

/** What a run would do on this book now and what it may cost at most — before anything is signed. */
export function hlPreview(p: HlLadderParams, tops: LadderInput["tops"], msToClose: number | null): HlPreview {
  const problem = hlLadderProblem(p);
  const rungMaxUsd = hlRungMaxUsd(p);
  const base = { maxUsd: positive(p.marketBudgetUsd) ? Math.round(p.marketBudgetUsd * 100) / 100 : 0, maxBought: positive(p.orderUsd) && positive(p.marketBudgetUsd) ? Math.floor(p.marketBudgetUsd / (p.orderUsd * (1 + p.rate)) + 1e-9) : 0, rungMaxUsd, rxnFeeMaxUsd: positive(p.marketBudgetUsd) ? Math.round(((p.marketBudgetUsd * p.rate) / (1 + p.rate)) * 100) / 100 : 0, settleRate: ladderSettleRate(p.market.feeScale) };
  if (problem) return { problem, place: [], yes: 0, no: 0, firstUsd: 0, ...base };
  const plan = hlLadderPlan(p, { tops, resting: [], fills: [], dayElsewhereUsd: 0, msToClose, settled: false });
  if (plan.wait === "ONE_SIDED" || plan.wait === "NO_PRICE") return { problem: plan.wait, place: [], yes: 0, no: 0, firstUsd: 0, ...base };
  const yes = plan.place.filter((o) => o.side === "yes").length;
  return { problem: null, place: plan.place, yes, no: plan.place.length - yes, firstUsd: Math.round(plan.restingUsd * 100) / 100, ...base };
}

/* ------------------------------------------------------------------ what a run comes to */

export type HlBranch = Readonly<{ payoutUsd: number; settleFeeUsd: number; netUsd: number }>;

export type HlSummary = Readonly<{
  shares: Readonly<{ yes: number; no: number }>;
  /** What the shares cost, fees aside, and RXN's fee on them. */
  boughtUsd: number;
  rxnFeeUsd: number;
  /** If Yes wins and if No does: $1 a winning share less Hyperliquid's fee on it, less all the run paid. */
  ifYes: HlBranch;
  ifNo: HlBranch;
  settled: HlBranch | null;
}>;

/** What a run's fills come to on each result, at the fee it paid. */
export function hlSummary(fills: readonly LadderFill[], feeScale: number | null, rate: number, result: LadderResult | null): HlSummary {
  const shares = { yes: 0, no: 0 };
  let boughtUsd = 0;
  for (const f of fills) {
    if (!positive(f.price) || !positive(f.shares)) continue;
    shares[f.side] += f.shares;
    boughtUsd += f.price * f.shares;
  }
  const rxnFeeUsd = boughtUsd * rateOf(rate);
  const settle = ladderSettleRate(feeScale);
  const branch = (won: number): HlBranch => ({ payoutUsd: won, settleFeeUsd: won * settle, netUsd: won * (1 - settle) - boughtUsd - rxnFeeUsd });
  const ifYes = branch(shares.yes);
  const ifNo = branch(shares.no);
  return { shares, boughtUsd, rxnFeeUsd, ifYes, ifNo, settled: result === "yes" ? ifYes : result === "no" ? ifNo : null };
}
