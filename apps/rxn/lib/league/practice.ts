/**
 * The Practice league on RXN's server: what it keeps of a player and how long. The page says only what the
 * player wants — orders placed and cancelled, a Reset (`intents.ts`) — and the server fills them from Hyperliquid's own
 * prices after they came (`engine/league-exec.ts`, `run.ts`); its fills are the only lines the league counts
 * (`engine/league.ts` `practiceReplayOf`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { RESET_COIN, type PracticeLine } from '../../engine/league.ts';

export { candlesOf, CANDLE_MS, fillsOrder, firstReach, kindOfLine, LIMIT_FILL, orderKeyOf, orderOfKey, reaches, wholeFrom, type Candle, type RestingOrder } from '../../engine/league-fills.ts';

export const PRACTICE_SYNC = {
  /** Lines a player keeps at most — past it, no new order is taken until old ones go — and older than `keptMs` are dropped. */
  kept: 5_000,
  keptMs: 35 * 86_400_000,
  /** The market's prices are read again after this, for everyone. */
  midsMs: 2_000,
  /**
   * With no list of markets kept yet, the door reads one at most this often for everyone; a new listing the door took
   * from the prices of the moment has the run read the list anew, at most this often.
   */
  marketsAgainMs: 60_000,
} as const;

/** A line the server keeps: its own fill, or a Reset — with when it came. */
export type KeptLine = PracticeLine & Readonly<{ at: number }>;

/** The account started again at `since`: a line of its own, closing what was open (`practiceReplayOf`). */
export const resetLineOf = (since: number): PracticeLine => ({ id: `reset:${since}`, coin: RESET_COIN, t: since, what: 'reset', side: null, price: null, size: null, fee: '0', realised: '0', after: '0' });

/** The markets a player's lines touch: what the count needs the hours of. */
export const coinsOf = (lines: readonly PracticeLine[]): string[] => [...new Set(lines.map((l) => l.coin).filter((c) => c !== RESET_COIN))].sort();
