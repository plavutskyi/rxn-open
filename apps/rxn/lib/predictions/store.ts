import * as React from 'react';
import type { UseBoundStore } from 'zustand';
import { createStore, type StateCreator, type StoreApi } from 'zustand/vanilla';
import { chanceOf, chanceRank, dayChance, type Chance } from './chance.ts';
import { eventsOf, type OutcomeCtx, type OutcomeMeta, type PredictionEvent, type PredictionMarket, type Template } from './hip4.ts';
import { ENGLISH, type Words } from './words.ts';

/**
 * The Predictions tab's state: the venue's list of outcomes and its templates, spot's day of every `#` side,
 * the top of each side's book the page holds (`bbo`), the last trade seen, each event's history of chances — and what
 * the person picked: the class, the search, the order, the event open, its outcome and side. Reads only; the ticket's
 * trade is trading code (`lib/trading/`).
 */

export type Top = Readonly<{ bid: number | null; ask: number | null; at: number }>;
export type Last = Readonly<{ price: number; at: number }>;
export type HistoryPoint = Readonly<{ t: number; p: number; bid?: number | null; ask?: number | null }>;

export type Sort = 'volume' | 'move' | 'ending' | 'new';
/** The boards of the tab — plus Screener, Ladder bot, and Journal where the build has them. */
export type Board = 'markets' | 'fast' | 'screener' | 'radar' | 'bot' | 'journal';
/** The orders, by id: their names are the page's words (`sorts.<id>` in the dictionary). */
export const SORTS: readonly Readonly<{ id: Sort }>[] = [{ id: 'volume' }, { id: 'move' }, { id: 'ending' }, { id: 'new' }];

/**
 * The views over every class: the busiest, the contests in play, those ending soonest, the newest, and those the
 * person saved in this browser. Each picks its own order; the order can still be changed.
 */
/** `mine` — what the person holds (the clean tab only): a list of its own, never a filter of the grid. */
export type View = 'trending' | 'live' | 'ending' | 'new' | 'saved' | 'mine';
export const VIEWS: readonly Readonly<{ id: View; sort: Sort }>[] = [
  { id: 'trending', sort: 'volume' },
  { id: 'live', sort: 'volume' },
  { id: 'ending', sort: 'ending' },
  { id: 'new', sort: 'new' },
  { id: 'saved', sort: 'volume' },
];

/** The events saved in this browser: a convenience of this device only, read and written in a try. */
export const SAVED_KEY = 'rxn.predictions.saved.v1';
function readSaved(): ReadonlySet<string> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SAVED_KEY);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(ids) ? ids.filter((v): v is string => typeof v === 'string').slice(0, 500) : []);
  } catch {
    return new Set();
  }
}

