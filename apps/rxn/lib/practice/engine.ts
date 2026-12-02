import { followPaper, practiceWords, ReplayClock, replaySource, replayWords, type ReplaySpeed } from '@ryntra/core/chart/replay';
import type { ChartIntentDraft, ChartSource, Instrument, TimeResolution } from '../chart/contract.ts';
import { chartFeed } from '../chart/feed.ts';
import { LAST_BASIS } from '../chart/hyperliquid.ts';
import { parseSettings, SETTINGS_KEY } from '../bar/settings.ts';
import { useMarket } from '../market/store.ts';
import { accountOf, crossElsewhere as crossOf, entryValue, journalLine, keptCloseLine, marginShort, reconcileBooks, standOf as standingOf, underMinimum, waitingMarginOf } from './account.ts';
import { PracticeBook, type BookNote, type BookSnapshot, type PostOnlyRefusal } from './book.ts';
import { cancelDraft, closeDraft, entryDraft, exitsDraft, lotSize, marketLimit, type EntryOrder, type Side, type TriggerKind } from './drafts.ts';
import { guardReached, practiceGuardAt } from './guard.ts';
import { usePracticeForm } from './form.ts';
import { appendLedger, emptyStored, parseStored, PRACTICE_STORE_KEY, withOrder, type LedgerEntry, type LedgerWhat, type Stored } from './ledger.ts';
import { MIN_ORDER_USD, needsConsentAbove, PRACTICE_LATENCY_MS, PRACTICE_SLIPPAGE_BPS, PRACTICE_START, practiceFees, practiceOpens, practiceRules, plain, type MarginMode } from './rules.ts';
import { EMPTY_ACCOUNT, usePractice, type AccountView, type SaidKey } from './store.ts';
import { keepPracticeInTab, practiceTab } from './tab.ts';
import { gridOn, isGridLine, resetGrids } from './grid-store.ts';
import { botOn, resetBots } from './bot-store.ts';
import { paperAlgoOn, paperSlicing } from './algo-store.ts';
import type { PaperAnswer, PaperRefusal, PaperRules, PaperState, PaperTick } from './types.ts';
import { useReceipts } from '../portfolio/receipts.ts';
import { gatePass, gateStep, gateWords, type GateOrder } from '../order-gate.ts';
import { batchRefusal } from './batch.ts';
import { orderOpens } from '../../engine/venue-rules.ts';
import { deskExitRoom } from '../../engine/desk-risk.ts';
import { LEAGUE_TRIGGER } from '../../engine/league-fills.ts';
import { loadKept } from '../league/client.ts';
import { LEAGUES_ON } from '../network.ts';

/**
 * Practice in the page: one account across every market, each market a paper book of the core (`book.ts`) fed with
 * Hyperliquid's live prices by the product — its bars of seconds from the trades, the mark and the middle while they
 * are fresh — whatever the chart shows.
 *
 * One account: every book stands on the account's cash less the margin every other book holds — so an isolated
 * position's own cash is what nothing else holds, and a cross position has behind it what Hyperliquid's cross account
 * has: the cash less the isolated margins. Cross margin is open on one market at a time — the core's paper account is
 * one market's, and two cross positions would each count the whole account behind them. A book whose balance no longer
 * says that is made again on it (`reconcile`), its position and orders as they stand.
 *
 * The account is kept in this browser and comes back as it was left: each book made again from what was kept, then the
 * time the page was away played to it in minute bars before the live prices go on — a stop, a take profit or a
 * liquidation the market reached meanwhile happens as it would have. One tab practises at a time; another takes it over.
 *
 * A replay of yesterday runs on an account of its own (`startReplay`): the chart feeds it from the replay's source, at
 * one to sixty minutes a second; the live account goes on beside it. «Go live» is an event: practice ends, the page
 * turns to the wallet and the key; nothing here signs, sends or reads a key.
 */

/**
 * Practice's notes in the page's language: the core's Ukrainian on a page in Ukrainian; on every other page the core's
 * English table, which a page in another language has taught its own words (`lib/chart/words/`). Read when said.
 */
const chartLang = (): 'uk' | 'en' => (typeof document !== 'undefined' && document.documentElement.lang === 'uk' ? 'uk' : 'en');
const words = () => practiceWords(chartLang());
const MINUTE: TimeResolution = { kind: 'time', unit: 'minute', span: 1 };
const HOUR: TimeResolution = { kind: 'time', unit: 'hour', span: 1 };
/** A mark heard longer ago than this no longer says where the mark is: triggers and the liquidation go by the last price. */
const MARK_FRESH_MS = 10_000;
const SAVE_EVERY_MS = 800;

/**
 * The trigger of the live account on a device in the Practice league: the last trade price — RXN's server decides
 * a stop, take profit or stop loss from Hyperliquid's one-minute candles of trades (`engine/league-fills.ts`
 * `LEAGUE_TRIGGER`), and a wick the mark never reached must fill it in both or in neither. Null — anywhere else, the
 * order's own: the mark, as Hyperliquid triggers it. The book asks each time an order is placed or kept again, so joining
 * takes hold at once and on the orders already resting.
 */
export const leagueTrigger = (): TriggerKind | null => (LEAGUES_ON && loadKept().practice !== null ? LEAGUE_TRIGGER : null);

/** The trigger a live or replay order of the page is drawn with: the replay's last price, else the league's, else the mark. */
export const triggerKindOf = (replay: boolean): TriggerKind => (replay ? 'last' : (leagueTrigger() ?? 'mark'));
/** The newest price of each book is kept this often, though nothing else changed: where a return starts catching up. */
const KEEP_PRICE_EVERY_MS = 30_000;
/** Minute bars Hyperliquid keeps: farther back, the time away is played in hours. */
const MINUTES_KEPT = 4_900;
/** How long a tab taking practice over waits for the one that had it to put it down. */
const CLAIM_WAIT_MS = 250;

type Entry = {
  coin: string;
  book: PracticeBook | null;
  ready: Promise<PracticeBook | null>;
  stop: () => void;
  /** Trade ids already in the journal, by the book's generation. */
  seen: Set<string>;
  /** What of the book the browser keeps, as last kept: a change of it is saved. */
  kept: string;
  /** A balance the book could not be made again on: not tried again until the account moves. */
  refused: number | null;
};

const entries = new Map<string, Entry>();
/**
 * Where each market's next book begins its generations: a book dropped (flat, off screen) and made anew later in this tab
 * goes on from the last one's — a new order never gets the key of an old one (`orderKey`), whose receipt or run knows it.
 */
const nextGeneration = new Map<string, number>();
/** Books kept from the last visit that are not made again yet. */
let waiting: Record<string, BookSnapshot> = {};
let stored: Stored | null = null;
/** This tab practises: it alone writes the account to the browser. */
let owner = false;
/** This tab's mark is in what the browser keeps: another's there means another tab took the account. */
let wroteEpoch = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let keptAt = 0;
let watchers: (() => void)[] = [];
const ctxSeen = new Map<string, number>();
let channel: BroadcastChannel | null = null;
const TAB = Math.random().toString(36).slice(2);

// ---------- The account ----------

/** The account's figures, as Practice sums them wherever it runs (`account.ts`). */
function summarize(): AccountView {
  const st = usePractice.getState();
  // A market still being brought back holds what it held: nothing else spends it meanwhile.
  return accountOf({ start: stored?.start ?? PRACTICE_START, ledger: st.ledger, carried: st.carried, entries: entries.values(), waitingMargin: waitingMargin(null) });
}

/** The margin of kept books whose market is not back yet (but `except`'s). */
function waitingMargin(except: string | null): number {
  return waitingMarginOf(waiting, (coin) => Boolean(entries.get(coin)?.book), except);
}

function refresh(): void {
  const modes: Record<string, MarginMode> = {};
  for (const e of entries.values()) if (e.book && !e.book.flat) modes[e.coin] = e.book.rulesNow.margin;
  // Their marks are followed live, on screen or not: a position is judged by the mark, as on Hyperliquid.
  useMarket.getState().hold([...Object.keys(modes), ...Object.keys(waiting)]);
  const was = usePractice.getState().modes;
  const same = Object.keys(was).length === Object.keys(modes).length && Object.entries(modes).every(([c, m]) => was[c] === m);
  usePractice.setState(same ? { account: summarize() } : { account: summarize(), modes });
}

/** A line in the core's own words (its refusals). */
export function say(text: string, tone: 'info' | 'bad' | 'good' = 'info'): void {
  usePractice.setState({ said: { text, at: Date.now(), tone } });
}

/** A line in the page's words: its key in the practice dictionary (`said.<key>`), said in the page's language. */
export function tell(key: SaidKey, values: Readonly<Record<string, string | number>> = {}, tone: 'info' | 'bad' | 'good' = 'info'): void {
  usePractice.setState({ said: { key, values, at: Date.now(), tone } });
}

export const refusalWords = (reason: PaperRefusal): string => words().refusals[reason] ?? words().refusals.not_offered;

/** What a book stands on: the account's cash less what every other book holds. */
function standOf(coin: string, cash = summarize().cash): number {
  return standingOf(coin, cash, entries.values(), waitingMargin(coin));
}

/** The market that holds cross margin now, other than `coin`; null — none. */
export function crossElsewhere(coin: string): string | null {
  return crossOf(coin, entries.values(), waiting);
}

let reconciling = false;
let reconcileQueued = false;

/** After what is being taken now: never in the middle of a book's own draft or price. */
function reconcileSoon(): void {
  if (reconcileQueued) return;
  reconcileQueued = true;
  queueMicrotask(() => {
    reconcileQueued = false;
    reconcile();
  });
}

