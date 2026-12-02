import { create } from 'zustand';
import { CANDLE_MS, CANDLE_SPAN_MS, figuresOf, joinCandles, MINUTE_MS, MINUTE_SPAN_MS, venueNowOf, withCandle, type Candle, type CandleFigures, type Frame } from '../../engine/movers.ts';
import type { HourLevels } from '../../engine/near-level.ts';
import type { Bar } from '../chart/contract.ts';
import { parseCandle, parseCandles } from '../chart/hyperliquid.ts';
import { chartSocket } from '../chart/socket.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { LEVELS_SERVER } from '../network.ts';
import { hlFetch, hlLoad } from '../market/info.ts';
import { DAY_PATH, dayRefusalOf, HOURS_PATH, HOURS_WEIGHT, hoursBody, parseDay, parseHours } from './day.ts';
import { loadCandleCache, saveCandleCache, type CachedCoin } from './cache.ts';
import { hoursStale, LEVELS_PATH, newerStored, parseLevels } from './levels-json.ts';
import { BUSY_HOLD_MS, candleWeight, OwnLog, waitFor } from './pace.ts';
import { liveCap, liveOrder, planReads, staleOf, type NextRead, type ReadKind } from './queue.ts';

/**
 * The screener's candles: a day of 5-minute candles for each market the grid may show, read once (a weight of
 * 24 each at the venue) — the tiles on screen first, then the rest of the pick, the busiest first — and kept live after
 * that over the page's one socket (`candle`, no weight at all). Where the picture is on 1 minute, the tiles on screen
 * read two hours of 1-minute candles too, and keep them live the same way.
 *
 * Several reads go at once (`AT_ONCE`, `queue.ts` `planReads`), so a screen of tiles fills together rather than one
 * after another. A day of candles for a tile on screen is asked of RXN's server first (`day.ts`: the venue's weight is
 * the server's, not this address's, and every visitor of the moment shares it); the background is read straight from
 * the venue within the pace, never from the server. A server that is busy, failing or absent leaves every read to the
 * venue, as before.
 *
 * Live streams are few (`queue.ts` `liveCap`): Hyperliquid allows an address 1 000 subscriptions and the terminal beside
 * needs its own. The tiles on screen keep theirs first, then the rest of the grid, then the rest of the pick; a tab out of
 * sight keeps none. A market read but kept live by nobody stands still and is read again once it is old (`staleOf`); a
 * stream that comes back after a whole candle went by unheard reads its market again first, so no candle goes missing.
 *
 * The reads give way to trading (`pace.ts`): none into a pause after a 429, none past the room the tabs leave, half the
 * share in the background while another tab reads. A read under way when a pause begins is let go, not asked again.
 *
 * Near a level (where the build shows levels) reads each market of its pick's hourly candles once — the chart's
 * own read of its hourly frame, its levels counted at once (`hours-pick.ts`, loaded only then) — and again once an hour
 * has closed since they were read: since the server read them, for an answer of the server, however long the CDN kept it.
 * By RXN's server first — it keeps an answer till its hour closes, and reads hours only within a smaller share than the
 * days' (`day.ts`) — else straight from the venue: the hours of the tiles on screen, and those the first page of the
 * pick waits on, within the pace of the tiles on screen; the rest within the background's. A server busy with hours holds
 * the hours alone; the tiles' days still ask it. Never live: the levels stand on closed candles only.
 *
 * Where the server keeps the pick's levels (`RXN_LEVELS_SERVER`), the pick asks for them first, in one answer
 * (`levels-json.ts`, `/api/movers/levels`): every market the store holds stands at once, as of when the server read it,
 * and keeps standing an hour past the end of that hour (`hoursStale`) while the server's job reads it again — the
 * answer is asked again every `STORE_AGAIN_MS` meanwhile. No hours are read till that answer comes (`STORE_TIMEOUT_MS`
 * at most); then the page reads itself only the markets the store does not hold (a lower floor, a market the job has not
 * read), straight from the venue: the server's share of the hours is the job's. A store that is not there, or does not
 * answer, leaves the pick as it is without one.
 *
 * Nothing is kept past the page's life: a page left for longer than a candle reads its markets again when it comes back.
 */

