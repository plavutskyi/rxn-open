/**
 * A live buy ladder on one prediction: the sums. The person sets three limits before the start — the whole sum
 * (fees in), the highest price a share may cost, and a time after which nothing is bought — and the ladder splits the
 * sum into rungs under that price. A rung is bought when the market's ask comes down to it; each buy is one ordinary
 * order on the same route a ticket's buy takes, never above the deployment's cap on one order.
 *
 * What this module decides, and nothing else:
 *
 * - **The rungs** (`predictLadderPlan`): how many, at what prices, for how much each. The dearest rung sits under the
 *   highest price by the route's slip cap and RXN's fee, so even a buy that fills at the worst price the route allows
 *   costs no more than the limit, fees in. Each rung is at least the venue's least order and at most the order cap;
 *   together they are the sum to the cent.
 * - **The guard on a quote** (`predictLadderGuard`): before an order is sent, what a share costs with every fee the quote
 *   states, and the slip cap on top, must be within the highest price; its total at the worst fill the route allows
 *   (`predictWorst`) within what is left of the sum, and its total within the cap on one order. So the sum is a hard
 *   ceiling: even when every fill takes its whole slip, what the ladder spends never passes it.
 * - **What a buy may ask for** (`predictSpend`): the rung's sum, cut where what is left could not hold its worst fill.
 * - **What a fill took** (`predictFill`): what the venues filled plus the quote's fees — the figures of the fill, not of
 *   the quote; and whether a share came dearer than the highest price, fees in, after all.
 * - **What is at stake** (`predictLadderStake`): the worst case is the whole sum — every rung bought and the side loses —
 *   said as a number before the start; RXN's fee at most, on that sum.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const PREDICT_LADDER = {
  /** The least order the routes take: a dollar. */
  leastOrderUsd: 1,
  /** Rungs the ladder offers by default, and the most it ever splits a sum into. */
  rungs: 5,
  maxRungs: 20,
  /** Cents between two rungs. */
  stepCents: 2,
  /** A share's price is between 1¢ and 99¢. */
  lowCents: 1,
  highCents: 99,
  /** How far a live route may fill past its quote (the AGG route's slip cap): 200 bps. */
  slipBps: 200,
  /** How often the ladder looks at the market. */
  everyMs: 5_000,
} as const;

export type PredictRung = Readonly<{ i: number; price: number; usd: number }>;

export type PredictLadderProblem = 'BUDGET' | 'PRICE' | 'CAP';

export type PredictLadderPlan = Readonly<{ rungs: readonly PredictRung[]; problem: PredictLadderProblem | null }>;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const toCents = (usd: number) => Math.round(usd * 100);

/**
 * The dearest rung's price, in cents: under `maxPrice` by the slip cap and RXN's fee (`feeBips`), so its worst fill is
 * still within it, fees in.
 */
export function predictTopCents(maxPrice: number, slipBps: number = PREDICT_LADDER.slipBps, feeBips = 0): number {
  if (!finite(maxPrice) || !finite(slipBps) || slipBps < 0) return 0;
  const fee = finite(feeBips) && feeBips > 0 ? feeBips : 0;
  return Math.floor((maxPrice * 100) / ((1 + slipBps / 10_000) * (1 + fee / 10_000)) + 1e-9);
}

/**
 * The rungs for a sum under a highest price, with the cap on one order: `rungs` of them, or more where the cap needs
 * more, or fewer where the sum is too small for so many — never a rung under the least order or over the cap.
 */