/**
 * Every book on what it stands on: one whose balance says otherwise is made again on it, as it stands — once nothing is
 * on its way in it. A book the account cannot back (an isolated margin above what nothing else holds) is said once and
 * tried again when the account moves.
 */
function reconcile(): void {
  if (reconciling) return;
  reconciling = true;
  try {
    reconcileBooks(entries.values(), { cash: () => summarize().cash, stand: (coin, cash) => standOf(coin, cash), refused: (e) => tell('cannotBack', { coin: e.coin }, 'bad') });
  } finally {
    reconciling = false;
  }
}

// ---------- Kept in the browser ----------

function readStored(): Stored {
  try {
    return parseStored(localStorage.getItem(PRACTICE_STORE_KEY), Date.now());
  } catch {
    return emptyStored(Date.now());
  }
}

/** Who hears the account each time this tab keeps it: the Practice league's sync, at once (`LeagueSync.tsx`). */
const keptListeners = new Set<(kept: Stored) => void>();

/** `fn` hears the account each time this tab keeps it — an order placed, moved or cancelled, a fill — until the call it returns. */
export function onPracticeKept(fn: (kept: Stored) => void): () => void {
  keptListeners.add(fn);
  return () => void keptListeners.delete(fn);
}

/** The account kept now, not on the next beat: a page hidden or going away says what it has. */
export function keepPracticeNow(): void {
  if (saveTimer) saveNow();
}

function saveNow(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  if (!stored || !owner || usePractice.getState().elsewhere) return;
  // Another tab took the account since (a tab asleep through its claim): this one no longer writes, and stands by.
  if (wroteEpoch && readEpoch() !== stored.epoch) return standBy();
  const st = usePractice.getState();
  const books: Record<string, BookSnapshot> = { ...waiting };
  for (const e of entries.values()) {
    if (!e.book) continue;
    const snap = e.book.snapshot();
    if (snap) books[e.coin] = snap;
    else delete books[e.coin];
  }
  stored = { ...stored, on: st.on, since: st.since, ledger: st.ledger, carried: st.carried, books };
  keptAt = Date.now();
  try {
    localStorage.setItem(PRACTICE_STORE_KEY, JSON.stringify(stored));
    wroteEpoch = true;
  } catch {
    /* A full or closed storage: the account lives on in the page. */
  }
  for (const fn of keptListeners)
    try {
      fn(stored);
    } catch {
      /* A listener's fault is its own: the account is kept. */
    }
}

function save(): void {
  saveTimer ??= setTimeout(saveNow, SAVE_EVERY_MS);
}

function readEpoch(): string | null {
  try {
    return parseStored(localStorage.getItem(PRACTICE_STORE_KEY), Date.now()).epoch ?? null;
  } catch {
    return null;
  }
}

/** What of a book the browser keeps, but its newest price: a change of it is worth a save at once. */
function keptKey(book: PracticeBook): string {
  const st = book.state();
  return `${st.position?.size ?? ''}|${st.position?.entry ?? ''}|${st.lines.map((l) => `${l.id}:${l.price}:${l.trigger}`).join(',')}|${book.rulesNow.margin}`;
}

// ---------- The books ----------

/** The rules a book trades by now: the ticket's leverage and margin while it is flat, the position's while it holds one. */
function rulesFor(coin: string, book: PracticeBook | null, start: number, replay = false): PaperRules | null {
  const asset = useMarket.getState().known[coin];
  const ctx = useMarket.getState().ctx[coin];
  if (!asset) return null;
  const form = usePracticeForm.getState().form;
  const held = book?.state().position?.leverage ?? null;
  // A grid's market trades by the grid: its leverage, isolated, and RXN's algorithm rate on its resting orders;
  // a bot's by the bot: its leverage, isolated — a DCA's post-only buys at the algorithm rate, a trend's at the taker's.
  const grid = replay ? null : gridOn(coin);
  const bot = replay ? null : botOn(coin);
  // Practice's Chase and TWAP: a chase's resting orders at RXN's algorithm rate; a TWAP's slice with no RXN fee,
  // that slice alone while it fills — a close, the Guard, a TP or SL there meanwhile pay the taker's whole. Flat, they open
  // isolated, as every algorithm of practice does.
  const algo = replay ? null : paperAlgoOn(coin);
  // Flat, the ticket's mode — isolated while another market holds the one cross position practice allows.
  const margin: MarginMode = grid || bot ? 'isolated' : book && !book.flat ? book.rulesNow.margin : algo ? 'isolated' : form.margin === 'cross' && !replay && crossElsewhere(coin) ? 'isolated' : form.margin;
  return practiceRules({
    coin,
    marketMax: asset.maxLeverage,
    onlyIsolated: asset.onlyIsolated,
    leverage: held !== null ? Math.max(1, Math.round(held)) : grid ? grid.leverage : bot ? bot.leverage : (form.leverage ?? 2),
    margin,
    funding: replay || !ctx ? null : ctx.funding,
    start,
    slippageBps: PRACTICE_SLIPPAGE_BPS,
    grid: grid !== null || bot?.kind === 'dca' || algo === 'chase',
    twap: algo === 'twap' && paperSlicing(coin),
  });
}

/** The book's rules follow the ticket and the market: leverage and margin while flat, funding always. */
export function syncRules(coin: string): void {
  const book = entries.get(coin)?.book;
  if (book) {
    const next = rulesFor(coin, book, Number(book.rulesNow.start));
    if (next) book.rules({ ...next, start: book.rulesNow.start, margin: book.flat || gridOn(coin) || botOn(coin) ? next.margin : book.rulesNow.margin });
  }
  const r = replay;
  if (r && r.coin === coin) {
    const next = rulesFor(coin, r.book, Number(r.book.rulesNow.start), true);
    if (next) r.book.rules({ ...next, start: r.book.rulesNow.start, margin: r.book.flat ? next.margin : r.book.rulesNow.margin });
  }
}

/** The prices of now beside a bar: the mark and the middle while the market data heard them lately. */
function withPrices(coin: string, tick: PaperTick): PaperTick {
  const ctx = useMarket.getState().ctx[coin];
  const seen = ctxSeen.get(coin) ?? 0;
  if (!ctx || Date.now() - seen > MARK_FRESH_MS) return tick;
  const prices: Record<string, string> = { mark: plain(ctx.markPx, 10) };
  if (ctx.midPx) prices.mid = plain(ctx.midPx, 10);
  return { ...tick, prices: { ...prices, ...(tick.prices ?? {}) } };
}

/** A trade said to the person when it happens without their hand: a liquidation, an order turned away at its price. */
function sayTrade(coin: string, what: LedgerWhat, replay = false): void {
  if (what === 'liquidation') tell('liquidated', { replay: replay ? 'yes' : 'no', coin }, 'bad');
  if (what === 'rejected') say(words().refused(words().rejectedAtPrice), 'bad');
}

function journal(entry: Entry, state: PaperState): boolean {
  const book = entry.book;
  if (!book) return false;
  const added: LedgerEntry[] = [];
  for (const t of state.trades) {
    const { key, entry: line } = journalLine(entry.coin, book, t);
    if (entry.seen.has(key)) continue;
    entry.seen.add(key);
    /* The order's own key, where the trade is the order's first leg: its receipt's promise is kept under it —
       the key it was born with, however often its book was made again since (`PracticeBook.keyOf`). */
    added.push(withOrder(line, t.order, (paper) => book.keyOf(paper)));
    sayTrade(entry.coin, line.what);
  }
  if (!added.length) return false;
  const st = usePractice.getState();
  const next = appendLedger(st.ledger, st.carried, added);
  usePractice.setState({ ledger: next.ledger, carried: next.carried });
  return true;
}

/** A refusal of the product's own, said in its words: the refusal's code says no more. */
let saidRefusal = false;
function said(key: SaidKey, values: Readonly<Record<string, string | number>> = {}): void {
  saidRefusal = true;
  tell(key, values, 'bad');
}

/** The product's own checks before a draft reaches a paper account — the ticket's and the chart's alike. */
function precheck(draft: ChartIntentDraft, book: PracticeBook): PaperRefusal | null {
  const coin = book.instrument.id;
  if (!practiceOpens(coin)) return 'not_offered';
  // While a book catches up, nothing of the person's goes in — the Guard's own close on a bar played back does (`guardOnBar`).
  if (book.mode === 'live' && usePractice.getState().catching[coin] && !guardClosing) return 'no_price';
  // A grid holds its market's orders: the person's own entries, and a move or a cancel of a grid's order, wait
  // for «Stop grid». A close, a TP or SL, the Guard go — and end the grid.
  if (book.mode === 'live' && !gridPlacing && (gridOn(coin) || botOn(coin) || paperAlgoOn(coin)) && touchesGrid(draft, book)) {
    said(gridOn(coin) ? 'gridRuns' : botOn(coin) ? 'botRuns' : 'algoRuns', { coin });
    return 'not_offered';
  }
  // A limit already across the market (a market order's own bound) fills at the market: it is worth what the market says.
  const value = entryValue(draft, book);
  if (value === null) return null;
  if (underMinimum(value)) {
    said('minimum', { min: `$${MIN_ORDER_USD}` });
    return 'not_offered';
  }
  const leverage = Number(book.rulesNow.leverage);
  /* A grid's own orders ask no consent of the ticket's: its panel says where its whole position is liquidated before the start. */
  if (book.flat && !gridPlacing && needsConsentAbove(leverage) && !usePracticeForm.getState().consent) {
    said('consent');
    return 'not_offered';
  }
  if (book.mode !== 'live') return null;
  if (book.rulesNow.margin === 'cross' && crossElsewhere(coin)) {
    said('crossElsewhere', { coin: crossElsewhere(coin) ?? '' });
    return 'not_offered';
  }
  // Cross gains back a cross order; an isolated one takes only cash nothing else holds.
  if (marginShort(draft, book, summarize())) return 'insufficient_margin';
  return pageRefused(draft, book, value);
}

