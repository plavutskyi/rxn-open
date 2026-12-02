/**
 * Earnings Guard's rehearsal: the practice account trades Hyperliquid's own perps and a stock's perp is HIP-3, so
 * in Practice the guard guards a position of its own — a side, dollars and a leverage set at the start, entered at the
 * live mark — and acts on it exactly as it would on the person's (`earnings-guard.ts`). The arithmetic of that position
 * lives here, so the page only calls it (`lib/practice/bots-next.ts`): its size and margin at the start, a close at a price
 * less the slippage, its stop hit by the mark, its result now.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { wireSize } from "../market.ts";

export type RehearsalSide = "long" | "short";

/** The rehearsal's position at the start: the dollars at the mark, cut to the lot; its margin — that value over the leverage. */
export function rehearsalPosition(input: Readonly<{ usd: number; leverage: number; mark: number; szDecimals: number }>): Readonly<{ size: number; entry: number; backing: number }> {
  const size = Number(wireSize(input.usd / input.mark, input.szDecimals));
  return { size, entry: input.mark, backing: (size * input.mark) / Math.max(1, input.leverage) };
}

export type RehearsalClose = Readonly<{
  /** Coins closed: no more than are held. */
  coins: number;
  /** The price it filled at: the price moved against it by the slippage. */
  exit: number;
  /** The taker's fee on it — Hyperliquid's and RXN's. */
  fee: number;
  /** What the closed coins made from their entry to the exit; above zero — a gain. */
  realised: number;
  /** What the close itself cost: its fee and its slippage. */
  cost: number;
  /** Coins left, cut to the lot. */
  left: number;
}>;

/** A part of the rehearsal closed at a price, less the slippage (`slip`, a share): null when nothing is left to close. */
export function rehearsalClose(input: Readonly<{ side: RehearsalSide; held: number; entry: number; size: number; price: number; slip: number; takerRate: number; szDecimals: number }>): RehearsalClose | null {
  const long = input.side === "long";
  const coins = Math.min(input.size, input.held);
  if (!(coins > 0) || !(input.price > 0)) return null;
  const exit = long ? input.price * (1 - input.slip) : input.price * (1 + input.slip);
  const fee = exit * coins * input.takerRate;
  const realised = (exit - input.entry) * coins * (long ? 1 : -1);
  const cost = fee + Math.abs(input.price - exit) * coins;
  const left = Math.max(0, Number(wireSize(input.held - coins, input.szDecimals)));
  return { coins, exit, fee, realised, cost, left };
}

/** The price the rehearsal's stop fills at by the mark: past it — at the stop, or at the mark when the price jumped past; null — not hit. */
export function rehearsalStopFill(side: RehearsalSide, stop: number | null, mark: number | null): number | null {
  if (stop === null || mark === null || !(mark > 0)) return null;
  if (side === "long") return mark <= stop ? Math.min(mark, stop) : null;
  return mark >= stop ? Math.max(mark, stop) : null;
}

/** The rehearsal's result now: the coins held at the mark against their entry, what its closes realised, every fee. */
export function rehearsalResult(input: Readonly<{ side: RehearsalSide; size: number; entry: number; mark: number; realised: number; fees: number }>): Readonly<{ unrealised: number; net: number }> {
  const unrealised = input.size > 0 ? (input.mark - input.entry) * input.size * (input.side === "long" ? 1 : -1) : 0;
  return { unrealised, net: input.realised + unrealised - input.fees };
}
