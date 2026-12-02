import { create } from 'zustand';
import { realizedVol, watchLine, watchSteps, type Book as RadarBook } from '../../engine/radar.ts';
import type { Book } from '../book/book.ts';
import { useMarket } from '../market/store.ts';
import { HL, OUTCOME_BUY_FEE, SHELF2 } from '../network.ts';
import { aggOpen } from './agg-feed.ts';
import type { AggRadarPair } from './radar-wire.ts';
import { holdBook, holdTop, startPredictions } from './feed.ts';
import type { OutcomeMeta, PredictionEvent } from './hip4.ts';
import { startPerpMids, usePerpMids } from './perp.ts';
import { aggStaleAt, clockSkew, hip4Listings, perpEvents, radarRows, watched, type RadarRows, type Vol } from './radar.ts';
import { usePredictions } from './store.ts';
import { hlFetch } from '../market/info.ts';

/**
 * The odds radar's reads in the browser — nothing signed, nothing sent but reads:
 *
 * - **Hyperliquid's events** — the tab's own list (`startPredictions`); the books of every outcome two venues list under
 *   one title, on the socket (their tops and depth), and the tops of the price events the perp model reads.
 * - **AGG's matched markets** — RXN's route `/api/predictions/agg/radar` (`agg/radar.ts`), every 30 s while the radar is
 *   in sight, every minute behind a watch; nothing on a deployment without AGG.
 * - **The perp's volatility** — 15-minute candles of the last two days, once in ten minutes per perp (`candleSnapshot`);
 *   its price is the terminal's own (the mark, else the mid).
 * - **A watch** — «tell me when a gap is over N points», kept in this browser with what it said: checked whenever a figure
 *   moves, while RXN is open; a gap said goes out as one notification (`notify`), on an asset's price only.
 */

const AGG_EVERY_MS = 30_000;
const AGG_EVERY_HIDDEN_MS = 60_000;
const VOL_EVERY_MS = 10 * 60_000;
const VOL_STEP_MS = 15 * 60_000;
const VOL_SPAN_MS = 2 * 86_400_000;

/** Kept under the tab's own prefix, as the Cookie Policy names it (`rxn.predictions.*`). */
const WATCH_KEY = 'rxn.predictions.radar.v1';
const SAID_KEY = 'rxn.predictions.radar-said.v1';

/** AGG's half: not asked yet, off on this deployment, first read under way, read, never answered — or read, but too long ago (`aggStateNow`). */
export type AggState = 'unknown' | 'off' | 'reading' | 'on' | 'down' | 'stale';

type State = {
  agg: readonly AggRadarPair[];
  aggState: AggState;
  aggAt: number | null;
  /** The server's clock less this device's (ms), from the last answer's `Date` and `Age` (`clockSkew`). */
  aggSkew: number;
  vols: Readonly<Record<string, Vol>>;
  books: Readonly<Record<string, RadarBook>>;
  /** The watch's line (a fraction: 0.05 is 5 points), or null — no watch. */
  line: number | null;
  /** Whether the watch also tells of an event against its perp's model; off unless the person turns it on. */
  model: boolean;
  said: Readonly<Record<string, number>>;
  setLine(points: number | null, model?: boolean): void;
};

function readKept<T>(key: string, fallback: T): T {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function keep(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or a full store: the choice holds for this visit.
  }
}

const keptWatch = (): Readonly<{ line: number | null; model: boolean }> => {
  const raw = readKept<{ line?: unknown; model?: unknown }>(WATCH_KEY, {});
  return { line: typeof raw.line === 'number' ? watchLine(raw.line * 100) : null, model: raw.model === true };
};

const keptSaid = (): Record<string, number> => {
  const raw = readKept<Record<string, unknown>>(SAID_KEY, {});
  return Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])).slice(0, 400));
};

export const useRadar = create<State>((set) => ({
  agg: [],
  aggState: 'unknown',
  aggAt: null,
  aggSkew: 0,
  vols: {},
  books: {},
  line: null,
  model: false,
  said: {},
  setLine: (points, model = false) => {
    const line = points === null ? null : watchLine(points);
    set({ line, model: line !== null && model, said: {} });
    keep(WATCH_KEY, { line, model: line !== null && model });
    keep(SAID_KEY, {});
  },
}));

/** The watch kept in this browser, read once the page stands (never on the server). */
export function readRadarWatch(): void {
  useRadar.setState({ ...keptWatch(), said: keptSaid() });
}

/* ------------------------------------------------------------- reads */