/**
 * An order the page's own limits already weighed, placed again — a paper order dragged to a new price (cancelled and
 * placed again: the paper account has no move), an order of a batch weighed whole: not asked again, as a live modify
 * asks nothing new.
 */
let movedPlacing = false;

/**
 * An algorithm's step after its start — a chase's next order, a TWAP's next slice: not weighed again as a new order, but
 * asked what stops the day (`gateStep`), as a live step is — a day lost or not read stops it.
 */
let stepPlacing = false;

/** `fn` with the order it places taken as one placed again (`movedPlacing`). */
function asMoved<T>(moved: boolean, fn: () => T): T {
  if (!moved) return fn();
  const before = movedPlacing;
  movedPlacing = true;
  try {
    return fn();
  } finally {
    movedPlacing = before;
  }
}

/** `fn` with the order it places taken as an algorithm's step (`stepPlacing`). */
function asStep<T>(step: boolean, fn: () => T): T {
  if (!step) return fn();
  const before = stepPlacing;
  stepPlacing = true;
  try {
    return fn();
  } finally {
    stepPlacing = before;
  }
}

/** A paper order still on the book: resting, filled in part, or on its way. */
const PAPER_OPEN: ReadonlySet<string> = new Set(['resting', 'partial', 'sent']);

/**
 * Why the last algorithm's step was stopped by the day (`stepGoes`), the gate's code: the day's loss reached ends the
 * run, as a live one's; a day not read for a moment holds the step, tried again — null, not stopped.
 */
let stepStopped: string | null = null;

/**
 * An algorithm's step on the paper account, as the day lets it go: as it is; only as a way out — reduce-only, at most
 * the room toward nothing (`exitOnly`), as a live step goes while the day is stopped; or stopped — the day's loss said in
 * the page's words (a day not read is a moment's wait, not said at every step).
 */
function stepVerdict(order: GateOrder): Readonly<{ go: true; exitOnly: boolean; code: string | null }> | Readonly<{ go: false }> {
  const word = gateStep('paper', [order]);
  if (!word.problem) return { go: true, exitOnly: word.exitOnly, code: word.code };
  stepStopped = word.code ?? 'UNREAD';
  saidRefusal = true;
  if (stepStopped !== 'UNREAD') say(gateWords(word.problem) ?? words().refused(refusalWords('not_offered')), 'bad');
  return { go: false };
}

/** The page's own limits asked of an action that adds risk: its refusal said in the page's words, the action held when it goes. */
function pageSays(order: GateOrder): boolean {
  const page = gatePass('paper', [order]).problem;
  if (!page) return true;
  saidRefusal = true;
  say(gateWords(page) ?? words().refused(refusalWords('not_offered')), 'bad');
  return false;
}

/**
 * A page's own limits (the pro desk's, `order-gate.ts`): an entry on the live book that passed every other check
 * and would open or add (`orderOpens`, as the trade tools ask a live order only when it opens) asks them last, and is
 * refused in the page's words. One that only brings the position down is a way out and never asks; nor does an order
 * placed again (`movedPlacing`); an algorithm's step (`stepPlacing`) was asked as it was made (`algoOrder`).
 */
function pageRefused(draft: ChartIntentDraft, book: PracticeBook, value: number): PaperRefusal | null {
  if (movedPlacing || stepPlacing || draft.action !== 'perp_order' || !draft.size) return null;
  const side = draft.params.side;
  const size = Number(draft.size.units) / 10 ** draft.size.decimals;
  if ((side !== 'buy' && side !== 'sell') || !(size > 0)) return null;
  const held = Number(book.state().position?.size ?? 0) || 0;
  if (!orderOpens({ held, isBuy: side === 'buy', size, reduceOnly: draft.params.reduce_only === true })) return null;
  return pageSays({ kind: 'perp', coin: book.instrument.id, side, size, price: value / size }) ? null : 'not_offered';
}

/**
 * A practice algorithm's start, as the page's own limits weigh it whole (the pro desk's): a TWAP with every
 * slice it comes to (`count`), each slice after it placed as the run's own. One that only brings the position down asks
 * nothing. False — refused, and said in the page's words.
 */
export function pageAllowsRun(coin: string, side: Side, size: number, price: number, count: number): boolean {
  const book = entries.get(coin)?.book ?? null;
  const held = Number(book?.state().position?.size ?? 0) || 0;
  if (!orderOpens({ held, isBuy: side === 'buy', size, reduceOnly: false })) return true;
  return pageSays({ kind: 'perp', coin, side, size, price, count });
}

/**
 * A grid's or a bot's batch on the live paper book, as the page's own limits weigh it (the pro desk's): whole,
 * every order of it that opens or adds — as the live grid's batch is weighed in one action — never order by order, so
 * a batch is never placed in part. False — refused, said in the page's words; the caller places nothing of it. Each order
 * of a batch that goes is then placed as weighed (`placeGridOrder(…, true)`).
 */
export function pageAllowsBatch(coin: string, orders: readonly Readonly<{ side: Side; price: number; size: number }>[]): boolean {
  const book = entries.get(coin)?.book ?? null;
  const page = batchRefusal(coin, Number(book?.state().position?.size ?? 0) || 0, orders);
  if (!page) return true;
  saidRefusal = true;
  say(gateWords(page) ?? words().refused(refusalWords('not_offered')), 'bad');
  return false;
}

/** Whether a draft is the person's entry on a grid's market, or a move or a cancel of one of the grid's orders. */
function touchesGrid(draft: ChartIntentDraft, book: PracticeBook): boolean {
  if (draft.action === 'perp_order') return draft.purpose === 'entry';
  const target = draft.params.target;
  if (typeof target !== 'string') return false;
  return book.state().lines.some((l) => (l.id === target || l.intent_id === target) && isGridLine(l));
}

/** The grid's own drafts are on their way (`placeGridOrder`, `cancelGridLine`): the precheck lets them through. */
let gridPlacing = false;

/**
 * A grid's order on the market's live book: a limit at its line, at the grid's leverage, isolated — the replay's
 * book never. The product's checks still run: the $10, what the account can back.
 */
export function placeGridOrder(coin: string, order: Readonly<{ side: Side; price: number; size: number }>, szDecimals: number, weighed = false): PaperAnswer {
  const book = entries.get(coin)?.book ?? null;
  if (!book) return { ok: false, reason: 'no_price' };
  const base = rulesFor(coin, book, Number(book.rulesNow.start));
  if (base) book.rules({ ...base, start: book.rulesNow.start, margin: 'isolated' });
  const draft = entryDraft(coin, { kind: 'limit', side: order.side, size: lotSize(order.size, szDecimals), price: plain(order.price, 10) }, 'mark');
  if (!draft) return { ok: false, reason: 'not_offered' };
  gridPlacing = true;
  try {
    /* An order of a batch the page's own limits weighed whole (`pageAllowsBatch`): not weighed again alone. */
    return asMoved(weighed, () => book.take(draft));
  } finally {
    gridPlacing = false;
  }
}

/** A grid's order taken off the market's live book, by its line. */
export function cancelGridLine(coin: string, line: string): PaperAnswer {
  const book = entries.get(coin)?.book ?? null;
  if (!book) return { ok: false, reason: 'no_order' };
  gridPlacing = true;
  try {
    return book.take(cancelDraft(coin, line));
  } finally {
    gridPlacing = false;
  }
}

/**
 * A bot's order at the market on the live book: a trend's entry, a DCA's close at its stop line — IOC, as a taker.
 * `more` — a take with the stop, and a leverage of the bot's own while the market is flat (a plan held).
 */
export function botMarket(coin: string, side: Side, size: number, szDecimals: number, sl: number | null = null, more: Readonly<{ tp?: number | null; leverage?: number | null }> = {}): PaperAnswer {
  const book = entries.get(coin)?.book ?? null;
  const last = Number(book?.last?.price ?? 0);
  if (!book || !(last > 0)) return { ok: false, reason: 'no_price' };
  const base = rulesFor(coin, book, Number(book.rulesNow.start));
  const leverage = book.flat && base && typeof more.leverage === 'number' && more.leverage >= 1 ? { leverage: plain(Math.min(Number(base.max_leverage), Math.floor(more.leverage))) } : {};
  if (base) book.rules({ ...base, start: book.rulesNow.start, margin: 'isolated', ...leverage });
  /* A trend's entry carries its stop, a plan's its take too: they are on the book the moment the entry fills. */
  const tp = typeof more.tp === 'number' && more.tp > 0 ? plain(more.tp, 10) : null;
  const draft = entryDraft(coin, { kind: 'market', side, size: lotSize(size, szDecimals), limit: marketLimit(last, side, szDecimals), sl: sl === null ? null : plain(sl, 10), tp }, 'mark');
  if (!draft) return { ok: false, reason: 'not_offered' };
  gridPlacing = true;
  try {
    return book.takeMarket(draft, PRACTICE_SLIPPAGE_BPS);
  } finally {
    gridPlacing = false;
  }
}

/** A bot's stop on its position — its stop line, a trend's stop — placed anew, the old one off. */
export function botStop(coin: string, stop: number): PaperAnswer {
  /* On the live book, never a replay's on the same market: the new stop first, then the old ones go. */
  const book = entries.get(coin)?.book ?? null;
  const position = book?.state().position;
  if (!book || !position) return { ok: false, reason: 'no_position' };
  const lines = book.state().lines;
  const old = lines.filter((l) => l.reduce_only && l.leg > 0 && !lines.some((x) => x.intent_id === l.intent_id && x.leg === 0)).map((l) => l.id);
  const draft = exitsDraft(coin, position.size.startsWith('-') ? 'buy' : 'sell', null, plain(stop, 10), 'mark');
  if (!draft) return { ok: false, reason: 'not_offered' };
  gridPlacing = true;
  try {
    const answer = book.take(draft);
    if (answer.ok) for (const id of old) book.take(cancelDraft(coin, id));
    return answer;
  } finally {
    gridPlacing = false;
  }
}