type State = {
  /** The list: before its first answer, answered once at least, or never answered. Not how fresh its prices are — `dayAt`, `aggAt`. */
  status: 'loading' | 'live' | 'down';
  /**
   * When the venue's day — the prices Hyperliquid's events carry on the list (`ctxs`) — last answered (ms); null, never. A
   * read that fails later leaves the last prices standing: this says how old they are (`pricedAt`).
   */
  dayAt: number | null;
  /** When each AGG event's prices last answered (ms), by the event's id: its list's read, or the event read whole. */
  aggAt: Readonly<Record<string, number>>;
  meta: OutcomeMeta | null;
  templates: ReadonlyMap<string, Template>;
  ctxs: ReadonlyMap<string, OutcomeCtx>;
  /** Every event the tab shows: Hyperliquid's own (`hip`), direct Polymarket V2 (`pm`), then AGG's (`aggList`). */
  events: readonly PredictionEvent[];
  hip: readonly PredictionEvent[];
  pm: readonly PredictionEvent[];
  venueFilter: 'all' | 'hl' | 'pm';
  aggList: readonly PredictionEvent[];
  aggWhole: Readonly<Record<string, PredictionEvent>>;
  tops: Readonly<Record<string, Top>>;
  lasts: Readonly<Record<string, Last>>;
  history: Readonly<Record<string, readonly HistoryPoint[]>>;
  /** The sides whose week the venue has answered for, or given up on: until then a chart is still on its way. */
  historyDone: Readonly<Record<string, true>>;
  pick: string;
  /** Within Sports, the sport picked (`sportScene`: «soccer», «basketball»…), or «all». */
  sub: string;
  view: View;
  /** The board: every market as cards, Fast — the short price questions by market — or the odds radar. */
  board: Board;
  saved: ReadonlySet<string>;
  query: string;
  sort: Sort;
  /** The event open on the card; its outcome (`leg`, an index in its markets) and the ticket's side. */
  open: string | null;
  leg: number;
  side: 0 | 1;
  /**
   * The outcome is the person's choice, or settled on the likeliest once every outcome's book was read. Until
   * then a question's card and ticket stand on the likeliest as the list does — a pick made before the books answered
   * would show «No change 26%» on the card beside «73% Increase» in the list.
   */
  picked: boolean;
  /** The ticket asked for from a side's button: on a phone, its sheet opens over the event's page. */
  sheet: boolean;
  /** A side whose shares the person asked to sell from «Mine»: the ticket opens on Sell, all of them. */
  sellAsk: string | null;
  /** The ticket in sight is on Sell: its title says so. */
  selling: boolean;
  /** The buy dollar amount currently entered in the ticket: synced to Event Breakdown so costs match live. */
  ticketUsd: number | null;
  /** An event id sent from an Event Page or Screener to pre-select inside the Ladder bot board. */
  ladderTarget: string | null;
  /**
   * The outcome a link from elsewhere in the tab asked for (the radar): its event and the coin of its Yes, kept
   * until the event is read whole and its outcome found (`wantedLeg`) — an AGG event's card holds its lead market only.
   * `held` — a link to a side the person holds (the portfolio): `coin` is that side's own, Yes or No, and its
   * ticket opens on it.
   */
  want: Readonly<{ event: string; coin: string; label?: string | null; held?: boolean }> | null;
  setWant(want: State['want']): void;
  /** The list, and the day's prices with it — `ctxs` null where the day did not answer: the last day's stand, as old as `dayAt` says. */
  listIn(meta: OutcomeMeta, ctxs: ReadonlyMap<string, OutcomeCtx> | null, readAt?: number): void;
  /** Direct Polymarket V2 events (`RXN_PREDICT_POLYMARKET`). */
  setPm(list: readonly PredictionEvent[]): void;
  /** Seed top-of-book prices for direct Polymarket tokens (`pm:<tokenId>`). */
  seedPmTops(patch: Readonly<Record<string, Readonly<{ bid: number | null; ask: number | null }>>>): void;
  setVenueFilter(filter: 'all' | 'hl' | 'pm'): void;
  /** AGG's list, as its cards (`agg-feed.ts`); `read` — the ids whose prices this read brought (all of them by default). */
  aggIn(list: readonly PredictionEvent[], read?: readonly string[], readAt?: number): void;
  /** An AGG event read whole — every market — for its page. */
  aggWholeIn(event: PredictionEvent, readAt?: number): void;
  templatesIn(templates: ReadonlyMap<string, Template>): void;
  setStatus(status: State['status']): void;
  topIn(coin: string, top: Top): void;
  /** No one holds this side's top any more: forgotten, so it is never shown later as if live. */
  topOut(coin: string): void;
  lastIn(coin: string, last: Last): void;
  historyIn(coin: string, points: readonly HistoryPoint[]): void;
  historyDoneIn(coin: string): void;
  setPick(pick: string): void;
  setSub(sub: string): void;
  setView(view: View): void;
  setBoard(board: Board): void;
  /** An event saved, or no longer: kept in this browser. */
  toggleSaved(id: string): void;
  setQuery(query: string): void;
  setSort(sort: Sort): void;
  /**
   * Opens an event on `leg` (0 by default): a choice when `chosen` (by default, whenever a leg is named); otherwise the
   * list's likeliest, to be settled once the books answer.
   */
  openEvent(id: string | null, leg?: number, side?: 0 | 1, chosen?: boolean): void;
  /** A side pressed on a card or a row: the event open on that outcome and side, its ticket asked for. */
  openTicket(id: string, leg: number, side: 0 | 1): void;
  askSell(coin: string | null): void;
  setSelling(selling: boolean): void;
  setTicketUsd(usd: number | null): void;
  openLadderFor(eventId: string): void;
  clearLadderTarget(): void;
  setSheet(sheet: boolean): void;
  setLeg(leg: number): void;
  /** The likeliest outcome, once its books are read: the pick, settled — only while nothing was chosen or touched. */
  settleLeg(leg: number): void;
  setSide(side: 0 | 1): void;
  /** The ticket was touched — an amount typed, a review opened: the outcome stays where it is from now on. */
  hold(): void;
};