export function predictLadderPlan(input: Readonly<{ budgetUsd: number; maxPrice: number; maxOrderUsd: number; rungs?: number; stepCents?: number; slipBps?: number; feeBips?: number }>): PredictLadderPlan {
  const { budgetUsd, maxPrice, maxOrderUsd } = input;
  const step = input.stepCents ?? PREDICT_LADDER.stepCents;
  const wanted = input.rungs ?? PREDICT_LADDER.rungs;
  if (!finite(maxPrice) || maxPrice * 100 > PREDICT_LADDER.highCents + 1e-9 || maxPrice * 100 < PREDICT_LADDER.lowCents - 1e-9) return { rungs: [], problem: 'PRICE' };
  const top = predictTopCents(maxPrice, input.slipBps ?? PREDICT_LADDER.slipBps, input.feeBips ?? 0);
  if (top < PREDICT_LADDER.lowCents) return { rungs: [], problem: 'PRICE' };
  if (!finite(maxOrderUsd) || maxOrderUsd < PREDICT_LADDER.leastOrderUsd) return { rungs: [], problem: 'CAP' };
  if (!finite(budgetUsd) || budgetUsd < PREDICT_LADDER.leastOrderUsd) return { rungs: [], problem: 'BUDGET' };
  const total = toCents(budgetUsd);
  const cap = Math.floor(maxOrderUsd * 100 + 1e-9);
  const least = PREDICT_LADDER.leastOrderUsd * 100;
  /* As many as asked, more where one order may not hold a rung, fewer where a rung would fall under the least order. */
  const needed = Math.ceil(total / cap);
  let n = Math.max(Math.min(Math.max(1, Math.round(wanted)), PREDICT_LADDER.maxRungs), needed);
  n = Math.min(n, Math.floor(total / least));
  if (n < needed || n < 1) return { rungs: [], problem: n < 1 ? 'BUDGET' : 'CAP' };
  if (n > PREDICT_LADDER.maxRungs) return { rungs: [], problem: 'CAP' };
  /* The sum to the cent: each rung its share, the cents left over one each to the dearest rungs. */
  const each = Math.floor(total / n);
  const extra = total - each * n;
  const rungs: PredictRung[] = [];
  for (let i = 0; i < n; i += 1) {
    const cents = Math.max(PREDICT_LADDER.lowCents, top - i * step);
    rungs.push({ i, price: cents / 100, usd: (each + (i < extra ? 1 : 0)) / 100 });
  }
  return { rungs, problem: null };
}

export type PredictQuote = Readonly<{ price: number | null; totalUsd: number; shares: number }>;

export type PredictGuardProblem = 'NO_PRICE' | 'PRICE' | 'BUDGET' | 'CAP' | 'EMPTY';

/** What a share costs with every fee in: the total over the shares, never under the venue's own price. */
export const predictAllIn = (q: Readonly<{ price: number | null; totalUsd: number; shares: number }>): number | null =>
  finite(q.shares) && q.shares > 0 && finite(q.totalUsd) && q.totalUsd > 0 ? Math.max(finite(q.price) ? q.price : 0, q.totalUsd / q.shares) : null;

/**
 * Whether a quote may become an order: it buys shares, what a share costs with its fees and the route's slip cap is
 * within the highest price, and its total — fees in — within what is left of the sum and within the cap on one order.
 * Null — it may.
 */
export function predictLadderGuard(input: Readonly<{ quote: PredictQuote; maxPrice: number; leftUsd: number; maxOrderUsd: number; slipBps?: number }>): PredictGuardProblem | null {
  const { quote, maxPrice, leftUsd, maxOrderUsd } = input;
  const slip = input.slipBps ?? PREDICT_LADDER.slipBps;
  if (!finite(quote.shares) || !(quote.shares > 0) || !finite(quote.totalUsd) || !(quote.totalUsd > 0)) return 'EMPTY';
  if (!finite(quote.price) || !(quote.price > 0)) return 'NO_PRICE';
  /* Compared in hundredths of a cent: 60.18¢ is over 60¢. */
  if (toCents(predictAllIn(quote)! * (1 + slip / 10_000) * 100) > toCents(maxPrice * 100)) return 'PRICE';
  /* What is left must hold the order at its worst fill, not at its quote: the sum is never passed. */
  if (toCents(predictWorst(quote.totalUsd, slip)) > toCents(leftUsd)) return 'BUDGET';
  if (toCents(quote.totalUsd) > toCents(maxOrderUsd)) return 'CAP';
  return null;
}

/**
 * The most an order quoted at `totalUsd` may take once it fills: a live route may fill past its quote by its slip cap,
 * so the total with the whole slip on top, up to the cent.
 */
export function predictWorst(totalUsd: number, slipBps: number = PREDICT_LADDER.slipBps): number {
  if (!finite(totalUsd) || totalUsd <= 0) return 0;
  const slip = finite(slipBps) && slipBps > 0 ? slipBps : 0;
  return Math.ceil(totalUsd * (1 + slip / 10_000) * 100 - 1e-6) / 100;
}

