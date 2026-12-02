/**
 * The hero desk's ticket (the landing 3): the example the front page shows beside the live BTC price — a long on
 * isolated margin, the Guard's stop where the Guard would stand, and the size that loses the risk picked at that stop,
 * both fees on both sides inside it — with its value and the fees of the opening order.
 *
 * The landing carries no trading code (`tests/door.test.mjs`), so this works the figures out from the engine's market
 * arithmetic and the Guard's published facts (`lib/docs.ts`); `lib/trading/landing-desk.test.mjs` holds every figure
 * to the engine's own ticket and the Guard's own place on a range of prices, so the page and the terminal never differ.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HYPERLIQUID_BASE_TAKER_RATE, isolatedLiquidationPrice, maxLeverageAt, wirePrice } from '../engine/market.ts';
import { GUARD_FACTS } from './docs.ts';
import { FEE_TENTHS } from './landing.ts';

export type DeskMarket = Readonly<{ szDecimals: number; maxLeverage: number }>;

export type DeskTicket = Readonly<{
  entry: number;
  liquidation: number;
  /** The Guard's trigger, a valid price. */
  stop: number;
  /** The size in coins, cut to the market's step, and as the venue writes it. */
  coins: number;
  size: string;
  /** The position's value at the entry. */
  notional: number;
  /** The opening order's fees: Hyperliquid's at its base taker rate, RXN's, both. */
  hyperliquidFee: number;
  rxnFee: number;
  fees: number;
  /** What the stop loses with both fees on both sides — at most the risk. */
  loss: number;
}>;

/** RXN's rate on an order that may take liquidity on a standard market, as a fraction. */
const RXN_RATE = FEE_TENTHS.standard / 100_000;

/** The size cut down to the market's step: never more than the risk allows. */
function cut(coins: number, szDecimals: number): number {
  const factor = 10 ** szDecimals;
  return Math.floor(coins * factor + 1e-9) / factor;
}

/**
 * The ticket for a long at `entry` with `leverage` on isolated margin, losing at most `risk` dollars at the Guard. Null
 * where the figures do not stand: no price, a leverage past the market's, or a risk too small for one step of size.
 */
export function deskTicket(input: Readonly<{ entry: number; market: DeskMarket; leverage: number; risk: number }>): DeskTicket | null {
  const { entry, market, leverage, risk } = input;
  if (!(entry > 0) || !(risk > 0) || !(leverage >= 1) || leverage > market.maxLeverage) return null;
  // Isolated: the margin is the value over the leverage, so where it is liquidated does not hang on the size.
  const tierMax = maxLeverageAt(entry, market.maxLeverage, null);
  const liquidation = isolatedLiquidationPrice({ side: 'long', entry, size: 1, margin: entry / leverage, maxLeverage: tierMax });
  if (liquidation === null) return null;
  // The Guard: `way` of the way from the entry to the liquidation, never nearer to it than `room` of its price.
  const room = Math.max((1 - GUARD_FACTS.way) * (entry - liquidation), GUARD_FACTS.room * liquidation);
  const stop = Number(wirePrice(liquidation + room, market.szDecimals));
  if (!(stop < entry)) return null;
  // The loss at the stop for one coin: the move, and both fees on the way in and on the way out.
  const rate = HYPERLIQUID_BASE_TAKER_RATE + RXN_RATE;
  const perCoin = entry - stop + rate * (entry + stop);
  const coins = cut(risk / perCoin, market.szDecimals);
  if (!(coins > 0)) return null;
  const notional = coins * entry;
  const hyperliquidFee = notional * HYPERLIQUID_BASE_TAKER_RATE;
  const rxnFee = notional * RXN_RATE;
  return {
    entry,
    liquidation,
    stop,
    coins,
    size: coins.toFixed(market.szDecimals).replace(/\.?0+$/, ''),
    notional,
    hyperliquidFee,
    rxnFee,
    fees: hyperliquidFee + rxnFee,
    loss: coins * perCoin,
  };
}