/** Hyperliquid's events, then direct Polymarket V2, then AGG's list — an event read whole in place of its card. */
function joined(
  hip: readonly PredictionEvent[],
  pm: readonly PredictionEvent[],
  aggList: readonly PredictionEvent[],
  aggWhole: Readonly<Record<string, PredictionEvent>>,
): readonly PredictionEvent[] {
  const base = pm.length > 0 ? [...hip, ...pm] : hip;
  if (aggList.length === 0 && Object.keys(aggWhole).length === 0) return base;
  const listed = new Set(aggList.map((e) => e.id));
  return [...base, ...aggList.map((e) => aggWhole[e.id] ?? e), ...Object.values(aggWhole).filter((e) => !listed.has(e.id))];
}

/**
 * By volume, Hyperliquid's events and AGG's take turns: AGG's volume is a market's whole life across its
 * venues, Hyperliquid's the day's — on one scale the one would bury the other. Each keeps its own order.
 */
function alternate(events: readonly PredictionEvent[]): readonly PredictionEvent[] {
  const hip = events.filter((e) => !e.agg);
  const agg = events.filter((e) => e.agg);
  if (hip.length === 0 || agg.length === 0) return events;
  const out: PredictionEvent[] = [];
  for (let i = 0; i < Math.max(hip.length, agg.length); i += 1) {
    if (hip[i]) out.push(hip[i]!);
    if (agg[i]) out.push(agg[i]!);
  }
  return out;
}

/** A live chance keeps this many points of its own between the venue's hourly candles. */
const LIVE_POINTS = 240;

/** The store's state: what every reader of the section holds, as `usePredictions.getState()` gives it. */
export type PredictionsState = State;

