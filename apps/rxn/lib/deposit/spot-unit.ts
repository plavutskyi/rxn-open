import { activationShort, unitOutProblem } from '../../engine/unit-money.ts';
import { addressShape, UNIT_CHAINS, unitAssets, type UnitAsset } from './unit.ts';
import type { Network } from '../network.ts';

/**
 * Real coins in and out of the spot account through Unit, right on the spot page's transfers: each coin's own way —
 * BTC's address for BTC, never a window of every way in (whatever else the build offers, the bridge's card included).
 * The deposit shows the person's Unit address for that coin with its minimum beside it; the withdrawal sends the coin
 * from the account's spot to the person's own address on its chain, from Unit's minimum up. What may go is the engine's
 * (`engine/unit-money.ts`); here only which coin, whether an address is one of its chain, and what the form says now.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** The real coins the spot page offers through Unit, in this order. */
export const UNIT_COINS = ['btc', 'eth', 'sol'] as const;

/** The spot page's Unit coins on a network, in its order: those whose spot token the network has. */
export function unitCoins(network: Network): readonly UnitAsset[] {
  const offered = unitAssets(network);
  return UNIT_COINS.map((coin) => offered.find((a) => a.asset === coin)).filter((a): a is UnitAsset => a !== undefined);
}

/** Whether a typed address is one of the coin's chain (a Bitcoin address for BTC, a Solana one for SOL), trimmed. */
export function destinationOk(asset: UnitAsset, text: string, network: Network): boolean {
  return addressShape(UNIT_CHAINS[asset.chain].coinType, text.trim(), network);
}

export type OutState =
  /** The account's coin is not read yet. */
  | 'reading'
  /** None of the coin on the account. */
  | 'none'
  /** Some, but under Unit's minimum: nothing can go back yet. */
  | 'short'
  /** Hyperliquid's one-time USDC for a new address is not on the account's spot. */
  | 'activation'
  /** No amount typed, or one that is not a number. */
  | 'amount'
  | 'minimum'
  | 'balance'
  | 'ready';

/**
 * What the withdrawal form says now, in the order a person would fix it: the account's coin first, then the one-time
 * USDC, then the amount against Unit's minimum and what is free.
 */
export function outState(input: Readonly<{ free: bigint | null; min: bigint; units: bigint | null; fresh: boolean | null; usdc: number | null }>): OutState {
  const { free, min, units } = input;
  if (free === null) return 'reading';
  if (free === 0n) return 'none';
  if (free < min) return 'short';
  if (activationShort({ fresh: input.fresh, usdc: input.usdc })) return 'activation';
  if (units === null || units === 0n) return 'amount';
  return unitOutProblem(units, { free, min }) ?? 'ready';
}
