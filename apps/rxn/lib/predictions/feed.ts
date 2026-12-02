import { parseBbo, parseBook, type Book } from '../book/book.ts';
import { chartSocket } from '../chart/socket.ts';
import { HL } from '../network.ts';
import { isAggCoin } from './agg-event.ts';
import { holdAggBook, holdAggTop, readAggHistory, startAgg } from './agg-feed.ts';
import { parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from './hip4.ts';
import { stateFrom, usePredictions, type HistoryPoint, type PredictionsState } from './store.ts';
import { hlFetch } from '../market/info.ts';
import type { FirstList } from '../predict-browse/first.ts';

/**
 * The Predictions tab's reads — Hyperliquid's public API and the page's one socket, nothing signed:
 *
 * - **The list** (`outcomeMeta`, weight 20) and **the day** of every side (`spotMetaAndAssetCtxs`, weight 20) once a minute
 *   while the tab is open and the page in sight; **the templates** (`outcomeTemplates`) once in ten minutes.
 * - **A side's top** (`bbo`) on the socket while its row is on screen or its event open — the chance the list shows is
 *   read off it (`chance.ts`); a top not known yet, or known only from long ago, is read once from the same socket — its
 *   whole book, whose first answer is the book as it stands — since `bbo` comes only when it moves. Every card in sight
 *   asks at once, not one after another. Hyperliquid's own mid of a side is not used for a chance: a market no one
 *   quotes reads 0.5 there.
 * - **The first screen** (`seedFirst`): the section's own page comes with the list, the day and the first cards'
 *   tops read by the server; the page starts from them, and its own first read of the list waits for the list's minute.
 * - **The open event**: each outcome's whole book (`l2Book`), its trades (the last one), and its history — hourly candles
 *   of the first side for a week (`candleSnapshot`), then the page's own points as the top moves.
 *
 * A side of an AGG event (a coin `agg:<outcome>`) is never asked of Hyperliquid: its top, book and history
 * come from RXN's AGG routes (`agg-feed.ts`), its trades are not streamed; AGG's list starts and stops with this one.
 */

const LIST_EVERY_MS = 60_000;
const TEMPLATES_EVERY_MS = 10 * 60_000;
const HISTORY_DAYS = 7;

async function info(body: unknown): Promise<unknown> {
  const res = await hlFetch(HL.info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

let running: { users: number; stop: () => void } | null = null;

/** How long the first list waits for the templates before it is shown without them. */
const TEMPLATES_WAIT_MS = 4_000;

/** Reads the list and the day while anyone holds it; returns the release. */
export function startPredictions(): () => void {
  const stopAgg = startAgg();
  const release = startHip();
  return () => {
    stopAgg();
    release();
  };
}

/**
 * The first screen as the server read it, into the store before the page draws: the same list, day and words
 * the browser's own reads give, and the first cards' tops. Anything the page holds that is newer stays; on the server
 * the store is the newest read every time.
 */
export function seedFirst(first: FirstList): void {
  const st = usePredictions.getState();
  if ((st.dayAt ?? 0) < first.at) {
    st.templatesIn(new Map(first.templates.map((t) => [t.id, t] as const)));
    st.listIn(first.meta, new Map(first.ctxs.map((c) => [c.coin, c] as const)), first.at);
  }
  for (const [coin, bid, ask, at] of first.tops) {
    const had = usePredictions.getState().tops[coin];
    if (!had || had.at < at) usePredictions.getState().topIn(coin, { bid, ask, at });
  }
}

/**
 * The state the first screen was drawn from, the store itself untouched (`PredictionsFirst`): the server draws the page
 * from it, and the browser takes the page over from the very same — whatever the store holds by then.
 */
export function firstState(first: FirstList): PredictionsState {
  return stateFrom((st) => {
    st.templatesIn(new Map(first.templates.map((t) => [t.id, t] as const)));
    st.listIn(first.meta, new Map(first.ctxs.map((c) => [c.coin, c] as const)), first.at);
    for (const [coin, bid, ask, at] of first.tops) st.topIn(coin, { bid, ask, at });
  });
}

function startHip(): () => void {
  if (running) {
    running.users += 1;
  } else {
    let stopped = false;
    /* A list the server read for this page a moment ago: the next read comes on its minute, not at once. */
    const seededAt = usePredictions.getState().meta ? (usePredictions.getState().dayAt ?? 0) : 0;
    let lastList = Date.now() - seededAt < LIST_EVERY_MS ? seededAt : 0;
    let lastTemplates = usePredictions.getState().templates.size > 0 ? lastList : 0;
    const read = async () => {
      if (stopped || document.visibilityState === 'hidden') return;
      const now = Date.now();
      let templates: Promise<unknown> | null = null;
      if (now - lastTemplates >= TEMPLATES_EVERY_MS) {
        lastTemplates = now;
        templates = info({ type: 'outcomeTemplates' })
          .then((body) => !stopped && usePredictions.getState().templatesIn(templatesOf(body)))
          .catch(() => {
            lastTemplates = 0;
          });
      }
      /* The first list waits for the templates a little: a question named by its words, not by its template's id. */
      if (templates && usePredictions.getState().templates.size === 0) await Promise.race([templates, new Promise((r) => setTimeout(r, TEMPLATES_WAIT_MS))]);
      if (now - lastList < LIST_EVERY_MS - 500) return;
      lastList = now;
      try {
        const [list, day] = await Promise.all([info({ type: 'outcomeMeta' }), info({ type: 'spotMetaAndAssetCtxs' }).catch(() => null)]);
        const meta = parseOutcomeMeta(list);
        if (stopped) return;
        if (!meta) throw new Error('outcomeMeta');
        usePredictions.getState().listIn(meta, day ? parseOutcomeCtxs(day) : null);
      } catch {
        lastList = 0;
        /* «Down» only while nothing was ever read: a list read once stays on screen. Its prices are as old as the store's
           `dayAt` says — a reader that calls them live checks it (`pricedAt`; the landing's card, `landing-predictions.ts`). */
        if (!stopped && !usePredictions.getState().meta) usePredictions.getState().setStatus('down');
      }
    };
    void read();
    const timer = setInterval(read, 5_000);
    const seen = () => void read();
    document.addEventListener('visibilitychange', seen);
    running = {
      users: 1,
      stop: () => {
        stopped = true;
        clearInterval(timer);
        document.removeEventListener('visibilitychange', seen);
      },
    };
  }
  return () => {
    if (!running) return;
    running.users -= 1;
    if (running.users > 0) return;
    running.stop();
    running = null;
  };
}

/** How many holders each side's top has on this page: the last to let go forgets it after `TOP_FORGET_MS`. */
const topHolders = new Map<string, number>();
/** A top no one holds is forgotten after this long: `bbo` comes only when it moves, so one held again must be heard anew. */
const TOP_FORGET_MS = 10_000;

/**
 * Tops to read once — a row held while its top is not known, or known only from long ago: `bbo` comes only when the top
 * moves, so a quiet market would wait for a price until then. Each is the side's whole book asked on the socket, its
 * first answer the book as it stands, then let go: every card in sight at once, no queue, nothing weighed against the
 * API's limit. A book that does not answer in `SEED_WAIT_MS` is let go; the card then says what it has.
 */
const seeding = new Map<string, () => void>();
const SEED_WAIT_MS = 8_000;
/** A top read longer ago than this is read again when its row comes back into sight. */
const SEED_STALE_MS = 30_000;

function seed(coin: string): void {
  if (seeding.has(coin)) return;
  let done = false;
  let release: (() => void) | null = null;
  const stop = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    seeding.delete(coin);
    release?.();
  };
  const timer = setTimeout(stop, SEED_WAIT_MS);
  seeding.set(coin, stop);
  release = chartSocket().hold({ type: 'l2Book', coin, nSigFigs: null, mantissa: null }, (data) => {
    const book = parseBook(data);
    if (!book) return;
    const top = usePredictions.getState().tops[coin];
    if (topHolders.has(coin) && (!top || top.at <= (book.time || Date.now()))) usePredictions.getState().topIn(coin, { bid: book.bids[0]?.price ?? null, ask: book.asks[0]?.price ?? null, at: book.time || Date.now() });
    stop();
  });
  if (done) release();
}

/**
 * A side's top on the socket; the release lets it go, and once no one holds it, the store forgets it. `seed` — read the
 * book once while the socket is quiet; off for a No side the card prices from its Yes: the reads queue a
 * quarter of a second apart, and each a card does not need keeps another card waiting.
 */
const isPmCoin = (coin: string) => coin.startsWith('pm:');

function holdPmBook(coin: string, listener: (book: Book) => void): () => void {
  const tokenId = coin.slice(3);
  let dead = false;
  const pull = async () => {
    if (dead || !tokenId) return;
    try {
      const res = await fetch(`/api/predictions/polymarket/book?tokenId=${encodeURIComponent(tokenId)}`);
      if (!res.ok || dead) return;
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        book?: { bids: { price: number; size: number }[]; asks: { price: number; size: number }[]; bestBid: number | null; bestAsk: number | null };
      } | null;
      if (!body?.ok || !body.book || dead) return;
      const now = Date.now();
      const book: Book = {
        coin,
        time: now,
        bids: body.book.bids.map((l) => ({ price: l.price, size: l.size, orders: 1 })),
        asks: body.book.asks.map((l) => ({ price: l.price, size: l.size, orders: 1 })),
      };
      lastBooks.set(coin, book);
      listener(book);
      usePredictions.getState().topIn(coin, { bid: body.book.bestBid, ask: body.book.bestAsk, at: now });
    } catch {
      /* ignore transient book miss */
    }
  };
  void pull();
  const timer = setInterval(() => void pull(), 8_000);
  return () => {
    dead = true;
    clearInterval(timer);
  };
}

async function readPmHistory(coin: string): Promise<void> {
  const tokenId = coin.slice(3);
  const store = usePredictions.getState();
  if (!store.history[coin]) store.historyIn(coin, []);
  const now = Date.now();
  if (now - (historyRead.get(coin) ?? 0) < 5 * 60_000) return;
  historyRead.set(coin, now);
  try {
    const res = await fetch(`/api/predictions/polymarket/book?tokenId=${encodeURIComponent(tokenId)}&interval=1w`);
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as { ok?: boolean; history?: { t: number; p: number }[] } | null;
      if (body?.ok && Array.isArray(body.history) && body.history.length > 0) {
        store.historyIn(coin, body.history);
      }
    }
  } catch {
    /* ignore */
  } finally {
    store.historyDoneIn(coin);
  }
}

