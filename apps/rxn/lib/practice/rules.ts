import { LIMIT_FILL } from '../../engine/league-fills.ts';
import { defaultLeverage, HYPERLIQUID_BASE_TAKER_RATE, leverageCeiling, leverageSteps, MARKET_CLOSE_SLIPPAGE, MARKET_SLIPPAGE, MIN_ORDER_USD } from '../../engine/market.ts';
import { LEVERAGE } from '../docs.ts';
import type { PaperRules } from './types.ts';

/**
 * Practice by the venue's own rules: the paper account (`PaperExecutor` of the core) trades by the numbers a live order
 * pays and risks — Hyperliquid's fees and RXN's, the leverage RXN lets a person take on the market, isolated or cross
 * margin, the maintenance margin Hyperliquid liquidates at, this hour's funding. The numbers come from the engine
 * (`engine/market.ts`) and the market's own list; nothing here is a venue's code, nothing signs.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** The practice account a person starts with, and comes back to on a reset: USDC. */
export const PRACTICE_START = 10_000;

/** Hyperliquid's maker fee on perps at the first tier — the rate a resting limit pays (the taker's is the engine's). */
export const HYPERLIQUID_BASE_MAKER_RATE = 0.00015;

/**
 * RXN's fee on an order that may take liquidity — a market order, a stop, a resting limit without post-only — on
 * Hyperliquid's own perps: 2 bps. Practice's ticket has no post-only order, so every fill of its orders pays it, as
 * live; the desk's post-only limits pay none (`RXN_PRACTICE_POST_ONLY_RATE`), and practice's algorithms rest post-only
 * orders at theirs (`RXN_PRACTICE_ALGO_RATE`, `PracticeBook.takePostOnly`).
 */
export const RXN_PRACTICE_RATE = 0.0002;

/**
 * RXN's algorithm rate on a post-only order its algorithms rest: 1 bp — `ALGO_PASSIVE_TENTHS` of
 * `lib/trading/algo/fee.ts`, which practice does not reach; a test there holds the two together. A practice grid
 * rests only post-only orders on Hyperliquid's own perps, so its fills pay Hyperliquid's maker rate and this.
 */
export const RXN_PRACTICE_ALGO_RATE = 0.0001;

/**
 * RXN's rate on a post-only limit placed by hand — the desk's press and drag: none, as the live order's own
 * (`ryntraTenthsFor('limit', 'Alo')` of the ticket's code, which practice does not reach; a test holds the two together).
 * Practice opens on Hyperliquid's own perps only, never a HIP-3 market in growth mode. Such a limit pays Hyperliquid's
 * maker rate alone (`practiceFees().postOnly`).
 */
export const RXN_PRACTICE_POST_ONLY_RATE = 0;

/** ms from an order to its resting or filling: the round trip of a live order, about. */
export const PRACTICE_LATENCY_MS = 250;

/** bps a stop, a take profit, a stop loss and a close fill past the price: an estimate — a price is not a book. */
export const PRACTICE_SLIPPAGE_BPS = 1;

/** The most slippage a market order is estimated at from the book: the live order's own bound. */
export const MARKET_SLIPPAGE_BPS = MARKET_SLIPPAGE * 10_000;

export { defaultLeverage, leverageCeiling, leverageSteps, MARKET_CLOSE_SLIPPAGE, MARKET_SLIPPAGE, MIN_ORDER_USD };

export type MarginMode = 'isolated' | 'cross';

/** Above 20×, the person says once that they understand liquidation — as on the live ticket. */
export const needsConsentAbove = (leverage: number): boolean => leverage > LEVERAGE.consentAbove;

/** What a market's paper account needs from the market and the ticket. */
export type PracticeTerms = Readonly<{
  coin: string;
  /** The market's own maximum leverage (Hyperliquid's list): the maintenance margin is half the initial margin at it. */
  marketMax: number;
  onlyIsolated: boolean;
  /** The leverage chosen in the ticket (or the position's own). */
  leverage: number;
  margin: MarginMode;
  /** This hour's funding as a fraction; null — not known yet, none is counted. */
  funding: number | null;
  /** The account the paper book stands on: what the practice account has. */
  start: number;
  slippageBps?: number;
  /** A grid runs on the market: every resting limit there is its post-only order, at RXN's algorithm rate. */
  grid?: boolean;
  /** A TWAP's slice is on its way on the market: it takes with no RXN fee — a TWAP carries none. That slice alone. */
  twap?: boolean;
}>;

/** Practice opens on Hyperliquid's own perps, as live trading does; a HIP-3 market's fees are the to read first. */
export const practiceOpens = (coin: string): boolean => !coin.includes(':');

/** The market Demo takes a person to when they enter it from one it does not trade: Bitcoin. */
export const PRACTICE_MARKET = 'BTC';

