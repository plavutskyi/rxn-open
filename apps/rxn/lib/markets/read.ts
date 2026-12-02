/**
 * What rxn.gg/markets reads of Hyperliquid, on the server: the list of dexes, each dex's markets and their day, the
 * venue's notes on its HIP-3 markets, daily candles — only the public info API, nothing signed, no key. Each read is
 * kept a short while in this server's memory and shared by everyone who asks meanwhile, so a busy minute weighs on
 * the venue's limit (1200 a minute) once, not once a visitor; the CDN in front keeps the pages themselves
 * (`serve.ts`). A busy or failing venue (a 429 when the limit is spent) gets the last good answer of the last ten
 * minutes, which says when it was read; with none, it throws: the page then says so (503), never an empty market.
 */

import { hyperpMarkets } from '../../engine/hyperp.ts';
import { parseNotes, type Notes } from '../market/classes.ts';
import { INFO_URL, parseDexAnswer, parseDexes, parseMetaAndCtxs, type Dex, type Snapshot } from '../market/hyperliquid.ts';
import { VENUE_RULES } from '../network.ts';
import { DAY_MS, hip3WeekendOf, LINE_DAYS, lineOf, marketsOf, parseCandles, sampleOf, WINDOW_DAYS, dailyUsd, type Candle, type Hip3Weekend, type Market } from './data.ts';

/** Hyperliquid's own perps, named as a dex is. */
export const OWN_VENUE = 'Hyperliquid';

/**
 * How long each read is kept: a dex's markets half a minute; the list of dexes and the venue's notes a minute, so a dex
 * or a market the venue lists shows within one (a market the notes don't name yet shows under the venue's own ticker,
 * never hidden); the candles and the weekend longer.
 */
export const KEEP_MS = { meta: 30_000, dexes: 60_000, notes: 60_000, candles: 15 * 60_000, weekend: 6 * 60 * 60_000 } as const;
/** How old a good answer may be to stand in for one the venue refused. */
const STALE_MS = 10 * 60_000;
/** No read waits longer than this. */
const TIMEOUT_MS = 8_000;

type Kept<T> = { at: number; value: Promise<T> };
const kept = new Map<string, Kept<unknown>>();
const good = new Map<string, { at: number; value: unknown }>();

/**
 * A read kept for `ms`, shared while it runs. A read that fails falls back to the last good answer of the last ten
 * minutes, kept like a fresh one so the venue gets a rest; with none, it is forgotten at once and the next asker tries again.
 */
export function keep<T>(key: string, ms: number, read: () => Promise<T>, now = Date.now()): Promise<T> {
  const hit = kept.get(key) as Kept<T> | undefined;
  if (hit && now - hit.at < ms) return hit.value;
  const value = read().then(
    (v) => {
      good.set(key, { at: Date.now(), value: v });
      return v;
    },
    (error) => {
      const last = good.get(key);
      if (last && Date.now() - last.at < STALE_MS) return last.value as T;
      throw error;
    },
  );
  kept.set(key, { at: now, value });
  value.catch(() => {
    if (kept.get(key)?.value === value) kept.delete(key);
  });
  return value;
}

/**
 * One ask of the info API: JSON, or a throw on a busy or failing venue. No `cache` word: Next keeps no copy of a POST
 * either way, and `no-store` would turn the sitemap, which draws itself again every five minutes, into one drawn on
 * every request (`app/sitemap.ts`).
 */