export function holdTop(coin: string, seeded = true): () => void {
  if (isAggCoin(coin)) return holdAggTop(coin);
  if (isPmCoin(coin)) return () => undefined;
  topHolders.set(coin, (topHolders.get(coin) ?? 0) + 1);
  const known = usePredictions.getState().tops[coin];
  if (seeded && (!known || Date.now() - known.at > SEED_STALE_MS)) seed(coin);
  const release = chartSocket().hold({ type: 'bbo', coin }, (data) => {
    const top = parseBbo(data);
    if (top) usePredictions.getState().topIn(coin, { bid: top.bid?.price ?? null, ask: top.ask?.price ?? null, at: top.time || Date.now() });
  });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    release();
    const left = (topHolders.get(coin) ?? 1) - 1;
    if (left > 0) return void topHolders.set(coin, left);
    topHolders.delete(coin);
    setTimeout(() => {
      if (!topHolders.has(coin) && !bookHeld(coin)) usePredictions.getState().topOut(coin);
    }, TOP_FORGET_MS);
  };
}

/** Whether a book of this side is held now (its top comes with it). */
const booksHeld = new Map<string, number>();
const bookHeld = (coin: string) => (booksHeld.get(coin) ?? 0) > 0;

/** Each side's last whole book while someone holds it: a second holder (the ticket beside the card) starts from it. */
const lastBooks = new Map<string, Book>();

