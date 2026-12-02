/**
 * The prediction screener's one read on the server: Hyperliquid's outcome markets for every visitor at once,
 * kept seconds — never a read per visitor, never every book at once. Reads only, nothing signed, no key.
 *
 * Each read asks (weights as Hyperliquid counts them, `lib/reads/hl.ts` `weightOf`):
 *
 * - **The day of every side** — `spotMetaAndAssetCtxs` (20), every read: middle, price a day ago, dollars traded.
 * - **The list** — `outcomeMeta` (20) once a minute, its templates (`outcomeTemplates`, 20) once in ten minutes.
 * - **Books** (`l2Book`, 2 each) of the busiest outcomes only — the `BOOKS_TOP` by the day's volume — each again once it is
 *   `BOOK_FRESH_MS` old, at most `BOOKS_PER_READ` a read (`BOOKS_FIRST` on an instance's first read). The browser keeps
 *   the books of the rows in sight live itself, over its own socket.
 * - **Hourly candles of a week** (`candleSnapshot`, 22 each) of the busiest `CANDLES_TOP`, each again after
 *   `CANDLE_FRESH_MS`, at most `CANDLES_PER_READ` a read (`CANDLES_FIRST` first): the chance an hour ago, the row's
 *   small chart, the usual day's volume.
 * - **Perps** an «above a level» event follows: their middles (`allMids`, 2 a dex) every read that has such an event,
 *   their volatility (15-minute candles of two days, 20 each) once in ten minutes each — the radar's model.
 *
 * Between candle reads the chance an hour ago comes from the instance's own samples of each middle (one a minute, two
 * hours kept). The server's reader spends within the project's one budget of Hyperliquid's weight (`serve.ts`): a read past
 * it is skipped this time and comes in a later one. The route adds the edge's cache on top (`app/api/predictions/screener/route.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { buyLevels, closesOf, hourAgo, passesUsd, pastDays, perpModel, screenClass, sparkOf, usualOf, type Book, type Candle, type Level, type Point } from '../../engine/outcome-screen.ts';
import { realizedVol } from '../../engine/radar.ts';
import { pool } from '../predictions/day/read.ts';
import { eventsOf, namedSides, parseOutcomeCtxs, parseOutcomeMeta, templatesOf, type OutcomeMeta, type PredictionEvent, type Template } from '../predictions/hip4.ts';
import type { ScreenWire, WireRow } from './wire.ts';

/** A read of Hyperliquid's `/info`: the answer, or a throw — not answered, refused, or past the reader's budget. */
export type Info = (body: unknown) => Promise<unknown>;

export const FRESH_MS = 10_000;
export const META_FRESH_MS = 60_000;
export const TEMPLATES_FRESH_MS = 10 * 60_000;
export const BOOKS_TOP = 40;
export const BOOK_FRESH_MS = 30_000;
export const BOOKS_PER_READ = 8;
export const BOOKS_FIRST = 16;
export const CANDLES_TOP = 80;
export const CANDLE_FRESH_MS = 15 * 60_000;
export const CANDLES_PER_READ = 5;
export const CANDLES_FIRST = 16;
export const CANDLE_DAYS = 7;
export const MIDS_FRESH_MS = 10_000;
export const VOL_FRESH_MS = 10 * 60_000;
const VOL_STEP_MS = 15 * 60_000;
const VOL_SPAN_MS = 2 * 86_400_000;
/** Own samples of each middle: one a minute at most, two hours and a little kept. */
const SAMPLE_EVERY_MS = 55_000;
const SAMPLES_KEEP_MS = 2 * 3_600_000 + 5 * 60_000;
/** How long a read may ask (real time): past it, what is not yet asked waits for the next read. Under the route's `maxDuration`. */
export const READ_MS = 12_000;
/** Reads in flight at once. */
const AT_ONCE = 4;
/** A failed read is not tried again for this long; the last good answer is served meanwhile, while under `KEEP_MS` old. */
export const RETRY_MS = 15_000;
export const KEEP_MS = 5 * 60_000;

