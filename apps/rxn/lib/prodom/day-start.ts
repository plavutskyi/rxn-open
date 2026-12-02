import { priceAtStart, type DayCandle } from '../../engine/desk-risk.ts';
import { parseCandles } from '../chart/hyperliquid.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';

/**
 * A spot pair's price at the day's start, for spot's day on the desk (`spotDayResult`): the live account and
 * Demo read it the same way. The pair's 15-minute candles of the day before are read once a day for each pair held at
 * midnight — the open of the candle that opens at midnight, else the close of the last one before it (`priceAtStart`).
 * A pair with no candle in that day (none traded) takes the first price this device saw it at today, kept until the
 * next midnight — never a price of today counted as nothing having moved since the start. Until a price is known, the
 * pair's start says nothing (null): the day is not read. The desk's limits read the day again every second: what is
 * read here is there at the next look.
 */

const STORE = 'rxn.desk.daystart.v1';
const SLICE_MS = 15 * 60_000;
const DAY_MS = 86_400_000;
/** A read that failed is asked again after this long. */
const RETRY_MS = 15_000;

type Entry = Readonly<{ state: 'reading' }> | Readonly<{ state: 'known'; price: number }> | Readonly<{ state: 'none' }> | Readonly<{ state: 'failed'; at: number }>;

const entries = new Map<string, Entry>();

/** The first prices seen today of pairs with no candle at midnight, kept on the device until the next midnight. */
function snapshots(since: number): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { since?: unknown; prices?: unknown } | null;
    return raw && raw.since === since && raw.prices && typeof raw.prices === 'object' ? (raw.prices as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function keepSnapshot(since: number, coin: string, price: number): void {
  try {
    localStorage.setItem(STORE, JSON.stringify({ since, prices: { ...snapshots(since), [coin]: price } }));
  } catch {
    /* Kept for this page only. */
  }
}

const memory = new Map<string, number>();

async function read(coin: string, since: number, key: string): Promise<void> {
  entries.set(key, { state: 'reading' });
  try {
    const body = { type: 'candleSnapshot', req: { coin, interval: '15m', startTime: since - DAY_MS, endTime: since + SLICE_MS } };
    const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    if (!res.ok) throw new Error(`candles ${res.status}`);
    const candles: DayCandle[] = parseCandles(await res.json()).map((bar) => ({ t: bar.t, o: Number(bar.o), c: Number(bar.c) }));
    const price = priceAtStart(candles, since);
    entries.set(key, price === null ? { state: 'none' } : { state: 'known', price });
  } catch {
    entries.set(key, { state: 'failed', at: Date.now() });
  }
}

/**
 * A pair's price at the day's start (`since`, local midnight): null while it is read. `now` — its price now, taken as
 * the start once, for a pair with no candle in the day before.
 */
export function dayStart(coin: string, since: number, now: () => number | null): number | null {
  const key = `${since}|${coin}`;
  const entry = entries.get(key);
  if (!entry || (entry.state === 'failed' && Date.now() - entry.at >= RETRY_MS)) {
    void read(coin, since, key);
    return null;
  }
  if (entry.state === 'known') return entry.price;
  if (entry.state !== 'none') return null;
  const kept = memory.get(key) ?? snapshots(since)[coin];
  if (typeof kept === 'number' && kept > 0) return kept;
  const price = now();
  if (price === null || !(price > 0)) return null;
  memory.set(key, price);
  keepSnapshot(since, coin, price);
  return price;
}

/* ------------------------------------------------------------------ the price now */

/** How old the venue's middles of every pair may be before they are read again — for a pair no book on the page shows. */
const MIDS_MS = 30_000;
/** Older than this, the venue's middles tell nothing of the price now: a pair priced by them is not read. */
export const MIDS_OLD_MS = 120_000;
let mids: Readonly<{ at: number; by: Readonly<Record<string, string>> }> | null = null;
let midsReading: Promise<void> | null = null;
/** When a read of the middles last failed: the next waits `RETRY_MS`. */
let midsFailed = -Infinity;

function readMids(): void {
  if (midsReading || Date.now() - midsFailed < RETRY_MS) return;
  midsReading = (async () => {
    try {
      const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'allMids' }), cache: 'no-store' });
      if (!res.ok) throw new Error(`mids ${res.status}`);
      const by = (await res.json()) as unknown;
      if (by && typeof by === 'object' && !Array.isArray(by)) mids = { at: Date.now(), by: by as Record<string, string> };
    } catch {
      midsFailed = Date.now();
    } finally {
      midsReading = null;
    }
  })();
}

/**
 * A spot pair's middle now as the venue's list of every middle gives it (`allMids`), read again once it is
 * `MIDS_MS` old: the price of a coin no book on the page shows moves with the market, never a snapshot of when the list
 * of pairs was read. Undefined — not read yet, or the list older than `MIDS_OLD_MS` (not read is not «no price»); null —
 * the venue lists no middle for the pair: it has no market now.
 */
export function spotMidNow(coin: string, now: number = Date.now()): number | null | undefined {
  if (!mids || now - mids.at >= MIDS_MS) readMids();
  if (!mids || now - mids.at >= MIDS_OLD_MS) return undefined;
  const raw = mids.by[coin];
  const n = raw === undefined ? Number.NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}
