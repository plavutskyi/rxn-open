/**
 * The trader score's and the honest feed's own budget of Hyperliquid's weight: what `/score`, its
 * receipts and the feed's reads may spend a minute, in a window of their own — never the one the public REST and push
 * spend from (`lib/v1/budget.ts`, `hl-weight` under `rxn:v1:`). A busy minute of scores is `busy` on the score's pages
 * and leaves the REST, its webhooks and push every unit of their 600.
 *
 * - **Its own window**: `hl-weight` under `score:` in the project's Redis (`scorePrefixOf`), shared by every instance:
 *   `SCORE_WEIGHT.perMinute` a minute. Hyperliquid gives one address of the internet 1 200 a minute; the REST's 600 and
 *   this 300 stay inside it together.
 * - **Its own weight before the read, its rows after it**: a list's weight grows with its answer (one more for each 20
 *   rows), known only once it came. Each read first takes its own weight (`weightOf`, 20) and is refused when that does
 *   not fit; once the answer is in, its rows are counted whatever the window holds — as the REST's reader counts them
 *   (`lib/reads/hl.ts`). Reads that start together may pass the ceiling by their rows (at most 100 each); the next read
 *   then waits. Holding each read at its most instead (`mostWeightOf`, 120 for a page of fills) left the 300 to one
 *   uncached page a minute and a month of more than 2,000 fills (380) never fit at all.
 *   One active account's page — 2,000 fills, 2,000 orders, its history — weighs 260.
 * - **While Redis fails**: this instance counts alone, in its memory, to `SCORE_WEIGHT.alonePerMinute` — half, so two
 *   instances alone stay inside the whole. **Without Redis at all** (a machine of one's own): one instance, the whole.
 * - **The forecasters' league's chance** (`chanceInfoOf`): the market chance a forecast is stamped with is read
 *   fresh through a small window of its own under the same prefix (`chance:`, `CHANCE_WEIGHT`) — a forecast never waits
 *   behind the score's pages or the league's fills, and is never refused for their spent minute.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { NETWORK } from '../network.ts';
import { createHlReader, WeightSpentError, weightOf, rowsWeightOf } from '../reads/hl.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { memoryWindow, redisWindow, type Window } from '../v1/window.ts';
import type { Info } from './read.ts';

export const SCORE_WEIGHT = { perMinute: 300, alonePerMinute: 150 } as const;
/** The league's chance a minute: twice what three-second sharing asks at most (`allMids`, 2 each); half counted alone while Redis fails. */
export const CHANCE_WEIGHT = { perMinute: 60, alonePerMinute: 30 } as const;

const MINUTE = 60_000;
const KEY = 'hl-weight';

/** The most rows a list read here can answer: a page of fills or orders, a page of funding. */
const MOST_ROWS: Readonly<Record<string, number>> = { userFills: 2_000, userFillsByTime: 2_000, historicalOrders: 2_000, userFunding: 500 };

/** The most a read can weigh: its own weight and, for a list, its rows as if the answer came full. */
export function mostWeightOf(body: unknown): number {
  const type = String((body as { type?: unknown } | null)?.type);
  const rows = MOST_ROWS[type];
  return weightOf(body) + (rows ? rowsWeightOf(body, new Array(rows)) : 0);
}

/** What a read really weighed, once its answer came. */
export const actualWeightOf = (body: unknown, answer: unknown): number => weightOf(body) + rowsWeightOf(body, answer);

/** A read's weight held in the window: settled once the answer is in. */
export type Ticket = Readonly<{ weight: number; where: 'shared' | 'alone'; id: string | undefined }>;

export type ScoreBudget = Readonly<{
  /** Holds `weight`; throws `WeightSpentError` (with when to ask again) when it does not fit the minute. */
  take(weight: number): Promise<Ticket>;
  /** The read weighed `weight`: counted as that, the hold given back. */
  settle(ticket: Ticket, weight: number): Promise<void>;
}>;

/**
 * The budget: `shared` — the window every instance shares (none: a machine of one's own, where `alone` is the whole
 * budget); `alone` — this instance's memory, what it counts in while `shared` fails. `room` — a pool that yields
 * (the leagues' lanes, `lib/competitions/address.ts` `addressRoom`): the shared window's ceiling this minute, never past
 * `limits.perMinute`; none — held at its ceiling, as the score is.
 */
