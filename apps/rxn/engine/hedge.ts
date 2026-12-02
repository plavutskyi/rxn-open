/**
 * A perp against a bet on a price event: for «the price ends above a level at a time» — or below it — how much
 * of the same asset's perp to open on the other side, and what that perp can cost at worst.
 *
 * **The full hedge.** The bet's sensitivity to the price (its delta) under the odds radar's model of the perp (`radar.ts`
 * `perpChance`): a lognormal walk with no drift and the perp's realised volatility. A share that wins above the level is
 * worth the chance the price ends there, N(d₂); its change for a change of the price is φ(d₂) / (S·σ·√τ). Times the shares
 * held, that is the perp, in coins, that moves as the bet does for a small move now — on the side against the bet.
 *
 * **The ceiling.** That figure holds only for small moves. A bet's gain is bounded — a share pays at most $1 — and a perp's
 * loss is not: near the level and a day out, the full hedge is often ten times the stake or more, and a 10 % move against
 * it costs more than the bet can ever win. So the perp is never larger than this: opened on isolated margin (the ticket's
 * own default), the most it can lose is its margin — at its liquidation price the position closes and the margin is gone,
 * and nothing more is taken — and its margin is never more than what the bet can still win, its shares times one less the
 * share's price now. Hence: the perp's notional ≤ that win × the leverage. When the full hedge is larger, the perp is cut to
 * the ceiling and `cover` says what part of the bet's move now it still offsets.
 *
 * What follows, in plain numbers, for the card:
 * - `maxLoss` — the most the perp can lose: its margin, never more than `win`. If the bet wins, the perp cannot take more
 *   than the bet pays (before the perp's fees and funding, which the ticket shows).
 * - `liqMove` — the move of the price against the perp at which it is liquidated (Hyperliquid's formula for an isolated
 *   position, its maintenance margin half the market's initial margin at its most leverage). Up to that move the perp
 *   is open and works against the bet; past it, it is closed with `maxLoss` lost.
 * - `worstBoth` — the worst of the pair: the price runs past `liqMove` and comes back before the close — the perp lost its
 *   margin, and the bet its value now.
 * - funding — paid or received each hour while the perp is open (`hedgeFundingHour`), beside the figures above.
 *
 * Near the close or near the level the bet's sensitivity changes fast and the perp no longer matches it, so no hedge is
 * sized in the last hour. A model, not the market's chance and not advice.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { normalCdf } from "./radar.ts";

const YEAR_MS = 365 * 86_400_000;

export const HEDGE = {
  /** Under this long left, no hedge: near the close the bet's sensitivity swings too fast to size one. */
  minLeftMs: 60 * 60_000,
  /** Hyperliquid's least order, in dollars of the position. */
  minNotional: 10,
  /** The leverage the hedge is sized at — never above the market's own: room for the price to move against the perp. */
  leverage: 3,
  /** A level further than this many times off the perp's price is not a level of that perp. */
  levelBand: 5,
} as const;

/**
 * The bet: how its question reads, the side, the shares — held, or what a stake buys (`betShares`) — and the price of a
 * share of that side now (0–1): what the shares are worth now, and one less it what each can still win.
 */
export type HedgeBet = Readonly<{ kind: "above" | "below"; side: "yes" | "no"; shares: number; price: number }>;

/** The perp as the terminal reads it: its price, its volatility over a year, its size step and its most leverage. */
export type HedgePerp = Readonly<{ price: number; vol: number; szDecimals: number; maxLeverage: number }>;

export type Hedge = Readonly<{
  /** The perp's side: against the bet. */
  side: "long" | "short";
  shares: number;
  /** The full hedge, in coins: the bet's move now, matched (before the ceiling and the size step). */
  full: number;
  /** The perp's size, in coins, down to its size step: the full hedge or the ceiling, the smaller. */
  size: number;
  /** The position in dollars at the perp's price. */
  notional: number;
  leverage: number;
  /** Dollars put up at that leverage, isolated, rounded up to the cent — never more than `win`. */
  margin: number;
  /** The chance the price ends on the bet's side, under the model. */
  model: number;
  /** What the bet's shares are worth now, and what they can still win: shares × price, shares × (1 − price). */
  value: number;
  win: number;
  /** The most the perp can lose: its margin (isolated: liquidated, nothing more is taken). */
  maxLoss: number;
  /** The bet's value and the perp's margin: both lost — the price past the liquidation and back before the close. */
  worstBoth: number;
  /** The share of the bet's move now the perp offsets: `size / full`, at most 1. */
  cover: number;
  /** Whether the ceiling cut the perp below the full hedge. */
  capped: boolean;
  /** The move of the price against the perp at which it is liquidated, a fraction: 0.317 is 31.7 %. */
  liqMove: number;
  /** What the bet gains (or loses, negative) for a 1 % rise of the price now, in dollars. */
  perPercent: number;
  /** What the perp gains (or loses, negative) for the same 1 % rise: the other sign, `cover` of the bet's. */
  perpPerPercent: number;
}>;

/** Why there is no hedge: a figure that is not one, too little time, a level not of this perp, a hedge under the least order. */
export type HedgeWhy = "input" | "time" | "level" | "small";

export type HedgeResult = Readonly<{ ok: true; hedge: Hedge }> | Readonly<{ ok: false; why: HedgeWhy }>;

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** The standard normal's density. */
const density = (x: number): number => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);

const centsUp = (n: number): number => Math.ceil(n * 100 - 1e-9) / 100;

