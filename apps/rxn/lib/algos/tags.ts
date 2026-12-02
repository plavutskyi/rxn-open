/**
 * The ids of RXN's own TWAP and trailing stop on Hyperliquid: every order they send says whose it is in its `cloid`,
 * as a chase's, a scale's and the Guard's do (`lib/algo-tags.ts`, `lib/trading/tools/guard.ts`). Hyperliquid writes the
 * `cloid` back on the account's fills, so a run's fills are told apart from the person's own — and the builder's file
 * shows which of them carried RXN's fee.
 *
 *   a TWAP's child   72 78 6e 73 6c 69 63 65 («rxnslice») · 7 random bytes · 00
 *   a trailing stop  72 78 6e 74 72 61 69 6c («rxntrail») · 7 random bytes · 00
 *
 * An operation id is the engine's shape: 16 bytes, the last the leg. None starts as another of RXN's own tags does.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** «rxnslice» in hex. */
export const SLICE_TAG = '72786e736c696365';
/** «rxntrail» in hex. */
export const TRAIL_TAG = '72786e747261696c';

type Random = (bytes: Uint8Array) => Uint8Array;
const RANDOM: Random = (bytes) => globalThis.crypto.getRandomValues(bytes);
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const CLOID = /^0x[0-9a-f]{32}$/;

/** A new id of a TWAP's child order. */
export function sliceId(random: Random = RANDOM): `0x${string}` {
  return `0x${SLICE_TAG}${hex(random(new Uint8Array(7)))}00`;
}

/** A new id of a trailing run's stop: each stop it places has its own. */
export function trailId(random: Random = RANDOM): `0x${string}` {
  return `0x${TRAIL_TAG}${hex(random(new Uint8Array(7)))}00`;
}

const tagged = (tag: string) => (cloid: unknown): boolean => typeof cloid === 'string' && CLOID.test(cloid.toLowerCase()) && cloid.toLowerCase().startsWith(`0x${tag}`);

/** An order of RXN's own TWAP, by its id. */
export const isSliceCloid = tagged(SLICE_TAG);
/** A stop of RXN's own trailing stop, by its id. */
export const isTrailCloid = tagged(TRAIL_TAG);