/** How often the figures are counted again and the grid is told: the candles come many times a second. */
const TICK_MS = 1_000;
/** With nothing left to read, the reader looks again after this long: the pick may have grown. */
const IDLE_MS = 5_000;
/** A read that failed is asked again after this long. */
const FAILED_AGAIN_MS = 30_000;
/** How often a read under way looks whether a pause began. */
const WATCH_MS = 250;
/** How often the live streams are weighed again against the tabs that read the venue. */
const LIVE_EVERY_MS = 5_000;
/** A newest candle heard longer ago than this no longer tells the venue's clock. */
const CLOCK_MS = 2 * 60_000;
/** Reads under way at once, of either way. */
const AT_ONCE = 6;
/**
 * Of them, reads straight from the venue — what this address's weight pays for. The venue counts weight a minute, not
 * reads at once: the pace (`pace.ts`) holds the minute whatever this is, so a screen fills faster while staying inside budget.
 */
const DIRECT_AT_ONCE = 6;
/** How long a read of the server may take before the page reads the market itself. */
const SERVER_TIMEOUT_MS = 5_000;
/** How long the pick waits for the store's levels before it reads the markets itself. */
const STORE_TIMEOUT_MS = 5_000;
/** How often the store's levels are asked again while the pick stands: its job reads a few markets a minute. */
export const STORE_AGAIN_MS = 5 * 60_000;

export type Waiting = 'room' | 'pause' | null;

type State = Readonly<{
  /** Counted again each tick something changed: what summary analytics redraw by. */
  version: number;
  /** Per-coin revision counter so each chart canvas repaints only when its own candles change. */
  coinVersion: Readonly<Record<string, number>>;
  /** Each read market's figures from its candles. */
  figures: Readonly<Record<string, CandleFigures>>;
  /** Markets whose day of candles is read. */
  readCount: number;
  /** Why the reader stands: no room in the minute, or a pause after a 429. */
  waiting: Waiting;
  /** The socket: up, or down and coming back by itself. */
  socket: 'open' | 'down';
  /** Each market's levels from its hourly candles (Near a level), and how many markets have them read. */
  levels: Readonly<Record<string, HourLevels>>;
  levelCount: number;
}>;

export const useMovers = create<State>(() => ({ version: 0, coinVersion: {}, figures: {}, readCount: 0, waiting: null, socket: 'open', levels: {}, levelCount: 0 }));

const kept: Record<'5m' | '1m', Map<string, readonly Candle[]>> = { '5m': new Map(), '1m': new Map() };
const readOf: Record<ReadKind, Set<string>> = { '5m': new Set(), '1m': new Set(), '1h': new Set() };
/** When each market's hourly candles were read: again once an hour has closed since (`hoursStale`). */
const hoursAt = new Map<string, number>();
const live = new Map<string, () => void>();
const again = new Map<string, number>();
const own = new OwnLog();
const dirty = new Set<string>();
/** When each market's 5-minute candles were last read or heard live. */
const heardAt = new Map<string, number>();
/**
 * Markets read, whose stream comes back after a whole candle went by unheard: read again before they are live again. They
 * stay counted as read — the pick does not start its counting over each time a market leaves the live few and comes back.
 */
const refresh = new Set<string>();
/** The newest 5-minute candle heard live: when it opened, and when it was heard. */
let newest: Readonly<{ open: number; at: number }> | null = null;

let want: Readonly<{ visible: readonly string[]; shown: readonly string[]; pool: readonly string[]; minute: boolean; hours: boolean; days: boolean; firstPage: number }> = { visible: [], shown: [], pool: [], minute: false, hours: false, days: false, firstPage: 0 };
let holds = 0;
let heldUntil = 0;
/** The reads under way, by kind and coin (`5m:BTC`), and how many of them go straight to the venue. */
const inflight = new Set<string>();
let direct = 0;
/** The server's days of candles are not asked before then: busy, failing, or (forever) absent. */
let serverAfter = 0;
/** The server has no hours for Near a level (a deployment without levels): the page reads them itself. */
let hoursOff = false;
/** The server's hours are not asked before then: busy with hours — its days may still have room. */
let hoursAfter = 0;
/** Markets the server could not read, by kind and coin (`5m:BTC`): the page reads them itself. */
const serverMissed = new Set<string>();
/**
 * The store of the pick's levels on the server: not asked yet, asked the first time, answered (`held`: the server's
 * hours are its job's, the page reads the rest straight), or not there (`none`: the pick reads as without it).
 */