const initial: StateCreator<State> = (set, get) => ({
  status: 'loading',
  dayAt: null,
  aggAt: {},
  meta: null,
  templates: new Map(),
  ctxs: new Map(),
  events: [],
  hip: [],
  pm: [],
  venueFilter: 'all',
  aggList: [],
  aggWhole: {},
  tops: {},
  lasts: {},
  history: {},
  historyDone: {},
  pick: 'all',
  sub: 'all',
  view: 'trending',
  board: 'markets',
  saved: readSaved(),
  query: '',
  sort: 'volume',
  open: null,
  leg: 0,
  side: 0,
  picked: false,
  sheet: false,
  sellAsk: null,
  selling: false,
  ticketUsd: null,
  ladderTarget: null,
  listIn: (meta, ctxs, readAt = Date.now()) => {
    const now = get();
    const day = ctxs ?? now.ctxs;
    const hip = eventsOf(meta, day, {}, now.templates);
    set({ meta, ctxs: day, hip, events: joined(hip, now.pm, now.aggList, now.aggWhole), status: 'live', ...(ctxs ? { dayAt: readAt } : null) });
  },
  templatesIn: (templates) => {
    const now = get();
    const hip = now.meta ? eventsOf(now.meta, now.ctxs, {}, templates) : now.hip;
    set({ templates, hip, events: joined(hip, now.pm, now.aggList, now.aggWhole) });
  },
  setPm: (pm) => {
    const now = get();
    set({ pm, events: joined(now.hip, pm, now.aggList, now.aggWhole) });
  },
  seedPmTops: (patch) => {
    const at = Date.now();
    const next = { ...get().tops };
    let changed = false;
    for (const [coin, t] of Object.entries(patch)) {
      const prev = next[coin];
      if (prev && prev.bid === t.bid && prev.ask === t.ask) continue;
      next[coin] = { bid: t.bid, ask: t.ask, at };
      changed = true;
    }
    if (changed) set({ tops: next });
  },
  setVenueFilter: (venueFilter) => set({ venueFilter }),
  aggIn: (aggList, read = aggList.map((e) => e.id), readAt = Date.now()) => {
    const now = get();
    const aggAt = { ...now.aggAt };
    for (const id of read) aggAt[id] = readAt;
    set({ aggList, aggAt, events: joined(now.hip, now.pm, aggList, now.aggWhole) });
  },
  aggWholeIn: (event, readAt = Date.now()) => {
    const now = get();
    const before = now.events.find((e) => e.id === event.id);
    /* Its place in AGG's order stays its card's: opened, it does not drop to the end of «New». */
    const kept = before?.agg && event.agg ? { ...event, agg: { ...event.agg, rank: before.agg.rank ?? event.agg.rank ?? null } } : event;
    const aggWhole = { ...now.aggWhole, [event.id]: kept };
    /* The event open stays on the outcome chosen on its card: the card's lead market, found again among them all; gone (it stopped trading), the choice is the page's again. */
    let leg = now.leg;
    let picked = now.picked;
    if (now.open === event.id) {
      const coin = before?.markets[Math.min(now.leg, before.markets.length - 1)]?.yes.coin;
      const at = coin ? event.markets.findIndex((m) => m.yes.coin === coin) : -1;
      leg = at >= 0 ? at : 0;
      if (at < 0) picked = false;
    }
    set({ aggWhole, aggAt: { ...now.aggAt, [event.id]: readAt }, events: joined(now.hip, now.pm, now.aggList, aggWhole), leg, picked });
  },
  setStatus: (status) => {
    if (get().status !== status) set({ status });
  },
  topIn: (coin, top) => {
    const before = get().tops[coin];
    if (before && before.bid === top.bid && before.ask === top.ask) return;
    set({ tops: { ...get().tops, [coin]: top } });
    /* The open event's chance as it moves: a point of its own, so the river runs between the venue's candles. */
    const chance = chanceOf(top);
    if (chance.kind !== 'mid') return;
    const points = get().history[coin];
    if (!points) return;
    const last = points.at(-1);
    if (last && top.at - last.t < 5_000 && Math.abs(last.p - chance.p) < 0.0005) return;
    set({ history: { ...get().history, [coin]: [...points, { t: top.at, p: chance.p, bid: top.bid, ask: top.ask }].slice(-LIVE_POINTS * 4) } });
  },
  topOut: (coin) => {
    if (!(coin in get().tops)) return;
    const { [coin]: _, ...rest } = get().tops;
    set({ tops: rest });
  },
  lastIn: (coin, last) => set({ lasts: { ...get().lasts, [coin]: last } }),
  historyIn: (coin, points) => {
    /* The venue's candles first, then what this page saw after the last of them. */
    const live = (get().history[coin] ?? []).filter((p) => p.t > (points.at(-1)?.t ?? 0)).slice(-LIVE_POINTS);
    set({ history: { ...get().history, [coin]: [...points, ...live] } });
  },
  historyDoneIn: (coin) => {
    if (!get().historyDone[coin]) set({ historyDone: { ...get().historyDone, [coin]: true } });
  },
  setPick: (pick) => set({ pick, sub: 'all' }),
  setSub: (sub) => set({ sub }),
  setBoard: (board) => set({ board }),
  setView: (view) => set({ view, sort: VIEWS.find((v) => v.id === view)?.sort ?? 'volume' }),
  toggleSaved: (id) => {
    const saved = new Set(get().saved);
    if (!saved.delete(id)) saved.add(id);
    set({ saved });
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify([...saved]));
    } catch {
      /* A browser that keeps nothing: saved for this visit only. */
    }
  },
  setQuery: (query) => set({ query }),
  setSort: (sort) => set({ sort }),
  openEvent: (open, leg, side = 0, chosen = leg !== undefined) => set({ open, leg: leg ?? 0, side, picked: chosen, sheet: false, want: get().want?.event === open ? get().want : null }),
  want: null,
  setWant: (want) => set({ want }),
  openTicket: (open, leg, side) => set({ open, leg, side, picked: true, sheet: true }),
  setSheet: (sheet) => set({ sheet }),
  askSell: (sellAsk) => set({ sellAsk }),
  setSelling: (selling) => set({ selling }),
  setTicketUsd: (ticketUsd) => {
    const clean = ticketUsd !== null && Number.isFinite(ticketUsd) && ticketUsd > 0 ? ticketUsd : null;
    if (get().ticketUsd !== clean) set({ ticketUsd: clean });
  },
  openLadderFor: (eventId) => set({ ladderTarget: eventId, open: null, sheet: false, board: 'bot' }),
  clearLadderTarget: () => {
    if (get().ladderTarget !== null) set({ ladderTarget: null });
  },
  setLeg: (leg) => set({ leg, picked: true }),
  settleLeg: (leg) => {
    if (!get().picked) set({ leg, picked: true });
  },
  hold: () => {
    if (!get().picked) set({ picked: true });
  },
  /* A side pressed is a choice of the outcome it stands on: the pick settles there. */
  setSide: (side) => set({ side, picked: true }),
});

