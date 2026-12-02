import type { ListedPair } from './list.ts';

/**
 * The spot market's list as this device last saw it, kept between pages so the page draws at once: opening rxn.gg/spot —
 * or coming to it from the terminal — names the pair, draws its head, its book and its chart from the list kept here,
 * while the venue's own list is still on its way (it is the page's longest read). The venue's list takes its place the
 * moment it comes.
 *
 * What a kept list may say is what does not move: a pair's names, its coin, its order id and its decimals. What moves is
 * said only while it is young — the price for `PRICE_FOR_MS`, the day's figures for `DAY_FOR_MS`; older, they are blank
 * until the socket and the list bring them. A list older than `KEPT_FOR_MS`, written by another version, or broken in
 * any row, is no list at all: the page reads as it did before.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const KEPT_KEY = 'rxn.spot.list.v1';

/** How long a kept list may open the page: a day — a pair listed since then opens a moment later, from the venue's own. */
export const KEPT_FOR_MS = 24 * 60 * 60_000;
/** How long a kept price is shown: as long as the page keeps a list fresh (`lib/market/info.ts`, 20 s). */
export const PRICE_FOR_MS = 20_000;
/** How long the kept day — its move and its volume — is shown: two reads of the list. */
export const DAY_FOR_MS = 120_000;
/** The most pairs a kept list holds: the venue lists a few hundred; a longer one is not ours. */
const MOST = 1_000;

export type Kept = Readonly<{ at: number; list: readonly ListedPair[] }>;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const text = (v: unknown, most = 40): v is string => typeof v === 'string' && v.length > 0 && v.length <= most;
const whole = (v: unknown, from: number, to: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= from && v <= to;
const figure = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One kept row as a pair, its moving figures blanked by age; null for a row that is not one. */
function pairOf(row: unknown, age: number): ListedPair | null {
  if (typeof row !== 'object' || row === null) return null;
  const r = row as Record<string, unknown>;
  if (!text(r.coin) || !text(r.name) || !text(r.base) || !text(r.quote)) return null;
  if (!whole(r.asset, 10_000, 99_999) || !whole(r.szDecimals, 0, 12) || !whole(r.pxSz, -8, 12)) return null;
  if (r.fullName !== null && !text(r.fullName, 120)) return null;
  if (r.perp !== null && !text(r.perp)) return null;
  if (typeof r.unit !== 'boolean' || typeof r.stable !== 'boolean') return null;
  const mid = figure(r.mid);
  const day = age <= DAY_FOR_MS;
  return {
    coin: r.coin,
    asset: r.asset,
    name: r.name,
    base: r.base,
    quote: r.quote,
    fullName: r.fullName as string | null,
    perp: r.perp as string | null,
    unit: r.unit,
    szDecimals: r.szDecimals,
    stable: r.stable,
    pxSz: r.pxSz,
    mid: age <= PRICE_FOR_MS && mid !== null && mid > 0 ? mid : null,
    prevDay: day ? figure(r.prevDay) : null,
    change: day ? figure(r.change) : null,
    volume24h: day ? figure(r.volume24h) : null,
  };
}

/**
 * The list kept in `raw`, as the page may draw it at `now`: null when there is none, it is too old, from a clock ahead
 * of this one, or any row of it is not a pair — a list is taken whole or not at all.
 */
export function keptOf(raw: string | null | undefined, now: number): Kept | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const kept = parsed as { at?: unknown; list?: unknown } | null;
  if (typeof kept !== 'object' || kept === null) return null;
  const at = figure(kept.at);
  if (at === null || !Array.isArray(kept.list) || kept.list.length === 0 || kept.list.length > MOST) return null;
  const age = now - at;
  if (age < -60_000 || age > KEPT_FOR_MS) return null;
  const list: ListedPair[] = [];
  const seen = new Set<string>();
  for (const row of kept.list) {
    const pair = pairOf(row, Math.max(0, age));
    if (!pair || seen.has(pair.coin)) return null;
    seen.add(pair.coin);
    list.push(pair);
  }
  return { at, list };
}

/** The list as it is written: the rows as the page lists them, and when. */
export function keptText(list: readonly ListedPair[], now: number): string {
  return JSON.stringify({ at: now, list });
}

const storeHere = (): Store | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

/** The list this device kept, as the page may draw it now; null where it kept none it may use. */
export function readKept(now: number = Date.now(), store: Store | null = storeHere()): Kept | null {
  try {
    return store ? keptOf(store.getItem(KEPT_KEY), now) : null;
  } catch {
    return null;
  }
}

/** Keeps the list the venue just gave; an empty one is never kept over a good one. A device that keeps nothing reads as before. */
export function keepList(list: readonly ListedPair[], now: number = Date.now(), store: Store | null = storeHere()): void {
  if (!store || list.length === 0 || list.length > MOST) return;
  try {
    store.setItem(KEPT_KEY, keptText(list, now));
  } catch {
    /* Site data blocked or full: nothing kept, the page reads the venue's list as it did. */
  }
}

let here: Kept | null | undefined;

/**
 * The list this device kept, read once a page: what the page opens on before the venue's own list comes. The page's own
 * later writes (`keepList`) are for the next page, never read back by this one.
 */
export function keptHere(): Kept | null {
  if (here === undefined) here = readKept();
  return here;
}

/**
 * A kept pair as the page's market data reads its book, trades and candles (`feed.ts` `spotMarketOf`): the pair's coin,
 * its price rule and its tokens' names — what stands in the list before the venue's own comes. Null when the kept list
 * holds no such pair.
 */
export function keptMarketOf(kept: Kept | null, coin: string): Readonly<{ coin: string; szDecimals: number; symbol: string; price: number | null }> | null {
  const pair = kept?.list.find((p) => p.coin === coin);
  return pair ? { coin: pair.coin, szDecimals: pair.pxSz, symbol: `${pair.base}/${pair.quote}`, price: pair.mid } : null;
}
