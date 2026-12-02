/**
 * Which of RXN's algorithms placed an order: the order's `cloid` says so, as an agent's does (`lib/agents/tag.ts`)
 * and the grid's always has (`trading/algo/grid.ts` `GRID_TAG`). Hyperliquid writes a fill's `cloid` back on the account's own fills
 * (`userFillsByTime`), so a results card can count one algorithm's fills apart from the person's own orders. A TWAP is
 * Hyperliquid's own and needs no tag: its slices come back by `userTwapSliceFills`.
 *
 * An operation id is 16 bytes, the engine's shape (`engine/intent.ts`: the last byte is the leg, `00` for the first):
 *
 *   a chase   72 78 6e 63 68 61 73 65 («rxnchase») · 7 random bytes · leg   (each order of it, its «take the rest» too)
 *   a scale   72 78 6e 73 63 61 6c 65 («rxnscale») · 7 random bytes · leg
 *   a grid    72 78 6e 67 72 69 64 («rxngrid») · its key, 3 bytes · 5 random bytes · leg   (`trading/algo/grid.ts`)
 *   a DCA     72 78 6e 64 63 61 («rxndca») · its key, 3 bytes · 6 random bytes · leg   (RXN's server, `bots-server/kind.ts`)
 *   an MM     72 78 6e 6d 6d («rxnmm») · its key, 3 bytes · 7 random bytes · leg   (RXN's server, `bots-server/kind.ts`)
 *
 * None starts as another of RXN's own does: an agent's «rxna» + 00, the exits' «rxnexits», the Guard's «rxnguard», the
 * autopilot's «rxnp», the night watch's «rxnw», a book close's «rxnbook», a slice's «rxnslice», a trail's «rxntrail».
 * Orders placed before these tags came, on 5 November 2026, carry random ids and count as the person's own. A DCA's buys
 * on RXN's server name no algorithm here (`algoOfCloid`): they are the person's own buys, made on the terms they signed.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { GRID_TAG } from './trading/algo/grid.ts';

/** «rxnchase» in hex. */
export const CHASE_TAG = '72786e6368617365';
/** «rxnscale» in hex. */
export const SCALE_TAG = '72786e7363616c65';
/** «rxndca» in hex: a DCA's orders on RXN's server — no other tag of RXN's starts with it, and it starts with none. */
export const DCA_TAG = '72786e646361';
/** «rxnmm» in hex: a market maker's orders on RXN's server — no other tag of RXN's starts with it, and it starts with none. */
export const MM_TAG = '72786e6d6d';

/** The day chase and scale orders began to carry their tags: before it, theirs read as the person's own. */
export const TAGS_SINCE = Date.parse('2026-11-05T00:00:00Z');

export type AlgoKind = 'grid' | 'twap' | 'chase' | 'scale';
export const ALGO_KINDS: readonly AlgoKind[] = ['grid', 'twap', 'chase', 'scale'];

type Random = (bytes: Uint8Array) => Uint8Array;
const RANDOM: Random = (bytes) => globalThis.crypto.getRandomValues(bytes);
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** A new operation id of a chase's order. */
export function chaseOperation(random: Random = RANDOM): `0x${string}` {
  return `0x${CHASE_TAG}${hex(random(new Uint8Array(7)))}00`;
}

/** A new operation id of a scale's ladder: each rung is a leg of it. */
export function scaleOperation(random: Random = RANDOM): `0x${string}` {
  return `0x${SCALE_TAG}${hex(random(new Uint8Array(7)))}00`;
}

const CLOID = /^0x[0-9a-f]{32}$/;

/** The algorithm a `cloid` names — a grid's, a chase's or a scale's — or null: the person's own order, or another's. */
export function algoOfCloid(cloid: unknown): Exclude<AlgoKind, 'twap'> | null {
  if (typeof cloid !== 'string') return null;
  const c = cloid.toLowerCase();
  if (!CLOID.test(c)) return null;
  if (c.startsWith(`0x${GRID_TAG}`)) return 'grid';
  if (c.startsWith(`0x${CHASE_TAG}`)) return 'chase';
  if (c.startsWith(`0x${SCALE_TAG}`)) return 'scale';
  return null;
}
