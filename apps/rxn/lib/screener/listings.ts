import { dexOf, isCoin } from '../market/hyperliquid.ts';

/**
 * When a market came to the venue — from one of two honest sources, never a guess:
 * - its first candle: the first daily candle the venue holds for it over the last 90 days (a market whose candles reach
 *   back to the start of that span is older than it);
 * - its first sight: the first time this device saw it in the venue's list, where the device had read that dex's list
 *   before without it — a market that was not in the previous list.
 * The earlier of the two is the market's listing; New — listed in the last 30 days. Candles older than the span say
 * the market is old whatever the device saw; a market the device saw in a list before its first candle has no candle
 * date. Kept on the device. Pure: tested by `listings.test.mjs`.
 */

const DAY_MS = 86_400_000;
export const NEW_MS = 30 * DAY_MS;
/** How far back the venue's daily candles are read for a market's first one. */
export const CANDLE_SPAN_MS = 90 * DAY_MS;
/** The most markets the device remembers. */
const MOST = 3_000;

export type ListedSource = 'candle' | 'sight';
export type Listed = Readonly<{ t: number; source: ListedSource }>;

export type Listings = Readonly<{
  /** When this device first saw each market in the venue's list. */
  seen: Readonly<Record<string, number>>;
  /** When this device first saw each dex's list with markets in it (`''` — Hyperliquid's own). */
  dexes: Readonly<Record<string, number>>;
  /** What the venue's candles said: the first candle's time, or 0 — older than the span read. */
  candles: Readonly<Record<string, number>>;
}>;

export const NO_LISTINGS: Listings = { seen: {}, dexes: {}, candles: {} };

/**
 * The venue's lists as read now: every market not seen before is seen now, and so is every dex whose list holds
 * markets. The same memory comes back when nothing is new.
 */
export function observe(memory: Listings, lists: Readonly<Record<string, readonly Readonly<{ coin: string }>[]>>, now: number): Listings {
  let seen: Record<string, number> | null = null;
  let dexes: Record<string, number> | null = null;
  for (const [dex, list] of Object.entries(lists)) {
    if (!list.length) continue;
    if (memory.dexes[dex] === undefined) (dexes ??= { ...memory.dexes })[dex] = now;
    for (const { coin } of list) {
      if (memory.seen[coin] === undefined && isCoin(coin)) (seen ??= { ...memory.seen })[coin] = now;
    }
  }
  if (!seen && !dexes) return memory;
  return { ...memory, seen: seen ?? memory.seen, dexes: dexes ?? memory.dexes };
}

/** When the device first saw a market that was not in its dex's earlier list; null for a market seen with the list itself. */
export function sightOf(memory: Listings, coin: string): number | null {
  const seen = memory.seen[coin];
  const dex = memory.dexes[dexOf(coin)];
  return seen !== undefined && dex !== undefined && seen > dex ? seen : null;
}

/**
 * The venue's daily candles of a market, read from `start`: the first one's time when it opens after the span's first
 * day, 0 when they reach back to the start (older). No candles tell nothing: the memory stays as it was.
 */
export function noteCandles(memory: Listings, coin: string, firstCandle: number | null, start: number): Listings {
  if (firstCandle === null || !Number.isFinite(firstCandle)) return memory;
  return { ...memory, candles: { ...memory.candles, [coin]: firstCandle < start + DAY_MS ? 0 : firstCandle } };
}

/** Whether the venue's candles were read for a market already. */
export const candlesRead = (memory: Listings, coin: string): boolean => memory.candles[coin] !== undefined;

const dayOf = (t: number) => Math.floor(t / DAY_MS);

/**
 * A market's listing: the earlier of its first candle and its first sight; null when neither says, and when the
 * candles say it is older than the span read — a market back in a list after a while is not new. A first candle on a
 * later day than the device first saw the market only says when it first traded: no date from it.
 */
export function listedOf(memory: Listings, coin: string): Listed | null {
  const candle = memory.candles[coin];
  if (candle === 0) return null;
  const seen = memory.seen[coin];
  const sight = sightOf(memory, coin);
  const byCandle = candle !== undefined && (seen === undefined || dayOf(seen) >= dayOf(candle)) ? candle : null;
  if (byCandle !== null && (sight === null || byCandle <= sight)) return { t: byCandle, source: 'candle' };
  return sight !== null ? { t: sight, source: 'sight' } : null;
}

/**
 * Two memories as one — this page's and what another page of the browser kept: the earliest sight of each market and
 * dex, every candle read (the venue's first candle does not change). The first memory comes back when the second adds
 * nothing, so two pages that keep each other's memory settle.
 */
export function mergeListings(a: Listings, b: Listings): Listings {
  let changed = false;
  const earliest = (x: Readonly<Record<string, number>>, y: Readonly<Record<string, number>>) => {
    let out: Record<string, number> | null = null;
    for (const [key, t] of Object.entries(y)) {
      if (x[key] !== undefined && x[key] <= t) continue;
      (out ??= { ...x })[key] = t;
    }
    if (out) changed = true;
    return out ?? x;
  };
  const seen = earliest(a.seen, b.seen);
  const dexes = earliest(a.dexes, b.dexes);
  const extra = Object.entries(b.candles).filter(([coin]) => a.candles[coin] === undefined);
  if (extra.length) changed = true;
  return changed ? { seen, dexes, candles: extra.length ? { ...a.candles, ...Object.fromEntries(extra) } : a.candles } : a;
}

export const isNew = (listed: Listed | null, now: number): boolean => listed !== null && now - listed.t <= NEW_MS;

// ---------- The device's copy ----------

const DEX_NAME = /^[a-z0-9]{0,16}$/;

/** Times by name, where the name passes and the time is a moment no later than now (0 too, where it may be). */
function times(raw: unknown, now: number, name: (key: string) => boolean, zero: boolean): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const kept = Object.entries(raw as Record<string, unknown>).filter(
    (entry): entry is [string, number] => name(entry[0]) && typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] <= now + DAY_MS && (entry[1] > 0 || (zero && entry[1] === 0)),
  );
  return Object.fromEntries(kept.slice(0, MOST));
}

/** What a device kept, read back: plain coins and dexes, times no later than now; anything else starts afresh. */
export function listingsFrom(raw: unknown, now: number): Listings {
  if (!raw || typeof raw !== 'object' || (raw as { v?: unknown }).v !== 1) return NO_LISTINGS;
  const r = raw as Record<string, unknown>;
  return {
    seen: times(r.seen, now, isCoin, false),
    dexes: times(r.dexes, now, (dex) => DEX_NAME.test(dex), false),
    candles: times(r.candles, now, isCoin, true),
  };
}

/** What the device keeps: the newest markets when there are more than it holds. */
export function keptListings(memory: Listings): Readonly<{ v: 1 } & Listings> {
  const seen = Object.entries(memory.seen)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MOST);
  const keep = new Set(seen.map(([coin]) => coin));
  return {
    v: 1,
    seen: Object.fromEntries(seen),
    dexes: memory.dexes,
    candles: Object.fromEntries(Object.entries(memory.candles).filter(([coin]) => keep.has(coin))),
  };
}
