/**
 * Practice on outcome markets: what a sum buys on the live book — shares, their price, what they pay if their
 * side wins — and the practice shares a person holds, kept in this browser only. No wallet, no key, nothing sent: the
 * live ticket's own figures, from the engine — its market order off the book (`engine/outcome-walk.ts`), RXN's rate on
 * a buy and a sale by the deployment's switch (`engine/outcome-fee.ts`), Hyperliquid's on a sale and a win
 * (`engine/outcome-position.ts`) — held equal to the live ticket by `lib/trading/tools/paper.test.mjs`.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { outcomeBuyRxnRate, outcomeSaleRxnRate } from '../../engine/outcome-fee.ts';
import { OUTCOME_LEAST_ORDER, OUTCOME_SPOT_RATES, outcomeSaleRate } from '../../engine/outcome-position.ts';
import { outcomeMarketFill } from '../../engine/outcome-walk.ts';
import type { Level } from './chance.ts';

/** Hyperliquid's taker rate on an outcome sale — and on a win's settlement, a sale that takes — before its scale: the engine's. */
export const PAPER_TAKER_RATE = OUTCOME_SPOT_RATES.taker;
/** Hyperliquid's least order: worth 10 of the quote token — the engine's. */
export const PAPER_MIN_USD = OUTCOME_LEAST_ORDER;

/**
 * RXN's rate on a practice buy or sale at the market, as the live ticket charges it once its builder rides: the engine's
 * for the deployment's switch (`buyFee`) — off, none on a buy and 0.02 % on a sale; on, 0.05 % both ways.
 */
export function paperRxnRate(action: 'buy' | 'sell', buyFee: boolean): number {
  return action === 'buy' ? outcomeBuyRxnRate(buyFee) : outcomeSaleRxnRate(buyFee);
}

export type PaperProblem = 'NO_AMOUNT' | 'NO_PRICE' | 'BELOW_MINIMUM' | 'DEPTH' | 'NO_SHARES';

export type PaperQuote = Readonly<{
  problem: PaperProblem | null;
  action: 'buy' | 'sell';
  /** Whole shares, as the venue trades them. */
  shares: number;
  /** What a share fills at, the book walked. */
  average: number | null;
  /** The shares at that price. */
  notional: number;
  /** RXN's fee on it. */
  rxnFee: number;
  /** RXN's and Hyperliquid's fees on it. */
  fee: number;
  /** A buy: everything it takes; a sale: what it brings after fees. */
  total: number;
  /** A buy: what the shares pay if their side wins — 1 a share, less Hyperliquid's fee at settlement. */
  payout: number;
  /** A buy: the payout less everything paid. */
  gainIfWins: number;
}>;

/** Hyperliquid's fee on a sale of an outcome, and on a win's settlement: its taker rate times `scale + max(scale, 1)` — the engine's. */
export function settleRate(feeScale: number | null): number {
  return outcomeSaleRate(feeScale, false);
}

const none = (action: 'buy' | 'sell', problem: PaperProblem): PaperQuote => ({ problem, action, shares: 0, average: null, notional: 0, rxnFee: 0, fee: 0, total: 0, payout: 0, gainIfWins: 0 });

/**
 * What `usd` buys at the market off `asks`, sized as the live ticket sizes it: whole shares the dollars cover, RXN's fee
 * on top, even at the price the order names past the walk, filled at the book — the same shares the live order would buy.
 */
export function paperBuy(asks: readonly Level[] | null, usd: number, feeScale: number | null, buyFee: boolean): PaperQuote {
  if (!(usd > 0)) return none('buy', 'NO_AMOUNT');
  if (!asks?.some((l) => l.price > 0 && l.size > 0)) return none('buy', 'NO_PRICE');
  const rate = paperRxnRate('buy', buyFee);
  const fill = outcomeMarketFill(asks, { usd, rate }, true);
  if (!fill || !(fill.shares > 0)) return none('buy', 'BELOW_MINIMUM');
  const { shares, cost } = fill;
  const rxnFee = cost * rate;
  const payout = shares * (1 - settleRate(feeScale));
  const problem = fill.short ? 'DEPTH' : shares * fill.price < PAPER_MIN_USD - 1e-9 ? 'BELOW_MINIMUM' : null;
  return { problem, action: 'buy', shares, average: cost / shares, notional: cost, rxnFee, fee: rxnFee, total: cost + rxnFee, payout, gainIfWins: payout - cost - rxnFee };
}