let store: 'idle' | 'asking' | 'held' | 'none' = 'idle';
/** When the store was last asked, and whether an ask is under way. */
let storeAt = 0;
let storeAsking = false;
/** Markets whose hours came from the store: they stand an hour longer than the page's own reads (`LEVELS_GRACE_MS`). */
const fromStore = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let clock: ReturnType<typeof setInterval> | null = null;
let stopState: (() => void) | null = null;
let releasedAt = 0;
let downAt: number | null = null;
/** Warm sessionStorage cache: hydrated once per page lifecycle, written when the page lets the feed go or the tab is left. */
let cacheHydrated = false;
let cacheDirty = false;

function hydrateWarmCache(): void {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  const now = Date.now();
  const cached = loadCandleCache(now);
  if (cached.size === 0) return;
  const st = useMovers.getState();
  const figures: Record<string, CandleFigures> = { ...st.figures };
  const coinVersion: Record<string, number> = { ...st.coinVersion };
  let added = 0;
  for (const [coin, entry] of cached) {
    if (kept['5m'].has(coin)) continue;
    kept['5m'].set(coin, entry.bars);
    readOf['5m'].add(coin);
    heardAt.set(coin, entry.at);
    // Read again in the background once any 5m candle closed since caching: the kept last candle stopped mid-way and
    // the live stream only carries the candle forming now. The kept bars still draw at once meanwhile.
    if (Math.floor(now / CANDLE_MS) !== Math.floor(entry.at / CANDLE_MS)) refresh.add(coin);
    figures[coin] = figuresOf(entry.bars, Math.min(now, entry.at));
    coinVersion[coin] = (coinVersion[coin] ?? 0) + 1;
    added += 1;
  }
  if (added > 0) {
    useMovers.setState({ figures, coinVersion, readCount: readOf['5m'].size, version: st.version + 1 });
  }
}

function flushWarmCache(): void {
  if (!cacheDirty || kept['5m'].size === 0) return;
  const now = Date.now();
  cacheDirty = false;
  const entries: Array<readonly [string, CachedCoin]> = [];
  for (const [coin, bars] of kept['5m']) {
    if (!bars.length) continue;
    entries.push([coin, { at: heardAt.get(coin) ?? now, bars }]);
  }
  saveCandleCache(entries, now);
}

const onPageHide = () => flushWarmCache();

const candleOf = (bar: Bar): Candle => [bar.t, Number(bar.o), Number(bar.h), Number(bar.l), Number(bar.c), bar.v === null ? 0 : Number(bar.v), bar.trades ?? 0];

/** The candles a tile draws on its frame: 15 minutes and an hour are joined from the 5-minute ones; null — none read yet. */
export function candlesFor(coin: string, frame: Frame): readonly Candle[] | null {
  if (frame === '1m') return kept['1m'].get(coin) ?? null;
  const five = kept['5m'].get(coin);
  if (!five) return null;
  return frame === '5m' ? five : joinCandles(five, CANDLE_MS, frame === '15m' ? 3 : 12);
}

/** Whether a market's day of candles is read. */
export const isRead = (coin: string): boolean => readOf['5m'].has(coin);

const setWaiting = (waiting: Waiting) => {
  if (useMovers.getState().waiting !== waiting) useMovers.setState({ waiting });
};

/** A candle from the socket into the kept ones. */
function hear(kind: '5m' | '1m', coin: string, data: unknown): void {
  const bar = parseCandle(data);
  const was = kept[kind].get(coin);
  if (!bar || !was) return;
  const most = kind === '5m' ? Math.ceil(CANDLE_SPAN_MS / CANDLE_MS) + 2 : Math.ceil(MINUTE_SPAN_MS / MINUTE_MS) + 2;
  kept[kind].set(coin, withCandle(was, candleOf(bar), most));
  dirty.add(coin);
  if (kind === '5m') {
    const now = Date.now();
    heardAt.set(coin, now);
    if (!newest || bar.t >= newest.open) newest = { open: bar.t, at: now };
  }
}