export function scoreBudget(shared: Window | null, alone: Window = memoryWindow(), now: () => number = Date.now, limits: Readonly<{ perMinute: number; alonePerMinute: number }> = SCORE_WEIGHT, room?: (now: number) => Promise<number>): ScoreBudget {
  const aloneLimit = shared ? limits.alonePerMinute : limits.perMinute;
  const windowOf = (where: Ticket['where']): Window => (where === 'shared' && shared ? shared : alone);
  return {
    async take(weight) {
      const at = now();
      if (shared) {
        let taken = null;
        try {
          const cap = room ? Math.min(limits.perMinute, await room(at)) : limits.perMinute;
          taken = await shared.take(KEY, weight, cap, MINUTE, at);
        } catch {
          /* The shared window cannot be read: this instance's own count decides, below. */
        }
        if (taken) {
          if (!taken.ok) throw new WeightSpentError(Math.max(1_000, taken.waitMs));
          return { weight, where: 'shared', id: taken.id };
        }
      }
      const own = await alone.take(KEY, weight, aloneLimit, MINUTE, at);
      if (!own.ok) throw new WeightSpentError(Math.max(1_000, own.waitMs));
      return { weight, where: 'alone', id: own.id };
    },
    async settle(ticket, weight) {
      if (weight === ticket.weight) return;
      const window = windowOf(ticket.where);
      // The real weight counted first, the hold given back after: between the two the window reads fuller than it is,
      // never emptier — a read starting then waits, it never passes the ceiling.
      try {
        if (weight > 0) await window.take(KEY, weight, ticket.where === 'shared' ? limits.perMinute : aloneLimit, MINUTE, now(), true);
        if (ticket.id) await window.give(KEY, ticket.id);
      } catch {
        /* Redis failed between the two: the hold stays until the minute ends, which only ever reads fuller. */
      }
    },
  };
}

/** Hyperliquid's `/info` within the budget: each read takes its own weight before it goes, its rows once they came. */
export function budgetedInfo(read: Info, budget: ScoreBudget): Info {
  return async (body) => {
    const ticket = await budget.take(weightOf(body));
    let answer: unknown;
    try {
      answer = await read(body);
    } catch (error) {
      // A read that did not answer still went out: its own weight, no rows.
      await budget.settle(ticket, weightOf(body));
      throw error;
    }
    await budget.settle(ticket, actualWeightOf(body, answer));
    return answer;
  };
}

type Env = Readonly<Record<string, string | undefined>>;

/** The score's prefix in the project's Redis: `score:` on production, a deployment's own elsewhere — never the REST's `rxn:v1:`. */
export const scorePrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'score:' : `score:${env.VERCEL_ENV?.trim() || 'local'}:`);

let made: Info | null = null;

/**
 * This instance's reads of Hyperliquid for the score and the feed, made once: in the score's own window in the project's
 * Redis, or — with none — this instance's whole budget in its memory. Its reader keeps nothing of its own: the score's
 * pages keep their numbers (`serve.ts`), the feed its trades (`feed-store.ts`).
 */
export function scoreInfoOf(env: Env = process.env): Info {
  if (made) return made;
  const redis = projectRedisOf(env, fetch, 3_000);
  const budget = scoreBudget(redis ? redisWindow(redis, scorePrefixOf(env)) : null);
  // The reader's own count is this instance's, never more than the window's: it holds the whole minute and refuses nothing first.
  const hl = createHlReader({ network: NETWORK, budget: 1_200, reserve: 0, keep: false, timeoutMs: 8_000 });
  made = budgetedInfo((body) => hl.info(body), budget);
  return made;
}

let chanceMade: Info | null = null;

/** This instance's reads of a forecast's fresh chance, made once: the chance's own window in the project's Redis. */
export function chanceInfoOf(env: Env = process.env): Info {
  if (chanceMade) return chanceMade;
  const redis = projectRedisOf(env, fetch, 3_000);
  const budget = scoreBudget(redis ? redisWindow(redis, `${scorePrefixOf(env)}chance:`) : null, memoryWindow(), Date.now, CHANCE_WEIGHT);
  const hl = createHlReader({ network: NETWORK, budget: 1_200, reserve: 0, keep: false, timeoutMs: 5_000 });
  chanceMade = budgetedInfo((body) => hl.info(body), budget);
  return chanceMade;
}