/**
 * What the next buy may spend: the rung's sum, or less where what is left of the whole could not hold that much at its
 * worst fill (`predictWorst`); never over the cap on one order. Under the least order — nothing.
 */
export function predictSpend(rungUsd: number, leftUsd: number, maxOrderUsd: number, slipBps: number = PREDICT_LADDER.slipBps): number {
  const slip = finite(slipBps) && slipBps > 0 ? slipBps : 0;
  const held = Math.floor(toCents(leftUsd) / (1 + slip / 10_000) + 1e-6);
  const cents = Math.min(toCents(rungUsd), held, Math.floor(maxOrderUsd * 100 + 1e-9));
  return cents >= PREDICT_LADDER.leastOrderUsd * 100 ? cents / 100 : 0;
}

export type PredictFill = Readonly<{
  /** What the buy took, fees in: what the venues filled and the quote's fees; the quote's total where they say no sum. */
  spentUsd: number;
  /** The venues' shares where they give them, the quote's otherwise; what a share cost on the venue, fees aside. */
  shares: number;
  avg: number | null;
  /** A share came dearer than the highest price, fees in. */
  over: boolean;
}>;

/**
 * What a filled order took, from the fill, not the quote: the venues' filled sum and shares, and the quote's fees on top
 * — counted whole: a fixed part (gas, a setup) does not shrink with a part fill. Where the venues state no sum, the quote's
 * total stands. `over` — a share cost more than `maxPrice` with every fee in: the route filled past what was guarded.
 */
export function predictFill(input: Readonly<{ quote: Readonly<{ totalUsd: number; feesUsd: number; shares: number; price: number | null }>; filledUsd: number | null; filledShares: number | null; maxPrice: number }>): PredictFill {
  const { quote, filledUsd, filledShares, maxPrice } = input;
  const shares = finite(filledShares) && filledShares > 0 ? filledShares : quote.shares;
  const fees = finite(quote.feesUsd) && quote.feesUsd > 0 ? quote.feesUsd : 0;
  const spentUsd = finite(filledUsd) && filledUsd > 0 ? toCents(filledUsd + fees) / 100 : toCents(quote.totalUsd) / 100;
  const avg = finite(filledUsd) && filledUsd > 0 && shares > 0 ? filledUsd / shares : quote.price;
  /* Hundredths of a cent, as the guard compares: a fill at the limit to the hundredth is within it. */
  const over = shares > 0 && Math.round((spentUsd / shares) * 10_000) > Math.round(maxPrice * 10_000);
  return { spentUsd, shares, avg: finite(avg) && avg > 0 && avg < 1 ? avg : null, over };
}

/** What is left of the sum after what the run spent and what it has out. */
export function predictLeft(budgetUsd: number, committedUsd: number): number {
  return Math.max(0, toCents(budgetUsd) - toCents(committedUsd)) / 100;
}

export type PredictStake = Readonly<{
  /** The worst case: every rung bought and the side loses — the whole sum. */
  worstUsd: number;
  /** RXN's fee at most, on the whole sum, at `feeBips` on what the shares cost. */
  rxnFeeMaxUsd: number;
  /** The fewest shares the sum buys if every rung fills at its own price, fees aside: each pays $1 if the side wins. */
  sharesAtLeast: number;
}>;

/** What a ladder puts at stake, before the start: the engine's figures, the loss first. */
export function predictLadderStake(plan: readonly PredictRung[], feeBips: number): PredictStake {
  const total = plan.reduce((sum, r) => sum + toCents(r.usd), 0) / 100;
  const bips = finite(feeBips) && feeBips >= 0 ? feeBips : 0;
  /* The fee is a share of what the shares cost, inside the total: total = cost × (1 + rate), so fee = total × rate / (1 + rate). */
  const rxnFeeMaxUsd = Math.round(((total * bips) / (10_000 + bips)) * 100) / 100;
  /* Each rung at its own price, at the most a share costs there with the slip cap: the fewest shares it buys. */
  const sharesAtLeast = plan.reduce((sum, r) => sum + Math.floor((r.usd / (1 + bips / 10_000)) / Math.min(0.99, r.price * (1 + PREDICT_LADDER.slipBps / 10_000)) + 1e-9), 0);
  return { worstUsd: total, rxnFeeMaxUsd, sharesAtLeast };
}

