import { create } from 'zustand';
import { bookPath, keptMoney, practiceSources, practiceTradeFills, type BookBar, type BookEnd, type BookFill, type BookFunding, type BookLevel } from '../../engine/journal-book.ts';
import { tradesOf } from '../../engine/journal-trades.ts';
import { cleanNote, entriesOfTrades, type PlanEntry } from '../../engine/plan.ts';
import { receiptFillsOf, receiptsOf } from '../../engine/receipt.ts';
import { candlesOf, fundingOf } from '../../engine/backtest.ts';
import { candleSpans, fundingAt, newsAt, ownFundingKnown, trendAt, type JournalHeadline } from '../../engine/trade-journal.ts';
import { TREND_FRAMES } from '../../engine/trend.ts';
import { hlFetch, hlLoad } from '../market/info.ts';
import { JOURNAL, JOURNAL_STORE } from '../network.ts';
import { parseStored, PRACTICE_STORE_KEY, type LedgerEntry } from '../practice/ledger.ts';
import { barsOf, builderFeesOf, closedTradesOf, keptOf, keptSpanOf, venuePnlOf } from './journal-build.ts';
import { entriesOf, useJournalEntries } from './journal-entries.ts';
import { journalDb, within } from './journal-db.ts';
import { fundingBodyOf, fundingReadFor, readTradesFunding, unfundedWhy, type UnfundedWhy } from './journal-funding.ts';
import { heardFor, type HeardWindow } from './journal-heard.ts';
import { FIRST_WAIT_MS, paceState, readAfterTrading, readWeight } from './journal-pace.ts';
import type { KeptFunding } from './own-funding.ts';
import { DEVICE_KEY, EMPTY_NOTE, keyMessageOf, mergeKept, noteSaysSomething, parseKept, parseNote, type DrawnLine, type JournalKept, type JournalNote, type KeptMarket, type KeptPlan } from './journal-kept.ts';
import { info } from './read.ts';
import { byOfCloid, parsePromises, RECEIPTS_STORE } from './receipts.ts';

/**
 * The trader journal's page in the browser: the account's trades whole — from the venue's fills, its funding
 * and its orders, with what RXN's side keeps for the account (older trades, the minute bars and seconds kept, the plan,
 * the notes) — and the Demo account's trades from this browser's practice journal, each a `JournalTrade`-like row the
 * page lists, sums and opens. The money of a trade is the engine's from its fills (`engine/journal-book.ts` `bookPath`).
 *
 * The notes follow the person to every device once a device's key is opened by one signature of the account's wallet
 * (`journal-kept.ts` `keyMessageOf`); before that, and always in Demo, they stay in this browser and say so.
 */

export type JournalPlace = 'live' | 'demo';

export type JournalTradeRow = Readonly<{
  id: string;
  place: JournalPlace;
  coin: string;
  side: 'long' | 'short';
  openedAt: number;
  closedAt: number;
  fills: readonly BookFill[];
  funding: readonly BookFunding[];
  /** RXN's part of the fees (in `fees`); null in Demo — practice charges one fee. */
  feeRxn: number | null;
  end: BookEnd;
  levels: readonly BookLevel[];
  levelsKnown: boolean;
  plan: KeptPlan | null;
  market: KeptMarket | null;
  slippageUsd: number | null;
  /** The trade's money from its fills: price result, fees paid, funding received (below zero — paid), net. */
  price: number;
  fees: number;
  funding$: number;
  net: number;
  peak: number;
  entry: number | null;
  exit: number | null;
  /** Whether every hour of the trade's funding was read. */
  funded: boolean;
  /** Why it was not, each with its own words (`journal-funding.ts` `UnfundedWhy`); null — it was. */
  unfunded: UnfundedWhy | null;
  /** How many fills the trade had: more than `fills` holds when the kept list was cut to its ends. */
  fillCount: number;
  /** Whether a kept list was cut to its ends: its rows do not add up to the money, and the card says so. */
  cut: boolean;
}>;

/**
 * Where a note went: where it belongs (the server once the device's key is open, else this browser); to this browser only
 * because the server did not take it, or refused it as one past the account's room; nowhere — this browser keeps nothing.
 */
export type NoteSaved = 'saved' | 'here' | 'full' | 'none';

export type SyncState = 'none' | 'asking' | 'on' | 'declined' | 'off' | 'failed';

/**
 * What the notes line of a person's own account offers: `device` — this build keeps nothing on RXN's side
 * (`RXN_JOURNAL_STORE`), so one line says the notes live on this device and no signature is asked for; `ask` — a button
 * to keep them on every device; `state` — where they are now.
 */
export const syncOffer = (keeps: boolean, sync: SyncState): 'device' | 'ask' | 'state' => (!keeps ? 'device' : sync === 'none' || sync === 'declined' || sync === 'failed' ? 'ask' : 'state');