/** What `shares` bring at the market off `bids`, less RXN's and Hyperliquid's fees; never more shares than `held`. */
export function paperSell(bids: readonly Level[] | null, shares: number, held: number, feeScale: number | null, buyFee: boolean): PaperQuote {
  const want = Math.floor(shares + 1e-9);
  if (!(want > 0)) return none('sell', 'NO_AMOUNT');
  if (want > Math.floor(held + 1e-9)) return none('sell', 'NO_SHARES');
  if (!bids?.some((l) => l.price > 0 && l.size > 0)) return none('sell', 'NO_PRICE');
  const fill = outcomeMarketFill(bids, { shares: want }, false);
  if (!fill || !(fill.filled > 0)) return none('sell', 'NO_PRICE');
  const rxnFee = fill.cost * paperRxnRate('sell', buyFee);
  const fee = rxnFee + fill.cost * settleRate(feeScale);
  /* The venue's least order is checked at the price the live sale names, past its deepest level. */
  const problem = fill.short ? 'DEPTH' : fill.filled * fill.price < PAPER_MIN_USD - 1e-9 ? 'BELOW_MINIMUM' : null;
  return { problem, action: 'sell', shares: fill.filled, average: fill.cost / fill.filled, notional: fill.cost, rxnFee, fee, total: fill.cost - fee, payout: 0, gainIfWins: 0 };
}

/* What a practice problem says to a person is the page's word for its code: `paper.problems.<code>` in the dictionary. */

/* ------------------------------------------------------------------ the shares held */

/** Practice shares of one side: how many, and what they cost with fees — the event's words kept for when it is gone. */
export type PaperHolding = Readonly<{ coin: string; event: string; title: string; side: string; shares: number; cost: number }>;

export type PaperBook = Readonly<{ v: 1; holdings: readonly PaperHolding[] }>;

export const PAPER_STORE_KEY = 'rxn.practice.predictions.v1';
export const EMPTY_PAPER: PaperBook = { v: 1, holdings: [] };

/** A buy's shares added to what the side holds; a sale's taken off at their average cost, the rest kept. */
export function applyFill(book: PaperBook, fill: Readonly<{ coin: string; event: string; title: string; side: string; quote: PaperQuote }>): PaperBook {
  const { quote } = fill;
  if (quote.problem !== null || quote.shares <= 0) return book;
  const before = book.holdings.find((h) => h.coin === fill.coin);
  const others = book.holdings.filter((h) => h.coin !== fill.coin);
  if (quote.action === 'buy') {
    const after: PaperHolding = { coin: fill.coin, event: fill.event, title: fill.title, side: fill.side, shares: (before?.shares ?? 0) + quote.shares, cost: (before?.cost ?? 0) + quote.total };
    return { v: 1, holdings: [...others, after] };
  }
  if (!before) return book;
  const left = before.shares - quote.shares;
  return { v: 1, holdings: left > 0 ? [...others, { ...before, shares: left, cost: before.cost * (left / before.shares) }] : others };
}

/** What this browser kept, read back defensively: a damaged or foreign record is dropped, never trusted. */
export function readPaper(raw: string | null): PaperBook {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const holdings = parsed && typeof parsed === 'object' && (parsed as { v?: unknown }).v === 1 ? (parsed as { holdings?: unknown }).holdings : null;
    if (!Array.isArray(holdings)) return EMPTY_PAPER;
    const ok = holdings.filter(
      (h): h is PaperHolding =>
        !!h && typeof h === 'object' && /^#\d{1,15}$/.test(String(h.coin)) && typeof h.event === 'string' && typeof h.title === 'string' && typeof h.side === 'string' && Number.isSafeInteger(h.shares) && h.shares > 0 && Number.isFinite(h.cost) && h.cost >= 0,
    );
    return { v: 1, holdings: ok };
  } catch {
    return EMPTY_PAPER;
  }
}