const api = createStore<State>()(initial);

/**
 * The first screen a page was drawn from: the section's own page draws its cards on the server from a list it
 * read there, and the browser takes that same drawing over. While the server draws and while the browser takes the page
 * over, the section's readers read this state — not the store's state at its creation, as zustand's own hook would, and
 * not the store as it stands, which other parts of the page may have moved meanwhile. Anywhere it is not given — the
 * terminal's tab, drawn in the browser alone — the store reads as it always did.
 */
let first: React.Context<State | null> | null = null;
/* Made on its first use, in a component: the server's own modules read this store too, where React draws nothing. */
export const predictionsFirst = (): React.Context<State | null> => (first ??= React.createContext<State | null>(null));

/** A state of the section drawn from a list read elsewhere, the store itself untouched (`predictionsFirst`). */
export function stateFrom(seed: (state: State) => void): State {
  const drawn = createStore<State>()(initial);
  seed(drawn.getState());
  return drawn.getState();
}

const whole = (state: State) => state;

function useBound(): State;
function useBound<U>(selector: (state: State) => U): U;
function useBound<U>(selector: (state: State) => U = whole as (state: State) => U): U {
  const drawn = React.useContext(predictionsFirst());
  const slice = React.useSyncExternalStore(
    api.subscribe,
    () => selector(api.getState()),
    () => selector(drawn ?? api.getInitialState()),
  );
  React.useDebugValue(slice);
  return slice;
}

export const usePredictions: UseBoundStore<StoreApi<State>> = Object.assign(useBound, api);