/** A number as a plain decimal string — never an exponent — trimmed. */
export function plain(value: number, places = 12): string {
  if (!Number.isFinite(value)) throw new Error('Not a number.');
  const fixed = value.toFixed(places);
  const cut = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
  return cut === '-0' ? '0' : cut;
}

/**
 * Both fees of one fill, as fractions: Hyperliquid's and RXN's together; `grid` — a grid's post-only fill;
 * `postOnly` — a post-only limit placed by hand, the desk's.
 */
export function practiceFees(): Readonly<{ taker: number; maker: number; rxn: number; hyperliquidTaker: number; hyperliquidMaker: number; grid: number; postOnly: number }> {
  return {
    taker: HYPERLIQUID_BASE_TAKER_RATE + RXN_PRACTICE_RATE,
    maker: HYPERLIQUID_BASE_MAKER_RATE + RXN_PRACTICE_RATE,
    rxn: RXN_PRACTICE_RATE,
    hyperliquidTaker: HYPERLIQUID_BASE_TAKER_RATE,
    hyperliquidMaker: HYPERLIQUID_BASE_MAKER_RATE,
    grid: HYPERLIQUID_BASE_MAKER_RATE + RXN_PRACTICE_ALGO_RATE,
    postOnly: HYPERLIQUID_BASE_MAKER_RATE + RXN_PRACTICE_POST_ONLY_RATE,
  };
}

/** Hyperliquid's maintenance margin: half the initial margin at the market's maximum leverage. */
export function maintenanceRate(marketMax: number): number {
  return 1 / (2 * Math.max(1, marketMax));
}

/** The rules a market's paper account follows, as the core's executor takes them. */
export function practiceRules(terms: PracticeTerms): PaperRules {
  const fees = practiceFees();
  const ceiling = leverageCeiling(terms.coin, terms.marketMax);
  const leverage = Math.max(1, Math.min(ceiling, terms.leverage));
  const slippage = Math.max(0, Math.min(MARKET_SLIPPAGE_BPS, terms.slippageBps ?? PRACTICE_SLIPPAGE_BPS));
  return {
    start: plain(Math.max(0.01, terms.start), 8),
    fee_taker: plain(terms.twap ? fees.hyperliquidTaker : fees.taker),
    fee_maker: plain(terms.grid ? fees.grid : fees.maker),
    leverage: plain(leverage),
    max_leverage: plain(ceiling),
    margin: terms.onlyIsolated ? 'isolated' : terms.margin,
    maintenance_rate: plain(maintenanceRate(terms.marketMax)),
    // Hyperliquid closes a position at its liquidation in the book and keeps no fee of its own beyond the taker's.
    liquidation_fee_rate: '0',
    slippage_bps: Math.round(slippage * 100) / 100,
    latency_ms: PRACTICE_LATENCY_MS,
    funding_per_hour: terms.funding === null || !Number.isFinite(terms.funding) ? null : plain(terms.funding, 12),
    // A resting limit fills only once the price trades through it — the one rule the Practice league's server books by too.
    limit_fill: LIMIT_FILL,
  };
}

/** One side of a book: price and size, best first. */
export type BookSide = readonly (readonly [price: number, size: number])[];

/**
 * Where a market order of practice fills on average: the price it is measured from, moved against the order by the
 * slippage its size has on the book (`marketSlippageBps`) — the price the paper account fills it at.
 */
export function practiceAverage(side: 'buy' | 'sell', from: number, slippageBps: number): number {
  return from * (1 + ((side === 'buy' ? 1 : -1) * slippageBps) / 10_000);
}

/**
 * How far a market order of `coins` fills from the middle of the book, in bps: the book walked level by level on the
 * order's side, its average against the middle. Past what the book shows — the live order's bound. An estimate the
 * paper account fills the order at: never better than one step past the price.
 */
export function marketSlippageBps(side: 'buy' | 'sell', coins: number, book: Readonly<{ bids: BookSide; asks: BookSide }> | null): number {
  if (!book || !(coins > 0)) return PRACTICE_SLIPPAGE_BPS;
  const bid = book.bids[0]?.[0];
  const ask = book.asks[0]?.[0];
  if (!(bid && ask && ask >= bid)) return PRACTICE_SLIPPAGE_BPS;
  const mid = (bid + ask) / 2;
  const levels = side === 'buy' ? book.asks : book.bids;
  let left = coins;
  let paid = 0;
  for (const [price, size] of levels) {
    const take = Math.min(left, size);
    paid += take * price;
    left -= take;
    if (left <= 1e-12) break;
  }
  if (left > 1e-12) return MARKET_SLIPPAGE_BPS;
  const average = paid / coins;
  const bps = ((side === 'buy' ? average - mid : mid - average) / mid) * 10_000;
  return Math.max(PRACTICE_SLIPPAGE_BPS, Math.min(MARKET_SLIPPAGE_BPS, Math.ceil(bps * 100) / 100));
}