/** A bot's stop and take on its position — a plan held puts back the ones that went missing — placed anew, the old ones off. */
export function botExits(coin: string, stop: number, take: number | null): PaperAnswer {
  const book = entries.get(coin)?.book ?? null;
  const position = book?.state().position;
  if (!book || !position) return { ok: false, reason: 'no_position' };
  const lines = book.state().lines;
  const old = lines.filter((l) => l.reduce_only && l.leg > 0 && !lines.some((x) => x.intent_id === l.intent_id && x.leg === 0)).map((l) => l.id);
  const draft = exitsDraft(coin, position.size.startsWith('-') ? 'buy' : 'sell', take === null ? null : plain(take, 10), plain(stop, 10), 'mark');
  if (!draft) return { ok: false, reason: 'not_offered' };
  gridPlacing = true;
  try {
    const answer = book.take(draft);
    if (answer.ok) for (const id of old) book.take(cancelDraft(coin, id));
    return answer;
  } finally {
    gridPlacing = false;
  }
}

/**
 * A bot closes all its position at the market: at its stop line, on the opposite signal — or, `coins` named, never more
 * than that, and `side` named, only a position on that side (a grid closes what its own slots hold and no more, a position the other way is not its own — none to close).
 */
export function botClose(coin: string, coins?: number, side?: 'long' | 'short'): PaperAnswer {
  /* The live book, never a replay's on the same market: the bot's position is on the live account. */
  const book = entries.get(coin)?.book ?? null;
  const position = book?.state().position;
  if (!book || !position) return { ok: false, reason: 'no_position' };
  if (side !== undefined && (position.size.startsWith('-') ? 'short' : 'long') !== side) return { ok: false, reason: 'no_position' };
  const whole = position.size.replace(/^-/, '');
  const size = coins !== undefined && Number.isFinite(coins) && coins > 0 && coins < Number(whole) ? lotSize(coins, Math.max(0, (book.instrument.lot.split('.')[1] ?? '').length)) : whole;
  const draft = closeDraft(coin, position.size.startsWith('-') ? 'buy' : 'sell', size);
  if (!draft) return { ok: false, reason: 'not_offered' };
  gridPlacing = true;
  try {
    return book.take(draft);
  } finally {
    gridPlacing = false;
  }
}

/**
 * An order of practice's Chase or TWAP on the market's live book, never the replay's: a post-only limit that
 * rests at the chase's price — never taking, as on Hyperliquid: one the paper's last price already went past is refused
 * (`post_only`) and the chase places it again at the next price (`PracticeBook.takePostOnly`) — or an order at the market
 * — a TWAP's slice, a chase taking what is left — at the slippage the book shows for its size, never past its price
 * bound. The product's checks still run: the $10, what the account can back. Taken, the answer names the order's key
 * (`orderKey`): the run keeps it as its child.
 */
export function algoOrder(coin: string, order: EntryOrder, slippageBps: number = PRACTICE_SLIPPAGE_BPS, step = false): (PaperAnswer | PostOnlyRefusal) & Readonly<{ order?: string; stopped?: string }> {
  const book = entries.get(coin)?.book ?? null;
  if (!book || book.mode !== 'live') return { ok: false, reason: 'no_price' };
  const base = rulesFor(coin, book, Number(book.rulesNow.start));
  if (base) book.rules({ ...base, start: book.rulesNow.start });
  stepStopped = null;
  let placed: EntryOrder = order;
  let exitOnly = false;
  /* A run's step after its start (`step`): the page's own limits weighed the run as it began; a day lost stops it, or —
     on the side that closes — lets it go only reduce-only, at most the room toward nothing, as a live step. */
  if (step && order.kind !== 'stop') {
    const size = Number(order.size);
    const price = Number(order.kind === 'market' ? order.limit : order.price);
    const verdict = stepVerdict({ kind: 'perp', coin: book.instrument.id, side: order.side, size, price });
    if (!verdict.go) return { ok: false, reason: 'not_offered', stopped: stepStopped ?? 'UNREAD' };
    if (verdict.exitOnly) {
      /* The room toward nothing as the paper book holds it now, as the trade tools weigh it on the venue: the position less
         every open order of the side not reduce-only and, while any such stands, less the reduce-only limits of the side
         too; reduce-only orders alone take no room — none of them can turn the position over. */
      const st = book.state();
      const position = Number(st.position?.size ?? 0) || 0;
      const mine = st.lines.filter((l) => PAPER_OPEN.has(l.state) && l.side === order.side);
      const opening = mine.filter((l) => !isPaperExit(l)).reduce((sum, l) => sum + (Number(l.remaining) || 0), 0);
      const exits = mine.filter((l) => isPaperExit(l) && !l.trigger).reduce((sum, l) => sum + (Number(l.remaining) || 0), 0);
      const room = deskExitRoom({ side: order.side, position, resting: opening > 0 ? opening + exits : 0 });
      const decimals = (order.size.split('.')[1] ?? '').length;
      const coins = Math.floor((Math.min(size, room) + 1e-12) * 10 ** decimals) / 10 ** decimals;
      /* No room while orders stand on the side: a wait (`WAIT`), tried again — never a run's end. Nothing held: none. */
      const held = deskExitRoom({ side: order.side, position, resting: 0 }) > 0;
      if (!(coins > 0)) return { ok: false, reason: 'not_offered', stopped: held ? 'WAIT' : (verdict.code ?? 'UNREAD') };
      placed = { ...order, size: coins.toFixed(decimals) };
      exitOnly = true;
    }
  }
  const made = entryDraft(coin, placed, 'mark');
  if (!made) return { ok: false, reason: 'not_offered' };
  const draft: ChartIntentDraft = exitOnly ? { ...made, params: { ...made.params, reduce_only: true } } : made;
  gridPlacing = true;
  try {
    const before = exitOnly && order.kind !== 'market' ? new Set(book.state().lines.map((l) => l.id)) : null;
    const answer = asStep(step, () => (order.kind === 'market' ? book.takeMarket(draft, slippageBps) : book.takePostOnly(draft)));
    /* A step out that rests: one of the desk's exits, held to its position as the venue holds a reduce-only order. */
    if (before) for (const l of book.state().lines) if (!before.has(l.id)) paperExits.add(l.id);
    /* Stopped by the day (`stopped`, the gate's code): its loss reached ends the run; a day not read holds the step. */
    if (!answer.ok && stepStopped) return { ...answer, stopped: stepStopped };
    return answer.ok && book.placed ? { ...answer, order: book.keyOf(book.placed) } : answer;
  } finally {
    gridPlacing = false;
  }
}

/**
 * A practice algorithm's order taken off the live book by its key, if it still stands there — under whatever paper order
 * the book made again since gave it.
 */
export function cancelAlgoOrder(coin: string, key: string): PaperAnswer {
  const book = entries.get(coin)?.book ?? null;
  if (!book) return { ok: false, reason: 'no_order' };
  const line = book.state().lines.find((l) => lineKey(coin, l) === key);
  if (!line) return { ok: false, reason: 'no_order' };
  gridPlacing = true;
  try {
    return book.take(cancelDraft(coin, line.id));
  } finally {
    gridPlacing = false;
  }
}

/** The live book of a market, never the replay's: where a grid trades. */
export function liveBook(coin: string): PracticeBook | null {
  return entries.get(coin)?.book ?? null;
}

/**
 * Whether a market's live book is on its way: being made — one kept from before practice went off (or «Go live») made
 * again from what was kept, the time away played to it from the venue's history first. What runs there waits for it:
 * its orders come back with it.
 */
export function bookComing(coin: string): boolean {
  const e = entries.get(coin);
  return e !== undefined && e.book === null;
}

/** Whether a market's live book is being brought up to now, or has an order at the market on its way. */
export function bookSettling(coin: string): boolean {
  const book = entries.get(coin)?.book;
  return !book || book.pending || book.busy || usePractice.getState().catching[coin] === true;
}

function onNote(note: BookNote): void {
  if (note.kind === 'unfilled') tell('unfilled', {}, 'bad');
  if (note.kind === 'dropped') tell('dropped', { count: note.count, coin: note.coin }, 'bad');
}

/**
 * A kept position that cannot be brought back (the account no longer backs it) is closed at the newest price it was kept
 * at, as a taker — the journal books what it made or lost, so a reload never wipes a loss.
 */
function closeKept(coin: string, kept: BookSnapshot): void {
  const entry = keptCloseLine(coin, kept, standOf(coin));
  if (!entry) return;
  const st = usePractice.getState();
  const next = appendLedger(st.ledger, st.carried, [entry]);
  usePractice.setState({ ledger: next.ledger, carried: next.carried });
  tell('notBack', { coin }, 'bad');
}

/**
 * The Guard while the page was away: a bar played back that reaches it closes the position there first — at the
 * Guard's price, or at the bar's open when it opened past it (a stop fills where the market is) — then the rest of the
 * bar plays on a flat book, as the Guard's stop on Hyperliquid would have done before a liquidation further on.
 */
