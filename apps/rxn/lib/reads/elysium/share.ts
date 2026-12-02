/**
 * Each caller's share of Elysium's sources. A server that answers many callers reads each source from one
 * address, within one budget (`sources.ts` `ELYSIUM_BUDGETS` — GeckoTerminal's free API takes about 30 calls a minute
 * from one address, whoever asks through it): without a share, one caller's misses could spend the minute for everyone.
 *
 * - **A quarter of each source's budget a minute** per caller (`callerLimitOf`): GeckoTerminal 6, DexScreener 30,
 *   DefiLlama 15, the RPC 27 calls (the public one 15) — four callers cannot spend a source between them; a reading of
 *   the chain now asks 26 of a caller's own (the stride's ends and its counts: the head is everyone's).
 * - **Taken by the caller whose miss asks**, before the request goes out — the sources as that caller asks them
 *   (`sources.as(reserveOf(share))`) — and given back when the request is then not made. A request in flight or kept
 *   is answered to every caller and taken from none but the one who asked it; a caller's own refusal never reaches
 *   another caller who waited on the same request (`sources.ts`).
 * - **Where it is counted**: the public REST — the project's Redis, by the caller's address (`lib/v1/elysium.ts`); the
 *   MCP server over HTTP served beyond its own machine — its memory, by the network address a call comes from
 *   (`memoryShares`, `apps/rxn-mcp/src/cli.ts`). Over stdio or on 127.0.0.1 the server is one person's: no share.
 *   Nothing but counters for a minute is kept, under the caller's key; a key idle for a minute is dropped.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ELYSIUM_BUDGETS, ElysiumSpentError, type ElysiumReserve, type ElysiumSource } from './sources.ts';

export type ElysiumBudget = ElysiumSource | 'publicRpc';

const MINUTE = 60_000;
/** Callers held in memory at once; past it, those idle for a minute go first. */
export const MAX_CALLERS = 20_000;

/**
 * `callerShare` — one caller's quarter of each source's budget a minute. `sitePart` — the most of each budget rxn.gg's
 * own section (rxn.gg/elysium) may spend a minute, all its readers together, the reads for everyone included:
 * the rest is always the agents' (`/v1/elysium`, MCP), however many people open the section.
 */
export const ELYSIUM_LIMITS = { callerShare: 0.25, sitePart: 0.5 } as const;

/** A caller's share of one source's budget a minute. */
export const callerLimitOf = (budget: ElysiumBudget, budgets: Readonly<Record<ElysiumBudget, number>> = ELYSIUM_BUDGETS): number => Math.max(1, Math.floor(budgets[budget] * ELYSIUM_LIMITS.callerShare));

/** The site section's part of one source's budget a minute. */
export const sitePartOf = (budget: ElysiumBudget, budgets: Readonly<Record<ElysiumBudget, number>> = ELYSIUM_BUDGETS): number => Math.max(1, Math.floor(budgets[budget] * ELYSIUM_LIMITS.sitePart));

/**
 * A reader's part as the sources take it (`sources.as(…, part)`): `cost` of a source from that part, or the source's
 * «spent» for this reader — when to ask again — and how to give it back.
 */
export function partOf(share: ElysiumShare): ElysiumReserve {
  return async (budget, cost) => {
    const taken = await share.take(budget, cost);
    if (!taken.ok) throw new ElysiumSpentError(budget === 'publicRpc' ? 'rpc' : budget, Math.max(1_000, taken.waitMs));
    return () => share.give(budget, taken);
  };
}

const NAMES: Readonly<Record<ElysiumBudget, string>> = { geckoterminal: 'GeckoTerminal', dexscreener: 'DexScreener', defillama: 'DefiLlama', rpc: 'Elysium’s RPC', publicRpc: 'Elysium’s public RPC' };

/** The caller's share of a source is spent for this minute — that caller's alone. */
export class ElysiumShareSpentError extends Error {
  readonly code = 'ELYSIUM_SHARE_SPENT';
  readonly retryInMs: number;
  constructor(budget: ElysiumBudget, retryInMs: number) {
    super(`This address asked ${NAMES[budget]} for its share this minute (${callerLimitOf(budget)} requests); what is kept on the server is still answered.`);
    this.retryInMs = retryInMs;
  }
}

/** What a take of a share says: counted or not, how long until it would fit, and what to give back. */
export type ShareTaken = Readonly<{ ok: boolean; waitMs: number; id?: string }>;

/** A caller's share of each source: how to take from it, and how to give back what a request that was not made took. */
export type ElysiumShare = Readonly<{ take: (budget: ElysiumBudget, cost: number) => Promise<ShareTaken>; give: (budget: ElysiumBudget, taken: ShareTaken) => Promise<void> }>;

/** A caller's share as the sources take it (`sources.as`): `cost` of a source, or that caller's refusal — and how to give it back. */
export function reserveOf(share: ElysiumShare): ElysiumReserve {
  return async (budget, cost) => {
    const taken = await share.take(budget, cost);
    if (!taken.ok) throw new ElysiumShareSpentError(budget, taken.waitMs);
    return () => share.give(budget, taken);
  };
}

/**
 * Callers' shares in this process's memory, by a key of each caller's (the MCP server's: the network address a call
 * comes from). Each key keeps its takes of the last minute; keys idle for a minute are dropped every minute (a timer
 * that never keeps the process alive) and whenever there are more than `MAX_CALLERS`.
 */
export function memoryShares(now: () => number = Date.now, budgets: Readonly<Record<ElysiumBudget, number>> = ELYSIUM_BUDGETS): ((caller: string) => ElysiumShare) & { size(): number } {
  const seen = new Map<string, { at: number; cost: number; id: string }[]>();
  let next = 0;
  const sweep = (from: number) => {
    for (const [key, list] of seen) if (list.length === 0 || list[list.length - 1]!.at <= from) seen.delete(key);
  };
  setInterval(() => sweep(now() - MINUTE), MINUTE).unref();
  const of = (caller: string): ElysiumShare => ({
    async take(budget, cost) {
      const at = now();
      const from = at - MINUTE;
      const key = `${budget}:${caller}`;
      if (!seen.has(key) && seen.size >= MAX_CALLERS) sweep(from);
      const list = seen.get(key) ?? [];
      seen.set(key, list);
      while (list.length > 0 && list[0]!.at <= from) list.shift();
      const limit = callerLimitOf(budget, budgets);
      let used = list.reduce((sum, e) => sum + e.cost, 0);
      if (used + cost > limit) {
        let freeAt = at;
        for (const e of list) {
          used -= e.cost;
          freeAt = e.at + MINUTE;
          if (used + cost <= limit) break;
        }
        return { ok: false, waitMs: Math.max(1_000, freeAt - at) };
      }
      const id = `s${++next}`;
      list.push({ at, cost, id });
      return { ok: true, waitMs: 0, id };
    },
    async give(budget, taken) {
      const list = seen.get(`${budget}:${caller}`);
      const at = list?.findIndex((e) => e.id === taken.id) ?? -1;
      if (at >= 0) list!.splice(at, 1);
    },
  });
  return Object.assign(of, { size: () => seen.size });
}