/**
 * A side's whole book on the socket, to `listener` — at once with the one the page holds already, if another holder has
 * it (the socket sends a new holder nothing until the next push); its top goes to the store too.
 */
export function holdBook(coin: string, listener: (book: Book) => void): () => void {
  if (isAggCoin(coin)) return holdAggBook(coin, listener);
  if (isPmCoin(coin)) return holdPmBook(coin, listener);
  const kept = bookHeld(coin) ? lastBooks.get(coin) : undefined;
  booksHeld.set(coin, (booksHeld.get(coin) ?? 0) + 1);
  if (kept) listener(kept);
  const release = chartSocket().hold({ type: 'l2Book', coin, nSigFigs: null, mantissa: null }, (data) => {
    const book = parseBook(data);
    if (!book) return;
    lastBooks.set(coin, book);
    listener(book);
    usePredictions.getState().topIn(coin, { bid: book.bids[0]?.price ?? null, ask: book.asks[0]?.price ?? null, at: book.time || Date.now() });
  });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    release();
    booksHeld.set(coin, Math.max(0, (booksHeld.get(coin) ?? 1) - 1));
    if (bookHeld(coin)) return;
    /* Let go by everyone: the book is dropped — held again later, it starts from the venue's own snapshot — and the top
       is forgotten unless a row still holds it. */
    lastBooks.delete(coin);
    if (!topHolders.has(coin)) setTimeout(() => !bookHeld(coin) && !topHolders.has(coin) && usePredictions.getState().topOut(coin), TOP_FORGET_MS);
  };
}

