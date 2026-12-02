import { create } from 'zustand';
import { parseCandles } from '../chart/hyperliquid.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import type { Asset } from '../market/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import { HOUR_MS, MarketHistory } from './history.ts';
import { CANDLE_SPAN_MS, keptListings, listingsFrom, mergeListings, NO_LISTINGS, noteCandles, observe, type Listings } from './listings.ts';
import { Pace } from './pace.ts';
import { againAfter, FAILED_AGAIN_MS, nextRead, readKey, type Read } from './reads.ts';
import { hlFetch } from '../market/info.ts';

/**
 * The screener's memory and its own reads, beside the lists of markets the feed reads. Each time the venue's list of a
 * dex is read, the page notes the price and the open contracts of its markets (`history`) and the markets it holds
 * (`listings`); every minute besides, each market's price from the socket's mids, a hidden page too — nothing more is
 * asked of the venue for that. While a screener is on screen it asks the venue, read only, for what the page has not
 * seen: a market's daily candles of the last 90 days (when it came) — and, where a list shows the move over the hour,
 * its 5-minute candles of the last hour (none does now, `hours: false`). One market at a time, at a pace far
 * under the venue's weight, one page of the browser at a time, only markets the venue listed — the ones on screen
 * first. Both are kept on the device.
 */

const HISTORY_KEY = 'rxn.screener.v1';
const LISTINGS_KEY = 'rxn.listings.v1';
const KEEP_EVERY_MS = 5 * 60_000;
const LISTINGS_SAVE_MS = 5_000;
/** A market is noted at most this often, however often its list is read. */
const NOTE_EVERY_MS = 50_000;
/** Prices alone are noted on this clock, from the mids the socket keeps sending. */
const PRICES_EVERY_MS = 60_000;
/**
 * Each candle read weighs 20 of the 1200 a minute Hyperliquid allows an address, a daily read of 90 days 21: 20 a
 * minute is about 420 — under half, so a page's first minute (the lists of every dex, the chart's history) and a
 * reload still fit — and only one page of the browser reads at a time.
 */
const READS_PER_MINUTE = 20;
const READS_AT_ONCE = 5;
const BUSY_HOLD_MS = 30_000;
/** With nothing to read, the reader looks again after this long: new markets may have come. */
const IDLE_MS = 20_000;
/** The browser's one lock for the screener's reads, and how long a page that did not get it waits to ask again. */
const READS_LOCK = 'rxn.screener.reads';
const LOCK_AGAIN_MS = 15_000;
const HOUR_SEED_MS = HOUR_MS + 5 * 60_000;

let history = new MarketHistory();

/** The page's memory of each market's last hour. */
export const marketHistory = (): MarketHistory => history;

type State = {
  listings: Listings;
  /** The screener's reads still to make: hours not yet known, listings not yet read. */
  left: Readonly<{ hour: number; listed: number }>;
  /** This page is the one that reads (another page of the browser may hold the reads). */
  reader: boolean;
};

export const useScreener = create<State>(() => ({ listings: NO_LISTINGS, left: { hour: 0, listed: 0 }, reader: false }));

function readKept(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function writeKept(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Kept for this visit only.
  }
}

/** When each market was last noted: with its open contracts (`full`), and at all. */
type Noted = Readonly<{ full: Map<string, number>; any: Map<string, number> }>;

/** The hours kept on the device, with what another page kept merged in first, so neither writes over the other. */
function keepHistory(): void {
  const now = Date.now();
  history.merge(MarketHistory.from(readKept(HISTORY_KEY), now), now);
  writeKept(HISTORY_KEY, history.kept(now));
}

/** Notes each market of the lists that were read again: its price now and its open contracts as just read. */
function noteLists(now: Readonly<Record<string, readonly Asset[]>>, before: Readonly<Record<string, readonly Asset[]>>, noted: Noted): void {
  const { ctx, mids } = useMarket.getState();
  const t = Date.now();
  for (const [dex, list] of Object.entries(now)) {
    if (list === before[dex]) continue;
    for (const { coin } of list) {
      if (t - (noted.full.get(coin) ?? 0) < NOTE_EVERY_MS) continue;
      const day = ctx[coin];
      history.record(coin, t, mids[coin] ?? day?.midPx ?? day?.markPx ?? null, day?.openInterest ?? null);
      noted.full.set(coin, t);
      noted.any.set(coin, t);
    }
  }
}

/**
 * Notes the price of every listed market not noted in the last minute: the socket's mids move while the lists wait.
 * While the socket is down the mids stand still, and nothing is noted.
 */
