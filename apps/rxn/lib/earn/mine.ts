/**
 * The person's own money in Earn, read by the browser from Hyperliquid's public reads of one address — never a
 * key, nothing signed: their vault deposits (`userVaultEquities`) and each of those vaults with them named
 * (`vaultDetails` with `user`, for what they made there), their staking (`delegatorSummary`, `delegations`,
 * `delegatorRewards`) and HYPE's price (`allMids`). The engine sums them into the page's three tiles
 * (`engine/vault.ts` `earnTiles`); a read that fails is left out and the tiles say they are partial.
 *
 * Pure but for the `info` it is handed. Relative imports only: `node --test` imports this module directly.
 */

import { earnTiles, parseDeposits, parseVault, type EarnTiles, type Follower } from '../../engine/vault.ts';
import { parseDelegations, parseStakeSummary, rewardsEarned } from '../../engine/stake.ts';

/** The most vaults whose figures are read for one person: past it, their PnL there is left out (the tiles say partial). */
export const VAULTS_READ = 6;

export type Info = (body: unknown) => Promise<unknown>;

const quietly = (work: Promise<unknown>): Promise<unknown> => work.catch(() => undefined);

/** HYPE's price from `allMids`: Hyperliquid's own perp «HYPE». Null when not there. */
export function hypePriceOf(raw: unknown): number | null {
  const mid = raw && typeof raw === 'object' && !Array.isArray(raw) ? Number((raw as Record<string, unknown>).HYPE) : Number.NaN;
  return Number.isFinite(mid) && mid > 0 ? mid : null;
}

/** The three tiles for `address`, or null when even its vault deposits could not be read. */
export async function readMine(address: string, info: Info, now: number): Promise<EarnTiles | null> {
  const user = address.toLowerCase();
  const [equities, summary, delegations, rewards, mids] = await Promise.all([
    quietly(info({ type: 'userVaultEquities', user })),
    quietly(info({ type: 'delegatorSummary', user })),
    quietly(info({ type: 'delegations', user })),
    quietly(info({ type: 'delegatorRewards', user })),
    quietly(info({ type: 'allMids' })),
  ]);
  const deposits = parseDeposits(equities);
  if (!deposits) return null;
  const followers = new Map<string, Follower | null>();
  await Promise.all(
    deposits.slice(0, VAULTS_READ).map(async (d) => {
      const vault = parseVault(await quietly(info({ type: 'vaultDetails', vaultAddress: d.vault, user })));
      followers.set(d.vault, vault?.follower ?? null);
    }),
  );
  return earnTiles({ deposits, followers, stake: parseStakeSummary(summary), delegations: parseDelegations(delegations), rewardsHype: rewardsEarned(rewards), hypePrice: hypePriceOf(mids), now });
}