/** Now, as the venue's newest candle tells it (`venueNowOf`). */
const venueNow = (): number => {
  const now = Date.now();
  return venueNowOf(now, newest && now - newest.at <= CLOCK_MS ? newest.open : null);
};

const liveKey = (kind: ReadKind, coin: string) => `${kind}:${coin}`;

/** The markets whose 5-minute candles are live now. */
const liveFive = (): Set<string> => new Set([...live.keys()].filter((k) => k.startsWith('5m:')).map((k) => k.slice(3)));

/** Whether a whole 5-minute candle opened and closed between the last word heard and now. */
const missedCandle = (heard: number, now: number): boolean => Math.floor(now / CANDLE_MS) - Math.floor(heard / CANDLE_MS) >= 2;

/**
 * The live streams weighed again: the tiles on screen first — their 1-minute candles too where the picture is on 1
 * minute — then the rest of the grid, then the rest of the pick, at most this tab's share (`liveCap`); none out of sight.
 * A market whose stream comes back after a whole candle went by unheard is read again before it is live again.
 */
function syncLive(): void {
  if (holds === 0 || document.hidden) return letLiveGo();
  const now = Date.now();
  const minute = want.minute ? want.visible.filter((c) => readOf['1m'].has(c)) : [];
  const cap = liveCap(hlLoad()?.peers ?? 0);
  const five = liveOrder([want.visible, want.shown, want.pool], readOf['5m'], Math.max(0, cap - minute.length));
  const wanted = new Set([...five.map((c) => liveKey('5m', c)), ...minute.map((c) => liveKey('1m', c))]);
  for (const [key, release] of live) {
    if (wanted.has(key)) continue;
    release();
    live.delete(key);
  }
  for (const coin of five) {
    if (live.has(liveKey('5m', coin)) || refresh.has(coin)) continue;
    if (missedCandle(heardAt.get(coin) ?? 0, now)) refresh.add(coin);
    else hold('5m', coin);
  }
  for (const coin of minute) if (!live.has(liveKey('1m', coin))) hold('1m', coin);
}

function hold(kind: '5m' | '1m', coin: string): void {
  live.set(liveKey(kind, coin), chartSocket().hold({ type: 'candle', coin, interval: kind }, (data) => hear(kind, coin, data)));
}

function letLiveGo(kind?: ReadKind): void {
  for (const [key, release] of live) {
    if (kind && !key.startsWith(`${kind}:`)) continue;
    release();
    live.delete(key);
  }
}

/** Every market is read again (a page back after a while, a socket back after a candle): the kept candles stay on screen meanwhile. */
function readAgain(): void {
  readOf['5m'].clear();
  readOf['1m'].clear();
  refresh.clear();
  serverMissed.clear();
  letLiveGo();
  useMovers.setState({ readCount: 0 });
}

/**
 * A market's hourly candles as the venue wrote them, read at `at` — by the server, or by the page itself: its levels
 * counted once, as of `at` — they stand on closed candles only — and read again once `at`'s hour has closed
 * (`hoursKept`). The levels' own code comes with the first answer (a dynamic import): the page loads it only for the pick.
 */
async function keepHours(coin: string, raw: unknown, at: number): Promise<void> {
  const { hoursKept } = await import('./hours-pick.ts');
  const got = hoursKept(raw, at, Date.now(), hoursAt.get(coin));
  if (got.againAt !== null) again.set(`1h:${coin}`, got.againAt);
  // An older copy than the hours kept is let go: the market waits for `againAt`, never asked at once for the same copy.
  if (got.levels === null) return;
  readOf['1h'].add(coin);
  hoursAt.set(coin, got.at);
  fromStore.delete(coin);
  useMovers.setState({ levels: { ...useMovers.getState().levels, [coin]: got.levels }, levelCount: readOf['1h'].size });
}

/**
 * The markets whose hourly candles were read before an hour closed: read again — those the store gave, only once an hour
 * more has gone by: its job reads them again meanwhile.
 */
const staleHoursOf = (now: number): Set<string> => new Set([...readOf['1h']].filter((coin) => hoursStale(hoursAt.get(coin) ?? 0, now, fromStore.has(coin))));

