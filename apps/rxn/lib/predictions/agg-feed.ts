import * as React from 'react';
import { create } from 'zustand';
import type { Book, BookLevel } from '../book/book.ts';
import { SHELF2 } from '../network.ts';
import { aggClass, aggOutcome, aggToEvent, aggTops, type AggWireItem } from './agg-event.ts';
import { usePredictions, type HistoryPoint } from './store.ts';

/**
 * AGG's events in the Predictions tab: read from RXN's own routes (`/api/predictions/agg/*`), never from AGG
 * or a venue directly, and signed nothing.
 *
 * - **Whether at all** — `status`, once: a deployment without AGG (`reads: false`) reads nothing more, and the tab is
 *   Hyperliquid's alone, as before. Nor does a build without the second shelf (`SHELF2`): its list is never
 *   read — an AGG event a link names is still read whole for its page, and «Mine» reads what a person holds on its own.
 * - **The list** — the order the person picked (by volume, ending soonest, newest), all classes and the class picked,
 *   and what a search names; once a minute while the tab is open and the page in sight. Each card's prices come with it.
 * - **Tops** — each side held on screen (`holdAggTop`), its market's best ask and bid, at most every 15 s, one batch.
 * - **A book** (`holdAggBook`) — every 5 s while it is held; No is the complement of Yes on a two-sided market.
 * - **History** (`readAggHistory`) — a week of hourly closes, once in ten minutes.
 * - **An event opened** — read whole, every market (`readAggEvent`).
 */

const API = '/api/predictions/agg';
const LIST_EVERY_MS = 60_000;
const TOPS_EVERY_MS = 15_000;
const BOOK_EVERY_MS = 5_000;
const LIST_SIZE = 40;

const SORT_OF: Readonly<Record<string, string>> = { volume: 'volume24h', move: 'volume24h', ending: 'ending', new: 'newest' };

async function read<T>(path: string): Promise<T> {
  const res = await fetch(`${API}/${path}`, { cache: 'no-store' });
  if (!res.ok) throw Object.assign(new Error(`AGG answered ${res.status}`), { status: res.status });
  return (await res.json()) as T;
}

/** Where AGG stands here: unknown until asked, off on a deployment without it. */
let open: 'unknown' | 'off' | 'on' = 'unknown';
let asking: Promise<boolean> | null = null;
export function aggOpen(): Promise<boolean> {
  if (open !== 'unknown') return Promise.resolve(open === 'on');
  asking ??= useAggStatus
    .getState()
    .refresh()
    .then((s) => {
      if (s === null) asking = null;
      return s?.reads === true;
    });
  return asking;
}

/** Each side's market and whether it is the market's first side: what a top and a book of that side are read by. */
const sideOf = new Map<string, Readonly<{ market: string; first: boolean }>>();

function learn(items: readonly AggWireItem[]): void {
  for (const item of items) for (const m of item.event.markets) m.outcomes.forEach((o, i) => sideOf.set(`agg:${o.id}`, { market: m.id, first: i === 0 }));
}

function topsIn(items: readonly AggWireItem[]): void {
  const now = Date.now();
  const store = usePredictions.getState();
  for (const item of items) for (const [coin, top] of Object.entries(aggTops(item, now))) store.topIn(coin, top);
}

/* ------------------------------------------------------------- the list */

/** The class picked, as AGG's category slugs (`categories`, read once). */
let categories: Promise<readonly Readonly<{ slug: string; name: string }>[]> | null = null;
const categoriesOf = () => (categories ??= read<{ categories: { slug: string; name: string }[] }>('categories').then((c) => c.categories, () => ((categories = null), [])));

const listed = new Map<string, AggWireItem>();