/* ------------------------------------------------------------------ a buy previewed, for an agent */

export type PredictLevel = Readonly<{ price: number; size: number }>;

export type PredictBuyPreview = Readonly<{
  /** Nothing to buy: no sum, no ask, or the sum under one share. */
  problem: 'NO_AMOUNT' | 'NO_ASKS' | 'TOO_SMALL' | null;
  shares: number;
  /** What a share costs on average, and the dearest level reached. */
  avgPrice: number | null;
  worstPrice: number | null;
  /** The shares at their prices; RXN's fee on them; the venue's where it is known (null — not stated by this read). */
  contractsUsd: number;
  rxnFeeUsd: number;
  venueFeeUsd: number | null;
  /** Everything the buy takes, the fees this read knows included. */
  totalUsd: number;
  /** The book ran out before the sum was spent. */
  short: boolean;
  /** If the side wins: $1 a share less the venue's fee at settlement; and that less the total. If it loses: the total, lost. */
  payoutIfWinsUsd: number;
  netIfWinsUsd: number;
  netIfLosesUsd: number;
}>;

const round2 = (n: number) => Math.round(n * 100) / 100;
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * What `spendUsd` buys off a side's asks, best first, before anyone signs: the shares (whole where the venue trades whole
 * shares), their average and worst price, RXN's fee at `rxnBips` on what they cost, a venue fee known in advance as a
 * rate of the buy (`venueBuyRate`; null — not known from the book), the venue's fee on a win's settlement
 * (`settleRate`), and both ways it can end. The sum is the most it takes, fees in.
 */
export function predictBuyPreview(input: Readonly<{ asks: readonly PredictLevel[]; spendUsd: number; rxnBips: number; venueBuyRate: number | null; settleRate: number; wholeShares: boolean }>): PredictBuyPreview {
  const { spendUsd, wholeShares } = input;
  const rxn = finite(input.rxnBips) && input.rxnBips >= 0 ? input.rxnBips / 10_000 : 0;
  const venue = finite(input.venueBuyRate) && input.venueBuyRate >= 0 ? input.venueBuyRate : 0;
  const settle = finite(input.settleRate) && input.settleRate >= 0 ? input.settleRate : 0;
  const empty = (problem: PredictBuyPreview['problem']): PredictBuyPreview => ({ problem, shares: 0, avgPrice: null, worstPrice: null, contractsUsd: 0, rxnFeeUsd: 0, venueFeeUsd: input.venueBuyRate === null ? null : 0, totalUsd: 0, short: false, payoutIfWinsUsd: 0, netIfWinsUsd: 0, netIfLosesUsd: 0 });
  if (!finite(spendUsd) || !(spendUsd > 0)) return empty('NO_AMOUNT');
  const asks = input.asks.filter((l) => finite(l.price) && l.price > 0 && l.price < 1 && finite(l.size) && l.size > 0).sort((a, b) => a.price - b.price);
  if (asks.length === 0) return empty('NO_ASKS');
  const mult = 1 + rxn + venue;
  let shares = 0;
  let cost = 0;
  let worst: number | null = null;
  let short = true;
  for (const level of asks) {
    const left = spendUsd - cost * mult;
    let take = Math.min(level.size, left / (level.price * mult));
    if (wholeShares) take = Math.floor(take + 1e-9);
    else take = Math.floor(take * 1e6) / 1e6;
    if (take <= 0) {
      short = false;
      break;
    }
    shares += take;
    cost += take * level.price;
    worst = level.price;
    if (take < level.size) {
      short = false;
      break;
    }
  }
  if (shares <= 0) return empty('TOO_SMALL');
  const rxnFeeUsd = round6(cost * rxn);
  const venueFeeUsd = input.venueBuyRate === null ? null : round6(cost * venue);
  const totalUsd = round6(cost + rxnFeeUsd + (venueFeeUsd ?? 0));
  const payoutIfWinsUsd = round6(shares * (1 - settle));
  return { problem: null, shares: round6(shares), avgPrice: round6(cost / shares), worstPrice: worst, contractsUsd: round6(cost), rxnFeeUsd, venueFeeUsd, totalUsd, short, payoutIfWinsUsd, netIfWinsUsd: round2(payoutIfWinsUsd - totalUsd), netIfLosesUsd: round2(-totalUsd) };
}