/**
 * The store's levels (`/api/movers/levels`): every market it holds whose levels stand, kept as the server read them — a
 * copy older than the hours the page holds is passed over. Answered — `held`: the page reads the rest straight. Not
 * there, refused, too slow or holding nothing yet the first time — `none`: the pick reads every market as without a
 * store, and asks the store again a few minutes on; a later ask that fails leaves what the store gave.
 */
async function readStore(): Promise<void> {
  storeAsking = true;
  storeAt = Date.now();
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), STORE_TIMEOUT_MS);
  try {
    // The browser's own cache keeps nothing (`max-age=0`); the CDN's answer is shared by every visitor.
    const res = await fetch(LEVELS_PATH, { signal: stop.signal });
    const got = res.ok ? parseLevels(await res.json(), Date.now()) : null;
    // A store that holds nothing yet (its job just switched on) is none: the pick reads as it would without one.
    if (!got || got.kind === 'none' || got.markets.size === 0) {
      if (store !== 'held') store = 'none';
      return;
    }
    store = 'held';
    const took = newerStored(got.markets, (coin) => hoursAt.get(coin));
    if (!took.length) return;
    const levels = { ...useMovers.getState().levels };
    for (const [coin, kept] of took) {
      readOf['1h'].add(coin);
      hoursAt.set(coin, kept.at);
      fromStore.add(coin);
      again.delete(`1h:${coin}`);
      levels[coin] = kept.levels;
    }
    // Every market at once: one change of the store, one drawing of the grid.
    useMovers.setState({ levels, levelCount: readOf['1h'].size });
  } catch {
    if (store !== 'held') store = 'none';
  } finally {
    clearTimeout(late);
    storeAsking = false;
  }
}

/** A market's candles, read: kept, counted, and live where they should be. `heard` — as of when they were read. */
function keep(kind: '5m' | '1m', coin: string, bars: readonly Bar[], heard: number): void {
  // A market that did not trade in the span is read all the same: its tile says so.
  const candles = bars.map(candleOf);
  kept[kind].set(coin, candles);
  readOf[kind].add(coin);
  dirty.add(coin);
  if (kind === '5m') {
    heardAt.set(coin, heard);
    refresh.delete(coin);
    cacheDirty = true;
  }
  syncLive();
  // Publish immediately so newly loaded charts draw at 0ms instead of waiting for the 1s tick.
  const st = useMovers.getState();
  const coinVersion = { ...st.coinVersion, [coin]: (st.coinVersion[coin] ?? 0) + 1 };
  if (kind === '5m') {
    const figures = { ...st.figures, [coin]: figuresOf(candles, Math.min(venueNow(), heard)) };
    useMovers.setState({ figures, coinVersion, readCount: readOf['5m'].size, version: st.version + 1 });
  } else {
    useMovers.setState({ coinVersion });
  }
}

/**
 * A day of 5-minute candles from RXN's server (`day.ts`) — or, in Near a level, a market's hours. Busy, or the venue
 * failing from where the server runs — the server is not asked again for a while (busy with hours: for hours only);
 * absent — not at all; a name it does not take — this market is read by the page itself. In each case the market is left
 * unread, so the next turn reads it straight from the venue.
 */