function notePrices(noted: Noted): void {
  const { lists, mids, status } = useMarket.getState();
  if (status !== 'live') return;
  const t = Date.now();
  for (const list of Object.values(lists)) {
    for (const { coin } of list) {
      if (t - (noted.any.get(coin) ?? 0) < NOTE_EVERY_MS || mids[coin] === undefined) continue;
      history.record(coin, t, mids[coin], null);
      noted.any.set(coin, t);
    }
  }
}

/** Starts the screener's memory for the page's life — read from the device, noted as lists arrive, kept again; returns the stop. */
export function startMemory(): () => void {
  if (typeof window === 'undefined') return () => {};
  const now = Date.now();
  history = MarketHistory.from(readKept(HISTORY_KEY), now);
  useScreener.setState({ listings: listingsFrom(readKept(LISTINGS_KEY), now) });
  const noted: Noted = { full: new Map(), any: new Map() };
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  // Another page of the browser may have kept what it read meanwhile: the two are merged, never one over the other.
  const saveListings = () => {
    saveTimer = null;
    const kept = mergeListings(useScreener.getState().listings, listingsFrom(readKept(LISTINGS_KEY), Date.now()));
    writeKept(LISTINGS_KEY, keptListings(kept));
  };
  // What another page keeps comes in as it is kept: its listings, and the hours it read.
  const onStored = (event: StorageEvent) => {
    if ((event.key !== LISTINGS_KEY && event.key !== HISTORY_KEY) || event.newValue === null) return;
    let raw: unknown = null;
    try {
      raw = JSON.parse(event.newValue);
    } catch {
      return;
    }
    const now = Date.now();
    if (event.key === HISTORY_KEY) return history.merge(MarketHistory.from(raw, now), now);
    const { listings } = useScreener.getState();
    const merged = mergeListings(listings, listingsFrom(raw, now));
    if (merged !== listings) useScreener.setState({ listings: merged });
  };
  const keep = () => {
    keepHistory();
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveListings();
    }
  };
  const see = (lists: Readonly<Record<string, readonly Asset[]>>) => {
    const { listings } = useScreener.getState();
    const next = observe(listings, lists, Date.now());
    if (next === listings) return;
    useScreener.setState({ listings: next });
  };

  const offMarket = useMarket.subscribe((st, before) => {
    if (st.lists === before.lists) return;
    noteLists(st.lists, before.lists, noted);
    see(st.lists);
  });
  const offListings = useScreener.subscribe((st, before) => {
    if (st.listings !== before.listings && !saveTimer) saveTimer = setTimeout(saveListings, LISTINGS_SAVE_MS);
  });
  noteLists(useMarket.getState().lists, {}, noted);
  see(useMarket.getState().lists);
  const pricesTimer = setInterval(() => notePrices(noted), PRICES_EVERY_MS);
  const keepTimer = setInterval(keep, KEEP_EVERY_MS);
  const onHidden = () => document.hidden && keep();
  window.addEventListener('pagehide', keep);
  window.addEventListener('storage', onStored);
  document.addEventListener('visibilitychange', onHidden);

  return () => {
    offMarket();
    offListings();
    clearInterval(pricesTimer);
    clearInterval(keepTimer);
    window.removeEventListener('pagehide', keep);
    window.removeEventListener('storage', onStored);
    document.removeEventListener('visibilitychange', onHidden);
    keep();
  };
}

// ---------- The screener's own reads ----------

const pace = new Pace(READS_PER_MINUTE, READS_AT_ONCE);
/** When each read may be asked again: after a failure, or an answer that left it unknown. */
const again = new Map<string, number>();
/** What each screener on screen asks for first: the markets at its top, and — New open — the listings. */
const holds = new Map<number, Readonly<{ coins: readonly string[]; listings: boolean }>>();
let lastHold = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
/** The timer waits for another page to let the reads go: a new want does not cut it short. */
let waitingLock = false;
let reading = false;
/** A read was made since the reader last stood idle: its hours are kept for other pages when it does. */
let readSinceIdle = false;
/** The lock is asked for, or held: only one page of this browser reads the venue's candles at a time. */
let locking = false;
let unlock: (() => void) | null = null;
/** The browser refused the lock (site data blocked): the page reads on its own pace, as without locks. */
let noLocks = false;

const later = (ms: number, forLock = false) => {
  waitingLock = forLock;
  timer = setTimeout(() => {
    timer = null;
    waitingLock = false;
    pump();
  }, ms);
};

const webLocks = (): LockManager | null => (!noLocks && typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : null);

const beReader = (reader: boolean) => {
  if (useScreener.getState().reader !== reader) useScreener.setState({ reader });
};