/** A side's trades on the socket: the last one goes to the store. */
export function holdTrades(coin: string): () => void {
  if (isAggCoin(coin) || isPmCoin(coin)) return () => undefined;
  return chartSocket().hold({ type: 'trades', coin }, (data) => {
    if (!Array.isArray(data)) return;
    let newest: { price: number; at: number } | null = null;
    for (const raw of data as unknown[]) {
      const t = raw as { px?: unknown; time?: unknown } | null;
      const price = Number(t?.px);
      const at = Number(t?.time);
      if (!Number.isFinite(price) || price < 0 || price > 1 || !Number.isFinite(at)) continue;
      if (!newest || at >= newest.at) newest = { price, at };
    }
    if (newest) usePredictions.getState().lastIn(coin, newest);
  });
}

/**
 * Hourly candles' closes, 0–1, as the river's points; anything else is left out. The running candle's `T` is the end of its
 * hour, ahead of now: its point stands at `now`, or the page's own points after it would be dropped as older.
 */
export function historyOf(body: unknown, now: number = Number.POSITIVE_INFINITY): readonly HistoryPoint[] {
  if (!Array.isArray(body)) return [];
  const out: HistoryPoint[] = [];
  for (const raw of body as unknown[]) {
    const c = raw as { T?: unknown; t?: unknown; c?: unknown } | null;
    const t = Math.min(Number(c?.T ?? c?.t), now);
    const p = Number(c?.c);
    if (Number.isFinite(t) && Number.isFinite(p) && p >= 0 && p <= 1) out.push({ t, p });
  }
  return out.sort((a, b) => a.t - b.t);
}

const historyRead = new Map<string, number>();
/** A week's read that failed (a 429 after a burst of pages) is tried again this often, this many times. */
const HISTORY_RETRY_MS = 15_000;
const HISTORY_RETRIES = 3;

/** A side's week of hourly closes (once in ten minutes per side); a read that fails leaves the page's own points and is tried again. */
export async function readHistory(coin: string, retries: number = HISTORY_RETRIES): Promise<void> {
  if (isAggCoin(coin)) return readAggHistory(coin);
  if (isPmCoin(coin)) return readPmHistory(coin);
  const now = Date.now();
  const store = usePredictions.getState();
  if (!store.history[coin]) store.historyIn(coin, []);
  if (now - (historyRead.get(coin) ?? 0) < 10 * 60_000) return;
  historyRead.set(coin, now);
  try {
    const body = await info({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: now - HISTORY_DAYS * 86_400_000, endTime: now } });
    usePredictions.getState().historyIn(coin, historyOf(body, now));
    usePredictions.getState().historyDoneIn(coin);
  } catch {
    historyRead.delete(coin);
    if (retries > 0) setTimeout(() => void readHistory(coin, retries - 1), HISTORY_RETRY_MS);
    else usePredictions.getState().historyDoneIn(coin);
  }
}
