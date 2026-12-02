/**
 * The bots' pages of this deployment, on the server: whether they are on (`RXN_ARENA_BOTS`, read on each request, as the
 * build wrote it for the browser — `lib/network.ts` `arenaBotsOf`), and the reader of their records through the venue's
 * public info (`bot-read.ts`, `bot-history.ts`): each account's history read once and kept, each bot's record read at
 * most once a minute and kept for every instance, the bots' share of the venue's weight counted for every instance at
 * once — all three in the project's Redis under this deployment's keys (`arenaRedisOf`), in this instance's memory
 * without it. The authors' words on their pages are kept by this deployment's store (`author-store.ts`) and each
 * signature recovered (EIP-191) by the site's one reader of signed words, which signs nothing.
 *
 * Server only.
 */

import { info, keep } from '../markets/read.ts';
import { arenaBotsOf, NETWORK } from '../network.ts';
import { recoverSigner } from '../partners/recover.ts';
import { arenaRedisOf, authorStoreOf } from './author-store.ts';
import { redisWindow } from '../v1/window.ts';
import { ARENA_WEIGHT, historyCache, redisHistoryStore, sharedOrAlone, weightBudget, windowBudget, type Budget, type HistoryStore } from './bot-history.ts';
import { arenaReader, recordStore, type ArenaReader, type RecordStore } from './bot-read.ts';
import type { Recover } from './consent.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** Whether this deployment serves the bots' pages, its copies and its shelf. */
export const arenaBotsOn = (env: Env = process.env): boolean => arenaBotsOf(env.RXN_ARENA_BOTS);

/** The wallet that signed words, lower case, or null: the site's one recovery of a `personal_sign` (`lib/partners/recover.ts`). */
export const recoverWords: Recover = async (message, signature) => (await recoverSigner(message, signature))?.toLowerCase() ?? null;

/** The network this build's pages read. */
export const arenaNetwork = (): 'mainnet' | 'testnet' => (NETWORK === 'testnet' ? 'testnet' : 'mainnet');

/* One history, one store of records and one budget for this server instance: every reader of it reads on from them. */
let history: HistoryStore | null = null;
let records: RecordStore | null = null;
let budget: Budget | null = null;

/**
 * The reader of this build's network. With the project's Redis: each account's closed pages of history, each bot's last
 * record and the bots' weight a minute are kept there for every instance — the weight in the shared window, counted in
 * this instance's memory, at its own smaller share, while Redis fails. Without it: this instance's memory and its own
 * smaller share.
 */
export function arenaOf(env: Env = process.env): ArenaReader {
  const store = authorStoreOf(env);
  if (!history || !records || !budget) {
    const redis = arenaRedisOf(env);
    history = historyCache(redis ? redisHistoryStore(redis.call, redis.prefix) : null);
    records = recordStore(redis?.call ?? null, redis?.prefix ?? '');
    const alone = weightBudget(ARENA_WEIGHT.alone);
    budget = redis ? sharedOrAlone(windowBudget(redisWindow(redis.call, redis.prefix)), alone) : alone;
  }
  return arenaReader({ network: arenaNetwork(), env, ask: info, keepRead: keep, history, records, budget, words: store ? (network, id) => store.word(network, id) : null, recover: recoverWords });
}