async function readServer(next: NextRead): Promise<void> {
  const { coin, kind } = next;
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), SERVER_TIMEOUT_MS);
  try {
    // The browser's own cache keeps nothing (`max-age=0`); the CDN's answer is shared by every visitor of the moment.
    const res = await fetch(`${kind === '1h' ? HOURS_PATH : DAY_PATH}?c=${encodeURIComponent(coin)}`, { signal: stop.signal });
    const raw: unknown = res.ok ? await res.json() : null;
    const day = res.ok ? (kind === '1h' ? parseHours(raw) : parseDay(raw)) : { kind: 'refused' as const, refusal: dayRefusalOf(res.status, res.headers.get('retry-after')) };
    if (!day || day.kind === 'refused') {
      const refused = day?.refusal ?? ({ kind: 'market' } as const);
      // An absent day is the whole screener's server: off; absent hours, Near a level's alone — the page reads them itself.
      if (refused.kind === 'off') {
        if (kind === '1h') hoursOff = true;
        else serverAfter = Number.POSITIVE_INFINITY;
      } else if (refused.kind === 'held' && kind === '1h' && !refused.market) hoursAfter = Date.now() + refused.ms;
      else if (refused.kind === 'held') serverAfter = Date.now() + refused.ms;
      // A market the server failed is read by the page from now on: it never holds the server for the rest again.
      if (refused.kind === 'market' || (refused.kind === 'held' && refused.market)) serverMissed.add(`${kind}:${coin}`);
      return;
    }
    // The hours count from when the server read them, however long the CDN kept the answer: their levels, and till when.
    if (day.kind === 'hours') return await keepHours(coin, day.bars, day.at);
    // The server keeps an answer a few seconds and never past the candle it was read in (`dayCacheOf`): it is as good as
    // one read now, and is counted from this device's own clock, as a read of the venue is.
    keep('5m', coin, day.bars, Date.now());
  } catch {
    // Too slow, or the network failed: the venue is read straight a while.
    serverAfter = Date.now() + FAILED_AGAIN_MS;
  } finally {
    clearTimeout(late);
  }
}

/** The body of a read of the venue: a day of 5-minute candles, two hours of 1-minute ones, or the chart's hourly read. */
function bodyOf(next: NextRead, now: number): unknown {
  if (next.kind === '1h') return hoursBody(next.coin, now);
  const span = next.kind === '5m' ? CANDLE_SPAN_MS : MINUTE_SPAN_MS;
  return { type: 'candleSnapshot', req: { coin: next.coin, interval: next.kind, startTime: now - span, endTime: now } };
}

/** One read of the venue. A pause that begins while it is under way lets it go: it is not asked into the pause. */
async function readDirect(next: NextRead): Promise<void> {
  const now = Date.now();
  const stop = new AbortController();
  const watch = setInterval(() => {
    if ((hlLoad()?.pausedFor ?? 0) > 0) stop.abort();
  }, WATCH_MS);
  try {
    const res = await hlFetch(INFO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyOf(next, now)),
      cache: 'no-store',
      signal: stop.signal,
    });
    if (res.status === 429) {
      heldUntil = Date.now() + BUSY_HOLD_MS;
      again.set(`${next.kind}:${next.coin}`, heldUntil);
      return;
    }
    if (!res.ok) {
      again.set(`${next.kind}:${next.coin}`, Date.now() + FAILED_AGAIN_MS);
      return;
    }
    const body: unknown = await res.json();
    if (next.kind === '1h') await keepHours(next.coin, body, now);
    else keep(next.kind, next.coin, parseCandles(body), Date.now());
  } catch {
    // Let go for a pause, or the network failed: the screener stands a while, then asks again.
    if (stop.signal.aborted) heldUntil = Date.now() + BUSY_HOLD_MS;
    again.set(`${next.kind}:${next.coin}`, stop.signal.aborted ? heldUntil : Date.now() + FAILED_AGAIN_MS);
  } finally {
    clearInterval(watch);
  }
}

const later = (ms: number) => {
  timer = setTimeout(() => {
    timer = null;
    pump();
  }, ms);
};

/** A read under way: passed over by the queue until it ends, and the next turn taken when it does. */
function start(next: NextRead, read: Promise<void>): void {
  const key = `${next.kind}:${next.coin}`;
  inflight.add(key);
  void read.finally(() => {
    inflight.delete(key);
    pump();
  });
}

/** A read's weight at the venue: a day of 5-minute candles, two hours of 1-minute ones, or a market's hours. */
const weightOf = (kind: ReadKind): number => (kind === '1h' ? HOURS_WEIGHT : kind === '5m' ? candleWeight(CANDLE_SPAN_MS, CANDLE_MS) : candleWeight(MINUTE_SPAN_MS, MINUTE_MS));

/**
 * The next reads, as many as may go at once (`planReads`): a tile on screen from the server while it answers, the rest
 * straight from the venue within the pace. Looked at again whenever a read ends, the grid changes or the page comes back
 * into sight — and, when the pace held a read back, once it may go.
 */
