/**
 * The day's board read on the server, from Polymarket's public Data API — no key, nothing signed. One read asks
 * at most `1 + LOSS_MARKETS + 2 × 2 × CANDIDATES` questions: the day's biggest wins; the holders of the markets they
 * settled in; and, for the first few wallets each ranking found, everything the wallet held in that market, open and
 * closed. The wins' wallets are asked alongside the holders, the losses' once the holders answer; never more than
 * `AT_ONCE` questions at a time.
 *
 * Each instance keeps its last answer (`dayCache`): fresh for `FRESH_MS`, never two reads at once; a failed read is not
 * tried again for `RETRY_MS` (a `429` from the venue is a failure too), and the last good answer is served meanwhile while
 * it is under `KEEP_MS` old. A read some question of which went unanswered (the venue queues a heavy question, and a cold
 * one can outlast the wait) is shown, but kept only for `RETRY_MS`: what it missed is looked for again soon. The route
 * adds the edge's own cache on top (`app/api/predictions/day/route.ts`), so the venue sees a handful of questions in ten
 * minutes, however many people open the tab.
 *
 * `readDay` asks through the `get` it is handed; `getWithin` is the one the route hands it: each question waits at most
 * `EACH_MS`, and none waits past the read's own end. Relative imports only: `node --test` imports this module directly.
 */

import { candidatesOf, conditionsOf, losersOf, pickDay, settledAt, walletResultOf, winnersOf, type Candidate, type Day, type DayPlay } from './day.ts';

/** Polymarket's public Data API; `POLYMARKET_DATA_URL` points a stand elsewhere. */
export const POLYMARKET_DATA = 'https://data-api.polymarket.com';
export const FRESH_MS = 5 * 60_000;
export const RETRY_MS = 60_000;
export const KEEP_MS = 30 * 60_000;
/** Questions in flight at once: the venue sizes its allowance per caller. */
export const AT_ONCE = 4;
/** How long one question may wait. */
export const EACH_MS = 8_000;
/** How long a whole read may take: past it, what is still unanswered counts as unanswered. Under the route's `maxDuration`. */
export const READ_MS = 20_000;

/** A JSON answer, or null — not found, refused, too slow or not JSON. */
export type Get = (url: string) => Promise<unknown | null>;

export const dataBase = (env: Readonly<Record<string, string | undefined>>): string => ((env.POLYMARKET_DATA_URL ?? '').trim() || POLYMARKET_DATA).replace(/\/$/, '');

/** A read: the day (null — nothing to show), and whether every question was answered. */
export type DayRead = Readonly<{ day: Day | null; whole: boolean }>;

/** Runs what it is handed at most `most` at a time, in the order handed: a finished job hands its place to the next. */
export function pool(most: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(job: () => Promise<T>): Promise<T> => {
    if (running >= most) await new Promise<void>((go) => waiting.push(go));
    else running += 1;
    try {
      return await job();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  };
}

/** A `get` over `fetch`: JSON within `EACH_MS`, and nothing asked once the read's end (`until`, ms) has passed. */
export function getWithin(until: number, fetchImpl: typeof fetch = fetch, clock: () => number = Date.now): Get {
  return async (url) => {
    const left = Math.min(EACH_MS, until - clock());
    if (left <= 0) return null;
    try {
      const res = await fetchImpl(url, { cache: 'no-store', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(left) });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };
}

/** The day as the venue says it now. Throws when the venue does not answer the first question. */
export async function readDay(get: Get, base: string, now: number): Promise<DayRead> {
  const board = await get(`${base}/v2/biggest-winners?time_period=day&limit=40`);
  if (board === null) throw new Error('the venue did not answer');
  const winners = winnersOf(board, now);
  if (winners.length === 0) return { day: null, whole: true };
  const ask = pool(AT_ONCE);
  let whole = true;
  const answer = async (url: string) => {
    const body = await ask(() => get(url));
    if (body === null) whole = false;
    return body;
  };
  const wallet = async (c: Candidate): Promise<DayPlay | null> => {
    const held = `${base}/v2/positions?condition=${c.condition}&user=${c.wallet}&limit=10`;
    const [open, closed] = await Promise.all([answer(held), answer(`${held}&status=CLOSED`)]);
    return walletResultOf(open, closed, c);
  };
  const settled = settledAt(winners);
  const winCandidates = candidatesOf([winners]);
  const wins = winCandidates.map(wallet);
  const holders = await Promise.all(conditionsOf(winners).map((c) => answer(`${base}/v2/positions?condition=${c}&sort_by=TOTAL_PNL&sort_direction=ASC&limit=5`)));
  const losers = holders.flatMap((body) => losersOf(body, settled)).sort((a, b) => a.usd - b.usd);
  const asked = new Set(winCandidates.map((c) => `${c.wallet}:${c.condition}`));
  const losses = candidatesOf([losers]).filter((c) => !asked.has(`${c.wallet}:${c.condition}`)).map(wallet);
  const results = await Promise.all([...wins, ...losses]);
  return { day: pickDay(results, now), whole };
}

type Kept = { day: Day | null; at: number; fresh: number; whole: boolean } | null;

/** One instance's memory of the day: what `get()` serves, read again only when it is due, and whether it is whole. */
export function dayCache(read: (now: number) => Promise<DayRead>, clock: () => number = Date.now) {
  let kept: Kept = null;
  let failedAt = -Infinity;
  let reading: Promise<DayRead> | null = null;
  const stale = (now: number): DayRead => ({ day: kept && now - kept.at < KEEP_MS ? kept.day : null, whole: false });
  return {
    get(): Promise<DayRead> {
      const now = clock();
      if (kept && now - kept.at < kept.fresh) return Promise.resolve({ day: kept.day, whole: kept.whole });
      if (reading) return reading;
      if (now - failedAt < RETRY_MS) return Promise.resolve(stale(now));
      reading = read(now)
        .then(({ day, whole }): DayRead => {
          kept = { day, at: now, fresh: whole ? FRESH_MS : RETRY_MS, whole };
          return { day, whole };
        })
        .catch(() => {
          failedAt = now;
          return stale(now);
        })
        .finally(() => {
          reading = null;
        });
      return reading;
    },
  };
}