const BOOK_STORE = 'rxn.journal.book.v1';
const KEYS_STORE = 'rxn.journal.keys.v1';
/** On each visit the newest trades with no way counted yet get their bars read and kept: at most this many, this recent. */
const KEEP_NOW_MOST = 5;
const KEEP_NOW_DAYS = 3;

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
const readJson = (key: string): Record<string, unknown> => {
  try {
    const raw = JSON.parse(storage()?.getItem(key) ?? 'null') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const writeJson = (key: string, value: unknown): boolean => {
  try {
    const s = storage();
    if (!s) return false;
    s.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

/* ------------------------------------------------------ this browser -- */

/** The notes this browser keeps (page storage, small): the Demo trades' bars live in IndexedDB (`journal-db.ts`). */
type Local = { v: 1; live: Record<string, Record<string, JournalNote>>; demo: Record<string, JournalNote> };

/** The Demo trades' bars of an earlier build being moved to IndexedDB: once at a time. */
let movingDemo = false;

function readLocal(): Local {
  const raw = readJson(BOOK_STORE);
  const notesOf = (v: unknown): Record<string, JournalNote> => {
    const out: Record<string, JournalNote> = {};
    if (v && typeof v === 'object') for (const [id, n] of Object.entries(v as Record<string, unknown>)) {
      const note = parseNote(n);
      if (note && noteSaysSomething(note)) out[id] = note;
    }
    return out;
  };
  const live: Record<string, Record<string, JournalNote>> = {};
  if (raw.live && typeof raw.live === 'object') for (const [w, n] of Object.entries(raw.live as Record<string, unknown>)) if (/^0x[0-9a-f]{40}$/.test(w)) live[w] = notesOf(n);
  /* An earlier build kept the Demo trades' bars here: they go to IndexedDB, and the page storage is given back only once
     every one of them is written there — a browser without IndexedDB keeps them where they are. */
  if (raw.demoKept && typeof raw.demoKept === 'object' && !movingDemo) {
    movingDemo = true;
    const all = Object.values(raw.demoKept as Record<string, unknown>).map(parseKept).filter((k): k is JournalKept => !!k?.demo);
    void Promise.all(all.map((k) => journalDb.keepDemo(k)))
      .then((written) => {
        if (!written.every(Boolean)) return;
        const now = readJson(BOOK_STORE);
        delete now.demoKept;
        writeJson(BOOK_STORE, now);
      })
      .finally(() => {
        movingDemo = false;
      });
  }
  return { v: 1, live, demo: notesOf(raw.demo) };
}

/** The notes kept here; the Demo bars of an earlier build stay beside them until they are written to IndexedDB (`readLocal`). */
const writeLocal = (local: Local): boolean => {
  const was = readJson(BOOK_STORE);
  return writeJson(BOOK_STORE, was.demoKept ? { ...local, demoKept: was.demoKept } : local);
};

/**
 * The lines written on rxn.gg/portfolio's journal in this browser (`rxn.journal.notes.v1`, by wallet and trade): the
 * page starts each trade's «why» from them, until the person writes here. Read as the browser kept them, each through
 * the engine's own reading of a line.
 */
function portfolioLines(wallet: string): Readonly<Record<string, string>> {
  const kept = readJson('rxn.journal.notes.v1');
  const mine = kept.v === 1 && kept.wallets && typeof kept.wallets === 'object' ? (kept.wallets as Record<string, unknown>)[wallet] : null;
  const out: Record<string, string> = {};
  if (mine && typeof mine === 'object') for (const [id, k] of Object.entries(mine as Record<string, unknown>)) {
    const line = cleanNote((k as { note?: unknown } | null)?.note);
    if (line && /^[A-Za-z0-9:@/_-]{1,32}:(?:long|short):\d{1,16}$/.test(id)) out[id] = line;
  }
  return out;
}

export const keyOf = (wallet: string): string | null => {
  const k = readJson(KEYS_STORE)[wallet.toLowerCase()];
  return typeof k === 'string' && DEVICE_KEY.test(k) ? k : null;
};

/* ------------------------------------------------------ the server -- */

async function api(method: 'GET' | 'PUT' | 'POST', path: string, key: string | null, body?: unknown): Promise<Readonly<{ status: number; body: Record<string, unknown> | null }>> {
  try {
    const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Journal-Key': key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', credentials: 'same-origin' });
    return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  } catch {
    return { status: 0, body: null };
  }
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256Hex = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');
const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

/** A wallet that signs: the one the page has the account open with, or one of the browser's. */
export type JournalSigner = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

/* ------------------------------------------------------ rows -- */

/**
 * A row from a kept trade: its money as the engine counts it (`keptMoney`) — from its fills, or from the sums over all of
 * them where a kept list was cut to its ends, and its funding only where every hour of it was read: else after fees only.
 */
export function rowOf(kept: JournalKept, place: JournalPlace): JournalTradeRow {
  const funded = place === 'demo' || kept.fundingRead;
  const p = keptMoney({ fills: kept.fills, funding: kept.funding, sums: kept.sums, funded });
  return {
    id: kept.id,
    place,
    coin: kept.coin,
    side: kept.side,
    openedAt: kept.openedAt,
    closedAt: kept.closedAt,
    fills: kept.fills,
    funding: kept.funding,
    feeRxn: place === 'demo' ? null : kept.feeRxn,
    end: kept.end,
    levels: kept.levels,
    levelsKnown: kept.levelsKnown,
    plan: kept.plan,
    market: kept.market,
    slippageUsd: kept.slippageUsd,
    price: p.price,
    fees: p.fees,
    funding$: p.funding,
    net: p.net,
    peak: p.peak,
    entry: p.entry,
    exit: p.exit,
    funded,
    unfunded: funded ? null : ownFundingKnown(kept.coin) ? 'unread' : 'venue',
    fillCount: kept.sums?.fills ?? kept.fills.length,
    cut: p.cut,
  };
}

/** A row as the next visit's list needs it: its figures without its fills and payments, which the fresh read brings. */
export const lightRow = (row: JournalTradeRow): JournalTradeRow => ({ ...row, fills: [], funding: [] });

/** The rows a visit left (`lightRow`), each as it was written; anything that does not read as one is left out. */
export function keptRowsOf(rows: readonly unknown[]): JournalTradeRow[] {
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  return rows.filter((r): r is JournalTradeRow => {
    const o = r as Partial<JournalTradeRow> | null;
    return !!o && typeof o.id === 'string' && o.place === 'live' && typeof o.coin === 'string' && (o.side === 'long' || o.side === 'short') && num(o.openedAt) && num(o.closedAt) && num(o.net) && num(o.fees) && num(o.funding$) && num(o.price) && Array.isArray(o.levels);
  });
}

/**
 * The plans the trades were opened with, as the ticket kept them on this device, by trade id: each entry to one trade
 * only — its market and side, the nearest in time (`engine/plan.ts` `entriesOfTrades`), so a scalper's next entry
 * without a plan never wears the first one's stop and risk.
 */
export function plansFor(entries: readonly PlanEntry[], trades: readonly Readonly<{ coin: string; side: 'long' | 'short'; openedAt: number }>[]): ReadonlyMap<string, Readonly<{ plan: KeptPlan | null; market: KeptMarket | null }>> {
  const byTrade = entriesOfTrades(trades.map((t) => ({ id: `${t.coin}:${t.side}:${t.openedAt}`, coin: t.coin, side: t.side, openedAt: t.openedAt })), entries);
  return new Map([...byTrade].map(([id, e]) => [id, planOfEntry(e)] as const));
}

/** The plan and the market at the entry an entry of the ticket kept. */
function planOfEntry(e: PlanEntry): Readonly<{ plan: KeptPlan | null; market: KeptMarket | null }> {
  const plan: KeptPlan | null = e.plan ? { why: e.plan.why, note: e.plan.note, stop: e.plan.stop, target: e.plan.target, size: e.plan.size, lot: e.plan.lot, riskUsd: e.plan.riskUsd, rewardUsd: e.plan.rewardUsd } : null;
  const trend = Object.fromEntries(Object.entries(e.trend).map(([frame, v]) => [frame, v?.way ?? null])) as KeptMarket['trend'];
  return { plan, market: { trend, fundingHourly: e.fundingHourly, news: e.news.length } };
}

/**
 * What the tickets promised against what came, for each trade: the price part of every receipt whose fills stand in the
 * trade's market and time (`engine/receipt.ts`), in dollars, below zero worse. Null — no promise kept on this device.
 */
export function slippageOf(fillsBody: unknown, owner: string, promisesText: string | null, trades: readonly Readonly<{ id: string; coin: string; openedAt: number; closedAt: number }>[], now: number): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  const fills = receiptFillsOf(fillsBody, owner, byOfCloid);
  const promises = parsePromises(promisesText);
  if (!fills || !promises.length) return out;
  for (const r of receiptsOf({ promises, fills, place: 'live', account: owner, now })) {
    if (!r.promise || !r.fact) continue;
    const book = r.causes.reduce((s, c) => s + (c.kind === 'book' ? c.usd : 0), 0);
    const t = trades.find((x) => x.coin === r.coin && r.fact!.first >= x.openedAt && r.fact!.last <= x.closedAt);
    if (t) out.set(t.id, Number(((out.get(t.id) ?? 0) - book).toFixed(4)));
  }
  return out;
}

/** The finest bars a kept trade has, when they are fine enough to tell its way: three bars of the trade at least. */
export function finestOf(kept: Pick<JournalKept, 'openedAt' | 'closedAt' | 'seconds' | 'minutes'>): Readonly<{ bars: readonly BookBar[]; grain: number }> | null {
  const grain = kept.seconds?.bars.length ? 1_000 : (kept.minutes?.grain ?? 0);
  const bars = kept.seconds?.bars.length ? kept.seconds.bars : (kept.minutes?.bars ?? []);
  return bars.length && grain && kept.closedAt - kept.openedAt >= 3 * grain ? { bars, grain } : null;
}

/**
 * A kept trade with its way counted from the finest bars it keeps: the seconds when there are, else the minutes — never
 * for a trade shorter than three of its bars, whose most in profit and in loss a coarse bar cannot tell, nor for one whose
 * kept lists were cut to their ends: its fills are not all there to count a way from.
 */
export function withWay(kept: JournalKept): JournalKept {
  const finest = finestOf(kept);
  if (!finest || keptMoney({ fills: kept.fills, funding: kept.funding, sums: kept.sums, funded: true }).cut) return kept;
  const { bars, grain } = finest;
  const p = bookPath({ fills: kept.fills, funding: kept.funding, bars, grain });
  return { ...kept, way: { best: p.best, worst: p.worst, grain } };
}

/* ------------------------------------------------------ the store -- */

type State = {
  address: string | null;
  live: 'idle' | 'reading' | 'ready' | 'unread';
  liveRows: readonly JournalTradeRow[];
  /** All the fills one read gives were read: the trades before this moment are not here; null — every fill was. */
  reach: number | null;
  /** The account's funding: being read, read whole, read in part (the rest after fees only, said on each). */
  funding: 'reading' | 'read' | 'partial';
  /**
   * The list on screen is the one the last visit left (`journal-db.ts` `rows`), shown at once while the fresh one is read:
   * when it was left, and whether Hyperliquid did not answer this time. Null — the list is this visit's own.
   */
  lastVisit: Readonly<{ at: number; failed: boolean }> | null;
  /** Whether this browser keeps the funding read for the next visit to go on from: else each visit starts again. */
  fundingKept: boolean;
  /** The account's orders — the stops and targets with when they stood: being read, read, or not read this visit. */
  orders: 'reading' | 'read' | 'unread';
  /** A read of the journal waits for trading's room: the page says so. */
  waiting: boolean;
  demo: 'idle' | 'ready';
  demoRows: readonly JournalTradeRow[];
  notes: Readonly<Record<string, JournalNote>>;
  demoNotes: Readonly<Record<string, JournalNote>>;
  sync: SyncState;
  /** The kept trades with their bars, as each card opens. */
  full: Readonly<Record<string, JournalKept>>;
  /** Each trade's way in profit and in loss, where it was counted. */
  ways: Readonly<Record<string, JournalKept['way']>>;
  /** The trades whose market at the entry a card is reading now. */
  marketReading: Readonly<Record<string, true>>;
  /** Where a note could not be kept: this browser keeps nothing. */
  saved: boolean;
  loadLive(address: string): void;
  loadDemo(): void;
  /** The Demo trades from this browser's practice journal, with the windows the trading pages heard and the bars kept. */
  showDemo(windows: readonly HeardWindow[], kept: Readonly<Record<string, JournalKept>>): void;
  /** A trade whole with its bars; `background` — kept while the list stands, without the market at the entry. */
  openTrade(row: JournalTradeRow, background?: boolean): Promise<JournalKept | null>;
  keepDrawn(row: JournalTradeRow, drawn: readonly DrawnLine[]): void;
  writeNote(row: JournalTradeRow, note: JournalNote): Promise<NoteSaved>;
  connect(signer: JournalSigner): Promise<SyncState>;
};

let turn = 0;
/** What was read for the account on screen: the card builds kept trades from it. */
let read: { address: string; fills: unknown; orders: unknown; funding: KeptFunding; trades: ReturnType<typeof closedTradesOf> } | null = null;

const now = () => Date.now();

/** Venue fills one read gives: the newest. With them all, the trades before the oldest are not read. */
export const FILLS_READ = 2_000;
/** `userFunding` reads a visit makes at most (500 rows a page): the newest trades first; the next visit goes on. */
const FUNDING_READS = 8;
/** A read someone waits on — the orders, the funding, a card's candles — waits for trading's room no longer than this. */
const WAIT_MOST_MS = FIRST_WAIT_MS;

const pace = paceState();
let onWaiting: (on: boolean) => void = () => {};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One read of the venue as the journal makes it (`journal-pace.ts`): only when trading has room — within its own share of
 * the browser's minute, half of it beside a terminal or a desk, never into a pause, a minute's hold after it found the venue
 * busy; a card opened before the background. `first` — a read the page cannot stand without (the fills): it waits its turn
 * at most `FIRST_WAIT_MS`, then goes, and is not asked again; `most` — any other read someone waits on waits no longer than
 * that. The page's own reader still keeps the venue's limit. While a read waits, the page says it waits for trading.
 */
function ask(body: Readonly<Record<string, unknown>>, how: Readonly<{ background?: boolean; first?: boolean; most?: number }> = {}): Promise<unknown> {
  return readAfterTrading(() => info(body, hlFetch), readWeight(body), how, pace, { load: hlLoad, now, pause, onWaiting: (on) => onWaiting(on) });
}

/**
 * The market at a trade's entry, rebuilt by the engine for any trade (`engine/trade-journal.ts`): the trend on its three
 * frames from the candles closed before it, the hour's funding, and how many of RXN News' headlines of the hour before
 * it there were. Null — the candles did not read.
 */
async function marketAt(coin: string, at: number): Promise<KeptMarket | null> {
  const frames = await Promise.all(
    TREND_FRAMES.map(async (frame) => {
      const [span] = candleSpans([at], frame);
      const body = span ? await ask({ type: 'candleSnapshot', req: { coin, interval: frame, startTime: span.from, endTime: span.to } }, { most: WAIT_MOST_MS }).catch(() => null) : null;
      return [frame, candlesOf(body) ?? []] as const;
    }),
  );
  if (frames.every(([, bars]) => !bars.length)) return null;
  const board = trendAt(Object.fromEntries(frames), at);
  const funding = fundingOf(await ask({ type: 'fundingHistory', coin, startTime: at - 3_600_000, endTime: at + 2 * 3_600_000 }, { most: WAIT_MOST_MS }).catch(() => null)) ?? [];
  const trend = Object.fromEntries(TREND_FRAMES.map((frame) => [frame, board[frame]?.way ?? null])) as KeptMarket['trend'];
  return { trend, fundingHourly: fundingAt(funding, at), news: await newsCountAt(coin, at) };
}

/** RXN News' headlines of the hour before an entry; null — this build has no archive (`RXN_JOURNAL`) or it did not answer. */
async function newsCountAt(coin: string, at: number): Promise<number | null> {
  const news = await headlinesNear(at);
  return news === null ? null : newsAt(news, coin, at).length;
}

let archive: Promise<readonly JournalHeadline[] | null> | null = null;
/**
 * RXN News' headlines in the page's language, as the journal's archive serves them (`/api/journal/news`, with
 * `RXN_JOURNAL`); null — the archive did not answer: the card then says nothing of the news, never «none».
 */
function headlinesNear(_at: number): Promise<readonly JournalHeadline[] | null> {
  /* Without the archive's switch its address is a 404: not asked at all. */
  if (!JOURNAL) return Promise.resolve(null);
  archive ??= fetch(`/api/journal/news${document.documentElement.lang && document.documentElement.lang !== 'en' ? `?lang=${encodeURIComponent(document.documentElement.lang.slice(0, 2))}` : ''}`, { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((body: unknown) => {
      const list = body && typeof body === 'object' ? (body as { headlines?: unknown }).headlines : null;
      return Array.isArray(list) ? list.flatMap((h) => (h && typeof h.id === 'string' && typeof h.at === 'number' ? [{ id: h.id as string, at: h.at as number, market: typeof h.market === 'string' ? (h.market as string) : null }] : [])) : null;
    })
    .catch(() => null);
  return archive;
}

async function readCandles(coin: string, openedAt: number, closedAt: number, background = false) {
  const span = keptSpanOf({ openedAt, closedAt }, now());
  const candles = await ask({ type: 'candleSnapshot', req: { coin, interval: span.interval, startTime: span.start, endTime: span.end } }, background ? { background } : { most: WAIT_MOST_MS }).catch(() => null);
  return { span, candles };
}

async function heardOf(row: JournalTradeRow, account: string | null) {
  return heardFor(await journalDb.readHeard(), { coin: row.coin, openedAt: row.openedAt, closedAt: row.closedAt, place: row.place, account });
}

export const useJournalBook = create<State>((set, get) => {
  onWaiting = (on) => {
    if (get().waiting !== on) set({ waiting: on });
  };
  return {
    address: null,
    live: 'idle',
    lastVisit: null,
    liveRows: [],
    reach: null,
    funding: 'read',
    fundingKept: true,
    orders: 'read',
    waiting: false,
    demo: 'idle',
    demoRows: [],
    notes: {},
    demoNotes: {},
    sync: 'none',
    full: {},
    ways: {},
    marketReading: {},
    saved: true,

    loadLive(address) {
      const who = address.toLowerCase();
      if (get().address === who && get().live !== 'idle') return;
      const mine = (turn += 1);
      const local = readLocal();
      const notes: Record<string, JournalNote> = {};
      for (const [id, why] of Object.entries(portfolioLines(who))) notes[id] = { ...EMPTY_NOTE, why };
      Object.assign(notes, local.live[who] ?? {});
      /* Without RXN's store (`RXN_JOURNAL_STORE`) nothing is asked of the server: the notes live in this browser. */
      const keyHere = JOURNAL_STORE ? keyOf(who) : null;
      set({ address: who, live: 'reading', liveRows: [], reach: null, lastVisit: null, funding: 'reading', orders: 'reading', notes, sync: !JOURNAL_STORE ? 'off' : keyHere ? 'on' : 'none', full: {} });
      /* The list the last visit left, at once — the fresh one takes its place when its fills are read. */
      void journalDb.readRows(who).then((kept) => {
        if (mine !== turn || !kept || get().live !== 'reading') return;
        const rows = keptRowsOf(kept.rows);
        if (rows.length) set({ live: 'ready', liveRows: rows, reach: kept.reach, lastVisit: { at: kept.at, failed: false } });
      });
      void (async () => {
        const key = keyHere;
        /* The fills first, and the list from them at once: the orders and the funding come after it, each saying so. */
        const [fills, server, keptFunding, fundingKept] = await Promise.all([ask({ type: 'userFills', user: who }, { first: true }).catch(() => null), key ? api('GET', '/api/journal/trades', key) : Promise.resolve(null), journalDb.readFunding(who), journalDb.keeps()]);
        if (mine !== turn) return;
        if (!Array.isArray(fills)) {
          /* Hyperliquid did not answer: the last visit's list stays, and says so; without one, the page says it could not read. */
          const was = get().lastVisit;
          set(was ? { lastVisit: { ...was, failed: true } } : { live: 'unread' });
          return;
        }
        const trades = closedTradesOf(fills, who);
        /* All the fills one read gives: the trades before the oldest of them are not here, and the page says so. */
        const reach = fills.length >= FILLS_READ ? Math.min(...fills.map((f) => Number((f as { time?: unknown } | null)?.time)).filter(Number.isFinite)) : null;
        const fees = builderFeesOf(fills);
        const venuePnl = venuePnlOf(fills);
        const entries = entriesOf(useJournalEntries.getState().kept, who);
        const slip = slippageOf(fills, who, storage()?.getItem(RECEIPTS_STORE) ?? null, trades.map((t) => ({ id: `${t.coin}:${t.side}:${t.openedAt}`, coin: t.coin, openedAt: t.openedAt, closedAt: t.closedAt ?? t.openedAt })), now());
        const serverKept = Array.isArray(server?.body?.kept) ? (server!.body!.kept as unknown[]).map(parseKept).filter((k): k is JournalKept => k !== null) : [];
        const plans = plansFor(entries, trades);
        read = { address: who, fills, orders: undefined, funding: keptFunding, trades };
        /* The list from what is read so far: the orders once read, the funding where every hour of a trade was read. */
        const build = () => {
          const byId = new Map<string, JournalKept>();
          for (const k of serverKept) byId.set(k.id, k);
          const fundingBody = fundingBodyOf(read!.funding.rows);
          for (const trade of trades) {
            const id = `${trade.coin}:${trade.side}:${trade.openedAt}`;
            const { plan, market } = plans.get(id) ?? { plan: null, market: null };
            const closedAt = trade.closedAt ?? now();
            const made = keptOf({ trade, orders: read!.orders, funding: fundingBody, fundingRead: fundingReadFor({ coin: trade.coin, openedAt: trade.openedAt, closedAt }, read!.funding, now()), builderFees: fees, venuePnl, plan, market, slippageUsd: slip.get(id) ?? null, now: now() });
            if (made) byId.set(id, mergeKept(byId.get(id) ?? null, made));
          }
          return byId;
        };
        let byId = build();
        /* Why a trade is after fees only: of the trades the fills read now add up to, or one only RXN's side still keeps. */
        const inFills = new Set(trades.map((t) => `${t.coin}:${t.side}:${t.openedAt}`));
        const rowsOf = () =>
          [...byId.values()]
            .map((k) => {
              const r = rowOf(k, 'live');
              return r.funded ? r : { ...r, unfunded: unfundedWhy(r, now(), inFills.has(r.id)) };
            })
            .sort((a, b) => b.closedAt - a.closedAt);
        /* A card open meanwhile takes what was read since: its stops, its exit, its funding — its bars and lines stay. */
        const refreshOpen = () => {
          const open = get().full;
          let changed = false;
          const next: Record<string, JournalKept> = { ...open };
          for (const [id, k] of Object.entries(open)) {
            const b = byId.get(id);
            if (!b || k.demo) continue;
            next[id] = mergeKept(k, b);
            changed = true;
          }
          return changed ? { full: next } : {};
        };
        const serverNotes: Record<string, JournalNote> = {};
        if (server?.status === 200 && server.body?.notes && typeof server.body.notes === 'object') for (const [id, n] of Object.entries(server.body.notes as Record<string, unknown>)) {
          const note = parseNote(n);
          if (note) serverNotes[id] = note;
        }
        const sync: SyncState = !JOURNAL_STORE ? 'off' : !key ? 'none' : server?.status === 200 ? 'on' : server?.status === 401 ? 'none' : server?.status === 404 || server?.status === 503 ? 'off' : 'failed';
        const ways = Object.fromEntries([...byId.values()].filter((k) => k.way).map((k) => [k.id, k.way] as const));
        set({ live: 'ready', liveRows: rowsOf(), reach, lastVisit: null, fundingKept, notes: { ...get().notes, ...serverNotes }, sync, ways: { ...get().ways, ...ways } });
        /* Left for the next visit at once — a visit closed before its funding is read still leaves its list. */
        void journalDb.keepRows(who, get().liveRows.map(lightRow), reach, now());
        /* Notes written here before the key opened go up once. */
        if (sync === 'on') for (const [id, note] of Object.entries(local.live[who] ?? {})) if (!serverNotes[id]) void api('PUT', '/api/journal/note', key, { id, note });
        /* The orders: the stops and take-profits with when they stood — waiting for trading's room no longer than a read
           someone waits on; the card says they are being read meanwhile, never that the trade is older than them. */
        read.orders = await ask({ type: 'historicalOrders', user: who }, { most: WAIT_MOST_MS }).catch(() => undefined);
        if (mine !== turn) return;
        byId = build();
        set({ liveRows: rowsOf(), orders: read.orders === undefined ? 'unread' : 'read', ...refreshOpen() });
        void journalDb.keepRows(who, get().liveRows.map(lightRow), reach, now());
        /* The funding: what is left of it after the last visit, the newest trades first; what was read stays for the next.
           Behind a card the person opens, each read waiting no longer than a read someone waits on. */
        const got = await readTradesFunding((body) => ask(body, { background: true, most: WAIT_MOST_MS }), who, fills, read.funding, now(), FUNDING_READS).catch(() => ({ kept: read!.funding, whole: false, reads: 0 }));
        if (mine !== turn) return;
        read.funding = got.kept;
        /* Laid on what the store holds (`journal-db.ts`): a visit that read the store too late takes nothing away. */
        void journalDb.keepFunding(who, got.kept);
        byId = build();
        const rows = rowsOf();
        set({ liveRows: rows, funding: got.whole ? 'read' : 'partial', ...refreshOpen() });
        /* Left for the next visit, light: its list stands at once then. */
        void journalDb.keepRows(who, rows.map(lightRow), reach, now());
        /* The newest trades whose minutes the venue still serves and nobody kept: read and kept now, one at a time, after
           trading — their candles only; the market at the entry is read when a card opens. */
        const due = rows.filter((r) => now() - r.closedAt < KEEP_NOW_DAYS * 86_400_000 && !(byId.get(r.id)?.way)).slice(0, KEEP_NOW_MOST);
        for (const r of due) {
          if (mine !== turn) return;
          await get().openTrade(r, true).catch(() => null);
        }
      })();
    },

    loadDemo() {
      void Promise.all([journalDb.readHeard(), journalDb.readDemo()]).then(([heard, kept]) => get().showDemo(heard, kept));
    },

    showDemo(windows, keptById) {
      const local = readLocal();
      const stored = parseStored(storage()?.getItem(PRACTICE_STORE_KEY) ?? null, now());
      const lines = stored.ledger as readonly LedgerEntry[];
      const sources = practiceSources(lines);
      const byLine = new Map(lines.map((l) => [l.id, l] as const));
      const rows: JournalTradeRow[] = [];
      for (const t of tradesOf(sources)) {
        if (t.closedAt === null || t.partial) continue;
        const { fills, funding } = practiceTradeFills(t, byLine);
        if (!fills.length) continue;
        const id = `${t.coin}:${t.side}:${t.openedAt}`;
        const last = [...t.entries].reverse().map((e) => byLine.get(e)).find((l) => l && l.what !== 'funding');
        const end: BookEnd = last?.what === 'liquidation' ? 'liquidation' : last?.what === 'take_profit' ? 'take-profit' : last?.what === 'stop_loss' || last?.what === 'stop' ? 'stop' : 'close';
        const kept = keptById[id];
        const base: JournalKept = { v: 1, id, coin: t.coin, side: t.side, openedAt: t.openedAt, closedAt: t.closedAt, demo: true, fills, feeRxn: 0, funding, fundingRead: true, sums: null, end, levels: kept?.levels ?? [], levelsKnown: !!kept?.levels.length, minutes: kept?.minutes ?? null, seconds: kept?.seconds ?? null, drawn: kept?.drawn ?? null, plan: null, market: null, slippageUsd: null, way: kept?.way ?? null, savedAt: kept?.savedAt ?? 0 };
        const heard = heardFor(windows, { coin: t.coin, openedAt: t.openedAt, closedAt: t.closedAt, place: 'demo', account: null });
        /* The page heard the trade: the stops it saw are all there were (none, when none stood). */
        rows.push(rowOf(heard && !base.levels.length ? { ...base, levels: heard.levels, levelsKnown: true } : base, 'demo'));
      }
      const ways = Object.fromEntries(Object.values(keptById).filter((k) => k.way).map((k) => [k.id, k.way] as const));
      set({ demo: 'ready', demoRows: rows.sort((a, b) => b.closedAt - a.closedAt), demoNotes: local.demo, ways: { ...get().ways, ...ways } });
    },

    async openTrade(row, background = false) {
      const have = get().full[row.id];
      if (have?.minutes?.bars.length && (have.market || background)) return have;
      const account = row.place === 'live' ? get().address : null;
      const key = account ? keyOf(account) : null;
      let kept: JournalKept | null = null;
      if (row.place === 'live' && key && get().sync === 'on') {
        const one = await api('GET', `/api/journal/trades?id=${encodeURIComponent(row.id)}`, key);
        kept = one.status === 200 ? parseKept(one.body?.kept) : null;
      }
      if (row.place === 'demo') kept = (await journalDb.readDemo())[row.id] ?? null;
      const heard = await heardOf(row, account);
      const venueTrade = row.place === 'live' && read?.address === account ? read.trades.find((t) => `${t.coin}:${t.side}:${t.openedAt}` === row.id) : undefined;
      let next: JournalKept | null = kept;
      if (!kept?.minutes?.bars.length) {
        const { span, candles } = await readCandles(row.coin, row.openedAt, row.closedAt, background);
        const bars = Array.isArray(candles) ? candles : undefined;
        if (venueTrade && read) {
          const closedAt = venueTrade.closedAt ?? now();
          const made = keptOf({ trade: venueTrade, orders: read.orders, funding: fundingBodyOf(read.funding.rows), fundingRead: fundingReadFor({ coin: venueTrade.coin, openedAt: venueTrade.openedAt, closedAt }, read.funding, now()), candles: bars, span, builderFees: builderFeesOf(read.fills), venuePnl: venuePnlOf(read.fills), plan: row.plan, market: row.market, slippageUsd: row.slippageUsd, seconds: heard?.seconds ?? null, now: now() });
          next = made ? mergeKept(kept, made) : kept;
        } else {
          const base: JournalKept = kept ?? { v: 1, id: row.id, coin: row.coin, side: row.side, openedAt: row.openedAt, closedAt: row.closedAt, demo: row.place === 'demo', fills: row.fills, feeRxn: row.feeRxn ?? 0, funding: row.funding, fundingRead: row.funded, sums: null, end: row.end, levels: row.levels, levelsKnown: row.levelsKnown, minutes: null, seconds: null, drawn: null, plan: row.plan, market: row.market, slippageUsd: row.slippageUsd, way: null, savedAt: now() };
          const parsed = parseKept({ ...base, minutes: bars ? { interval: span.interval, grain: span.grain, bars: barsOf(bars) } : null });
          next = parsed ?? base;
        }
      }
      if (next && heard && !next.seconds && heard.seconds) next = { ...next, seconds: heard.seconds };
      if (next && heard?.books && !next.books) next = { ...next, books: heard.books };
      if (next && heard && row.place === 'demo' && !next.levels.length) next = { ...next, levels: heard.levels, levelsKnown: true };
      if (!next) return null;
      /* The market at the entry: what the ticket kept, else the engine's reading of it now — when the card opens; the
         card says it is reading meanwhile, never that it was not kept. News kept as unread is asked again where the archive now is. */
      if (!background && (!next.market || (next.market.news === null && JOURNAL))) {
        set({ full: { ...get().full, [row.id]: withWay(next) }, marketReading: { ...get().marketReading, [row.id]: true } });
        const market = next.market ? { ...next.market, news: await newsCountAt(row.coin, row.openedAt) } : await marketAt(row.coin, row.openedAt).catch(() => null);
        const { [row.id]: _done, ...still } = get().marketReading;
        set({ marketReading: still });
        next = { ...next, market };
      }
      next = withWay(next);
      set({ full: { ...get().full, [row.id]: next }, ways: { ...get().ways, [row.id]: next.way } });
      if (row.place === 'demo') void journalDb.keepDemo(next);
      else if (key && get().sync === 'on' && next.minutes?.bars.length) void api('PUT', '/api/journal/trades', key, { kept: [next] });
      return next;
    },

    keepDrawn(row, drawn) {
      const was = get().full[row.id];
      if (!was || was.drawn) return;
      const next = { ...was, drawn };
      set({ full: { ...get().full, [row.id]: next } });
      if (row.place === 'demo') {
        void journalDb.keepDemo(next);
        return;
      }
      const key = get().address ? keyOf(get().address!) : null;
      if (key && get().sync === 'on') void api('PUT', '/api/journal/trades', key, { kept: [next] });
    },

    async writeNote(row, note) {
      const clean = parseNote(note) ?? EMPTY_NOTE;
      const kept = noteSaysSomething(clean) ? { ...clean, at: now() } : null;
      const local = readLocal();
      if (row.place === 'demo') {
        if (kept) local.demo[row.id] = kept;
        else delete local.demo[row.id];
        const saved = writeLocal(local);
        const demoNotes = { ...get().demoNotes };
        if (kept) demoNotes[row.id] = kept;
        else delete demoNotes[row.id];
        set({ demoNotes, saved });
        return saved ? 'saved' : 'none';
      }
      const who = get().address;
      if (!who) return 'none';
      const notes = { ...get().notes };
      if (kept) notes[row.id] = kept;
      else delete notes[row.id];
      set({ notes });
      const key = JOURNAL_STORE ? keyOf(who) : null;
      let refused: NoteSaved | null = null;
      if (key && get().sync === 'on') {
        const res = await api('PUT', '/api/journal/note', key, { id: row.id, note: kept });
        if (res.status === 200) return 'saved';
        /* Not taken by the server: kept in this browser, and the card says which. */
        refused = res.status === 409 ? 'full' : 'here';
      }
      const mine = { ...(local.live[who] ?? {}) };
      if (kept) mine[row.id] = kept;
      else delete mine[row.id];
      local.live[who] = mine;
      const saved = writeLocal(local);
      set({ saved });
      return !saved ? 'none' : (refused ?? 'saved');
    },

    async connect(signer) {
      const who = get().address;
      if (!who) return 'none';
      /* No store on RXN's side: nothing to sign for. */
      if (!JOURNAL_STORE) {
        set({ sync: 'off' });
        return 'off';
      }
      set({ sync: 'asking' });
      const key = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const keyId = (await sha256Hex(key)).slice(0, 16);
      const signedAt = new Date().toISOString();
      const words = keyMessageOf({ host: location.host, address: who, keyId, signedAt });
      let signature: unknown;
      try {
        signature = await signer.request({ method: 'personal_sign', params: [hexOf(words), who] });
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        const state: SyncState = code === 4001 || code === 'ACTION_REJECTED' ? 'declined' : 'failed';
        set({ sync: state });
        return state;
      }
      if (typeof signature !== 'string') {
        set({ sync: 'failed' });
        return 'failed';
      }
      const res = await api('POST', '/api/journal/key', null, { address: who, key, signedAt, signature });
      const state: SyncState = res.status === 201 ? 'on' : res.status === 404 || res.status === 503 ? 'off' : 'failed';
      if (state === 'on') {
        const keys = readJson(KEYS_STORE);
        writeJson(KEYS_STORE, { ...keys, [who]: key });
        set({ address: null, live: 'idle' });
        get().loadLive(who);
      } else set({ sync: state });
      return state;
    },
  };
});