function guardOnBar(book: PracticeBook, at: number, bar: NonNullable<PaperTick['bar']>): void {
  const coin = book.instrument.id;
  const state = book.state();
  const p = state.position;
  const guard = book.mode === 'live' && !book.pending ? practiceGuardOf(coin, state, book.instrument.lot) : null;
  if (!p || guard === null) return;
  const long = !p.size.startsWith('-');
  const open = Number(bar.o);
  if (!(long ? Number(bar.l) <= guard : Number(bar.h) >= guard)) return;
  const key = `${coin}:${book.generation}:${p.entry}:${p.size}`;
  if (guarded.has(key)) return;
  // Exits of the person's own met on the way from the open to the Guard fire first: when they close the whole position, the
  // bar plays as it is. Only exits that stand on the position count — not one waiting for its entry to fill — and one that
  // covers a part leaves the Guard to close the whole before the liquidation.
  // The way starts at the last price before the bar: a stop in a gap between two bars is met at the open, before the Guard.
  const from = Number(book.last?.price ?? open);
  const between = (price: number) => (long ? price >= guard && price <= Math.max(open, from) : price <= guard && price >= Math.min(open, from));
  const onTheWay = state.lines.filter((l) => l.reduce_only && !state.lines.some((x) => x.intent_id === l.intent_id && x.leg === 0) && between(Number(l.trigger ?? l.price ?? NaN)));
  const covered = onTheWay.reduce((sum, l) => sum + Math.abs(Number(l.remaining ?? l.size ?? 0)), 0);
  if (covered >= Math.abs(Number(p.size)) - 1e-12) return;
  const fill = plain(long ? Math.min(guard, open) : Math.max(guard, open), 10);
  const still = { o: fill, h: fill, l: fill, c: fill };
  const draft = closeDraft(coin, long ? 'sell' : 'buy', p.size.replace(/^-/, ''));
  if (!draft) return;
  guardClosing = true;
  let taken: boolean;
  try {
    taken = book.take(draft).ok;
  } finally {
    guardClosing = false;
  }
  if (!taken) return;
  guarded.add(key);
  // The close fills on the first price after its latency that began after it: the Guard's price, twice, before the bar.
  const touch = Math.max(at - 2_000, (book.last?.at ?? 0) + PRACTICE_LATENCY_MS + 1);
  book.push({ at: touch, bar: still });
  book.push({ at: Math.max(at - 1_000, touch + PRACTICE_LATENCY_MS + 1), bar: still });
  if (book.state().position) return;
  tell('guardClosed', { coin, side: long ? 'long' : 'short' }, 'info');
}

/** The time the page was away, played to a book kept from then: minute bars, else hours — from the minute it was left. */
async function catchUp(book: PracticeBook, snapshot: BookSnapshot, instrument: Instrument): Promise<void> {
  const away = Date.now() - snapshot.at;
  if (away < 5_000) return;
  const resolution = away <= MINUTES_KEPT * 60_000 ? MINUTE : HOUR;
  const period = resolution === MINUTE ? 60_000 : 3_600_000;
  try {
    const page = await chartFeed().source.history({
      instrument: instrument.id,
      resolution,
      basis: instrument.trading_basis ?? LAST_BASIS,
      load: 'backward',
      timestamp: snapshot.at - period,
      limit: 5_000,
    });
    const now = Date.now();
    for (const b of page.bars) {
      const end = b.t + period;
      if (end <= snapshot.at) continue;
      if (end > now) break;
      // The bar the page was left in began before: only where it closed is known to be after — a jump to it.
      const bar = b.t < snapshot.at ? { o: b.c, h: b.c, l: b.c, c: b.c } : { o: b.o, h: b.h, l: b.l, c: b.c };
      guardOnBar(book, end, bar);
      book.push({ at: end, bar });
    }
  } catch {
    /* No history: the first live price comes as a gap, and what lay between happens at it. */
  }
}

/** The price of now as a still bar: the middle, else the mark, else the market's mid. */
function stillBar(coin: string): PaperTick['bar'] {
  // The live middle of every market first (the mids stream); the market's context only while it is fresh.
  const ctx = Date.now() - (ctxSeen.get(coin) ?? 0) <= MARK_FRESH_MS ? useMarket.getState().ctx[coin] : undefined;
  const now = useMarket.getState().mids[coin] ?? ctx?.midPx ?? ctx?.markPx ?? null;
  if (!now) return null;
  const px = plain(now, 10);
  return { o: px, h: px, l: px, c: px };
}

/**
 * What waits on a market's paper book — an order at the market, a close — filled at the price of now, at once: for a
 * book that trades by the click. Left to the feed, it waits for the market's next bar: up to three seconds on a quiet
 * tape, which a person who pressed Close reads as a press that did nothing. Nothing while nothing waits, or while the
 * price of now is not known.
 */
export function fillWaiting(coin: string, again = true): void {
  const book = entries.get(coin)?.book;
  if (!book?.pending) return;
  /* A bar of the very millisecond an order was placed in may not be after it: a second one a moment on fills what the
     first left waiting. */
  if (again) setTimeout(() => fillWaiting(coin, false), 30);
  const bar = stillBar(coin);
  if (!bar) return;
  const last = book.last;
  /* The bar's moment is now: an order fills on a bar no older than itself, so a bar two seconds back — the quiet clock's —
     would leave it waiting for the market's next trade all the same. A trade's bar a moment older than this one is
     passed over by the book, as any bar out of its time is. */
  const at = Math.max((last?.at ?? 0) + 1, Date.now());
  book.push(withPrices(coin, { at, bar }));
  watchGuard(coin, book);
}

function startFeed(entry: Entry, book: PracticeBook, instrument: Instrument): void {
  const off = followPaper(
    {
      feed: (tick) => {
        book.push(withPrices(entry.coin, tick));
        watchGuard(entry.coin, book);
      },
    },
    chartFeed().source,
    { instrument, resolution: instrument.min_resolution },
  );
  // A quiet market brings no bar until its next trade: while an order or a close waits, the price of now stands in —
  // a couple of seconds behind the clock, so the next trade's bar is never older than it.
  const quiet = setInterval(() => {
    const last = book.last;
    if (!book.pending || !last || Date.now() - last.at < 3_000) return;
    const bar = stillBar(entry.coin);
    const at = Math.max(last.at + 1, Date.now() - 2_000);
    if (bar) book.push(withPrices(entry.coin, { at, bar }));
  }, 1_000);
  entry.stop = () => {
    off();
    clearInterval(quiet);
    book.dispose();
  };
  if (!book.last) {
    const bar = stillBar(entry.coin);
    if (bar) book.push(withPrices(entry.coin, { at: Date.now() - 10_000, bar }));
  }
}

/** Positions the Guard already closed, by market, entry and size: a close waiting for its fill is not sent twice. */
const guarded = new Set<string>();
/** The Guard's own close is being taken: the only draft a book catching up lets in. */
let guardClosing = false;
/** When the Guard last tried each market's close, and how long it waits before trying again. */
const guardTried = new Map<string, number>();
const GUARD_RETRY_MS = 5_000;

/** Where a market's practice Guard stands now, or null — off, flat, a replay, nothing to guard. */
export function practiceGuardOf(coin: string, state: PaperState | null, lot?: string): number | null {
  const p = state?.position;
  if (!p || usePractice.getState().guardOff[coin]) return null;
  // The market's size decimals; while the page has not read the list yet (a book catching up on load), its book's lot.
  const szDecimals = useMarket.getState().known[coin]?.szDecimals ?? (lot ? (lot.split('.')[1] ?? '').length : undefined);
  if (szDecimals === undefined) return null;
  return practiceGuardAt({ side: p.size.startsWith('-') ? 'short' : 'long', entry: Number(p.entry), liquidation: p.liquidation === null ? null : Number(p.liquidation), szDecimals });
}

/**
 * The Guard in practice: once the mark (the last price while no fresh mark is heard) reaches it, the position
 * closes at the market, as the Guard's stop on Hyperliquid would — and the person hears it.
 */
function watchGuard(coin: string, book: PracticeBook): void {
  if (book.mode !== 'live' || book.pending) return;
  const state = book.state();
  const p = state.position;
  // Flat again: what the Guard closed is over, and a new position with the same entry and size is guarded afresh.
  if (!p) {
    for (const key of [...guarded]) if (key.startsWith(`${coin}:`)) guarded.delete(key);
    return;
  }
  const at = practiceGuardOf(coin, state, book.instrument.lot);
  if (at === null) return;
  const fresh = Date.now() - (ctxSeen.get(coin) ?? 0) <= MARK_FRESH_MS ? useMarket.getState().ctx[coin]?.markPx : undefined;
  const price = fresh ?? (book.last ? Number(book.last.price) : null);
  const side = p.size.startsWith('-') ? 'short' : 'long';
  const key = `${coin}:${book.generation}:${p.entry}:${p.size}`;
  if (guarded.has(key) || !guardReached(side, at, price)) return;
  // A close turned away is tried again, but not on every bar: once in a few seconds, so a refusal is not said on each tick.
  if (Date.now() - (guardTried.get(coin) ?? 0) < GUARD_RETRY_MS) return;
  guardTried.set(coin, Date.now());
  // On this book itself — a replay of the same market runs on a book of its own — and marked only once the close is taken:
  // a close turned away is tried again on the next price.
  const draft = closeDraft(coin, side === 'long' ? 'sell' : 'buy', p.size.replace(/^-/, ''));
  if (!draft || !book.take(draft).ok) return;
  guarded.add(key);
  tell('guardClosing', { coin, side }, 'info');
}