function pump(): void {
  if (holds === 0 || document.hidden) return;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const now = Date.now();
  // A market read long ago and kept live by nobody is read again: its candles stand still.
  const still = staleOf(readOf['5m'], liveFive(), heardAt, now);
  for (const coin of refresh) still.add(coin);
  const load = hlLoad();
  const mine = own.spent(now);
  // Near a level asks the server's store first, and again every few minutes while it stands.
  const storeWanted = LEVELS_SERVER && want.hours;
  if (storeWanted && !storeAsking && (store === 'idle' || now - storeAt >= STORE_AGAIN_MS)) {
    if (store === 'idle') store = 'asking';
    // Its answer is looked at as soon as it comes: the next turn then reads only what it did not hold.
    void readStore().finally(pump);
  }
  // Till the store first answers, no market's hours are read: it may hold them all.
  const storeFirst = storeWanted && store === 'asking';
  const plan = planReads({
    ...want,
    read: readOf['5m'],
    stale: still,
    readMinute: readOf['1m'],
    readHours: storeFirst ? new Set([...readOf['1h'], ...want.pool]) : readOf['1h'],
    staleHours: want.hours ? staleHoursOf(now) : undefined,
    again,
    busy: inflight,
    now,
    atOnce: AT_ONCE,
    directAtOnce: DIRECT_AT_ONCE,
    direct,
    // With the store answered, the server's share of the hours is its job's: the rest go straight.
    server: (coin, kind) => now >= serverAfter && !(kind === '1h' && (hoursOff || now < hoursAfter || store === 'held')) && !serverMissed.has(`${kind}:${coin}`),
    // The reads this turn already sends are counted in, the tabs' own count not having heard of them yet.
    pace: (next, extra) => waitFor(load && { ...load, spent: load.spent + extra }, mine + extra, weightOf(next.kind), next.background, heldUntil, now),
    weightOf,
  });
  for (const read of plan.reads) {
    if (read.way === 'server') {
      start(read, readServer(read));
      continue;
    }
    own.add(now, weightOf(read.kind));
    direct += 1;
    start(
      read,
      readDirect(read).finally(() => {
        direct -= 1;
      }),
    );
  }
  if (plan.waitMs > 0) {
    setWaiting(inflight.size > 0 ? null : now < heldUntil || (load?.pausedFor ?? 0) > 0 ? 'pause' : 'room');
    // A tile held back may go by the server once it answers again, before the pace would let it go straight.
    const back = [serverAfter, hoursAfter].filter((t) => t > now && Number.isFinite(t));
    later(back.length ? Math.min(plan.waitMs, ...back.map((t) => t - now)) : plan.waitMs);
    return;
  }
  setWaiting(null);
  // Nothing under way and nothing held back: the pick may grow, the queue is looked at again in a while.
  if (inflight.size === 0) later(IDLE_MS);
}

/** Counts the figures again: those whose candles moved, and every read market's burst as its window slides. */
function tick(): void {
  const now = venueNow();
  if (Math.floor(Date.now() / LIVE_EVERY_MS) !== Math.floor((Date.now() - TICK_MS) / LIVE_EVERY_MS)) syncLive();
  // The warm copy is written when the page lets the feed go or is hidden away (`onPageHide`), not on the tick:
  // serialising a few hundred kilobytes of candles every few seconds stalled the page's main thread.
  const st = useMovers.getState();
  const figures: Record<string, CandleFigures> = { ...st.figures };
  const slide = Math.floor(now / 5_000) !== Math.floor((now - TICK_MS) / 5_000);
  const coins = slide ? kept['5m'].keys() : dirty.values();
  const streaming = liveFive();
  let changed = dirty.size > 0;
  let coinVersion: Record<string, number> | null = null;
  if (dirty.size > 0) {
    coinVersion = { ...st.coinVersion };
    for (const coin of dirty) {
      coinVersion[coin] = (coinVersion[coin] ?? 0) + 1;
      cacheDirty = true;
    }
  }
  for (const coin of coins) {
    const candles = kept['5m'].get(coin);
    if (!candles) continue;
    // A market kept live by nobody tells its figures as of its last word, never an empty window of «now».
    figures[coin] = figuresOf(candles, streaming.has(coin) ? now : Math.min(now, heardAt.get(coin) ?? now));
    changed = true;
  }
  dirty.clear();
  if (changed) useMovers.setState(coinVersion ? { figures, coinVersion, version: st.version + 1 } : { figures, version: st.version + 1 });
}

