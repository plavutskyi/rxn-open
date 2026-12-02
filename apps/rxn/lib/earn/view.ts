/**
 * rxn.gg/earn's cards and its table of traders' vaults, from what the server read (`pools.ts`): every figure is
 * the engine's (`engine/vault.ts`, `engine/stake.ts`), put in the places the page draws. A pool not read is said so — no
 * figure stands in for it. A pool that does not exist yet has no card at all. A pool whose action is not open on RXN yet
 * is never «Open» (`LIVE_ACTIONS`): its button leads to the pool on Hyperliquid instead.
 *
 * A figure of the past is said as the past: HLP's last 30 days as they were (the yearly pace beside it, small); the
 * traders' vaults by their median month and how many gained — never the best one, never a trader's month made a year;
 * staking's rate is the one Hyperliquid sets now. Every vault read that clears the bar is listed, a loss as plainly as a
 * gain, the biggest first.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { DAY_MS, lockDaysOf, POOL_RISK, traderVaults, traderVaultsSummary, vaultYield, VAULT_LOCK_DAYS, type RiskWord } from '../../engine/vault.ts';
import { stakeYield, UNSTAKE_QUEUE_DAYS, type StakeYield } from '../../engine/stake.ts';
import type { PoolsRead } from './pools.ts';

export type PoolId = 'hlp' | 'stake' | 'vaults';

/** What a card's middle figure counts: the pool's money, the validators one can back, the vaults listed. */
export type SizeKind = 'tvl' | 'validators' | 'vaults';

/**
 * A card's yield, each in its own words:
 * - `month` — HLP's last 30 days as they were, and the same pace as a year beside it (null for a short window);
 * - `rate` — staking's yearly rate now, after a typical validator's commission;
 * - `median` — the traders' vaults' median last 30 days, and how many of them gained.
 */
export type CardYield =
  | Readonly<{ kind: 'month'; month: number; year: number | null }>
  | Readonly<{ kind: 'rate'; year: number }>
  | Readonly<{ kind: 'median'; month: number; gained: number; count: number }>;

export type Card = Readonly<{
  id: PoolId;
  venue: 'hyperliquid';
  /** A pool that does not exist yet. None is listed: a pool has a card only once it is there (`soon` stays false). */
  soon: boolean;
  /** False when the pool's figures were not read now. */
  read: boolean;
  yield: CardYield | null;
  size: Readonly<{ kind: SizeKind; value: number }> | null;
  /** Days money waits: a deposit's lock, or staking's queue to spot. */
  wait: Readonly<{ kind: 'lock' | 'unstake'; days: number }> | null;
  risk: RiskWord | null;
  /** The card's one button. */
  action: Action;
  /**
   * Whether its action works on RXN now (`open`, said «Open») or not yet (`view`: no label, and its button leads to the
   * pool on Hyperliquid).
   */
  state: 'open' | 'view';
}>;

export type Action = 'deposit' | 'stake' | 'browse';

/**
 * The actions RXN performs today. A deposit and a stake wait for their check on testnet, and browsing traders' vaults
 * only reads (a deposit there is Hyperliquid's own page): none is here yet, so no pool says «Open». An action joins this
 * set in the change that opens it.
 */
export const LIVE_ACTIONS: ReadonlySet<Action> = new Set<Action>();

/** A card's state from its action: open only when the action is. */
export const stateOf = (action: Action): Card['state'] => (LIVE_ACTIONS.has(action) ? 'open' : 'view');

export type TraderRow = Readonly<{
  name: string;
  address: string;
  /** What a depositor made in the last 30 days, the leader's share off — a loss with its sign. */
  month: number;
  deepestFall: number;
  tvl: number;
  /** The leader's own share of the vault. */
  leaderFraction: number;
  ageDays: number;
}>;

export type EarnView = Readonly<{
  cards: readonly Card[];
  /** Every trader's vault read that clears the bar, the biggest first; null when they were not read. */
  traders: readonly TraderRow[] | null;
  /** Staking's parts, for the formula under the cards. */
  stake: StakeYield | null;
  /** HLP's window in days, for the same. */
  hlpDays: number | null;
  /** When the figures were read. */
  at: number;
}>;

export function earnView(read: PoolsRead): EarnView {
  const hlp = read.hlp;
  const hlpYield = hlp ? vaultYield(hlp.history, hlp.leaderCommission) : null;
  const stake = read.validators ? stakeYield(read.validators) : null;
  const listed = read.traders ? traderVaults(read.traders, read.at) : null;
  const summary = listed ? traderVaultsSummary(listed) : null;
  const traders =
    listed?.map(({ vault, yield: y }) => ({
      name: vault.name || `${vault.address.slice(0, 6)}…${vault.address.slice(-4)}`,
      address: vault.address,
      month: y.window,
      deepestFall: y.deepestFall,
      tvl: vault.tvl,
      leaderFraction: vault.leaderFraction,
      ageDays: vault.since === null ? 0 : Math.floor((read.at - vault.since) / DAY_MS),
    })) ?? null;
  const cards: Omit<Card, 'state'>[] = [
    {
      id: 'hlp',
      venue: 'hyperliquid',
      soon: false,
      read: hlp !== null,
      yield: hlpYield ? { kind: 'month', month: hlpYield.window, year: hlpYield.year } : null,
      size: hlp ? { kind: 'tvl', value: hlp.tvl } : null,
      wait: { kind: 'lock', days: lockDaysOf({ relationship: 'parent' }) },
      risk: POOL_RISK.hlp,
      action: 'deposit',
    },
    {
      id: 'stake',
      venue: 'hyperliquid',
      soon: false,
      read: stake !== null,
      yield: stake ? { kind: 'rate', year: stake.year } : null,
      size: stake ? { kind: 'validators', value: stake.validators } : null,
      wait: { kind: 'unstake', days: UNSTAKE_QUEUE_DAYS },
      risk: POOL_RISK.stake,
      action: 'stake',
    },
    {
      id: 'vaults',
      venue: 'hyperliquid',
      soon: false,
      read: listed !== null,
      yield: summary ? { kind: 'median', month: summary.median, gained: summary.gained, count: summary.count } : null,
      size: listed ? { kind: 'vaults', value: listed.length } : null,
      wait: { kind: 'lock', days: VAULT_LOCK_DAYS },
      risk: POOL_RISK.vaults,
      action: 'browse',
    },
  ];
  return { cards: cards.map((card) => ({ ...card, state: stateOf(card.action) })), traders, stake, hlpDays: hlpYield?.days ?? null, at: read.at };
}