/** The live book of a market, made (and, kept from the last visit, made again and brought up to now) on first need. */
export function ensureBook(coin: string): Promise<PracticeBook | null> {
  const known = entries.get(coin);
  if (known) return known.ready;
  if (!practiceOpens(coin) || !usePractice.getState().on || usePractice.getState().elsewhere) return Promise.resolve(null);
  const entry: Entry = { coin, book: null, ready: Promise.resolve(null), stop: () => {}, seen: new Set(), kept: '', refused: null };
  entries.set(coin, entry);
  const catching = (on: boolean) => usePractice.setState((st) => ({ catching: { ...st.catching, [coin]: on } }));
  entry.ready = (async () => {
    let instrument: Instrument;
    try {
      instrument = await chartFeed().source.instrument(coin);
    } catch {
      if (entries.get(coin) === entry) entries.delete(coin);
      return null;
    }
    if (entries.get(coin) !== entry) return null;
    const stand = standOf(coin);
    const rules = rulesFor(coin, null, stand);
    if (!rules) {
      entries.delete(coin);
      return null;
    }
    const book: PracticeBook = new PracticeBook({
      instrument,
      rules,
      mode: 'live',
      precheck,
      onNote,
      onRefused,
      generation: nextGeneration.get(coin) ?? 0,
      key: (generation, paper) => orderKey(coin, generation, paper),
      onMoved: (paper) => movedOrder(book.keyOf(paper)),
      triggerKind: leagueTrigger,
    });
    const kept = waiting[coin];
    if (kept) {
      catching(true);
      let back = false;
      try {
        back = book.rebase(stand, kept);
        if (back) await catchUp(book, kept, instrument);
      } catch {
        back = false;
      } finally {
        catching(false);
      }
      // Dropped meanwhile (practice off, another tab): what was kept stays kept. Not brought back: closed, and booked.
      if (entries.get(coin) === entry) {
        if (!back) closeKept(coin, kept);
        delete waiting[coin];
      }
    }
    if (entries.get(coin) !== entry) {
      book.dispose();
      return null;
    }
    entry.book = book;
    const onState = (state: PaperState) => {
      const moved = journal(entry, state);
      usePractice.setState((st) => ({ books: { ...st.books, [coin]: state } }));
      reconcileSoon();
      refresh();
      const key = keptKey(book);
      if (moved || key !== entry.kept || Date.now() - keptAt > KEEP_PRICE_EVERY_MS) {
        entry.kept = key;
        save();
      }
    };
    book.subscribe(onState);
    onState(book.state());
    syncRules(coin);
    startFeed(entry, book, instrument);
    return book;
  })();
  return entry.ready;
}

function dropBook(coin: string): void {
  const e = entries.get(coin);
  if (!e) return;
  // What it holds is kept for the next start; a book being brought back keeps what was kept.
  const snap = e.book?.snapshot();
  if (snap) waiting[coin] = snap;
  if (e.book) nextGeneration.set(coin, e.book.generation + 1);
  e.stop();
  entries.delete(coin);
  usePractice.setState((st) => {
    const books = { ...st.books };
    delete books[coin];
    return { books };
  });
}

/**
 * Books that hold nothing and are not on screen go: no feed for a market nobody trades. A market practice's Chase or TWAP
 * runs on keeps its book — between two of a chase's orders it may hold nothing for a moment.
 */
function tidyBooks(): void {
  const coin = useMarket.getState().coin;
  for (const e of [...entries.values()]) if (e.coin !== coin && e.book?.flat && !paperAlgoOn(e.coin)) dropBook(e.coin);
}

// ---------- On and off; one tab at a time ----------

function watch(): void {
  watchers.forEach((off) => off());
  watchers = [
    useMarket.subscribe((now, before) => {
      if (now.coin !== before.coin) {
        void ensureBook(now.coin);
        tidyBooks();
        if (replay && replay.coin !== now.coin) stopReplay();
      }
      for (const coin of entries.keys()) {
        const ctx = now.ctx[coin];
        if (!ctx || ctx === before.ctx[coin]) continue;
        ctxSeen.set(coin, Date.now());
        if (ctx.funding !== before.ctx[coin]?.funding) syncRules(coin);
        // The mark moves between trades: a position is judged by it as soon as it moves.
        const book = entries.get(coin)?.book;
        const last = book?.last;
        if (book && last && !book.flat) book.push(withPrices(coin, { at: last.at }));
      }
    }),
    usePracticeForm.subscribe((now, before) => {
      if (now.form.leverage !== before.form.leverage || now.form.margin !== before.form.margin) syncRules(useMarket.getState().coin);
    }),
  ];
}

function stopBooks(): void {
  stopReplay();
  for (const coin of [...entries.keys()]) dropBook(coin);
  watchers.forEach((off) => off());
  watchers = [];
  useMarket.getState().hold([]);
}

/** Another tab takes practice: this one puts it down — kept — and stands by. */
/** This tab is taking the account now; and whether it gave way to another tab taking it at the same moment. */
let claiming = false;
let yielded = false;

/** Another tab took the account (found in what the browser keeps): this one stops writing and stands by. */
function standBy(): void {
  owner = false;
  stopBooks();
  usePractice.setState({ elsewhere: true });
}

function onChannel(event: MessageEvent): void {
  const data = event.data as { tab?: string; kind?: string } | null;
  if (!data || data.tab === TAB || data.kind !== 'claim') return;
  // Two tabs taking it at once: the one with the smaller name gives way.
  if (claiming && typeof data.tab === 'string' && data.tab < TAB) yielded = true;
  if (!owner) return;
  if (usePractice.getState().on && !usePractice.getState().elsewhere) {
    saveNow();
    stopBooks();
    usePractice.setState({ elsewhere: true });
  } else saveNow();
  owner = false;
  // Only the tab that had the account answers: the one taking it reads it after this save.
  channel?.postMessage({ tab: TAB, kind: 'released' });
}

/** Asks the other tabs to put practice down, and waits a moment for one that had it. */
async function claim(): Promise<void> {
  try {
    channel ??= new BroadcastChannel('rxn.practice');
    channel.onmessage = onChannel;
  } catch {
    return;
  }
  const released = new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      channel?.removeEventListener('message', listen);
      resolve();
    };
    const timer = setTimeout(done, CLAIM_WAIT_MS);
    const listen = (event: MessageEvent) => {
      const data = event.data as { tab?: string; kind?: string } | null;
      if (data?.kind === 'released' && data.tab !== TAB) done();
    };
    channel?.addEventListener('message', listen);
  });
  channel.postMessage({ tab: TAB, kind: 'claim' });
  await released;
}

/** The account as the browser keeps it now — another tab may have practised since this page read it. */
function readBack(): void {
  stored = readStored();
  waiting = { ...stored.books };
  usePractice.setState({ ledger: stored.ledger, carried: stored.carried, since: stored.since, account: { ...EMPTY_ACCOUNT, start: stored.start } });
}

/**
 * Reads what the browser kept. Practice turns on only by the person's own act: the link that asks for it, the gear's «Start
 * in practice», or Demo switched on in this tab before a reload — a new visit opens live, the paper account kept.
 */
let loaded = false;

/** The gear's «Open in practice», as this browser keeps it. */
export function practiceFirst(): boolean {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY)).practiceFirst;
  } catch {
    return false;
  }
}

export function loadPractice(): void {
  if (loaded) return;
  loaded = true;
  readBack();
  usePractice.setState({ ready: true });
  refresh();
  // A link that asks for practice (`?practice`, the way in from a post) opens it once: the address forgets it after. The
  // gear's «Open in practice» asks the same of every new visit — a tab with no mode of its own: a tab that chose
  // Live keeps Live on a reload.
  const url = new URL(location.href);
  const inLink = url.searchParams.has('practice');
  const kept = practiceTab();
  const asked = inLink || (kept === null && practiceFirst());
  if (inLink) {
    url.searchParams.delete('practice');
    history.replaceState(history.state, '', url);
  }
  try {
    channel ??= new BroadcastChannel('rxn.practice');
    channel.onmessage = onChannel;
  } catch {
    /* No channel in this browser: one tab is the usual case. */
  }
  window.addEventListener('pagehide', saveNow);
  // The tab keeps its own mode, Demo or Live: a reload comes back as it was, a new tab or visit opens live.
  const again = kept === 'on';
  usePractice.subscribe((now, before) => now.on !== before.on && keepPracticeInTab(now.on));
  if (asked) void startPractice();
  else if (again) {
    // A tab reloaded in the background does not take the account from the one in front: it takes it when it is looked at.
    if (!document.hidden) void startPractice();
    else {
      const seen = () => {
        if (document.hidden) return;
        document.removeEventListener('visibilitychange', seen);
        if (!usePractice.getState().on || usePractice.getState().elsewhere) void startPractice();
      };
      usePractice.setState({ on: true, elsewhere: true });
      document.addEventListener('visibilitychange', seen);
    }
  }
}

let starting: Promise<void> | null = null;

export function startPractice(): Promise<void> {
  if (owner && usePractice.getState().on && !usePractice.getState().elsewhere) return Promise.resolve();
  starting ??= (async () => {
    usePractice.setState({ on: true, goLive: null });
    claiming = true;
    yielded = false;
    try {
      await claim();
    } finally {
      claiming = false;
    }
    // Left meanwhile: practice stays off.
    if (!usePractice.getState().on) return;
    if (yielded) return void usePractice.setState({ elsewhere: true });
    // What the browser keeps now is the account: the tab that had it put it down a moment ago. This tab writes it from now.
    readBack();
    owner = true;
    wroteEpoch = false;
    stored = { ...stored!, epoch: `${TAB}:${Date.now()}` };
    usePractice.setState({ elsewhere: false, on: true });
    watch();
    for (const coin of Object.keys(waiting)) void ensureBook(coin);
    void ensureBook(useMarket.getState().coin);
    refresh();
    saveNow();
  })().finally(() => {
    starting = null;
  });
  return starting;
}

/** Practice off: the books are kept as they stand and come back, brought up to now, when practice is on again. */
export function stopPractice(): void {
  stopBooks();
  usePractice.setState({ on: false });
  saveNow();
}