type Kept<T> = { at: number; value: T };

/** What an instance keeps between reads. */
export type ScreenState = {
  first: boolean;
  meta: Kept<OutcomeMeta> | null;
  templates: Kept<ReadonlyMap<string, Template>> | null;
  samples: Map<string, Point[]>;
  candles: Map<string, Kept<readonly Candle[]>>;
  books: Map<string, Kept<Book>>;
  mids: Map<string, Kept<Readonly<Record<string, number>>>>;
  vols: Map<string, Kept<number | null>>;
};

export const screenState = (): ScreenState => ({ first: true, meta: null, templates: null, samples: new Map(), candles: new Map(), books: new Map(), mids: new Map(), vols: new Map() });

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** `l2Book`'s answer as two sides of levels, best first; null when it is not one. */
export function bookOf(body: unknown): Book | null {
  const levels = (body as { levels?: unknown } | null)?.levels;
  if (!Array.isArray(levels) || levels.length !== 2) return null;
  const side = (raw: unknown): Level[] =>
    (Array.isArray(raw) ? raw : [])
      .map((l) => ({ price: num((l as { px?: unknown } | null)?.px), size: num((l as { sz?: unknown } | null)?.sz) }))
      .filter((l): l is Level => l.price !== null && l.size !== null && l.price >= 0 && l.price <= 1 && l.size > 0);
  return { bids: side(levels[0]), asks: side(levels[1]) };
}

/** `candleSnapshot`'s answer as candles; anything else is left out. */
export function candlesOf(body: unknown): readonly Candle[] {
  return (Array.isArray(body) ? body : [])
    .map((raw) => {
      const c = raw as { t?: unknown; T?: unknown; o?: unknown; c?: unknown; v?: unknown } | null;
      return { t: num(c?.t), T: num(c?.T), o: num(c?.o), c: num(c?.c), v: num(c?.v) };
    })
    .filter((c): c is Candle => c.t !== null && c.T !== null && c.o !== null && c.c !== null && c.v !== null)
    .sort((a, b) => a.t - b.t);
}

/** A perp's dex: `xyz:SP500` → `xyz`; Hyperliquid's own list — the empty dex. */
const dexOf = (perp: string): string => /^([a-z0-9]+):/.exec(perp)?.[1] ?? '';

/** An «above a level at a time» event still due: what the perp's model is read for (the radar's rule). */
const priceEvent = (e: PredictionEvent, now: number): boolean => e.kind === 'binary' && e.subject.price === 'above' && e.subject.underlying !== null && e.subject.target !== null && e.closesAt !== null && e.closesAt > now;

/**
 * One read at `now`: everything a row needs, from what the instance keeps and what it reads now. Throws when the day is not
 * read. `more` reads the books and candles — the server gives them a lower ceiling of its weight than the day's own reads.
 */