/** A side's chance now, by the one rule (`chance.ts`): its book's top, else the last trade seen. */
export function chanceFor(state: Pick<State, 'tops' | 'lasts'>, coin: string): Chance {
  const top = state.tops[coin];
  const last = state.lasts[coin];
  return chanceOf({ bid: top?.bid ?? null, ask: top?.ask ?? null, last: last?.price ?? null, lastAt: last?.at ?? null });
}

/**
 * The top of an outcome's one book (the ticket's merged book): Yes and No trade on one book, so Yes is bid at its
 * own best bid or at 1 − the best No ask, whichever is higher, and asked at its own best ask or at 1 − the best No bid,
 * whichever is lower. The chance and the buttons read this one top: never «Chance: Thin» beside
 * «Up 99.0¢ / Down 4.1¢». A side whose top is not held reads from the other's alone.
 */
export function mergedTop(tops: Readonly<Record<string, Top>>, market: PredictionMarket): Readonly<{ bid: number | null; ask: number | null }> {
  const yes = tops[market.yes.coin];
  const no = tops[market.no.coin];
  const flip = (p: number | null | undefined) => (p != null ? Math.round((1 - p) * 100_000) / 100_000 : null);
  const best = (own: number | null | undefined, mirrored: number | null, pick: (a: number, b: number) => number) => (own != null && mirrored !== null ? pick(own, mirrored) : (own ?? mirrored));
  return { bid: best(yes?.bid, flip(no?.ask), Math.max), ask: best(yes?.ask, flip(no?.bid), Math.min) };
}

/** An outcome's chance now, by the one rule (`chance.ts`): its one book's top (`mergedTop`), else the last trade seen. */
export function marketChance(state: Pick<State, 'tops' | 'lasts'>, market: PredictionMarket): Chance {
  const top = mergedTop(state.tops, market);
  const last = state.lasts[market.yes.coin];
  return chanceOf({ bid: top.bid, ask: top.ask, last: last?.price ?? null, lastAt: last?.at ?? null });
}

/**
 * A chance for the list: the outcome's own (`marketChance`), else — before its book answers — the venue's middle
 * from the day's contexts (a minute old at most): never a dash where the venue has a price.
 */
export function listChance(state: Pick<State, 'tops' | 'lasts'>, market: PredictionMarket): Chance {
  const own = marketChance(state, market);
  return own.kind === 'none' ? dayChance(market.mid) : own;
}

/**
 * When the prices an event carries on the list last answered (ms), or null — never: Hyperliquid's day for its own events,
 * AGG's read of it for AGG's. A read that fails leaves the last prices in place; this is how old they are.
 */
export function pricedAt(state: Pick<State, 'dayAt' | 'aggAt'>, event: Pick<PredictionEvent, 'id' | 'agg'>): number | null {
  return event.agg ? (state.aggAt[event.id] ?? null) : state.dayAt;
}

/** The classes in one order everywhere: where the money is first; a class the venue adds later after them. */
export const CLASS_ORDER: readonly string[] = ['sports', 'economics', 'crypto', 'markets', 'politics', 'technology', 'culture', 'other'];