/** Whether the bet wins as the price rises: Yes on «above», No on «below». */
export const winsUp = (bet: Pick<HedgeBet, "kind" | "side">): boolean => (bet.kind === "above") === (bet.side === "yes");

/** The shares a stake buys at a share's price; 0 for a figure that is not one. */
export const betShares = (stake: number, price: number): number => (positive(stake) && positive(price) && price < 1 ? stake / price : 0);

/**
 * How far the price moves against an isolated position before it is liquidated, a fraction of the price: Hyperliquid's
 * `liq = price − side × margin_available / size / (1 − l × side)`, with `margin_available` the margin less the maintenance
 * margin and `l` the maintenance margin's share of the position — half the initial margin at the market's most leverage.
 */
export function liquidationMove(side: "long" | "short", leverage: number, maxLeverage: number): number {
  const l = 1 / (2 * Math.max(1, maxLeverage));
  const room = 1 / leverage - l;
  return side === "long" ? room / (1 - l) : room / (1 + l);
}

/**
 * The hedge's funding for one hour at this hour's rate, in dollars: above zero the perp pays it, below zero it receives it.
 * Hyperliquid charges longs and credits shorts while the rate is above zero, on the position's value. Null for a rate that
 * is not a number.
 */
export function hedgeFundingHour(hedge: Pick<Hedge, "side" | "notional">, rate: number): number | null {
  if (typeof rate !== "number" || !Number.isFinite(rate) || !Number.isFinite(hedge.notional)) return null;
  return (hedge.side === "long" ? 1 : -1) * hedge.notional * rate;
}

/** The perp against a bet: its side, size, margin and worst loss — or why there is none. */
export function hedgeOf(input: Readonly<{ bet: HedgeBet; perp: HedgePerp; level: number; msLeft: number }>): HedgeResult {
  const { bet, perp, level, msLeft } = input;
  const sizeStep = perp.szDecimals;
  if (!positive(bet.shares) || !positive(bet.price) || bet.price >= 1 || !positive(perp.price) || !positive(perp.vol) || !positive(level)) return { ok: false, why: "input" };
  if (!Number.isInteger(sizeStep) || sizeStep < 0 || sizeStep > 10 || !(perp.maxLeverage >= 1) || !Number.isFinite(msLeft)) return { ok: false, why: "input" };
  if (msLeft < HEDGE.minLeftMs) return { ok: false, why: "time" };
  const ratio = level / perp.price;
  if (ratio > HEDGE.levelBand || ratio < 1 / HEDGE.levelBand) return { ok: false, why: "level" };
  const sd = perp.vol * Math.sqrt(msLeft / YEAR_MS);
  const d2 = (Math.log(perp.price / level) - (sd * sd) / 2) / sd;
  const up = winsUp(bet);
  const above = normalCdf(d2);
  const { shares } = bet;
  const value = shares * bet.price;
  const win = shares * (1 - bet.price);
  /* The bet's change in dollars for a dollar of the price: the same magnitude either way, its sign the bet's side. */
  const full = (shares * density(d2)) / (perp.price * sd);
  const leverage = Math.max(1, Math.min(HEDGE.leverage, Math.floor(perp.maxLeverage)));
  const scale = 10 ** sizeStep;
  const down = (coins: number) => Math.floor(coins * scale + 1e-9) / scale;
  /* The ceiling: a margin no larger than the bet can win, so the notional no larger than that win × the leverage. */
  const ceiling = (win * leverage) / perp.price;
  let size = down(Math.min(full, ceiling));
  /* The margin rounds up to the cent: a step less while it would pass the win. */
  while (size > 0 && centsUp((size * perp.price) / leverage) > win) size = Math.round((size - 1 / scale) * scale) / scale;
  const notional = size * perp.price;
  if (!(notional >= HEDGE.minNotional)) return { ok: false, why: "small" };
  const margin = centsUp(notional / leverage);
  const side = up ? "short" : "long";
  const perPercent = (up ? 1 : -1) * full * perp.price * 0.01;
  return {
    ok: true,
    hedge: {
      side,
      shares,
      full,
      size,
      notional,
      leverage,
      margin,
      model: up ? above : 1 - above,
      value,
      win,
      maxLoss: margin,
      worstBoth: value + margin,
      cover: Math.min(1, size / full),
      capped: ceiling < full,
      liqMove: liquidationMove(side, leverage, perp.maxLeverage),
      perPercent,
      perpPerPercent: (up ? -1 : 1) * notional * 0.01,
    },
  };
}

/** The stakes a hedge before a buy is offered at, smallest first: the quick sums of the prediction tickets. */
export const HEDGE_STAKES = [10, 25, 50, 100, 250, 500, 1000] as const;

/**
 * The least stake, of `stakes` (smallest first), whose bet a perp hedges with an order Hyperliquid takes — at least
 * `HEDGE.minNotional` of position; null where none does (the time, the level, a figure that is not one, or every stake
 * still too small). A hedge's size grows with the bet, so the first stake that works is the least.
 */
export function hedgeLeastStake(input: Readonly<{ bet: Omit<HedgeBet, "shares">; perp: HedgePerp; level: number; msLeft: number }>, stakes: readonly number[] = HEDGE_STAKES): number | null {
  for (const stake of stakes) {
    const result = hedgeOf({ bet: { ...input.bet, shares: betShares(stake, input.bet.price) }, perp: input.perp, level: input.level, msLeft: input.msLeft });
    if (result.ok) return stake;
    if (result.why !== "small") return null;
  }
  return null;
}