async function readList(): Promise<void> {
  const st = usePredictions.getState();
  const sort = SORT_OF[st.sort] ?? 'volume24h';
  const asks = [`events?sort=${sort}&limit=${LIST_SIZE}`];
  if (st.pick !== 'all') {
    const slugs = (await categoriesOf()).filter((c) => aggClass(c.name) === st.pick).slice(0, 2);
    for (const c of slugs) asks.push(`events?sort=${sort}&limit=${LIST_SIZE}&category=${encodeURIComponent(c.slug)}`);
  }
  const q = st.query.trim();
  if (q.length >= 2) asks.push(`events?q=${encodeURIComponent(q.slice(0, 120))}&limit=24`);
  const pages = await Promise.all(asks.map((p) => read<{ items: AggWireItem[] }>(p).then((r) => r.items, () => null)));
  if (pages.every((p) => p === null)) return;
  /* What was read just now: only its prices go to the store — an older reading never stands as live. */
  const fresh: AggWireItem[] = [];
  for (const page of pages)
    for (const item of page ?? []) {
      listed.delete(item.event.id);
      listed.set(item.event.id, item);
      fresh.push(item);
    }
  /* The list keeps what it read lately, the newest reading of each event, at most a few hundred: the least lately read go first. */
  while (listed.size > 400) listed.delete(listed.keys().next().value!);
  learn(fresh);
  topsIn(fresh);
  /* The order AGG gave the main list — what «New» and the like keep among AGG's own. */
  const rankOf = new Map((pages[0] ?? []).map((item, i) => [item.event.id, i] as const));
  /* A card with no two-sided market to draw is left out, never drawn empty. Those read just now are stamped so: an event
     kept from an earlier read carries that read's prices, as old as `aggAt` says. */
  usePredictions.getState().aggIn(
    [...listed.values()].map((i) => aggToEvent(i, false, rankOf.get(i.event.id) ?? null)).filter((e) => e.markets.length > 0),
    fresh.map((i) => i.event.id),
  );
}

let running: { users: number; stop: () => void } | null = null;

