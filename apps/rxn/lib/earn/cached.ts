/**
 * The pools as rxn.gg/earn serves them: read from Hyperliquid (`pools.ts`) and kept in Next's data cache for
 * `POOLS_REVALIDATE_S`, so a crowd on the page costs the venue one round of reads every few minutes for the whole site.
 * The page itself stays drawn per request under its nonce: only its data is kept.
 *
 * Server only — Next's own cache; the tests read `readPools` (`pools.ts`) directly.
 */

import { unstable_cache } from 'next/cache';
import { NETWORK, networkConfig } from '../network.ts';
import { failureGate, HLP_VAULTS, readPools, VAULT_LIST_URL, type PoolsRead } from './pools.ts';

export const POOLS_REVALIDATE_S = 600;

/** A round where nothing was read is thrown, so the cache keeps none of it and the next visitor asks again. */
class NothingRead extends Error {}

const cached = unstable_cache(
  async () => {
    const read = await readPools(fetch, { info: networkConfig(NETWORK).info, list: VAULT_LIST_URL[NETWORK], hlp: HLP_VAULTS[NETWORK] }, Date.now());
    if (!read.hlp && !read.validators && !read.traders) throw new NothingRead();
    return read;
  },
  ['rxn-earn-pools', NETWORK],
  { revalidate: POOLS_REVALIDATE_S },
);

const nothing = (at: number): PoolsRead => ({ at, hlp: null, validators: null, traders: null });

/** A failed round, remembered by this server for `FAILED_RETRY_MS`: the next visitors are not held on the timeouts. */
const gate = failureGate();

/** The pools now — at most `POOLS_REVALIDATE_S` old; every part null when Hyperliquid could not be read at all. */
export async function loadPools(): Promise<PoolsRead> {
  if (gate.shut(Date.now())) return nothing(Date.now());
  return cached().catch(() => {
    gate.failed(Date.now());
    return nothing(Date.now());
  });
}