/** «Go live»: practice ends where it stands (kept for later), and the page turns to the wallet and the key. */
export function goLive(coin: string): void {
  const open = [...entries.values()].some((e) => e.book && !e.book.flat) || Object.keys(waiting).length > 0;
  stopPractice();
  usePractice.setState({ goLive: { coin, at: Date.now() } });
  if (open) tell('stays', {}, 'info');
  window.dispatchEvent(new CustomEvent('rxn:go-live', { detail: { coin } }));
}

/** What ends with the account at a reset, before its books and its journal go (`onReset`). */
const resets = new Set<() => void>();

/**
 * At a reset, before the account goes: practice's Chase and TWAP (`algos.ts`) end there — their orders off, what they
 * filled counted on the account they ran on, their runs said as ended by the reset — as its grids and bots end with it.
 */
export function onReset(end: () => void): () => void {
  resets.add(end);
  return () => void resets.delete(end);
}

/** A fresh account: the start again, no positions, no orders, an empty journal — and nothing of the old one running on it. */
export function resetPractice(): void {
  for (const end of [...resets]) {
    try {
      end();
    } catch {
      /* The reset goes on whatever an algorithm's ending does. */
    }
  }
  stopBooks();
  resetGrids();
  resetBots();
  waiting = {};
  stored = { ...emptyStored(Date.now(), true), ...(stored?.epoch ? { epoch: stored.epoch } : {}) };
  usePractice.setState({ ledger: stored.ledger, carried: stored.carried, since: stored.since, books: {}, catching: {}, account: EMPTY_ACCOUNT, said: null });
  saveNow();
  watch();
  void ensureBook(useMarket.getState().coin);
  refresh();
}

// ---------- What the ticket and the positions do ----------

/** The book an order on this market goes to now: the replay's while one runs there, else the live one. */
export function bookOf(coin: string): PracticeBook | null {
  if (replay && replay.coin === coin) return replay.book;
  return entries.get(coin)?.book ?? null;
}

/** A refusal from the ticket or the chart, said once: the product's own words if it said them, else the refusal's. */
function onRefused(reason: PaperRefusal): void {
  if (!saidRefusal) say(words().refused(refusalWords(reason)), 'bad');
  saidRefusal = false;
}

/** A refusal before any book was asked (no book, no position): said here. */
function answered(answer: PaperAnswer): PaperAnswer {
  if (!answer.ok) onRefused(answer.reason);
  return answer;
}

/** An order the person moved after the press: its receipt's promise says so. Never in the move's way. */
function movedOrder(key: string): void {
  try {
    useReceipts.getState().moved(key);
  } catch {
    /* A device that keeps nothing: the move stands without its receipt's word. */
  }
}

/**
 * The key of the practice order behind a line as the page sees it (`<generation>~paper-3`, a leg `…:1`): the key the
 * order was born with (`PracticeBook.keyOf`) — the same while its book is made again; null — no practice order.
 */
function lineKey(coin: string, line: PaperState['lines'][number]): string | null {
  const intent = line.intent_id ?? line.id;
  const at = intent.indexOf('~');
  const paper = at > 0 ? intent.slice(at + 1).split(':')[0]! : '';
  if (!/^paper-\d+$/.test(paper)) return null;
  const generation = Number(intent.slice(0, at));
  const book = entries.get(coin)?.book;
  return book && book.generation === generation ? book.keyOf(paper) : orderKey(coin, generation, paper);
}

/**
 * The keys of the practice orders that stand now (`orderKey`, as each was born), from the books' lines as the page sees
 * them: a receipt's resting order no longer among them is gone, and an algorithm's order made again with its book is not.
 */
export function openOrderKeys(books: Readonly<Record<string, PaperState>>): ReadonlySet<string> {
  const out = new Set<string>();
  for (const [coin, state] of Object.entries(books))
    for (const line of state.lines) {
      const key = lineKey(coin, line);
      if (key) out.add(key);
    }
  return out;
}

/**
 * A practice order's key: this tab, the market, the book's generation and the paper order it was born with — unique
 * across reloads and books made again, as a `cloid` is on Hyperliquid. The order keeps it for its whole life: in a book
 * made again on a new balance, and after a reload, from what the browser kept (`PracticeBook.keyOf`). The order's receipt
 * finds its promise by it, the practice algorithm that placed it its order.
 */
export function orderKey(coin: string, generation: number, paper: string): string {
  return `p|${TAB}|${coin}|${generation}|${paper}`;
}

/**
 * A new order from the ticket. A market order fills at the slippage the book shows for its size — that order alone. Taken,
 * the answer names the order's key (`orderKey`): the ticket keeps its promise under it.
 */
/** `moved` — an order of the person's placed again at a new price: the page's own limits weighed it when it first went. */
export function placeOrder(coin: string, order: EntryOrder, opts: Readonly<{ leverage: number; margin: MarginMode; slippageBps?: number; moved?: boolean }>): PaperAnswer & Readonly<{ order?: string }> {
  const ready = readyToPlace(coin, order, opts);
  if (!ready.ok) return ready;
  const { book, draft } = ready;
  const answer = asMoved(opts.moved === true, () => (order.kind === 'market' ? book.takeMarket(draft, opts.slippageBps ?? PRACTICE_SLIPPAGE_BPS) : book.take(draft)));
  return withKey(book, answer);
}

/**
 * A post-only limit of the person's — the desk's press and drag, a `tif: 'Alo'` order live: it never takes —
 * one the paper's last price already went past is refused (`post_only`), as Hyperliquid refuses one that would match —
 * and its fill pays Hyperliquid's maker rate alone, as the live one pays RXN no fee (`practiceFees().postOnly`). The
 * ticket's limits pay RXN's 2 bps as before (`placeOrder`).
 */
export function placePostOnly(
  coin: string,
  order: Extract<EntryOrder, { kind: 'limit' }>,
  opts: Readonly<{ leverage: number; margin: MarginMode; moved?: boolean }>,
): (PaperAnswer | PostOnlyRefusal) & Readonly<{ order?: string }> {
  const ready = readyToPlace(coin, order, opts);
  if (!ready.ok) return ready;
  const { book, draft } = ready;
  const answer = asMoved(opts.moved === true, () => book.takePostOnly(draft, plain(practiceFees().postOnly)));
  return withKey(book, answer);
}

/** The book a new order goes on, under the ticket's leverage and margin while it is flat, and the order's draft. */
function readyToPlace(
  coin: string,
  order: EntryOrder,
  opts: Readonly<{ leverage: number; margin: MarginMode }>,
): Readonly<{ ok: true; book: PracticeBook; draft: ChartIntentDraft }> | Readonly<{ ok: false; reason: PaperRefusal }> {
  const refused = (reason: PaperRefusal) => {
    onRefused(reason);
    return { ok: false as const, reason };
  };
  const book = bookOf(coin);
  if (!book) return refused('no_price');
  const base = rulesFor(coin, book, Number(book.rulesNow.start), book.mode === 'replay');
  if (base) {
    const flat = book.flat;
    book.rules({ ...base, start: book.rulesNow.start, margin: flat ? opts.margin : book.rulesNow.margin, ...(flat ? { leverage: plain(opts.leverage) } : {}) });
  }
  const draft = entryDraft(coin, order, triggerKindOf(book.mode === 'replay'));
  if (!draft) return refused('not_offered');
  return { ok: true, book, draft };
}

/** Taken, the answer names the order's key (`orderKey`). A replay's orders are yesterday's prices: no receipt is kept for them. */
function withKey<A extends PaperAnswer | PostOnlyRefusal>(book: PracticeBook, answer: A): A & Readonly<{ order?: string }> {
  return answer.ok && book.placed && book.mode !== 'replay' ? { ...answer, order: book.keyOf(book.placed) } : answer;
}

/** Closes a share of the position at the market (1 — all of it). */
export function closePosition(coin: string, share = 1): PaperAnswer {
  const book = bookOf(coin);
  const position = book?.state().position;
  if (!book || !position) return answered({ ok: false, reason: 'no_position' });
  const size = Math.abs(Number(position.size));
  const part = share >= 1 ? position.size.replace(/^-/, '') : lotSize(size * share, Math.max(0, (book.instrument.lot.split('.')[1] ?? '').length));
  const side: Side = position.size.startsWith('-') ? 'buy' : 'sell';
  const draft = closeDraft(coin, side, part);
  return draft ? book.take(draft) : answered({ ok: false, reason: 'not_offered' });
}

/**
 * Reduce-only from the ticket: `size` coins of the position closed at the market — never more than is held — as the
 * paper account closes (`closeDraft`); against the position only.
 */
export function reducePosition(coin: string, size: string): PaperAnswer {
  const book = bookOf(coin);
  const position = book?.state().position;
  if (!book || !position) return answered({ ok: false, reason: 'no_position' });
  const held = Math.abs(Number(position.size));
  const part = Number(size) >= held ? position.size.replace(/^-/, '') : size;
  const side: Side = position.size.startsWith('-') ? 'buy' : 'sell';
  const draft = closeDraft(coin, side, part);
  return draft ? book.take(draft) : answered({ ok: false, reason: 'not_offered' });
}

/** A take profit and/or a stop loss on the open position: the new ones placed first, then the old ones go. */
export function setExits(coin: string, tp: string | null, sl: string | null): PaperAnswer {
  const book = bookOf(coin);
  const position = book?.state().position;
  if (!book || !position) return answered({ ok: false, reason: 'no_position' });
  const side: Side = position.size.startsWith('-') ? 'buy' : 'sell';
  const lines = book.state().lines;
  const old = lines.filter((l) => l.reduce_only && l.leg > 0 && !lines.some((x) => x.intent_id === l.intent_id && x.leg === 0)).map((l) => l.id);
  if (tp || sl) {
    const draft = exitsDraft(coin, side, tp, sl, triggerKindOf(book.mode === 'replay'));
    const answer = draft ? book.take(draft) : answered({ ok: false, reason: 'not_offered' });
    if (!answer.ok) return answer;
  }
  for (const id of old) book.take(cancelDraft(coin, id));
  return { ok: true };
}