/** AGG's list while anyone holds it — read again on its minute, and at once when the order, the class or the search changes. */
export function startAgg(): () => void {
  /* The second shelf is not listed here: nothing of AGG's list is read — only its status, once, which says the
     section's face and what «Mine» can read. */
  if (!SHELF2) {
    void aggOpen();
    return () => undefined;
  }
  if (running) running.users += 1;
  else {
    let stopped = false;
    let last = 0;
    let soon: ReturnType<typeof setTimeout> | null = null;
    /* One read at a time: a change asked for while one is out is read once it is back. */
    let busy = false;
    let again = false;
    const tick = async (force = false): Promise<void> => {
      if (stopped || document.visibilityState === 'hidden') return;
      if (busy) return void (again ||= force);
      if (!force && Date.now() - last < LIST_EVERY_MS - 500) return;
      busy = true;
      try {
        /* AGG off here, or its status unanswered: asked again on the list's minute, not every few seconds. */
        if (!(await aggOpen())) return void (last = Date.now());
        last = Date.now();
        await readList().catch(() => undefined);
      } finally {
        busy = false;
        if (again) {
          again = false;
          void tick(true);
        }
      }
    };
    void tick(true);
    const timer = setInterval(() => void tick(), 5_000);
    const off = usePredictions.subscribe((now, before) => {
      if (now.sort === before.sort && now.pick === before.pick && now.query === before.query) return;
      if (soon) clearTimeout(soon);
      soon = setTimeout(() => void tick(true), now.query !== before.query ? 450 : 0);
    });
    const seen = () => void tick();
    document.addEventListener('visibilitychange', seen);
    running = {
      users: 1,
      stop: () => {
        stopped = true;
        clearInterval(timer);
        if (soon) clearTimeout(soon);
        off();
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

/**
 * An event read whole for its page — every market still trading, priced; a link to one off the list reads it the same
 * way. `gone` only when AGG says so (no such event, or nothing left to trade); a failed read is `error`, asked again.
 */
export async function readAggEvent(id: string): Promise<'ok' | 'gone' | 'error'> {
  /* No AGG on this deployment: a link to one of its events has nothing to show here. */
  if (!(await aggOpen())) return useAggStatus.getState().status ? 'gone' : 'error';
  try {
    const { item } = await read<{ item: AggWireItem }>(`events/${encodeURIComponent(id)}`);
    const event = aggToEvent(item, true);
    if (event.markets.length === 0) return 'gone';
    learn([item]);
    topsIn([item]);
    usePredictions.getState().aggWholeIn(event);
    return 'ok';
  } catch (error) {
    const status = (error as { status?: unknown }).status;
    return status === 404 || status === 400 ? 'gone' : 'error';
  }
}

/* ------------------------------------------------------------- tops */

const topHolders = new Map<string, number>();
let topsTimer: ReturnType<typeof setTimeout> | null = null;
let topsReadAt = 0;

async function readTops(): Promise<void> {
  topsTimer = null;
  const markets = [...new Set([...topHolders.keys()].map((c) => sideOf.get(c)?.market).filter((m): m is string => typeof m === 'string'))].slice(0, 50);
  if (markets.length === 0 || document.visibilityState === 'hidden') return;
  topsReadAt = Date.now();
  try {
    const { outcomes } = await read<{ outcomes: Record<string, { buy: number | null; sell: number | null }> }>(`prices?markets=${markets.map(encodeURIComponent).join(',')}`);
    const store = usePredictions.getState();
    for (const [id, p] of Object.entries(outcomes)) if (topHolders.has(`agg:${id}`)) store.topIn(`agg:${id}`, { bid: p.sell, ask: p.buy, at: Date.now() });
  } catch {
    /* The last tops stand; the next round reads again. */
  }
  await readBareBooks(markets);
}

/** How many markets a round reads whole where nothing priced them: the cards on screen, never the whole list. */
const BOOKS_A_ROUND = 8;

/**
 * A market held on screen that the list and the batch priced nothing for — AGG states no top of its own venue — while
 * the event's book has one (AGG's levels across every matched venue, as the event's page reads them, `holdAggBook`):
 * its sides' tops from that book, so a card shows the price its event does, never a dash beside it.
 * At most `BOOKS_A_ROUND` books a round; a read that fails leaves the card as it was.
 */
async function readBareBooks(markets: readonly string[]): Promise<void> {
  const tops = usePredictions.getState().tops;
  const coinsOf = new Map<string, { yes?: string; no?: string }>();
  for (const coin of topHolders.keys()) {
    const side = sideOf.get(coin);
    if (!side) continue;
    const held = coinsOf.get(side.market) ?? {};
    held[side.first ? 'yes' : 'no'] = coin;
    coinsOf.set(side.market, held);
  }
  const priced = (coin: string | undefined) => coin !== undefined && (tops[coin]?.ask != null || tops[coin]?.bid != null);
  const bare = markets.filter((m) => {
    const held = coinsOf.get(m);
    return held !== undefined && !priced(held.yes) && !priced(held.no);
  });
  await Promise.all(
    bare.slice(0, BOOKS_A_ROUND).map(async (market) => {
      try {
        const { book } = await readBook(market);
        const held = coinsOf.get(market)!;
        const store = usePredictions.getState();
        const at = Date.now();
        if (held.yes && (book.yes.bids.length > 0 || book.yes.asks.length > 0)) store.topIn(held.yes, { bid: book.yes.bids[0]?.price ?? null, ask: book.yes.asks[0]?.price ?? null, at });
        if (held.no && (book.no.bids.length > 0 || book.no.asks.length > 0)) store.topIn(held.no, { bid: book.no.bids[0]?.price ?? null, ask: book.no.asks[0]?.price ?? null, at });
      } catch {
        /* The card stands as it was; the next round asks again. */
      }
    }),
  );
}

function scheduleTops(): void {
  if (topsTimer || topHolders.size === 0) return;
  topsTimer = setTimeout(() => void readTops().finally(scheduleTops), Math.max(250, TOPS_EVERY_MS - (Date.now() - topsReadAt)));
}

/** A side's top while it is held, read with the others in one batch; the last to let go forgets it after a while. */
export function holdAggTop(coin: string): () => void {
  topHolders.set(coin, (topHolders.get(coin) ?? 0) + 1);
  if (!usePredictions.getState().tops[coin] && !topsTimer) topsTimer = setTimeout(() => void readTops().finally(scheduleTops), 250);
  else scheduleTops();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (topHolders.get(coin) ?? 1) - 1;
    if (left > 0) return void topHolders.set(coin, left);
    topHolders.delete(coin);
    setTimeout(() => !topHolders.has(coin) && usePredictions.getState().topOut(coin), 10_000);
  };
}

/* ------------------------------------------------------------- books and history */

type WireLevel = Readonly<{ price: number; size: number }>;
const levels = (side: readonly WireLevel[]): BookLevel[] => side.map((l) => ({ price: l.price, size: l.size, orders: 0 }));

type WireBook = Readonly<{ book: { yes: { bids: WireLevel[]; asks: WireLevel[] }; no: { bids: WireLevel[]; asks: WireLevel[] } } }>;
/** One read of a market's book serves both its sides held at once (Yes and No on the page): kept two seconds. */
const bookReads = new Map<string, Readonly<{ at: number; read: Promise<WireBook> }>>();
function readBook(market: string): Promise<WireBook> {
  const hit = bookReads.get(market);
  if (hit && Date.now() - hit.at < 2_000) return hit.read;
  const read_ = read<WireBook>(`book?market=${encodeURIComponent(market)}&binary=1`);
  bookReads.set(market, { at: Date.now(), read: read_ });
  read_.catch(() => bookReads.delete(market));
  if (bookReads.size > 50) for (const [k, v] of bookReads) if (Date.now() - v.at > 2_000) bookReads.delete(k);
  return read_;
}

/** A side's book across its venues every few seconds while it is held; its top goes to the store too. */
export function holdAggBook(coin: string, listener: (book: Book) => void): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const tick = async () => {
    const side = sideOf.get(coin);
    if (stopped) return;
    if (side && document.visibilityState !== 'hidden') {
      try {
        const { book } = await readBook(side.market);
        const own = side.first ? book.yes : book.no;
        const out: Book = { coin, time: Date.now(), bids: levels(own.bids), asks: levels(own.asks) };
        if (!stopped) {
          listener(out);
          usePredictions.getState().topIn(coin, { bid: out.bids[0]?.price ?? null, ask: out.asks[0]?.price ?? null, at: out.time });
        }
      } catch {
        /* The last book stands until the next read. */
      }
    }
    if (!stopped) timer = setTimeout(() => void tick(), BOOK_EVERY_MS);
  };
  void tick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

const historyRead = new Map<string, number>();

/** A side's week of hourly closes, once in ten minutes; the chart's «on its way» ends either way. */
export async function readAggHistory(coin: string): Promise<void> {
  const now = Date.now();
  const store = usePredictions.getState();
  if (!store.history[coin]) store.historyIn(coin, []);
  if (now - (historyRead.get(coin) ?? 0) < 10 * 60_000) return;
  historyRead.set(coin, now);
  try {
    const { points } = await read<{ points: HistoryPoint[] }>(`chart?outcome=${encodeURIComponent(aggOutcome(coin))}`);
    usePredictions.getState().historyIn(coin, points.filter((p) => Number.isFinite(p.t) && p.p >= 0 && p.p <= 1).sort((a, b) => a.t - b.t));
  } catch {
    historyRead.delete(coin);
  } finally {
    usePredictions.getState().historyDoneIn(coin);
  }
}

/* ------------------------------------------------------------- status */

/**
 * What `status` says, as the ticket reads it: which parts are open here and the wallet signed in, if any — and whether
 * the deployment draws the clean Predictions tab (`v2`, `RXN_PREDICTIONS2`).
 */
export type AggStatus = Readonly<{ reads: boolean; account: boolean; trading: boolean; venues: readonly string[]; maxOrderUsd: number | null; wallet: string | null; v2?: boolean; selfCustody?: boolean; feeBips?: number }>;

export const useAggStatus = create<{ status: AggStatus | null; refresh: () => Promise<AggStatus | null> }>((set) => ({
  status: null,
  refresh: async () => {
    try {
      const status = await read<AggStatus>('status');
      open = status.reads ? 'on' : 'off';
      set({ status });
      return status;
    } catch {
      return null;
    }
  },
}));

/**
 * What the server said of the page's face before the status answered: the section's own page is drawn by the
 * server, and its first face is the one the status will confirm — never the old face for a moment, then the clean one.
 */
let face: React.Context<boolean | null> | null = null;
/* Made on its first use, in a component: the server's own modules read this file too, where React draws nothing. */
export const firstFace = (): React.Context<boolean | null> => (face ??= React.createContext<boolean | null>(null));

/** Whether the tab draws its clean face: the status's word once it answers, the server's until then, else off. */
export const usePredictions2 = (): boolean => {
  const said = useAggStatus((st) => (st.status ? st.status.v2 === true : null));
  const first = React.useContext(firstFace());
  return said ?? first ?? false;
};

/**
 * The Predictions balance at AGG the account line last read (`AggTrade`), for the wallet signed in: what the ticket's
 * quick sums are cut to. Null until read, and for no wallet.
 */
export const useAggBalance = create<{ wallet: string | null; usd: number | null; set: (wallet: string | null, usd: number | null) => void }>((set) => ({
  wallet: null,
  usd: null,
  set: (wallet, usd) => set({ wallet, usd }),
}));