async function readAgg(): Promise<void> {
  /* AGG's pairs only where its events are listed: off, the radar compares Hyperliquid's own and the perps. */
  if (!SHELF2 || !(await aggOpen())) return void useRadar.setState({ aggState: 'off' });
  if (useRadar.getState().aggState === 'unknown') useRadar.setState({ aggState: 'reading' });
  try {
    const res = await fetch('/api/predictions/agg/radar', { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    /* This device's clock may be minutes off the server's: the answer's own `Date` (and `Age`) says by how much. */
    const skew = clockSkew(res.headers.get('date'), res.headers.get('age'), Date.now());
    const body = (await res.json()) as { pairs?: AggRadarPair[]; readAt?: unknown };
    /* The read is as old as the server's read of AGG, not this page's: a cached answer carries the time it was made. */
    const readAt = typeof body.readAt === 'string' ? Date.parse(body.readAt) : Number.NaN;
    useRadar.setState({ agg: Array.isArray(body.pairs) ? body.pairs : [], aggState: 'on', aggAt: Number.isFinite(readAt) ? readAt : Date.now() + skew, aggSkew: skew });
  } catch {
    /* What was read stays, said as of its time; nothing read yet — the radar says AGG did not answer. */
    useRadar.setState((s) => ({ aggState: s.aggAt === null ? 'down' : s.aggState }));
  }
}

const volRead = new Map<string, number>();

/**
 * A perp's volatility from its 15-minute closes of two days, into `vols`; a read that fails is asked again next time. The
 * radar's perp model reads it, and so does an event's hedge.
 */
export async function readVol(coin: string): Promise<void> {
  const now = Date.now();
  if (now - (volRead.get(coin) ?? 0) < VOL_EVERY_MS) return;
  volRead.set(coin, now);
  try {
    const res = await hlFetch(HL.info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '15m', startTime: now - VOL_SPAN_MS, endTime: now } }), cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as unknown;
    const closes = (Array.isArray(body) ? body : []).map((c) => Number((c as { c?: unknown } | null)?.c)).filter((c) => Number.isFinite(c) && c > 0);
    const vol = realizedVol(closes, VOL_STEP_MS);
    const lastClose = closes.at(-1);
    if (typeof lastClose === 'number' && Number.isFinite(lastClose) && lastClose > 0 && !usePerpMids.getState().mids[coin]) {
      usePerpMids.getState().put({ [coin]: lastClose });
    }
    if (vol !== null) useRadar.setState((s) => ({ vols: { ...s.vols, [coin]: { vol, at: now } } }));
  } catch {
    volRead.delete(coin);
  }
}

/** Most outcome tops the radar subscribes simultaneously on the socket: active/liquid markets first so books seed fast. */
const RADAR_MAX_TOPS = 48;

/** The sides the radar holds now: every outcome two venues list under one title (books), and the busiest price events' Yes (tops). */
export function radarCoins(meta: OutcomeMeta | null, events: readonly PredictionEvent[], now: number): Readonly<{ books: readonly string[]; tops: readonly string[]; perps: readonly string[] }> {
  const hip = events.filter((e) => !e.agg && !e.pm);
  const listings = meta ? hip4Listings(meta, hip) : [];
  const groups = new Map<string, Set<string>>();
  for (const l of listings) {
    const key = `${l.terms.question}#${l.terms.outcome}`;
    groups.set(key, (groups.get(key) ?? new Set()).add(`${l.venue ?? ''}\u0000${l.event.markets[l.leg]!.yes.coin}`));
  }
  const books = new Set<string>();
  for (const g of groups.values()) {
    const venues = new Set([...g].map((v) => v.split('\u0000')[0]));
    if (venues.size > 1) for (const v of g) books.add(v.split('\u0000')[1]!);
  }
  const priced = [...perpEvents(hip, now)].sort((a, b) => {
    const aLive = a.markets[0]?.mid !== null ? 1 : 0;
    const bLive = b.markets[0]?.mid !== null ? 1 : 0;
    if (bLive !== aLive) return bLive - aLive;
    return (b.volume ?? 0) - (a.volume ?? 0) || (a.closesAt ?? 0) - (b.closesAt ?? 0);
  });
  return {
    books: [...books],
    tops: priced
      .map((e) => e.markets[0]!.yes.coin)
      .filter((c) => !books.has(c))
      .slice(0, RADAR_MAX_TOPS),
    perps: [...new Set(priced.map((e) => e.subject.underlying!))],
  };
}

const toRadarBook = (book: Book): RadarBook => ({ bids: book.bids.map((l) => ({ price: l.price, size: l.size })), asks: book.asks.map((l) => ({ price: l.price, size: l.size })) });