/**
 * Express lane for an actively inspected coin: moves it to the very front of `visible` and immediately starts its 5m
 * candle read (plus a single-coin 1h level read when `wantHours` is true) without flooding the background pool.
 */
export function boostCoin(coin: string | null | undefined, wantHours = false): void {
  if (!coin || typeof window === 'undefined' || document.hidden) return;
  if (want.visible[0] !== coin) {
    want = { ...want, visible: [coin, ...want.visible.filter((c) => c !== coin)] };
  }
  const now = Date.now();
  const fire = (kind: '5m' | '1h') => {
    const key = `${kind}:${coin}`;
    if (inflight.has(key)) return;
    if ((again.get(key) ?? 0) > now) return;
    const next: NextRead = { coin, kind, background: false };
    const canServer = now >= serverAfter && !(kind === '1h' && (hoursOff || now < hoursAfter || store === 'held')) && !serverMissed.has(key);
    if (canServer) {
      start(next, readServer(next));
      return;
    }
    const load = hlLoad();
    const wait = waitFor(load, own.spent(now), weightOf(kind), false, heldUntil, now);
    if (wait > 0) return;
    own.add(now, weightOf(kind));
    direct += 1;
    start(
      next,
      readDirect(next).finally(() => {
        direct -= 1;
      }),
    );
  };
  if (!readOf['5m'].has(coin) || refresh.has(coin)) fire('5m');
  if (wantHours && !readOf['1h'].has(coin) && !storeAsking) fire('1h');
  if (holds > 0) {
    syncLive();
    pump();
  }
}

/** Out of sight, the streams close; back in sight they open again — a market missed for more than a candle is read again. */
const onVisible = () => {
  syncLive();
  pump();
};

export type MoversHold = Readonly<{
  /**
   * The tiles on screen in order, every tile of the grid in order, every market that could stand in the pick (the busiest
   * first), and whether the picture is on 1 minute; in Near a level, `levels`: the pick's markets read their hours
   * (`hours`), and their day too where a floor on trades needs it (`days`); `firstPage` — the tiles the grid's first page
   * holds, which the first hours fill before the rest go in the background.
   */
  want: (visible: readonly string[], shown: readonly string[], pool: readonly string[], minute: boolean, levels?: Readonly<{ hours: boolean; days: boolean; firstPage?: number }>) => void;
  release: () => void;
}>;

/** A grid came on screen: the reads and the live candles go on while one stands. */
export function holdMovers(): MoversHold {
  if (typeof window === 'undefined') return { want: () => {}, release: () => {} };
  hydrateWarmCache();
  holds += 1;
  let held = true;
  if (holds === 1) {
    if (releasedAt && Date.now() - releasedAt > CANDLE_MS) readAgain();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pagehide', onPageHide);
    clock = setInterval(tick, TICK_MS);
    stopState = chartSocket().onState((state) => {
      if (state === 'down') downAt ??= Date.now();
      // Back after more than a candle: the candles missed meanwhile are read again.
      else if (downAt !== null) {
        if (Date.now() - downAt > CANDLE_MS) readAgain();
        downAt = null;
      }
      useMovers.setState({ socket: state });
    });
  }
  return {
    want: (visible, shown, pool, minute, levels) => {
      if (!held) return;
      if (!minute && want.minute) {
        letLiveGo('1m');
        readOf['1m'].clear();
      }
      want = { visible, shown, pool, minute, hours: levels?.hours === true, days: levels?.days === true, firstPage: levels?.firstPage ?? 0 };
      syncLive();
      pump();
    },
    release: () => {
      if (!held) return;
      held = false;
      holds -= 1;
      if (holds > 0) return;
      flushWarmCache();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pagehide', onPageHide);
      if (timer) clearTimeout(timer);
      if (clock) clearInterval(clock);
      timer = null;
      clock = null;
      stopState?.();
      stopState = null;
      letLiveGo();
      releasedAt = Date.now();
    },
  };
}
