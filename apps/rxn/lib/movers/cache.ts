import type { Candle } from '../../engine/movers.ts';

/**
 * Lightweight sessionStorage warm cache for the screener's 5-minute candles.
 * Keeps up to `CACHE_MAX_COINS` recently loaded coins for `CACHE_TTL_MS` so reopening `/screener`,
 * switching modes, or refreshing draws charts at 0 ms while the live WebSocket catches up seamlessly.
 * Pure helpers (relative imports only) so unit tests run directly with `node --test`.
 */

export const CACHE_KEY = 'rxn.screener.5m.v1';
export const CACHE_TTL_MS = 4 * 60_000;
export const CACHE_MAX_COINS = 36;
/** Compact cap per coin: about a day of 5m candles (290) for the tiles and sparklines, kept small in sessionStorage. */
export const CACHE_MAX_BARS = 290;

export type CachedCoin = Readonly<{
  at: number;
  bars: readonly Candle[];
}>;

export type CandleCachePayload = Readonly<{
  v: 1;
  coins: Readonly<Record<string, CachedCoin>>;
}>;

function isCandle(raw: unknown): raw is Candle {
  if (!Array.isArray(raw) || raw.length < 6) return false;
  for (let i = 0; i < 6; i++) {
    if (typeof raw[i] !== 'number' || !Number.isFinite(raw[i])) return false;
  }
  return true;
}

/** Keeps the freshest `maxCoins` entries still inside `ttlMs`, each trimmed to `maxBars`. */
export function pruneCandleCache(
  entries: Iterable<readonly [string, CachedCoin]>,
  now: number,
  ttlMs: number = CACHE_TTL_MS,
  maxCoins: number = CACHE_MAX_COINS,
  maxBars: number = CACHE_MAX_BARS,
): Map<string, CachedCoin> {
  const fresh: Array<readonly [string, CachedCoin]> = [];
  for (const [coin, entry] of entries) {
    if (!coin || typeof coin !== 'string') continue;
    if (!Number.isFinite(entry.at) || now - entry.at > ttlMs || entry.at > now + 60_000) continue;
    if (!entry.bars.length) continue;
    const bars = entry.bars.length > maxBars ? entry.bars.slice(-maxBars) : entry.bars;
    fresh.push([coin, { at: entry.at, bars }]);
  }
  fresh.sort((a, b) => b[1].at - a[1].at);
  return new Map(fresh.slice(0, maxCoins));
}

/** Serializes a pruned cache payload to JSON string. */
export function serializeCandleCache(
  entries: Iterable<readonly [string, CachedCoin]>,
  now: number,
  ttlMs: number = CACHE_TTL_MS,
  maxCoins: number = CACHE_MAX_COINS,
): string {
  const kept = pruneCandleCache(entries, now, ttlMs, maxCoins);
  const coins: Record<string, CachedCoin> = {};
  for (const [coin, entry] of kept) coins[coin] = entry;
  return JSON.stringify({ v: 1, coins } satisfies CandleCachePayload);
}

/** Parses and validates a raw JSON string; returns an empty Map on invalid or expired payloads. */
export function parseCandleCache(raw: string | null | undefined, now: number, ttlMs: number = CACHE_TTL_MS): Map<string, CachedCoin> {
  if (!raw) return new Map();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return new Map();
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map();
  const payload = parsed as { v?: unknown; coins?: unknown };
  if (payload.v !== 1 || !payload.coins || typeof payload.coins !== 'object' || Array.isArray(payload.coins)) return new Map();
  const valid: Array<readonly [string, CachedCoin]> = [];
  for (const [coin, value] of Object.entries(payload.coins as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const item = value as { at?: unknown; bars?: unknown };
    if (typeof item.at !== 'number' || !Number.isFinite(item.at) || !Array.isArray(item.bars)) continue;
    const bars: Candle[] = [];
    for (const row of item.bars) {
      if (isCandle(row)) {
        const trades = typeof row[6] === 'number' && Number.isFinite(row[6]) ? row[6] : 0;
        bars.push([row[0], row[1], row[2], row[3], row[4], row[5], trades]);
      }
    }
    if (bars.length > 0) valid.push([coin, { at: item.at, bars }]);
  }
  return pruneCandleCache(valid, now, ttlMs);
}

/** Browser helper: safely loads warm 5m candles from sessionStorage. */
export function loadCandleCache(now: number = Date.now()): Map<string, CachedCoin> {
  if (typeof window === 'undefined') return new Map();
  try {
    return parseCandleCache(window.sessionStorage.getItem(CACHE_KEY), now);
  } catch {
    return new Map();
  }
}

/** Browser helper: safely writes warm 5m candles to sessionStorage. */
export function saveCandleCache(entries: Iterable<readonly [string, CachedCoin]>, now: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const json = serializeCandleCache(entries, now);
    window.sessionStorage.setItem(CACHE_KEY, json);
  } catch {
    /* Private mode or storage quota full: silently skip warm cache persistence. */
  }
}