/** The classes as the events carry them, in `CLASS_ORDER`, each with its count — only those with an event. */
export function classesOf(events: readonly PredictionEvent[]): readonly Readonly<{ id: string; count: number }>[] {
  const counts = new Map<string, number>();
  for (const e of events) counts.set(e.cls, (counts.get(e.cls) ?? 0) + 1);
  const rank = (id: string) => (CLASS_ORDER.includes(id) ? CLASS_ORDER.indexOf(id) : CLASS_ORDER.length);
  return [...counts.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
}

/**
 * Whether an event has a book to show: one of its outcomes is quoted on both sides or traded in the day, as
 * spot's contexts say it. An event without one has no chance to read and nothing to trade at — the list leaves it out.
 */
export function hasBook(event: PredictionEvent): boolean {
  return event.markets.some((m) => !m.fallback && (m.mid !== null || (m.volume ?? 0) > 0));
}

/**
 * Whether the list prices an event at all: one of its named outcomes has a middle in the venue's day — AGG's
 * chance for an AGG event. Read off the list, not the socket: a card does not jump while its tops come.
 */
export function listPriced(event: PredictionEvent): boolean {
  return event.markets.some((m) => !m.fallback && m.mid !== null);
}

/** The cards in the order given, those the list prices nothing for after the rest: a card of no price is never among the first. */
export function pricedFirst(events: readonly PredictionEvent[]): readonly PredictionEvent[] {
  const priced = events.filter(listPriced);
  return priced.length === events.length ? events : [...priced, ...events.filter((e) => !listPriced(e))];
}

/**
 * The likeliest outcome of a question once every named outcome's book has answered, or null while one has not: the pick
 * the card settles on (`settleLeg`). A lone outcome has nothing to settle.
 */
export function settledLead(event: PredictionEvent, state: Pick<State, 'tops' | 'lasts'>): number | null {
  if (event.kind !== 'multi' || !event.markets.every((m) => m.fallback || state.tops[m.yes.coin] !== undefined || state.lasts[m.yes.coin] !== undefined)) return null;
  return rankedMarkets(event, state)[0]?.index ?? null;
}

/**
 * The events the list shows: the class picked, the search over the title, the words under it and the outcomes' names;
 * the order picked — the day's volume, the soonest moment (a contest's start, else its result; none last), or the newest
 * outcome on the list.
 */
export function shownEvents(
  events: readonly PredictionEvent[],
  pick: string,
  query: string,
  sort: Sort,
  now: number,
  more: Readonly<{ view?: View; sub?: string; saved?: ReadonlySet<string>; sportOf?: (e: PredictionEvent) => string }> = {},
): readonly PredictionEvent[] {
  const q = query.trim().toLowerCase();
  const { view = 'trending', sub = 'all', saved = new Set<string>(), sportOf } = more;
  const inView = (e: PredictionEvent) => (view === 'live' ? isLive(e, now) : view === 'saved' ? saved.has(e.id) : view === 'ending' ? e.closesAt !== null && e.closesAt > now : true);
  const out = events.filter(
    (e) =>
      (pick === 'all' || e.cls === pick) &&
      (sub === 'all' || !sportOf || sportOf(e) === sub) &&
      inView(e) &&
      (q === '' || [e.title, e.subtitle ?? '', ...e.markets.flatMap((m) => [m.label, m.yes.label, m.no.label])].some((t) => t.toLowerCase().includes(q))),
  );
  /* An AGG event's newness is its place in AGG's own order; a HIP-4 one's, its outcome's number. */
  const newest = (e: PredictionEvent) => (e.agg ? -(e.agg.rank ?? Number.MAX_SAFE_INTEGER) : Math.max(...e.markets.map((m) => m.outcome)));
  /* The soonest first; then those past their time and settling; then those with no time. */
  const left = (e: PredictionEvent) => {
    const at = e.startsAt !== null && e.startsAt > now ? e.startsAt : e.closesAt;
    return at === null ? Number.MAX_SAFE_INTEGER : at < now ? Number.MAX_SAFE_INTEGER - 1 : at;
  };
  const sorted = [...out].sort(
    (a, b) =>
      (sort === 'volume' ? (b.volume ?? -1) - (a.volume ?? -1) : sort === 'move' ? dayMove(b) - dayMove(a) : sort === 'ending' ? left(a) - left(b) : newest(b) - newest(a)) || a.title.localeCompare(b.title),
  );
  return sort === 'volume' || sort === 'new' ? alternate(sorted) : sorted;
}

/** A contest in play: started, its result not yet due. */
export function isLive(event: Pick<PredictionEvent, 'startsAt' | 'closesAt'>, now: number): boolean {
  return event.startsAt !== null && event.startsAt <= now && (event.closesAt === null || event.closesAt > now);
}

/** How far an event moved in the day: its outcomes' largest move of the venue's middle against a day ago, 0–1. */
export function dayMove(event: Pick<PredictionEvent, 'markets'>): number {
  let most = 0;
  for (const m of event.markets) if (m.mid !== null && m.prevDay !== null && m.prevDay > 0) most = Math.max(most, Math.abs(m.mid - m.prevDay));
  return most;
}

/**
 * An event's outcomes by their chance now, the likeliest first — «Other» last; those with no chance keep their order.
 * `day` — the list's reading (`listChance`), so its row names the same likeliest outcome before the books answer.
 */
export function rankedMarkets(event: PredictionEvent, state: Pick<State, 'tops' | 'lasts'>, day = false) {
  return event.markets
    .map((market, index) => ({ market, index, chance: day ? listChance(state, market) : marketChance(state, market) }))
    .sort((a, b) => Number(a.market.fallback) - Number(b.market.fallback) || (chanceRank(b.chance) ?? -1) - (chanceRank(a.chance) ?? -1) || a.index - b.index);
}

/**
 * Whether a ranked outcome is one to show and take: every named one; «Other» only where someone quotes or traded
 * it, by the list's reading — one rule for the card's outcomes and the ticket's choice, never a dead row.
 */
export const takeable = (ranked: Readonly<{ market: PredictionMarket; chance: Chance }>): boolean => !ranked.market.fallback || ranked.chance.kind !== 'none';

/**
 * When an event's next moment is, in a few words. A contest's `closesAt` is its last day to settle, a week off: what a
 * person watches for is its start, then «Started» until the result.
 */
export function whenWords(event: Pick<PredictionEvent, 'startsAt' | 'closesAt'>, now: number, w: Words = ENGLISH): string {
  if (event.startsAt === null) return untilWords(event.closesAt, now, w);
  if (event.startsAt > now) return untilWords(event.startsAt, now, w);
  return event.closesAt !== null && event.closesAt <= now ? w.t('time.settling') : w.t('time.started');
}

/** How long until an event's result, in a few words: «in 4h 12m», «in 3d», «Nov 2» far off («Nov 8, 2028» in another year); «Settling» once past. */
export function untilWords(at: number | null, now: number, { t, f }: Words = ENGLISH): string {
  if (at === null) return '—';
  const ms = at - now;
  if (ms <= 0) return t('time.settling');
  const m = Math.floor(ms / 60_000);
  if (m < 60) return t('time.inMinutes', { m: Math.max(1, m) });
  const h = Math.floor(m / 60);
  if (h < 24) return t('time.inHours', { h, m: m % 60 });
  const d = Math.floor(h / 24);
  if (d < 14) return t('time.inDays', { d });
  return f.date(at, dayOf(at, now));
}

/** A day far off in the reader's words: «Nov 2», and the year too once it is not this one («Nov 8, 2028»). */
function dayOf(at: number | Date, now: number): Intl.DateTimeFormatOptions {
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' };
}

/**
 * An event's time in a card's words: «Live» while a contest is in play; «Starts 20:00» today, «Starts Nov 4»
 * later; «Ends in 2h 14m» until its result; «Settling» once past.
 */
export function timeWords(event: Pick<PredictionEvent, 'startsAt' | 'closesAt'>, now: number, w: Words = ENGLISH): string {
  if (isLive(event, now)) return w.t('time.live');
  if (event.startsAt !== null && event.startsAt > now) {
    const at = new Date(event.startsAt);
    const today = at.toDateString() === new Date(now).toDateString();
    /* The reader's own clock: a time of day in 24 hours, else the day. */
    return w.t('time.starts', { when: today ? w.f.date(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: undefined }) : w.f.date(at, { ...dayOf(at, now), timeZone: undefined }) });
  }
  if (event.closesAt === null || event.closesAt - now <= 0) return untilWords(event.closesAt, now, w);
  return w.t('time.ends', { until: untilWords(event.closesAt, now, w) });
}