export async function info(body: unknown): Promise<unknown> {
  const res = await fetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

/**
 * The venue's list of dexes as it answered (`perpDexs`): one read, kept, for the markets' venue names (`readDexes`) and
 * for each dex's page, which reads its deployer and oracle there (`lib/dex/read.ts`).
 */
export const readDexList = (): Promise<readonly unknown[]> =>
  keep('perpDexs', KEEP_MS.dexes, async () => {
    const body = await info({ type: 'perpDexs' });
    if (!Array.isArray(body) || !body.length) throw new Error('perpDexs is not a list');
    return body;
  });

/** The HIP-3 dexes the venue lists — parsed from the one kept read of the list, never kept a second time on top of it. */
export async function readDexes(): Promise<Dex[]> {
  const dexes = parseDexes(await readDexList());
  if (!dexes) throw new Error('perpDexs is not a list');
  return dexes;
}

/** The venue's notes on its HIP-3 markets: their classes and names. */
export const readNotes = (): Promise<Notes> =>
  keep('notes', KEEP_MS.notes, async () => {
    const notes = parseNotes(await info({ type: 'perpConciseAnnotations' }));
    if (!notes) throw new Error('perpConciseAnnotations is not a list');
    return notes;
  });

/**
 * A dex's markets and their day, with the moment they were read; no snapshot when the dex lists none that trade.
 * `hyperps` — the markets of Hyperliquid's own dex that the same answer shows to be hyperps (`engine/hyperp.ts`):
 * its premium is 1 % of the usual formula's. A HIP-3 dex has none. `delisted` — the markets the same answer names
 * delisted (`isDelisted`), a whole list's among them: the venue's mids still give their last price, so this is how a
 * page knows one no longer trades (`delistedOf`).
 */
export const readMeta = (dex: string): Promise<Readonly<{ snap: Snapshot | null; at: number; hyperps?: readonly string[]; delisted?: readonly string[] }>> =>
  keep(`meta:${dex}`, KEEP_MS.meta, async () => {
    const raw = await info(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' });
    const hyperps = dex ? [] : (hyperpMarkets(raw) ?? []).filter((m) => m.hyperp).map((m) => m.coin);
    return { snap: parseMetaAndCtxs(raw), at: Date.now(), hyperps, delisted: parseDexAnswer(raw)?.delisted ?? [] };
  });

/**
 * The markets of a dex the venue has delisted, as the same kept read of its list gives them (`readMeta`, half a minute) —
 * no read of its own: an open market's page asks it once a minute through the CDN (`serveDelisted`), so a thousand open
 * pages weigh on the venue as the list's one read does. Null for a dex the venue does not list: never a read for a name
 * someone typed.
 */
export async function delistedOf(dex: string): Promise<Readonly<{ delisted: readonly string[]; at: number }> | null> {
  if (dex && !(await readDexes()).some((d) => d.name === dex)) return null;
  const { delisted, at } = await readMeta(dex);
  return { delisted: delisted ?? [], at };
}

/** A dex's markets that have a page. */
export async function readDexMarkets(dex: string, dexes: readonly Dex[]): Promise<Market[]> {
  const [{ snap, at, hyperps }, notes] = await Promise.all([readMeta(dex), readNotes()]);
  if (!snap) return [];
  const venue = dex ? (dexes.find((d) => d.name === dex)?.fullName ?? dex) : OWN_VENUE;
  return withHyperps(marketsOf(dex, venue, snap, notes, {}, at), hyperps ?? [], VENUE_RULES);
}

/** The markets with the hyperps among them marked — only where the build says Hyperliquid's rules (`RXN_VENUE_RULES`); off, as they were. */
export function withHyperps(markets: Market[], hyperps: readonly string[], on: boolean): Market[] {
  return on && hyperps.length ? markets.map((m) => (hyperps.includes(m.coin) ? { ...m, hyperp: true } : m)) : markets;
}

/** Runs `work` over `items`, a few at once. */
async function few<T, R>(items: readonly T[], at: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(at, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i]!);
      }
    }),
  );
  return out;
}

/** Every market of every dex that has a page: Hyperliquid's own first, then each dex in the venue's order. */
export async function readAllMarkets(): Promise<Market[]> {
  const dexes = await readDexes();
  const lists = await few(['', ...dexes.map((d) => d.name)], 3, (dex) => readDexMarkets(dex, dexes));
  return lists.flat();
}

/** A market's daily candles, enough for the index's window and the line under its price; today's is the last. */
export const readCandles = (coin: string, now = Date.now()): Promise<Candle[]> =>
  keep(`candles:${coin}`, KEEP_MS.candles, async () => {
    const days = Math.max(WINDOW_DAYS, LINE_DAYS) + 2;
    const candles = parseCandles(await info({ type: 'candleSnapshot', req: { coin, interval: '1d', startTime: now - days * DAY_MS, endTime: now } }));
    if (!candles) throw new Error('candleSnapshot is not a list');
    return candles;
  });

/**
 * HIP-3's weekends, across the venue: the HIP-3 markets that hold three quarters of the last day's HIP-3 volume (at
 * most 16) and Hyperliquid's own perps that hold 85 % of theirs (at most 8) — about 20 reads of the candles, kept six
 * hours: the index is made of whole days. Null when too little is known.
 */
export const readHip3Weekend = (markets: readonly Market[], now = Date.now()): Promise<Hip3Weekend | null> =>
  keep('weekend', KEEP_MS.weekend, async () => {
    const hip3 = sampleOf(markets.filter((m) => m.dex), 0.75, 16);
    const own = sampleOf(markets.filter((m) => !m.dex), 0.85, 8);
    if (!hip3.picked.length || !own.picked.length) return null;
    const days = async (list: readonly Market[]) => few(list, 3, async (m) => dailyUsd(await readCandles(m.coin, now), now));
    const [h, o] = [await days(hip3.picked), await days(own.picked)];
    return hip3WeekendOf(h, o, { hip3: hip3.covered, own: own.covered }, now);
  });

/**
 * 14-day daily sparklines for the busiest markets across crypto and HIP-3: reuses the same cached `readCandles`
 * pool that `readHip3Weekend` warms, so almost every entry adds zero extra venue weight. Never throws on a single
 * coin's candle miss.
 */
export async function readTopSparks(markets: readonly Market[], now = Date.now()): Promise<ReadonlyMap<string, readonly number[]>> {
  const byVol = (a: Market, b: Market) => b.ctx.dayNtlVlm - a.ctx.dayNtlVlm;
  const own = markets.filter((m) => !m.dex).sort(byVol).slice(0, 10);
  const hip3 = markets.filter((m) => Boolean(m.dex)).sort(byVol).slice(0, 10);
  const picked = [...own, ...hip3];
  if (!picked.length) return new Map();
  const entries = await few(picked, 4, async (m): Promise<readonly [string, readonly number[]] | null> => {
    try {
      const candles = await readCandles(m.coin, now);
      const pts = lineOf(candles, m.price, now).slice(-14);
      return pts.length >= 2 ? [m.coin, pts] : null;
    } catch {
      return null;
    }
  });
  const out = new Map<string, readonly number[]>();
  for (const e of entries) if (e) out.set(e[0], e[1]);
  return out;
}