/** The perps' prices as RXN reads them: terminal mark/mid if mounted, else standalone `/predictions` live `allMids`. */
export function perpPrices(coins: readonly string[]): Readonly<Record<string, number>> {
  const { ctx, mids } = useMarket.getState();
  const ownMids = usePerpMids.getState().mids;
  const out: Record<string, number> = {};
  for (const c of coins) {
    const p = ctx[c]?.markPx ?? mids[c] ?? ownMids[c];
    if (typeof p === 'number' && p > 0) out[c] = p;
  }
  return out;
}

/** The radar's rows from everything held now. */
export function rowsNow(now: number = Date.now()): RadarRows {
  const p = usePredictions.getState();
  const r = useRadar.getState();
  const hip = p.events.filter((e) => !e.agg);
  const perps = [...new Set(perpEvents(hip, now).map((e) => e.subject.underlying!))];
  const tops = Object.fromEntries(Object.entries(p.tops).map(([coin, t]) => [coin, { bid: t.bid, ask: t.ask }]));
  return radarRows({ meta: p.meta, events: p.events, held: { tops, books: r.books }, agg: r.agg, aggAt: r.aggAt, skew: r.aggSkew, prices: perpPrices(perps), vols: r.vols, now, buyFee: OUTCOME_BUY_FEE });
}

/** AGG's half as the page says it now: read, but longer ago than a top may be — by the server's clock (`aggStaleAt`) — stale. */
export function aggStateNow(state: Pick<State, 'aggState' | 'aggAt' | 'aggSkew'>, now: number): AggState {
  return state.aggState === 'on' && aggStaleAt(state.aggAt, now, state.aggSkew) ? 'stale' : state.aggState;
}

let running: { users: number; watching: number; stop: () => void } | null = null;

/**
 * Reads what the radar shows while anyone holds it — the board in sight (`watch` false) or a watch behind RXN's page
 * (`watch` true, reads go on with the page out of sight) — and returns the release.
 */
export function startRadar(watch = false): () => void {
  if (running) {
    running.users += 1;
    if (watch) running.watching += 1;
  } else {
    const stopPredictions = startPredictions();
    let stopped = false;
    const held = new Map<string, () => void>();
    let releaseMids: (() => void) | null = null;
    let midsKey = '';
    let lastAgg = 0;
    const sync = () => {
      if (stopped) return;
      const p = usePredictions.getState();
      const { books, tops, perps } = radarCoins(p.meta, p.events, Date.now());
      const nextMidsKey = [...new Set(perps.map((c) => (/^([a-z0-9]+):/.exec(c)?.[1] ?? '')))].sort().join(',');
      if (perps.length > 0 && nextMidsKey !== midsKey) {
        releaseMids?.();
        releaseMids = startPerpMids(perps);
        midsKey = nextMidsKey;
      }
      const want = new Map<string, () => () => void>();
      for (const coin of books) want.set(`b:${coin}`, () => holdBook(coin, (book) => useRadar.setState((s) => ({ books: { ...s.books, [coin]: toRadarBook(book) } }))));
      for (const coin of tops) want.set(`t:${coin}`, () => holdTop(coin));
      for (const [key, release] of held) if (!want.has(key)) (release(), held.delete(key));
      for (const [key, hold] of want) if (!held.has(key)) held.set(key, hold());
      for (const coin of perps) void readVol(coin);
    };
    const tick = () => {
      if (stopped) return;
      const hidden = document.visibilityState === 'hidden';
      if (hidden && !running?.watching) return;
      const now = Date.now();
      if (SHELF2 && now - lastAgg >= (hidden ? AGG_EVERY_HIDDEN_MS : AGG_EVERY_MS) - 500) {
        lastAgg = now;
        void readAgg();
      }
      sync();
    };
    tick();
    const timer = setInterval(tick, 5_000);
    const offEvents = usePredictions.subscribe((now, before) => now.events !== before.events && sync());
    running = {
      users: 1,
      watching: watch ? 1 : 0,
      stop: () => {
        stopped = true;
        clearInterval(timer);
        offEvents();
        releaseMids?.();
        releaseMids = null;
        for (const release of held.values()) release();
        held.clear();
        stopPredictions();
      },
    };
  }
  let released = false;
  return () => {
    if (released || !running) return;
    released = true;
    running.users -= 1;
    if (watch) running.watching -= 1;
    if (running.users > 0) return;
    running.stop();
    running = null;
  };
}

/**
 * One step of the watch over the rows now: the keys whose gap reached the line — each said once a crossing — kept with
 * what was said, in this browser.
 */
export function watchNow(rows: RadarRows, now: number = Date.now()): readonly string[] {
  const { line, said, model } = useRadar.getState();
  if (line === null) return [];
  const step = watchSteps(watched(rows, now, model), said, line, now);
  if (JSON.stringify(step.said) !== JSON.stringify(said)) {
    useRadar.setState({ said: step.said });
    keep(SAID_KEY, step.said);
  }
  return step.tell;
}
