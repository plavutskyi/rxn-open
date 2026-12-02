/**
 * The market's prices at the moment a Practice line comes: Hyperliquid's `allMids` of its own perps — one read
 * for every market, weight 2 — kept for `PRACTICE_SYNC.midsMs` in this instance and in the project's Redis, so every sync
 * of those seconds, of everyone, takes the same answer: at most one read in two seconds, however many play. A fill on
 * time never counts at a better price than this one (`engine/league.ts` `practiceReplayOf`, `ref`). Practice trades
 * Hyperliquid's own perps only (the door takes no other market): a market of another dex (`dex:COIN`) has no price here.
 * When the venue does not answer, nothing is known for those seconds: the line then counts at the worst of its minute
 * (`engine/league-fills.ts` `worstOfMinute`). The same answer tells the door a listing newer than the list of markets it
 * keeps (`listed`): a market Hyperliquid prices now among its own perps is one — no read of `meta` for it.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { PRACTICE_SYNC } from './practice.ts';
import type { Info } from './read.ts';

/**
 * The market's prices now, of the markets asked for; a market with none is left out. `listed` — of the markets asked for,
 * those Hyperliquid prices now among its own perps (a listing newer than the list kept); null — the venue did not answer.
 */
/** `after` — only prices read at or after that moment: one kept from before is read anew (a market order's price never comes from before it). */
export type Prices = ((coins: readonly string[], after?: number) => Promise<ReadonlyMap<string, number>>) & Readonly<{ listed?: (coins: readonly string[]) => Promise<ReadonlySet<string> | null> }>;

/** A place where the answer is kept a moment for every instance: the project's Redis. */
/**
 * The prices kept a moment for every instance, and the one read at a time: `lock` — this instance may read the venue now,
 * for `ms` no other does (one read every `midsMs` for the whole league, however many orders come).
 */
export type MidsCache = Readonly<{ get(dex: string): Promise<string | null>; put(dex: string, value: string, ms: number): Promise<void>; lock?(dex: string, ms: number): Promise<boolean> }>;

/** How long an order waits for the first read after it came before it is refused (the venue not answering). */
export const MIDS_WAIT_MS = 5_000;

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const dexOf = (coin: string): string => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '');

/** `allMids` as Hyperliquid writes it: each market by name, its price as a string; a dex's markets with its name before them. */
export function midsOf(body: unknown, dex: string): Map<string, number> {
  const out = new Map<string, number>();
  if (!body || typeof body !== 'object' || Array.isArray(body)) return out;
  for (const [name, raw] of Object.entries(body as Record<string, unknown>)) {
    const px = Number(raw);
    if (!(px > 0) || !Number.isFinite(px)) continue;
    out.set(dex && !name.includes(':') ? `${dex}:${name}` : name, px);
  }
  return out;
}

/** The prices reader: `info` within the leagues' own budget, `cache` shared by every instance (null — this one only). */
export function midsReader(info: Info, cache: MidsCache | null, now: () => number = Date.now): Prices {
  const held = new Map<string, { at: number; mids: Map<string, number>; failed?: true }>();
  /** A read kept — by this instance or another — at or after `after`, fresh still; null — none. */
  const keptSince = async (dex: string, at: number, after: number): Promise<Map<string, number> | null> => {
    const mine = held.get(dex);
    if (mine && at >= mine.at && at - mine.at <= PRACTICE_SYNC.midsMs && mine.at >= after) {
      if (mine.failed) throw new Error('the venue did not answer these seconds');
      return mine.mids;
    }
    try {
      const kept = cache ? JSON.parse((await cache.get(dex)) ?? 'null') : null;
      if (kept && typeof kept.at === 'number' && at - kept.at <= PRACTICE_SYNC.midsMs && at >= kept.at && kept.at >= after) {
        const mids = midsOf(kept.mids, dex);
        held.set(dex, { at: kept.at, mids });
        return mids;
      }
    } catch {
      /* Nothing kept, or not readable: read anew. */
    }
    return null;
  };
  const of = async (dex: string, after = Number.NEGATIVE_INFINITY): Promise<Map<string, number>> => {
    let at = now();
    const until = at + MIDS_WAIT_MS;
    // One read at a time for everyone: an order waits for the first read after it came — another instance's, or its own
    // once the lock is free — never one read of its own each.
    for (;;) {
      const kept = await keptSince(dex, at, after);
      if (kept) return kept;
      if (!cache?.lock || (await cache.lock(dex, PRACTICE_SYNC.midsMs))) break;
      if (now() >= until) throw new Error('no read of the venue after it came these seconds');
      await pause(250);
      at = now();
    }
    at = now();
    let mids: Map<string, number>;
    try {
      mids = midsOf(await info({ type: 'allMids', ...(dex ? { dex } : {}) }), dex);
    } catch (error) {
      // Not asked again for the same seconds: a venue that does not answer never holds every sync up.
      held.set(dex, { at, mids: new Map(), failed: true });
      throw error;
    }
    held.set(dex, { at, mids });
    if (cache) await cache.put(dex, JSON.stringify({ at, mids: Object.fromEntries(mids) }), PRACTICE_SYNC.midsMs + 1_000).catch(() => undefined);
    return mids;
  };
  const read = async (coins: readonly string[], after?: number): Promise<ReadonlyMap<string, number>> => {
    const out = new Map<string, number>();
    const own = coins.filter((coin) => dexOf(coin) === '');
    if (!own.length) return out;
    try {
      const mids = await of('', after);
      for (const coin of own) if (mids.has(coin)) out.set(coin, mids.get(coin)!);
    } catch {
      /* The venue did not answer: these markets have no price now. */
    }
    return out;
  };
  // A market of another dex is never one of Practice: known not listed without a read.
  const listed = async (coins: readonly string[]): Promise<ReadonlySet<string> | null> => {
    const own = coins.filter((coin) => dexOf(coin) === '');
    if (!own.length) return new Set();
    try {
      const mids = await of('');
      return new Set(own.filter((coin) => mids.has(coin)));
    } catch {
      return null;
    }
  };
  return Object.assign(read, { listed });
}
