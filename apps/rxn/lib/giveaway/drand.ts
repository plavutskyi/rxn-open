/**
 * The giveaway's beacon: one round of drand's quicknet (League of Entropy), named when a round opens and read
 * at the draw. A round is drand's only when its signature checks against drand's key — BLS on G1 over SHA-256 of the
 * round number as 8 bytes big-endian (RFC 9380 hashing) — and its randomness is SHA-256 of that signature. Every value
 * the draw reads passes that check here, whether the console fetched it from drand or the operator pasted it: no one can
 * hand the draw a number of their own.
 *
 * Server only. Relative imports only, besides `@noble/curves`: `node --test` imports this module directly.
 */

import { bls12_381 } from '@noble/curves/bls12-381';
import { createHash } from 'node:crypto';
import { BEACON, DRAND } from '../../engine/giveaway.ts';
import type { BeaconValue } from './round.ts';

/** drand's public relays, in the order they are asked. Any of them answers with the same signed rounds. */
export const RELAYS = ['https://api.drand.sh', 'https://api2.drand.sh', 'https://api3.drand.sh', 'https://drand.cloudflare.com'] as const;

/** Where anyone reads a round: drand's own relay, as JSON. */
export const beaconUrl = (round: number, relay: string = RELAYS[0], chain: string = DRAND.chain): string => `${relay}/${chain}/public/${round}`;

/** The key and hashing a round is checked against: quicknet's, unless a test names another chain. */
export type Chain = Readonly<{ publicKey: string; dst: string }>;

const SIGNATURE = /^[0-9a-f]{96}$/;

const sha256 = (bytes: Uint8Array): Buffer => createHash('sha256').update(bytes).digest();

/** What drand signs for an unchained round: SHA-256 of the round as 8 bytes, big-endian. */
function roundMessage(round: number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(round));
  return sha256(b);
}

/** Whether a round is drand's: the signature checks against the chain's key, and the randomness is its SHA-256. */
export function beaconHolds(b: BeaconValue, chain: Chain = DRAND): boolean {
  if (!Number.isSafeInteger(b.round) || b.round < 1 || !SIGNATURE.test(b.signature) || !BEACON.test(b.randomness)) return false;
  if (sha256(Buffer.from(b.signature, 'hex')).toString('hex') !== b.randomness) return false;
  try {
    return bls12_381.verifyShortSignature(b.signature, roundMessage(b.round), chain.publicKey, { DST: chain.dst });
  } catch {
    return false;
  }
}

/**
 * A round from what the operator pasted: drand's JSON for it (`{"round": …, "randomness": …, "signature": …}`), or its
 * signature alone. The randomness is always worked out from the signature; a pasted one that differs is refused. Null
 * when the text is neither, or names another round.
 */
export function pastedBeacon(text: string, round: number): BeaconValue | null {
  const raw = text.trim();
  if (!raw) return null;
  let signature: string | null = null;
  let randomness: string | null = null;
  if (raw.startsWith('{')) {
    try {
      const v = JSON.parse(raw) as Record<string, unknown>;
      if (v.round !== undefined && v.round !== round) return null;
      signature = typeof v.signature === 'string' ? v.signature.trim().toLowerCase() : null;
      randomness = typeof v.randomness === 'string' ? v.randomness.trim().toLowerCase() : null;
    } catch {
      return null;
    }
  } else signature = raw.replace(/^0x/i, '').toLowerCase();
  if (!signature || !SIGNATURE.test(signature)) return null;
  const worked = sha256(Buffer.from(signature, 'hex')).toString('hex');
  if (randomness !== null && randomness !== worked) return null;
  return { round, randomness: worked, signature };
}

const FETCH_MS = 5_000;

/**
 * A round read from drand's relays, the first answer that checks; null when none answers with one (not out yet, or
 * drand cannot be reached) — the operator may paste it instead.
 */
export async function fetchBeacon(
  round: number,
  fetchImpl: typeof fetch = fetch,
  relays: readonly string[] = RELAYS,
  holds: (b: BeaconValue) => boolean = beaconHolds,
): Promise<BeaconValue | null> {
  for (const relay of relays) {
    try {
      const answer = await fetchImpl(beaconUrl(round, relay), { signal: AbortSignal.timeout(FETCH_MS), cache: 'no-store' });
      if (!answer.ok) continue;
      const value = pastedBeacon(await answer.text(), round);
      if (value && holds(value)) return value;
    } catch {
      // The next relay.
    }
  }
  return null;
}