export async function readScreen(info: Info, now: number, state: ScreenState, until: number = Date.now() + READ_MS, more: Info = info): Promise<ScreenWire> {
  const ask = pool(AT_ONCE);
  const inTime = () => Date.now() < until;
  const metaWanted = !state.meta || now - state.meta.at >= META_FRESH_MS;
  const templatesWanted = !state.templates || now - state.templates.at >= TEMPLATES_FRESH_MS;
  const [ctxsBody, metaBody, templatesBody] = await Promise.all([
    info({ type: 'spotMetaAndAssetCtxs' }),
    metaWanted ? info({ type: 'outcomeMeta' }).catch(() => null) : Promise.resolve(null),
    templatesWanted ? info({ type: 'outcomeTemplates' }).catch(() => null) : Promise.resolve(null),
  ]);
  const meta = metaBody !== null ? parseOutcomeMeta(metaBody) : null;
  if (meta) state.meta = { at: now, value: meta };
  if (templatesBody !== null) state.templates = { at: now, value: templatesOf(templatesBody) };
  if (!state.meta) throw new Error('the list of outcome markets was not read');
  const ctxs = parseOutcomeCtxs(ctxsBody);
  if (ctxs.size === 0) throw new Error('the day of the outcome markets was not read');

  const events = eventsOf(state.meta.value, ctxs, {}, state.templates?.value ?? new Map()).filter((e) => e.closesAt === null || e.closesAt > now);

  /* Own samples of each middle: the chance an hour ago between candle reads. */
  for (const e of events) {
    for (const m of e.markets) {
      const mid = ctxs.get(m.yes.coin)?.mid ?? null;
      if (mid === null) continue;
      const list = state.samples.get(m.yes.coin) ?? [];
      if (list.length === 0 || now - list.at(-1)!.t >= SAMPLE_EVERY_MS) list.push({ t: now, p: mid });
      while (list.length > 0 && now - list[0]!.t > SAMPLES_KEEP_MS) list.shift();
      state.samples.set(m.yes.coin, list);
    }
  }
  const live = new Set(events.flatMap((e) => e.markets.map((m) => m.yes.coin)));
  for (const coin of state.samples.keys()) if (!live.has(coin)) state.samples.delete(coin);
  for (const coin of state.books.keys()) if (!live.has(coin)) state.books.delete(coin);
  for (const coin of state.candles.keys()) if (!live.has(coin)) state.candles.delete(coin);

  /* The busiest outcomes, by the day's dollars: whose books and candles the server reads. */
  const busiest = events
    .flatMap((e) => e.markets.map((m) => ({ coin: m.yes.coin, volume: m.volume ?? 0, quoted: ctxs.get(m.yes.coin)?.mid != null })))
    .filter((m) => m.volume > 0 || m.quoted)
    .sort((a, b) => b.volume - a.volume || (a.coin < b.coin ? -1 : 1));
  const due = <T>(coins: readonly string[], kept: Map<string, Kept<T>>, freshMs: number, most: number) =>
    coins
      .filter((c) => !kept.has(c) || now - kept.get(c)!.at >= freshMs)
      .sort((a, b) => (kept.get(a)?.at ?? 0) - (kept.get(b)?.at ?? 0))
      .slice(0, most);
  const bookCoins = due(busiest.slice(0, BOOKS_TOP).map((m) => m.coin), state.books, BOOK_FRESH_MS, state.first ? BOOKS_FIRST : BOOKS_PER_READ);
  const candleCoins = due(busiest.slice(0, CANDLES_TOP).map((m) => m.coin), state.candles, CANDLE_FRESH_MS, state.first ? CANDLES_FIRST : CANDLES_PER_READ);

  /* The perps the price events follow: their middles, by dex, and their volatility. */
  const priced = events.filter((e) => priceEvent(e, now));
  const perps = [...new Set(priced.map((e) => e.subject.underlying!))];
  const dexes = [...new Set(perps.map(dexOf))].filter((d) => !state.mids.has(d) || now - state.mids.get(d)!.at >= MIDS_FRESH_MS);
  const volPerps = perps.filter((p) => !state.vols.has(p) || now - state.vols.get(p)!.at >= VOL_FRESH_MS).slice(0, 4);

  /* In this order — the perps' middles and volatility, then books, then candles — and past the budget a read throws: it
     is skipped, and comes in a later read. */
  await Promise.all([
    ...dexes.map((dex) =>
      ask(async () => {
        if (!inTime()) return;
        const body = await info(dex ? { type: 'allMids', dex } : { type: 'allMids' }).catch(() => null);
        if (!body || typeof body !== 'object') return;
        const mids: Record<string, number> = {};
        for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
          const n = num(v);
          if (n !== null && n > 0) mids[k] = n;
        }
        state.mids.set(dex, { at: now, value: mids });
      }),
    ),
    ...volPerps.map((perp) =>
      ask(async () => {
        if (!inTime()) return;
        const body = await more({ type: 'candleSnapshot', req: { coin: perp, interval: '15m', startTime: now - VOL_SPAN_MS, endTime: now } }).catch(() => null);
        if (body === null) return;
        state.vols.set(perp, { at: now, value: realizedVol(candlesOf(body).map((c) => c.c), VOL_STEP_MS) });
      }),
    ),
    ...bookCoins.map((coin) =>
      ask(async () => {
        if (!inTime()) return;
        const book = bookOf(await more({ type: 'l2Book', coin }).catch(() => null));
        if (book) state.books.set(coin, { at: now, value: book });
      }),
    ),
    ...candleCoins.map((coin) =>
      ask(async () => {
        if (!inTime()) return;
        const body = await more({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: now - CANDLE_DAYS * 86_400_000, endTime: now } }).catch(() => null);
        if (body !== null) state.candles.set(coin, { at: now, value: candlesOf(body) });
      }),
    ),
  ]);
  state.first = false;

  const rows: WireRow[] = [];
  for (const e of events) {
    for (const m of e.markets) {
      const ctx = ctxs.get(m.yes.coin);
      const kept = state.candles.get(m.yes.coin)?.value ?? [];
      const own = state.samples.get(m.yes.coin) ?? [];
      const closes = closesOf(kept, now);
      /* The hour ago from the own samples where they reach back an hour; else from the candles. */
      const ownHour = own.length > 0 && own[0]!.t <= now - 3_600_000 + SAMPLE_EVERY_MS ? hourAgo(own, now) : null;
      const book = state.books.get(m.yes.coin);
      const perp = priceEvent(e, now) ? e.subject.underlying! : null;
      const perpMid = perp ? (state.mids.get(dexOf(perp))?.value[perp] ?? null) : null;
      rows.push({
        key: m.yes.coin,
        event: e.id,
        title: e.title,
        sub: e.subtitle,
        leg: e.kind === 'multi' ? m.label : null,
        sides: [m.yes.label, m.no.label],
        coins: [m.yes.coin, m.no.coin],
        named: namedSides(m),
        cls: screenClass(e.cls),
        underlying: e.subject.underlying,
        startsAt: e.startsAt,
        closesAt: e.closesAt,
        dayMid: ctx?.mid ?? null,
        prevDay: ctx?.prevDay ?? null,
        volume: ctx?.volume ?? null,
        hourAgo: ownHour ?? hourAgo(closes, now),
        usual: usualOf(pastDays(kept, now)),
        spark: sparkOf(closes, now, null, null),
        bid: book?.value.bids[0]?.price ?? null,
        ask: book?.value.asks[0]?.price ?? null,
        passes: book ? [passesUsd(buyLevels(book.value, 0)), passesUsd(buyLevels(book.value, 1))] : [null, null],
        bookAt: book?.at ?? null,
        price: perp && e.subject.target !== null ? { perp, level: e.subject.target, model: perpModel({ price: perpMid, level: e.subject.target, closesAt: e.closesAt, vol: state.vols.get(perp)?.value ?? null, now }) } : null,
      });
    }
  }
  return { at: now, rows };
}

/**
 * The instance's last answer: fresh for `FRESH_MS`, never two reads at once; a failed read is not tried again for
 * `RETRY_MS`, and the last good answer is served meanwhile while under `KEEP_MS` old — then null.
 */
export function screenCache(read: (now: number) => Promise<ScreenWire>, clock: () => number = Date.now) {
  let kept: ScreenWire | null = null;
  let failedAt = -Infinity;
  let reading: Promise<ScreenWire | null> | null = null;
  const last = (now: number) => (kept && now - kept.at < KEEP_MS ? kept : null);
  return {
    get(): Promise<ScreenWire | null> {
      const now = clock();
      if (kept && now - kept.at < FRESH_MS) return Promise.resolve(kept);
      if (reading) return reading;
      if (now - failedAt < RETRY_MS) return Promise.resolve(last(now));
      reading = read(now)
        .then((wire) => {
          kept = wire;
          return wire;
        })
        .catch(() => {
          failedAt = now;
          return last(now);
        })
        .finally(() => {
          reading = null;
        });
      return reading;
    },
  };
}