/** The page reads only while it holds the browser's one lock for the screener's reads (where the browser has locks). */
function haveLock(): boolean {
  if (unlock || !webLocks()) {
    beReader(true);
    return true;
  }
  if (locking) return false;
  locking = true;
  webLocks()!
    .request(READS_LOCK, { ifAvailable: true }, (lock) => {
      locking = false;
      // Another page of this browser reads: this one looks again later, when that one may have finished.
      if (!lock) {
        beReader(false);
        return void later(LOCK_AGAIN_MS, true);
      }
      return new Promise<void>((resolve) => {
        unlock = () => {
          unlock = null;
          beReader(false);
          resolve();
        };
        // Taking over from another page, nothing saved up: its last minute of reads still counts at the venue.
        pace.drain();
        beReader(true);
        pump();
      });
    })
    .catch(() => {
      locking = false;
      noLocks = true;
      pump();
    });
  return false;
}

const letLockGo = () => {
  if (unlock) unlock();
  else beReader(false);
};

/** The next read, from what the venue listed and what the screeners on screen want; what is left goes to the store. */
function next(now: number): Read | null {
  const { lists, ctx } = useMarket.getState();
  const wanted = [...new Set([...holds.values()].flatMap((h) => h.coins))];
  const { next: read, left } = nextRead({
    lists,
    volume: (coin) => ctx[coin]?.dayNtlVlm ?? 0,
    hasHour: (coin) => history.hasHour(coin, now),
    listings: useScreener.getState().listings,
    again,
    now,
    wanted,
    listingsFirst: [...holds.values()].some((h) => h.listings),
    // No list shows the move over the hour: the venue's 5-minute candles are not asked for it.
    hours: false,
  });
  useScreener.setState((st) => (st.left.hour === left.hour && st.left.listed === left.listed ? st : { left }));
  return read;
}

/** One read of the venue's candles for one listed market. */
async function run(read: Read): Promise<void> {
  const now = Date.now();
  const start = read.kind === 'hour' ? now - HOUR_SEED_MS : now - CANDLE_SPAN_MS;
  const res = await hlFetch(INFO_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'candleSnapshot', req: { coin: read.coin, interval: read.kind === 'hour' ? '5m' : '1d', startTime: start, endTime: now } }),
    cache: 'no-store',
  });
  if (res.status === 429) return pace.hold(BUSY_HOLD_MS);
  const bars = res.ok ? parseCandles(await res.json()) : [];
  if (res.ok && read.kind === 'hour') {
    history.seed(
      read.coin,
      bars.map((b) => [b.t, Number(b.o)] as const),
      Date.now(),
    );
  }
  if (res.ok && read.kind === 'listed') {
    const { listings } = useScreener.getState();
    useScreener.setState({ listings: noteCandles(listings, read.coin, bars[0]?.t ?? null, start) });
  }
  const until = againAfter(read, { ok: res.ok, candles: bars.length, hourKnown: history.hasHour(read.coin, Date.now()) }, now);
  if (until !== null) again.set(readKey(read), until);
}

/** Makes the next read when its turn comes; a hidden page, or one with no screener on screen, reads nothing. */
function pump(): void {
  if (timer || reading || locking) return;
  if (holds.size === 0 || document.hidden) return letLockGo();
  const read = next(Date.now());
  if (!read) {
    if (readSinceIdle) keepHistory();
    readSinceIdle = false;
    letLockGo();
    return later(IDLE_MS);
  }
  if (!haveLock()) return;
  const wait = pace.take();
  if (wait > 0) return later(wait);
  reading = true;
  readSinceIdle = true;
  run(read)
    .catch(() => again.set(readKey(read), Date.now() + FAILED_AGAIN_MS))
    .finally(() => {
      reading = false;
      pump();
    });
}

/** A new want or a page come back into sight: the next read is chosen again now — unless another page holds the reads. */
function poke(): void {
  if (timer && !reading && !waitingLock) {
    clearTimeout(timer);
    timer = null;
  }
  pump();
}

/** A screener on screen: what it shows at its top — and in New, the listings — is read first. */
export type ScreenerHold = Readonly<{ want: (coins: readonly string[], listings: boolean) => void; release: () => void }>;

/** A screener came on screen: the reads go on while one stands. */
export function holdScreener(): ScreenerHold {
  if (typeof window === 'undefined') return { want: () => {}, release: () => {} };
  const id = (lastHold += 1);
  holds.set(id, { coins: [], listings: false });
  if (holds.size === 1) document.addEventListener('visibilitychange', poke);
  pump();
  return {
    want: (coins, listings) => {
      if (!holds.has(id)) return;
      holds.set(id, { coins, listings });
      poke();
    },
    release: () => {
      if (!holds.delete(id) || holds.size > 0) return;
      document.removeEventListener('visibilitychange', poke);
      if (timer) clearTimeout(timer);
      timer = null;
      letLockGo();
    },
  };
}