export function cancelOrder(coin: string, target: string): PaperAnswer {
  const book = bookOf(coin);
  if (!book) return answered({ ok: false, reason: 'no_order' });
  return book.take(cancelDraft(coin, target));
}

/**
 * A paper limit turned reduce-only at its own price, `coins` of it at most (the day's loss: an exit kept that can no
 * longer turn the position over). The paper account has no change in place: the limit is taken off and placed again
 * reduce-only — one that cannot be placed again is gone, as an exit the venue would not change is taken off.
 */
export function turnReduceOnly(coin: string, target: string, coins: string): PaperAnswer {
  const book = entries.get(coin)?.book ?? null;
  const line = book?.state().lines.find((l) => l.id === target) ?? null;
  if (!book || !line || (!line.trigger && !line.price)) return { ok: false, reason: 'no_order' };
  const gone = cancelOrder(coin, target);
  paperExits.delete(target);
  if (!gone.ok) return gone;
  /* A limit at its price; a stop at its trigger, at the market or at its limit. */
  const order: EntryOrder = line.trigger ? { kind: 'stop', side: line.side, size: coins, trigger: String(line.trigger), limit: line.price ? String(line.price) : null } : { kind: 'limit', side: line.side, size: coins, price: String(line.price) };
  const draft = entryDraft(coin, order, 'mark');
  if (!draft) return { ok: false, reason: 'not_offered' };
  return placeExit(coin, book, { ...draft, params: { ...draft.params, reduce_only: true } });
}

/**
 * The paper lines placed as exits — reduce-only in intent. The paper executor keeps a limit's and a stop's reduce-only
 * mark but does not act on it (a reduce-only limit fills past the position as any limit), so the desk keeps it: an exit
 * is never weighed as an order that could open (`isPaperExit`), and on every change of the paper account its exits are
 * held to their position (`guardPaperExits`) — cut, or taken off once the position is gone or turned.
 */
const paperExits = new Set<string>();

/** Whether a paper line is an exit: reduce-only as the book marks it, or as the desk placed it. */
export const isPaperExit = (line: Readonly<{ id: string; reduce_only?: boolean | null }>): boolean => line.reduce_only === true || paperExits.has(line.id);

/** A draft placed as an exit: the lines it adds kept as the desk's exits. */
function placeExit(coin: string, book: PracticeBook, draft: ChartIntentDraft): PaperAnswer {
  const before = new Set(book.state().lines.map((l) => l.id));
  gridPlacing = true;
  try {
    const answer = book.take(draft);
    for (const l of book.state().lines) if (!before.has(l.id)) paperExits.add(l.id);
    return answer;
  } finally {
    gridPlacing = false;
  }
}

let guarding = false;

/**
 * The desk's exits held to their position on every change of the paper account, as the venue holds a reduce-only order:
 * the position gone or turned — every exit of its old side taken off; the exits of a limit together past the position — the
 * farthest cut; a stop past the position — cut to it. An exit no longer on the book is forgotten.
 */
export function guardPaperExits(): void {
  if (guarding || paperExits.size === 0) return;
  guarding = true;
  try {
    for (const [coin, entry] of entries) {
      const book = entry.book;
      if (!book) continue;
      const st = book.state();
      const open = st.lines.filter((l) => PAPER_OPEN.has(l.state));
      for (const id of [...paperExits]) if (!st.lines.some((l) => l.id === id && PAPER_OPEN.has(l.state))) paperExits.delete(id);
      const exits = open.filter((l) => paperExits.has(l.id));
      if (exits.length === 0) continue;
      const held = Number(st.position?.size ?? 0) || 0;
      const side = held > 0 ? 'sell' : held < 0 ? 'buy' : null;
      for (const l of exits) {
        if (l.side === side) continue;
        cancelOrder(coin, l.id);
        paperExits.delete(l.id);
      }
      if (!side) continue;
      const decimalsOf = (l: { remaining: unknown }) => (String(l.remaining).split('.')[1] ?? '').length;
      for (const l of exits.filter((x) => x.side === side && x.trigger)) {
        if ((Number(l.remaining) || 0) <= Math.abs(held) + 1e-12) continue;
        const d = decimalsOf(l);
        turnReduceOnly(coin, l.id, (Math.floor(Math.abs(held) * 10 ** d) / 10 ** d).toFixed(d));
      }
      let left = Math.abs(held) - open.filter((l) => l.side === side && l.reduce_only && !l.trigger && !paperExits.has(l.id)).reduce((sum, l) => sum + (Number(l.remaining) || 0), 0);
      const limits = exits.filter((x) => x.side === side && !x.trigger).sort((a, b) => (side === 'sell' ? Number(a.price) - Number(b.price) : Number(b.price) - Number(a.price)));
      for (const l of limits) {
        const size = Number(l.remaining) || 0;
        if (size <= left + 1e-12) {
          left -= size;
          continue;
        }
        const d = decimalsOf(l);
        const cut = Math.floor(Math.max(0, left) * 10 ** d) / 10 ** d;
        if (cut > 0) turnReduceOnly(coin, l.id, cut.toFixed(d));
        else {
          cancelOrder(coin, l.id);
          paperExits.delete(l.id);
        }
        left -= cut;
      }
    }
  } finally {
    guarding = false;
  }
}

// ---------- The replay ----------

type Replay = { coin: string; clock: ReplayClock; source: ChartSource; book: PracticeBook; generation: number; offClock: () => void; offBook: () => void; seen: Set<string> };

let replay: Replay | null = null;
let replayGeneration = 0;
let replayStarting = false;

/** The replay running now — its clock, its source and its account — for the chart to draw and feed. */
export function replaySession(): Readonly<{ coin: string; clock: ReplayClock; source: ChartSource; book: PracticeBook; generation: number }> | null {
  return replay;
}

/** Midnight before yesterday's first minute, in this browser's zone. */
export function yesterday(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return d.getTime();
}

/** How far back a replay may start: the minute bars the venue keeps. */
export const replayFrom = (now = Date.now()): number => now - MINUTES_KEPT * 60_000;

function clockFor(at: number, instrument: Instrument, speed?: number): ReplayClock {
  return new ReplayClock({ at, step: MINUTE, end: Date.now(), session: instrument.session, speed: (speed ?? 10) as ReplaySpeed });
}

function showClock(r: Replay): void {
  r.offClock();
  const tell = () => {
    const s = r.clock.state;
    const price = r.book.last ? Number(r.book.last.price) : null;
    usePractice.setState({ replay: { coin: r.coin, at: s.at, playing: s.playing, ended: s.ended, speed: s.speed, step: r.clock.step, generation: r.generation, price } });
  };
  r.offClock = r.clock.subscribe(tell);
  tell();
}

/** A replay of a market from a moment (yesterday's first minute by default) on an account of its own. */
export async function startReplay(coin: string, at = yesterday()): Promise<boolean> {
  if (!practiceOpens(coin) || replayStarting) return false;
  replayStarting = true;
  try {
    stopReplay();
    let instrument: Instrument;
    try {
      instrument = await chartFeed().source.instrument(coin);
    } catch {
      return false;
    }
    const rules = rulesFor(coin, null, PRACTICE_START, true);
    if (!rules || !usePractice.getState().on) return false;
    const clock = clockFor(Math.max(replayFrom(), at), instrument);
    const book = new PracticeBook({ instrument, rules, mode: 'replay', onNote, precheck, onRefused });
    replayGeneration += 1;
    const r: Replay = { coin, clock, source: replaySource(chartFeed().source, clock), book, generation: replayGeneration, offClock: () => {}, offBook: () => {}, seen: new Set() };
    r.offBook = book.subscribe((state) => {
      for (const t of state.trades)
        if (!r.seen.has(t.id)) {
          r.seen.add(t.id);
          sayTrade(coin, journalLine(coin, book, t).entry.what, true);
        }
      usePractice.setState({ replayState: state });
      const view = usePractice.getState().replay;
      if (view) usePractice.setState({ replay: { ...view, price: book.last ? Number(book.last.price) : null } });
    });
    replay = r;
    usePractice.setState({ replayState: book.state() });
    showClock(r);
    return true;
  } finally {
    replayStarting = false;
  }
}

/** Another date of the same replay: a new stream of prices, refused while its account holds something. */
export function replayDate(at: number): boolean {
  const r = replay;
  if (!r) return false;
  if (!r.book.flat) {
    say(replayWords(chartLang()).flatFirst, 'bad');
    return false;
  }
  const speed = r.clock.speed;
  r.clock.dispose();
  r.clock = clockFor(Math.max(replayFrom(), at), r.book.instrument, speed);
  r.source = replaySource(chartFeed().source, r.clock);
  replayGeneration += 1;
  r.generation = replayGeneration;
  showClock(r);
  return true;
}

/** Back to live: the replay and its account end; what the account made is said once. */
export function stopReplay(): void {
  const r = replay;
  if (!r) return;
  replay = null;
  const account = r.book.state().account;
  const made = Number(account.equity) - Number(account.start);
  r.offClock();
  r.offBook();
  r.clock.dispose();
  r.book.dispose();
  usePractice.setState({ replay: null, replayState: null });
  if (r.book.state().trades.length) tell('replayEnded', { result: `${made >= 0 ? '+' : '−'}$${Math.abs(made).toFixed(2)}` }, made >= 0 ? 'good' : 'info');
}
