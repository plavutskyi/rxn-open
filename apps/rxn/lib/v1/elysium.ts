/**
 * Elysium's sources as the public REST spends them, apart from Hyperliquid's weight (`budget.ts`):
 *
 * - **One budget for every instance** (`elysiumShared`): each request to GeckoTerminal, DexScreener, DefiLlama or the
 *   RPC is taken from a budget all of rxn.gg's functions share in the project's Redis, per source
 *   (`ELYSIUM_BUDGETS`). While that Redis cannot be read, the instance keeps to half of each budget in its
 *   own memory — counted with what it spent while Redis answered — as with no Redis at all (`server.ts`): a request is
 *   made within that smaller ceiling, not refused.
 * - **Each caller its share** (`../reads/elysium/share.ts`, the same rule as the MCP server's): what one address's misses
 *   ask of each source is counted against it in the same Redis — a quarter of that source's budget a minute
 *   (`callerLimitOf`), taken before the request goes out; past it, 429 — so one address cannot spend the budget everyone
 *   shares. A request the instances' budget then refuses gives it back; a request in flight that another address asked
 *   is answered without taking from this one, and its refusal never reaches this one.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ELYSIUM_BUDGETS, ElysiumSpentError, rpcUrlOf, type ElysiumShared, type ElysiumSource } from '../reads/elysium/sources.ts';
import { callerLimitOf, sitePartOf, type ElysiumShare } from '../reads/elysium/share.ts';
import { memoryWindow, type Taken, type Window } from './window.ts';

export { callerLimitOf, ELYSIUM_LIMITS, ElysiumShareSpentError, partOf, reserveOf, sitePartOf, type ElysiumShare } from '../reads/elysium/share.ts';

const MINUTE = 60_000;

type Budgets = Readonly<Record<ElysiumSource | 'publicRpc', number>>;

/**
 * The deployment's own Elysium RPC (`RXN_ELYSIUM_RPC`) for the REST — only where the instances share one budget in the
 * project's Redis. The own RPC is paid by the call under a monthly cap (`sources.ts` `RPC_MONTH`), and its budget a
 * minute holds that cap only counted once for all of rxn.gg's functions: without Redis each instance would count its own,
 * and as many instances would spend as many times over. With no Redis — the public RPC alone, at its own budget.
 */
export function ownRpcOf(env: Readonly<Record<string, string | undefined>>, sharedBudget: boolean): string | null {
  return sharedBudget ? rpcUrlOf(env.RXN_ELYSIUM_RPC) : null;
}

/**
 * The budget of Elysium's sources all instances share, in a window (the project's Redis); while it cannot be read, this
 * instance's own count (`fallback`, half of each budget unless said).
 */
export function elysiumShared(window: Window, now: () => number = Date.now, budgets: Budgets = ELYSIUM_BUDGETS, fallback: Readonly<{ window: Window; budgets: Budgets }> = { window: memoryWindow(), budgets: halfBudgets() }): ElysiumShared {
  return {
    async take(budget, cost) {
      const source: ElysiumSource = budget === 'publicRpc' ? 'rpc' : budget;
      const key = `elysium:${budget}`;
      const at = now();
      let taken: Taken;
      try {
        taken = await window.take(key, cost, budgets[budget], MINUTE, at);
      } catch {
        const own = await fallback.window.take(key, cost, fallback.budgets[budget], MINUTE, at);
        if (!own.ok) throw new ElysiumSpentError(source, Math.max(1_000, own.waitMs));
        return;
      }
      if (!taken.ok) throw new ElysiumSpentError(source, Math.max(1_000, taken.waitMs));
      await fallback.window.take(key, cost, fallback.budgets[budget], MINUTE, at, true);
    },
  };
}

/** A caller's share in a window, a key for each source. */
export function elysiumShareOf(window: Window, caller: string, now: () => number): ElysiumShare {
  const key = (budget: string) => `elysium-share:${budget}:${caller}`;
  return {
    take: (budget, cost): Promise<Taken> => window.take(key(budget), cost, callerLimitOf(budget), MINUTE, now()),
    give: async (budget, taken) => {
      if (taken.id) await window.give(key(budget), taken.id);
    },
  };
}

/**
 * rxn.gg/elysium's part of every source's budget, all its readers together, in the same window (`sitePartOf`, half of
 * each): the section's reads — for everyone and by one caller alike — never spend what the agents' REST is left.
 */
export function elysiumSitePart(window: Window, now: () => number): ElysiumShare {
  const key = (budget: string) => `elysium-site:${budget}`;
  return {
    take: (budget, cost): Promise<Taken> => window.take(key(budget), cost, sitePartOf(budget), MINUTE, now()),
    give: async (budget, taken) => {
      if (taken.id) await window.give(key(budget), taken.id);
    },
  };
}

/** Each budget halved: an instance with no Redis to share them keeps to half, so two stay inside the source's limit. */
export const halfBudgets = (): Readonly<Record<ElysiumSource | 'publicRpc', number>> =>
  Object.fromEntries(Object.entries(ELYSIUM_BUDGETS).map(([name, n]) => [name, Math.max(1, Math.floor(n / 2))])) as Record<ElysiumSource | 'publicRpc', number>;
