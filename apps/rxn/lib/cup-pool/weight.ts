/**
 * The RXN Cup's share of Hyperliquid's weight: where its window lies and its ceiling a minute. Kept apart so the
 * address's account of every pool (`lib/competitions/address.ts`) reads two numbers, not the cup's store.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const CUP_POOL_PREFIX = 'rxn:cup-pool:';

/** The cup's own ceiling of Hyperliquid's weight a minute; it yields to every pool before it. */
export const CUP_POOL_WEIGHT = 300;

/** The prefix here: production's own; a preview or a machine of one's own on the same database apart. */
export const cupPoolPrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? CUP_POOL_PREFIX : `${CUP_POOL_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
