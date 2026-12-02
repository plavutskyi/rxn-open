/**
 * The page's one reader of Hyperliquid's public `/info` — every read a page of RXN makes goes through it (`hlFetch`, a
 * `fetch` for the reads), so the venue is asked as little as the page needs, and never so much that it says 429.
 *
 * Hyperliquid counts the weight of reads by address: 1 200 a minute for one address of the internet (docs, «Rate limits»:
 * `l2Book`, `allMids`, `clearinghouseState`… weigh 2, most reads 20, candles and trades more by what they carry —
 * `weightOf`, as the server's reader counts it in `lib/reads/hl.ts`). Every tab of RXN in one browser is that one address, so:
 *
 * - **One read for the page.** A read in flight is shared by everyone who asks for it meanwhile, and its answer is kept a
 *   short while (`FRESH_MS`: the markets and their day 20 s, the venue's lists of dexes and notes five minutes, a book a
 *   second) — the chart, the book, the ticket and the market list that ask for the same thing at load ask once.
 * - **One stream for the tabs.** Tabs of one browser tell each other what they read over a `BroadcastChannel`: an answer
 *   one tab read is every tab's, a tab about to read asks the others first, and the weight each spends is counted for all.
 *   A tab out of sight keeps its lists several times longer: it reads far less, and nothing it shows goes stale for anyone.
 * - **A reload keeps them.** The lists' answers stay in the browser's cache (`cacheShelf`), the tab's weight and pause in
 *   its session (`sessionMemo`): a page loaded again — a step to another page of the site, a reload — reads no list again
 *   while it is fresh, and a pause outlives the reload. Candles too: a person going back and forth between the terminal
 *   and spot (or the desk) loads each page anew, and each asked the venue for its chart's, the trend's and the basis's
 *   candles again — some 200 of weight a visit, the minute spent after a few — and a chart waited on its loading bars.
 *   Now a page loaded again takes them from the shelf while fresh, and past the budget or in a pause shows them at once.
 *   A history is keyed by its bars (`windowed`), so a kept one never outlives the candle it ends on; it is kept on the
 *   shelf only as long as a last answer may serve (`shelfLife`).
 * - **A budget under the venue's limit.** The tabs together spend at most `BUDGET` a rolling minute; what a trade stands
 *   on (below) goes up to `CEILING` — what protects a position is never starved by a list. A list past the budget takes
 *   the last answer it has, or waits for room. The reader's minute is a second longer than the venue's (`EDGE_MS`): it
 *   counts a read as it leaves, the venue as it arrives.
 * - **Past the budget the tabs take turns.** A tab knows what the others spent only from what they say, and a place that
 *   comes free in the minute is one place: every tab that waited for it wakes in the same millisecond. So a read past the
 *   budget, and any read that waited for room, first says what it is about to spend and hears every other tab's word
 *   (`claim`) — a channel's round trip, `TURN_MS` at most for a tab that is gone. The claims of one moment stand in one
 *   order for every tab (the ticket, then who has waited longer); the first takes the place, the rest see it taken before
 *   they go to the network, give theirs back and wait on. The tabs together never pass the limit a read goes up to.
 * - **429 is a pause, not an error.** On a 429 every tab of the browser stops asking for 1 s, then 2, 4… up to 30 s while
 *   the venue keeps saying it; a list that has an answer from before takes it at once — the page quietly shows the last
 *   data — and any other read waits for the pause and asks again; after the last pause the 429 is its caller's.
 *
 * **What a trade stands on is only ever fresh.** An account (a body with `user`), a book and a price (the reads of weight 2)
 * never take a last answer — not past a pause, not past the budget: they wait for the venue, or their caller's signal ends
 * the wait and the read fails, as a 429 did before this reader.
 *
 * **What the trading code reads is the venue's word now** (`hlFetchFresh`, `lib/trading/venue.ts`) — an account, a book,
 * the markets a close and «Panic» price at: never an answer kept, however fresh. A stop that filled, a liquidation, an
 * order from another tab or device change the account with no action of this page, and a price moves in a second. Such a
 * read only joins the same read already on its way, and only one that left a moment ago (`JOIN_USER_MS`, `JOIN_MS`). It
 * asks no other tab for an answer and stands in no queue behind the page's reads; a pause it waits for `FRESH_WAIT_MS` at
 * most — a longer one it does not wait: it asks the venue once all the same, as every read did before this reader, and a
 * 429 to it is its caller's. Room under its limit it waits for like any read, and past the budget it takes its turn among
 * the tabs like any read: no probe ever takes the tabs past the limit.
 *
 * **A reserve for the way out of a position.** A minute full to the ceiling may stay full for most of a minute, and the
 * trading code waits ten seconds for a read. So the light reads it asks fresh — the ones of weight 2: an account
 * (`clearinghouseState`, `spotClearinghouseState`), a book, an order's status — go on past the ceiling, up to `RESERVE`:
 * fifteen such reads between the two, and 20 still left under the venue's 1 200 — one whole list's weight, for what this
 * reader cannot count to the unit (a read is counted here as it leaves and by the venue as it arrives; a long list's rows
 * weigh only once they are back). Never further: the tabs take their turns in the reserve as under the ceiling, and a
 * read that finds it full waits for room like any other. A heavy read (20 and more) waits under the ceiling, as before.
 * The page's own tick (`hlFetchTick`) reads as fresh and leaves the reserve alone: it comes again in five seconds, from
 * every tab in sight, and would have spent the reserve before anyone needed it.
 *
 * What the page shows of an account (`hlFetch`) stays in its tab and is kept 1.5 s at most, and never across an action the
 * page sent (`countActions`, `lib/trading/venue.ts`): neither a read from before it left nor one made while it was out
 * answers for a read after its answer came — that read sees what the order did. Only reads are here: an action
 * (`/exchange`) never passes this way.
 *
 * **The first screen comes ready.** A trading page's first script asks RXN's server for the venue's answers its first
 * screen needs (`first.ts`, kept two seconds on the CDN for every visitor of the moment); they are kept here as this
 * tab's own as they come, and a list asked meanwhile waits for its answer there rather than ask the venue beside it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { earlyFirst } from './early.ts';

/** Weight all tabs of one browser may spend a rolling minute: three quarters of Hyperliquid's 1 200. */
export const BUDGET = 900;
/** An account's own reads may go up to here: what a close, a Guard or a balance needs is never refused for a list. */
export const CEILING = 1_150;
/**
 * The light reads the trading code asks fresh go up to here — the reserve between the ceiling and the venue's 1 200: room
 * for fifteen reads of weight 2 when the minute is full, and 20 under the limit left to nobody.
 */
export const RESERVE = 1_180;
/**
 * A chart's candles may go past the budget up to here: a minute other tabs filled never leaves a chart on its loading
 * bars for long, and 150 is still left under the ceiling for an account's own reads (a balance, a position) — the reads
 * of a way out have the reserve above it as before. A chart the venue keeps waiting takes its page from RXN's server.
 */
export const CANDLES_UP_TO = 1_000;
/** The weight of a light read: an account, a book, a price, an order's status. */
const LIGHT_WEIGHT = 2;
const MINUTE = 60_000;
/**
 * A read is counted here as it leaves this browser and by the venue as it arrives — a moment later, and not the same
 * moment for every read: one sent while a page loads is slower on its way than one sent a quiet minute after. So this
 * reader's minute is a second longer than the venue's: a place it sees free is free there too.
 */
export const EDGE_MS = 1_000;
const WINDOW = MINUTE + EDGE_MS;
/** The pauses after a 429, one after another while the venue keeps saying it. */
export const PAUSES_MS: readonly number[] = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000];
/** How long a read waits for the other tabs' answer before it reads itself. */
const ASK_MS = 150;
/** …and once another tab said it is reading it now. */
const BUSY_MS = 4_000;
/**
 * How long a list waits for the page's first screen (`GateDeps.first`), from the reader's start: past it, it reads the
 * venue itself.
 */
export const FIRST_WAIT_MS = 1_200;
/** How long a tab just opened waits to hear who else is open before its first read: a lone tab loses no more than this. */
const HELLO_MS = 80;
/**
 * How long a read that takes its turn (`claim`) waits for the other tabs' word. A tab that is open answers in the time a
 * note takes to cross the browser; one that does not by now is gone or frozen — it spends nothing — and is forgotten.
 */
export const TURN_MS = 80;
/**
 * Another tab not heard from this long may be gone without its goodbye (it crashed, the browser froze it): before it is
 * asked again, a ping — a live one answers at once; one that is gone is forgotten and holds nobody's read.
 */
const PEER_MS = 30_000;
/** The longest a read waits for the venue; a caller's own signal may end its wait sooner. */
const TIMEOUT_MS = 15_000;
/** A list's answer older than this is never shown for a read the venue refused: then the read waits. */
const LAST_MS = 10 * 60_000;
/** How many tries a read makes through 429s before it hands the 429 to its caller. */
const TRIES = PAUSES_MS.length + 1;

/** How long an answer is fresh, by its read: a list that changes once a day minutes, a book a second. */
export const FRESH_MS: Readonly<Record<string, number>> = {
  perpDexs: 300_000,
  perpConciseAnnotations: 300_000,
  spotMeta: 300_000,
  outcomeTemplates: 300_000,
  meta: 60_000,
  allPerpMetas: 60_000,
  predictedFundings: 30_000,
  metaAndAssetCtxs: 20_000,
  spotMetaAndAssetCtxs: 20_000,
  outcomeMeta: 20_000,
  fundingHistory: 60_000,
  candleSnapshot: 15_000,
  recentTrades: 5_000,
  allMids: 2_000,
  l2Book: 1_000,
};
const FRESH_OTHER_MS = 2_000;
/** The tab of weight this tab spent before its page was loaded again. */
const BEFORE = 'before';
/** An account's read for the page (`hlFetch`), in its tab only; the trading code (`hlFetchFresh`) takes no kept answer at all. */
const FRESH_USER_MS = 1_500;
/**
 * A read asked fresh joins the same read already on its way only when that one left this lately: the reads of one moment —
 * every dex of a «Panic», a Guard pass, a tick — are one read, and a read that hangs holds nobody after it. For an account
 * half a second; for a book or the markets two — the age past which the engine itself refuses a price (`MAX_PRICE_AGE_MS`,
 * `engine/intent.ts`).
 */
export const JOIN_USER_MS = 500;
export const JOIN_MS = 2_000;
/**
 * How long a read asked fresh waits for pauses to end, in all — half the 10 s `venue.info` gives it. A pause that would
 * take longer is not waited: the venue is asked once, now. (Room under the ceiling is waited for as long as it takes.)
 */
export const FRESH_WAIT_MS = 5_000;
/** A tab out of sight keeps a list this many times longer; and every tab, while the minute's weight is past half the budget. */
const HIDDEN_TIMES = 6;
const BUSY_TIMES = 3;

const INFO_URL = /^https:\/\/api\.hyperliquid(-testnet)?\.xyz\/info$/;

/** Whether a URL is one of Hyperliquid's `/info`. */
export const isInfoUrl = (url: string): boolean => INFO_URL.test(url);

/** Where the reader writes when the venue gave an answer: on what `hlFetch` returns, and on the shelf's entries. */
const AT = 'x-rxn-at';

/**
 * When the venue gave this answer, ms: the reader's own word for one it kept a while — a list's last answer through a
 * pause may be minutes old — and now for an answer straight from the network.
 */
export function answeredAt(response: Response, now: number = Date.now()): number {
  const at = Number(response.headers.get(AT) ?? NaN);
  return Number.isFinite(at) && at > 0 && at <= now ? at : now;
}

export type Answer = Readonly<{ status: number; text: string; at: number }>;

/** What the tabs say to each other. */
type Note =
  | { k: 'hello'; id: string }
  | { k: 'here'; id: string; to: string; log: [number, number][]; pause: number; step: number; n?: number }
  | { k: 'bye'; id: string }
  | { k: 'ask'; id: string; key: string; fresh: number }
  | { k: 'busy'; id: string; key: string; to: string }
  | { k: 'answer'; id: string; key: string; at: number; text: string }
  | { k: 'spent'; id: string; at: number; w: number; n?: number; since?: number }
  | { k: 'seen'; id: string; to: string; n: number }
  | { k: 'back'; id: string; n: number }
  | { k: 'pause'; id: string; until: number; step: number }
  | { k: 'miss'; id: string; key: string }
  | { k: 'ping'; id: string }
  | { k: 'pong'; id: string };

export type ChannelLike = { postMessage(message: unknown): void; onmessage: ((event: { data: unknown }) => void) | null; close?(): void };

export type GateDeps = Readonly<{
  /** The network; default — the global `fetch`, looked up when a read goes. */
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** The other tabs of this browser; none — this tab alone. */
  channel?: ChannelLike | null;
  /** Whether the page is out of sight. */
  hidden?: () => boolean;
  /** How many actions the page has sent (`actionsSent`): an account's read before one never answers one after it. */
  actions?: () => number;
  budget?: number;
  ceiling?: number;
  /** How far the light reads asked fresh may go; a ceiling given with no reserve is the reserve too. */
  reserve?: number;
  /** How long a read's turn waits for the other tabs' word, ms; default `TURN_MS`. */
  turn?: number;
  id?: string;
  /** Where the lists' answers outlive the page (a reload, a tab closed and opened); none — memory only. */
  shelf?: Shelf | null;
  /** Where this tab's weight and pause outlive a reload; none — memory only. */
  memo?: Memo | null;
  /**
   * The page's first screen as RXN's server read it (`first.ts`, asked for by the page's first script): the venue's
   * answers with their bodies and times, kept as this tab's own as they come. A list asked while they are on their way
   * waits for its answer among them — `firstWait` at most from the gate's start — rather than ask the venue beside them.
   */
  first?: readonly Promise<unknown>[];
  /** How long, from the gate's start, a list waits for the first screen; default `FIRST_WAIT_MS`. */
  firstWait?: number;
}>;

/** The lists' answers kept by the browser between pages (`cacheShelf`): when each came, and its text. */
export type Shelf = Readonly<{
  get(key: string): Promise<Readonly<{ at: number; text: string }> | null>;
  put(key: string, at: number, text: string): void;
}>;

/** What a tab spent the last minute and the pause it was in — kept across its reloads (`sessionMemo`). */
export type Memory = Readonly<{ log: readonly (readonly [number, number])[]; until: number; step: number }>;
export type Memo = Readonly<{ load(): Memory | null; save(memory: Memory): void }>;

/**
 * What a read needs: `fresh` — what the trading code reads (`hlFetchFresh`): the venue's own answer to this read or to the
 * same read sent a moment before it — never an answer kept, by this tab or another. `tick` — the same, for what the page
 * reads by itself every few seconds (`hlFetchTick`): as fresh, but never out of the reserve.
 */
export type Need = 'fresh' | 'tick' | 'any';

export type InfoGate = Readonly<{
  /** A read of `/info` at `url` with this JSON body: the venue's answer, or — a list's, unless asked fresh — one the page kept. */
  ask(url: string, body: string, signal?: AbortSignal, need?: Need): Promise<Answer>;
  /** `fetch`, for a read: the answer as a `Response`; anything that is not a read of `/info` goes straight to the network. */
  fetch(input: RequestInfo | URL, init?: RequestInit, need?: Need): Promise<Response>;
  /** Weight all tabs spent the last minute, as this tab knows it. */
  spent(): number;
  /** How long the venue's pause has left, ms; 0 — none. */
  pausedFor(): number;
  /** How many other tabs of this browser read the venue, as this tab has heard them. */
  peers(): number;
  /** Says hello again (a page back from the browser's cache), or goodbye (a page leaving). */
  hello(): void;
  bye(): void;
}>;

/** An answer kept: when it came, its text, the page's actions then (-1 — another tab's), whether the tabs may share it. */
type Kept = { at: number; text: string; actions: number; shared: boolean };
/** Only the venue's yes is kept: a kept answer is a 200. */
const kept200 = (entry: Kept): Answer => ({ status: 200, text: entry.text, at: entry.at });
type Waiter = { wake: () => void; busy: () => void };
/**
 * Weight spent: when, how much, which tab — and, for a read that took its turn (`claim`), its ticket and since when it has
 * waited: the order the tabs' claims stand in. 0 and 0 — spent with no turn taken.
 */
type Spent = [at: number, weight: number, tab: string, ticket: number, since: number];
/** Whether a claim stands before another: the older ticket, then the read that has waited longer, then the tab. */
const ahead = (a: Spent, b: Spent): boolean => (a[3] !== b[3] ? a[3] < b[3] : a[4] !== b[4] ? a[4] < b[4] : a[2] < b[2]);

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** Hyperliquid's candle intervals, ms. */
const CANDLE_MS: Readonly<Record<string, number>> = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000, '3d': 259_200_000, '1w': 604_800_000, '1M': 2_592_000_000 };
const HOUR = 3_600_000;

/** The reads that weigh 2; `userRole` 60; every other 20 (docs, «Rate limits and user limits», 01.11). */
const LIGHT = new Set(['l2Book', 'allMids', 'clearinghouseState', 'orderStatus', 'spotClearinghouseState', 'exchangeStatus']);

/**
 * Hyperliquid's weight of a read before it goes: candles one more per 60 bars asked (`lib/reads/hl.ts` `weightOf`, the
 * server's own — a page may not import the server's reads, `tests/door.test.mjs`).
 */
export function weightOf(body: unknown): number {
  const type = typeOf(body);
  if (type === 'candleSnapshot') {
    const req = record(record(body)?.req);
    const span = Number(req?.endTime) - Number(req?.startTime);
    const each = CANDLE_MS[String(req?.interval)];
    return 20 + (each && span > 0 ? Math.floor(Math.min(span / each, 5_000) / 60) : 0);
  }
  if (LIGHT.has(type)) return 2;
  return type === 'userRole' ? 60 : 20;
}

/**
 * A history asked «up to now» names its window to the millisecond, so no two asks are alike; but the venue answers whole
 * bars (and funding on the hour): a bar is in the answer when it opens inside the window. Two windows that take in the same
 * bars are the same read — the chart of a tab opened three seconds after another asks nothing new.
 */
function windowed(body: unknown): unknown {
  const r = record(body);
  if (r?.type === 'candleSnapshot') {
    const req = record(r.req);
    const each = CANDLE_MS[String(req?.interval)];
    const start = Number(req?.startTime);
    const end = Number(req?.endTime);
    if (!req || !each || !Number.isFinite(start) || !Number.isFinite(end)) return body;
    return { ...r, req: { ...req, startTime: `bar ${Math.ceil(start / each)}`, endTime: `bar ${Math.floor(end / each)}` } };
  }
  if (r?.type === 'fundingHistory') {
    const start = Number(r.startTime);
    const end = r.endTime === undefined ? null : Number(r.endTime);
    if (!Number.isFinite(start) || (end !== null && !Number.isFinite(end))) return body;
    return { ...r, startTime: `hour ${Math.ceil(start / HOUR)}`, ...(end !== null ? { endTime: `hour ${Math.floor(end / HOUR)}` } : {}) };
  }
  return body;
}

/** A body as one key: the same read asked with its fields in another order — or a history over the same bars — is the same read. */
export function keyOf(url: string, body: unknown): string {
  const sort = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sort);
    const r = record(value);
    if (!r) return value;
    return Object.fromEntries(
      Object.keys(r)
        .filter((k) => r[k] !== undefined)
        .sort()
        .map((k) => [k, sort(r[k])]),
    );
  };
  return `${url} ${JSON.stringify(sort(windowed(body)))}`;
}

const isUser = (body: unknown): boolean => typeof record(body)?.user === 'string';
const typeOf = (body: unknown): string => String(record(body)?.type ?? '');
/**
 * The lists kept by the browser between pages: those fresh 20 s and longer, and the candles — the heaviest reads a page
 * makes, the same for the next page of the moment. A book, a trade, an account never.
 */
const shelved = (body: unknown): boolean => ((FRESH_MS[typeOf(body)] ?? 0) >= 20_000 || typeOf(body) === 'candleSnapshot') && !isUser(body);

/** Rows of a long list that weigh one more each (docs, «Rate limits»); candles are counted from the ask (`weightOf`). */
const ROWS: Readonly<Record<string, number>> = { recentTrades: 20, userFills: 20, userFillsByTime: 20, fundingHistory: 20, userFunding: 20, twapHistory: 20, historicalOrders: 20 };
/**
 * The most a long list's rows add once it is back: Hyperliquid answers 2 000 rows at the most (`userFillsByTime`,
 * `historicalOrders`; the funding lists 500), 100 more of weight. Such a list that may go past the budget — an account's
 * history, asked under the ceiling — leaves only with that room under it, so its rows never take the minute past the
 * venue's 1 200 however full the reserve is. One kept under the budget has that room already.
 */
export const ROWS_MOST_WEIGHT = 100;

function aborted(signal: AbortSignal | undefined): unknown {
  return signal?.reason ?? new DOMException('This read was stopped.', 'AbortError');
}

/** A promise that settles with `promise`, or rejects when `signal` aborts first. */
function until<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(aborted(signal));
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(aborted(signal));
    signal.addEventListener('abort', stop, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', stop);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', stop);
        reject(error);
      },
    );
  });
}

export function createInfoGate(deps: GateDeps = {}): InfoGate {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const net = (input: RequestInfo | URL, init?: RequestInit) => (deps.fetch ?? globalThis.fetch)(input, init);
  const channel = deps.channel ?? null;
  const hidden = deps.hidden ?? (() => false);
  const actions = deps.actions ?? (() => 0);
  const budget = deps.budget ?? BUDGET;
  const ceiling = Math.max(budget, deps.ceiling ?? CEILING);
  const reserve = Math.max(ceiling, deps.reserve ?? (deps.ceiling === undefined ? RESERVE : ceiling));
  const turnMs = deps.turn ?? TURN_MS;
  /* With a budget of its own given (a test, a small reader), the candles keep the same distance past it. */
  const candlesUpTo = deps.budget === undefined ? CANDLES_UP_TO : budget + (CANDLES_UP_TO - BUDGET);
  const id = deps.id ?? Math.random().toString(36).slice(2, 10);

  const kept = new Map<string, Kept>();
  /** Reads on the network now, by key: the page's actions when each left, when it left, and its answer to come. */
  const flying = new Map<string, { actions: number; since: number; answer: Promise<Answer> }>();
  /** Reads of this tab on the network now, and who waits for one of them to come back (`probe`). */
  let onNetwork = 0;
  const back = new Set<() => void>();
  const waiters = new Map<string, Set<Waiter>>();
  /** Reads another tab said it is about to make (its `ask`): this tab waits for that answer rather than read it too. */
  const claims = new Map<string, { id: string; at: number }>();
  const wakeAll = (key?: string) => {
    for (const [k, set] of waiters) if (key === undefined || k === key) for (const w of set) w.wake();
  };
  const shelf = deps.shelf ?? null;
  const memo = deps.memo ?? null;
  /** Weight spent by every tab: when, how much, which tab (`BEFORE` — this tab, before its page was loaded again). */
  let log: Spent[] = [];
  /** This tab's tickets (`claim`), and the highest any tab has shown: a claim made after another was heard is after it. */
  let ticket = 0;
  /** Claims waiting for the other tabs' word, by ticket: who has not answered yet. */
  const turns = new Map<number, { left: Set<string>; done: () => void }>();
  /** Reads about to take their turn, by key: the same read asked meanwhile waits for that one rather than claim too. */
  const claiming = new Map<string, Promise<void>>();
  /** Who waits for room: woken when another tab gives a place back — the minute is not as full as it looked. */
  const roomers = new Set<() => void>();
  /** The other tabs, by when each was last heard from. */
  const peers = new Map<string, number>();
  /** A ping out to the tabs not heard from a while (`PEER_MS`): settles true at the first that answers, false when none does. */
  let pinging: Promise<boolean> | null = null;
  let answered: (() => void) | null = null;
  /** Settles once the other tabs answered this tab's hello — or after `HELLO_MS`, when no other is open. */
  let heard: (() => void) | null = null;
  const greeted: Promise<void> = channel
    ? new Promise<void>((resolve) => {
        heard = resolve;
        setTimeout(resolve, HELLO_MS);
      })
    : Promise.resolve();
  let pauseUntil = 0;
  /** Pauses called so far: a 429 to a read sent before the last one is the same refusal, not a new one. */
  let pauses = 0;
  let step = 0;
  const saved = (() => {
    try {
      return memo?.load() ?? null;
    } catch {
      return null;
    }
  })();
  if (saved) {
    for (const [at, w] of saved.log) if (Number.isFinite(at) && Number.isFinite(w) && at > now() - WINDOW) log.push([at, w, BEFORE, 0, 0]);
    pauseUntil = Number(saved.until) || 0;
    step = Math.min(Number(saved.step) || 0, PAUSES_MS.length);
  }
  /** This tab's own weight of the last minute: what it tells a tab that says hello, and what it keeps across a reload. */
  const own = () => log.filter(([at, , tab]) => (tab === id || tab === BEFORE) && at > now() - WINDOW).map(([at, w]) => [at, w] as [number, number]);
  const remember = () => {
    try {
      memo?.save({ log: own(), until: pauseUntil, step });
    } catch {
      /* A browser that keeps nothing: memory only. */
    }
  };

  const post = (note: Note) => {
    try {
      channel?.postMessage(note);
    } catch {
      /* A channel closed with its page: this tab goes on alone. */
    }
  };

  const spent = () => {
    const from = now() - WINDOW;
    if (log.length && log[0]![0] <= from) log = log.filter(([at]) => at > from);
    return log.reduce((sum, [, w]) => sum + w, 0);
  };

  /** How long until `weight` more fits under `limit`: 0 — now. */
  const roomIn = (weight: number, limit: number): number => {
    let used = spent();
    if (used + weight <= limit || used === 0) return 0;
    const sorted = [...log].sort((a, b) => a[0] - b[0]);
    for (const [at, w] of sorted) {
      used -= w;
      if (used + weight <= limit) return Math.max(50, at + WINDOW - now());
    }
    return WINDOW;
  };

  const spend = (weight: number) => {
    if (weight <= 0) return;
    const at = now();
    log.push([at, weight, id, 0, 0]);
    post({ k: 'spent', id, at, w: weight });
    remember();
  };

  /** A sleep for room in the minute — ended early when another tab gives a place back. */
  const forRoom = (ms: number) =>
    new Promise<void>((resolve) => {
      const done = () => {
        roomers.delete(done);
        resolve();
      };
      roomers.add(done);
      void sleep(ms).then(done, done);
    });

  /** Whether a claim fits under `limit` with all that stands before it: a claim after it in the order counts it itself. */
  const stands = (mine: Spent, limit: number): boolean => {
    let used = 0;
    for (const entry of log) {
      if (entry === mine || entry[0] <= mine[0] - WINDOW) continue;
      if (entry[3] > 0 && ahead(mine, entry)) continue;
      used += entry[1];
    }
    return used === 0 || used + mine[1] <= limit;
  };

  /**
   * A place given back: the claim did not stand, or what it was for is not read after all. The other tabs hear it
   * (`back`); this tab's own reads that wait for room wake too — the minute is not as full as they saw it.
   */
  const giveBack = (mine: Spent) => {
    log = log.filter((entry) => entry !== mine);
    post({ k: 'back', id, n: mine[3] });
    remember();
    for (const wake of [...roomers]) wake();
  };

  /**
   * A read's turn among the tabs: its weight is said to every tab before it is spent, and each answers — by then it has
   * said every claim and every read of its own from before it heard this one. With all their words in (or `TURN_MS`
   * gone: a tab that keeps silent is forgotten), the claim stands if it fits under `limit` with everything before it in
   * the tabs' one order; a claim after it counts it in turn. What stands is spent: the read goes. What does not is given
   * back — null — and the read waits for room again.
   */
  const claim = async (weight: number, limit: number, since: number, signal: AbortSignal | undefined): Promise<Spent | null> => {
    ticket += 1;
    const mine: Spent = [now(), weight, id, ticket, since];
    log.push(mine);
    const left = new Set(peers.keys());
    /* The wait for their word is set before the claim is said: no answer comes too soon to be heard. */
    const words =
      left.size > 0
        ? new Promise<void>((resolve) => {
            const done = () => {
              clearTimeout(timer);
              turns.delete(mine[3]);
              signal?.removeEventListener('abort', done);
              resolve();
            };
            const timer = setTimeout(done, turnMs);
            turns.set(mine[3], { left, done });
            signal?.addEventListener('abort', done, { once: true });
          })
        : null;
    post({ k: 'spent', id, at: mine[0], w: weight, n: mine[3], since });
    if (words) await words;
    if (signal?.aborted) {
      giveBack(mine);
      throw aborted(signal);
    }
    for (const silent of left) peers.delete(silent);
    if (!stands(mine, limit)) {
      giveBack(mine);
      return null;
    }
    remember();
    return mine;
  };

  /** A 429 to a read sent after `seen` pauses: the tabs pause, a little longer each time the venue says it again. */
  const pause = (seen: number) => {
    if (seen !== pauses) return;
    pauses += 1;
    const ms = PAUSES_MS[Math.min(step, PAUSES_MS.length - 1)]!;
    step = Math.min(step + 1, PAUSES_MS.length);
    pauseUntil = Math.max(pauseUntil, now() + ms);
    post({ k: 'pause', id, until: pauseUntil, step });
    remember();
  };

  const keep = (key: string, entry: Kept) => {
    const had = kept.get(key);
    if (had && had.at > entry.at) return;
    kept.set(key, entry);
    if (kept.size > 400) {
      const old = now() - LAST_MS;
      for (const [k, v] of kept) if (v.at < old) kept.delete(k);
    }
    for (const w of waiters.get(key) ?? []) w.wake();
  };

  /**
   * The page's first screen: each answer kept as it comes — when the venue gave it, never later than now on this clock —
   * and whether any is still on its way (`firstBy`, the latest a read waits for it).
   */
  const firstBy = now() + (deps.firstWait ?? FIRST_WAIT_MS);
  let firstLeft = deps.first?.length ?? 0;
  const firstDone: Promise<void> = new Promise<void>((resolve) => {
    if (!firstLeft) return resolve();
    setTimeout(resolve, Math.max(0, firstBy - now()));
    for (const got of deps.first!) {
      void got
        .then((answer) => {
          const reads = record(answer)?.reads;
          if (!Array.isArray(reads)) return;
          for (const item of reads) {
            const r = record(item);
            if (!r || typeof r.url !== 'string' || !isInfoUrl(r.url) || typeof r.text !== 'string' || !Number.isFinite(r.at)) continue;
            keep(keyOf(r.url, r.body), { at: Math.min(Number(r.at), now()), text: r.text, actions: -1, shared: true });
          }
        })
        .catch(() => {})
        .finally(() => {
          firstLeft -= 1;
          if (firstLeft === 0) resolve();
        });
    }
  });

  /** Waits up to `ms` for an answer to `key` to arrive from another tab — longer once one says it is reading it. */
  const hear = (key: string, ms: number, signal: AbortSignal | undefined) =>
    new Promise<void>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const done = () => {
        if (timer) clearTimeout(timer);
        waiters.get(key)?.delete(waiter);
        signal?.removeEventListener('abort', done);
        resolve();
      };
      const waiter: Waiter = {
        wake: done,
        busy: () => {
          if (timer) clearTimeout(timer);
          timer = setTimeout(done, BUSY_MS);
        },
      };
      let set = waiters.get(key);
      if (!set) waiters.set(key, (set = new Set()));
      set.add(waiter);
      signal?.addEventListener('abort', done, { once: true });
      timer = setTimeout(done, ms);
    });

  /** How long an answer to this read is fresh; a list that may last (`lasting`) longer out of sight or on a busy minute. */
  const freshFor = (body: unknown, lasting: boolean): number => {
    if (isUser(body)) return FRESH_USER_MS;
    const base = FRESH_MS[typeOf(body)] ?? FRESH_OTHER_MS;
    if (!lasting) return base;
    return base * (hidden() ? HIDDEN_TIMES : 1) * (spent() * 2 >= budget ? BUSY_TIMES : 1);
  };

  /** Whether another tab is there to ask: one heard from lately is; the rest are pinged, and forgotten when none answers. */
  const anyoneThere = (): Promise<boolean> => {
    if (peers.size === 0) return Promise.resolve(false);
    if (Math.max(...peers.values()) > now() - PEER_MS) return Promise.resolve(true);
    pinging ??= new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        answered = null;
        pinging = null;
        peers.clear();
        resolve(false);
      }, HELLO_MS);
      answered = () => {
        clearTimeout(timer);
        answered = null;
        pinging = null;
        resolve(true);
      };
      post({ k: 'ping', id });
    });
    return pinging;
  };

  /** One read on the network, counted while it is out: after a 429 the next read goes alone and the rest wait for it. */
  const readOnce = async (url: string, text: string, key: string, body: unknown, weight: number, stamp: number, probe: boolean): Promise<Answer> => {
    onNetwork += 1;
    try {
      return await readNet(url, text, key, body, weight, stamp, probe);
    } finally {
      onNetwork -= 1;
      for (const wake of [...back]) wake();
      back.clear();
    }
  };

  /**
   * The read itself, its weight counted for every tab; a 429 pauses them all. A `probe` — a fresh read sent inside a pause
   * (`ask`) — changes nothing of the pause it was sent in: its 429 is the same refusal, not a new one, and its answer is
   * no sign that the pause is over for the lists.
   */
  const readNet = async (url: string, text: string, key: string, body: unknown, weight: number, stamp: number, probe: boolean): Promise<Answer> => {
    spend(weight);
    const seen = pauses;
    let response: Response;
    let answer: string;
    try {
      response = await net(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
      answer = await response.text();
    } catch (error) {
      /* No answer at all: the tabs that wait for this one read it themselves. */
      if (!isUser(body)) post({ k: 'miss', id, key });
      throw error;
    }
    const at = now();
    const inPause = probe && pauseUntil > at;
    if (response.status === 429) {
      if (!inPause) pause(seen);
      return { status: 429, text: answer, at };
    }
    if (!response.ok && !isUser(body)) post({ k: 'miss', id, key });
    if (response.ok) {
      if (!inPause) step = 0;
      const per = ROWS[typeOf(body)];
      if (per) {
        try {
          const rows: unknown = JSON.parse(answer);
          if (Array.isArray(rows)) spend(Math.floor(rows.length / per));
        } catch {
          /* Not a list: nothing more to count. */
        }
      }
      /* `null` is no answer to keep: a read that got it asks again (the testnet says it now and then under load) — and the
         tabs that wait for this one read it themselves. */
      if (answer.trim() !== 'null') {
        const shared = !isUser(body);
        keep(key, { at, text: answer, actions: stamp, shared });
        if (shared) post({ k: 'answer', id, key, at, text: answer });
        if (shared && shelved(body)) shelf?.put(key, at, answer);
      } else if (!isUser(body)) post({ k: 'miss', id, key });
    }
    return { status: response.status, text: answer, at };
  };

  async function ask(url: string, text: string, signal?: AbortSignal, need: Need = 'any'): Promise<Answer> {
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      /* Not JSON: the venue says so itself. */
    }
    const key = keyOf(url, body);
    const user = isUser(body);
    const weight = weightOf(body);
    const stamp = actions();
    const fresh = need !== 'any';
    /**
     * A list (weight 20 and more, no account) may last: it shows its last answer while the venue pauses or the budget is
     * spent. An account, a book, a price — and every read asked fresh — never: they wait for the venue, up to the ceiling.
     */
    const lasting = !fresh && !user && weight >= 20;
    /**
     * How far the minute may go for this read: a list to the budget — but a chart's candles, what the person is looking
     * at, a little past it (`CANDLES_UP_TO`), with room still left under the ceiling for an account's reads; a light read
     * the trading code asks fresh into the reserve.
     */
    const limit = lasting ? (typeOf(body) === 'candleSnapshot' ? Math.min(ceiling, Math.max(budget, candlesUpTo)) : budget) : (need === 'fresh' && weight <= LIGHT_WEIGHT ? reserve : ceiling) - (ROWS[typeOf(body)] ? ROWS_MOST_WEIGHT : 0);
    /** The same read on its way is this read's too — for a fresh one, only when it left a moment ago (`JOIN_MS`). */
    const joins = (fly: { actions: number; since: number }): boolean => fly.actions === stamp && (!fresh || now() - fly.since < (user ? JOIN_USER_MS : JOIN_MS));
    /** An answer this read may take: any for a list; for an account, one read since the page's last action. */
    const usable = (entry: Kept | undefined): entry is Kept => !!entry && (!user || entry.actions === stamp);
    /** The last answer, while the venue is busy or the budget spent: a list's not too old — never anything else's. */
    const lastOne = (): Answer | null => {
      if (!lasting) return null;
      const entry = kept.get(key);
      return usable(entry) && now() - entry.at < LAST_MS ? kept200(entry) : null;
    };
    let askedPeers = false;
    let deferred = false;
    let looked = !shelf || !shelved(body);
    /** Whether this read waited for room in the minute: then it takes its turn among the tabs, wherever the minute stands. */
    let waited = false;
    const began = now();
    if (!user && !fresh) {
      /* A list asked while the page's first screen is on its way waits for its answer there — or for the whole of it. */
      if (firstLeft > 0 && weight > LIGHT_WEIGHT && now() < firstBy) await until(Promise.race([firstDone, hear(key, firstBy - now(), signal)]), signal);
      const entry = kept.get(key);
      if (usable(entry) && now() - entry.at < freshFor(body, lasting)) return kept200(entry);
      /* A list asked in the tab's first moment waits to know whether another tab already has it; a fresh read asks no tab. */
      await until(greeted, signal);
    }
    for (let tries = 0; ; ) {
      if (signal?.aborted) throw aborted(signal);
      if (!fresh) {
        const entry = kept.get(key);
        if (usable(entry) && now() - entry.at < freshFor(body, lasting)) return kept200(entry);
        if (!looked) {
          /* A list an earlier page of this browser read — before a reload, in a tab since closed. */
          looked = true;
          const old = await until(shelf!.get(key).catch(() => null), signal);
          if (old && Number.isFinite(old.at) && typeof old.text === 'string') keep(key, { at: old.at, text: old.text, actions: -1, shared: true });
          continue;
        }
      }
      let answer: Answer;
      let probe = false;
      const fly = flying.get(key);
      if (fly && joins(fly)) {
        answer = await until(fly.answer, signal);
      } else {
        const paused = pauseUntil - now();
        const room = roomIn(weight, limit);
        const wait = Math.max(paused, room);
        if (wait > 0) {
          /* The venue is pausing us, or the minute's budget is spent: a list's last answer now, if the page has one. */
          const last = lastOne();
          if (last) return last;
          /*
           * A fresh read that a pause would hold past its patience — a long pause another tab called, or one kept across
           * a reload — asks the venue once, now: its caller's own wait would end first, with the venue never asked. Only
           * with room under its limit: what the tabs spent this minute is no guess, and no probe goes past it.
           */
          probe = fresh && room <= 0 && paused > FRESH_WAIT_MS - (now() - began);
          if (!probe) {
            if (room > 0) waited = true;
            await until(room > 0 ? forRoom(wait) : sleep(wait), signal);
            continue;
          }
        }
        if (!fresh) {
          /* After a 429, until a read gets through, one read goes at a time: a pause's end is one probe, not a burst refused whole. */
          if (step > 0 && onNetwork > 0) {
            await until(new Promise<void>((resolve) => back.add(resolve)), signal);
            continue;
          }
          /* Another tab said it is reading this now — the first to say so reads, the others wait for its answer. */
          const claim = user || deferred ? undefined : claims.get(key);
          if (claim && (claim.id < id || !askedPeers) && now() - claim.at < BUSY_MS) {
            deferred = true;
            await hear(key, BUSY_MS, signal);
            continue;
          }
          if (!user && !askedPeers && peers.size > 0) {
            askedPeers = true;
            /* A tab long silent may be gone: it is pinged first, and asked only when some tab answers. */
            if (!(await until(anyoneThere(), signal))) continue;
            post({ k: 'ask', id, key, fresh: freshFor(body, lasting) });
            await hear(key, ASK_MS, signal);
            continue;
          }
        }
        /*
         * Past the budget — or after a wait for room — with other tabs open, the read takes its turn before it goes: a
         * place in the minute is one tab's, and the others see it taken before they reach the network.
         */
        let paid = false;
        if (peers.size > 0 && (waited || spent() + weight > budget)) {
          const first = claiming.get(key);
          if (first) {
            await until(first, signal);
            continue;
          }
          let said = () => {};
          claiming.set(key, new Promise<void>((resolve) => (said = resolve)));
          let mine: Spent | null;
          try {
            mine = await claim(weight, limit, began, signal);
          } finally {
            claiming.delete(key);
            said();
          }
          if (!mine) continue;
          /* While the tabs answered, a pause was called or the same read left: the place goes back, and the read does as any would now. */
          const out = flying.get(key);
          if ((out && joins(out)) || (!probe && pauseUntil > now())) {
            giveBack(mine);
            continue;
          }
          paid = true;
        }
        const read = { actions: stamp, since: now(), answer: readOnce(url, text, key, body, paid ? 0 : weight, stamp, probe) };
        flying.set(key, read);
        const settle = () => {
          if (flying.get(key) === read) flying.delete(key);
        };
        read.answer.then(settle, settle);
        answer = await until(read.answer, signal);
      }
      if (answer.status !== 429) return answer;
      /* Refused: the tabs pause; a list shows what it had, or this read waits out the pause and asks again. */
      const last = lastOne();
      if (last) return last;
      if (++tries >= TRIES) return answer;
      /*
       * A fresh read asks again only while the pause fits its patience; past it the 429 is its caller's — so too after its
       * one probe: the pause it was sent in still outlasts the patience, by as much as it did.
       */
      if (fresh && pauseUntil - now() > FRESH_WAIT_MS - (now() - began)) return answer;
    }
  }

  if (channel) {
    channel.onmessage = (event) => {
      const note = record(event.data) as Note | null;
      if (!note || typeof note.k !== 'string' || note.id === id) return;
      if (note.k === 'bye') {
        peers.delete(note.id);
        /* Nobody waits for the word of a tab that left. */
        for (const turn of [...turns.values()]) if (turn.left.delete(note.id) && turn.left.size === 0) turn.done();
        return;
      }
      peers.set(note.id, now());
      answered?.();
      switch (note.k) {
        case 'hello':
          post({ k: 'here', id, to: note.id, log: own(), pause: pauseUntil, step, n: ticket });
          return;
        case 'here':
          if (note.to !== id) return;
          heard?.();
          /* Only the tab that said hello takes the others' minute: the rest heard each read as it went. */
          if (Array.isArray(note.log)) for (const entry of note.log) if (Array.isArray(entry)) log.push([Number(entry[0]) || 0, Number(entry[1]) || 0, note.id, 0, 0]);
          ticket = Math.max(ticket, Number(note.n) || 0);
          pauseUntil = Math.max(pauseUntil, Number(note.pause) || 0);
          step = Math.max(step, Number(note.step) || 0);
          return;
        case 'ping':
          post({ k: 'pong', id });
          return;
        case 'spent': {
          const n = Number(note.n) || 0;
          log.push([Number(note.at) || 0, Number(note.w) || 0, note.id, n, Number(note.since) || 0]);
          if (n <= 0) return;
          /* A claim: this tab's next ticket is after it, and its word goes back — after every claim and read it said before. */
          ticket = Math.max(ticket, n);
          post({ k: 'seen', id, to: note.id, n });
          return;
        }
        case 'seen': {
          if (note.to !== id) return;
          const turn = turns.get(Number(note.n));
          if (turn?.left.delete(note.id) && turn.left.size === 0) turn.done();
          return;
        }
        case 'back': {
          /* A claim taken back, by its ticket — never what that tab spent with no ticket. */
          const n = Number(note.n) || 0;
          if (n <= 0) return;
          log = log.filter((entry) => !(entry[2] === note.id && entry[3] === n));
          for (const wake of [...roomers]) wake();
          return;
        }
        case 'pause':
          pauses += 1;
          pauseUntil = Math.max(pauseUntil, Number(note.until) || 0);
          step = Math.max(step, Number(note.step) || 0);
          /* Whoever waits for another tab's answer waits out the pause instead: that answer is not coming. */
          claims.clear();
          wakeAll();
          return;
        case 'ask': {
          const have = kept.get(note.key);
          if (have?.shared && now() - have.at < Number(note.fresh)) post({ k: 'answer', id, key: note.key, at: have.at, text: have.text });
          else if (flying.has(note.key)) post({ k: 'busy', id, key: note.key, to: note.id });
          else {
            /* Several tabs asking at once: the claim of the lowest id stands — that tab reads, the others wait for it. */
            const claim = claims.get(note.key);
            if (!claim || now() - claim.at >= BUSY_MS || note.id < claim.id) claims.set(note.key, { id: note.id, at: now() });
          }
          return;
        }
        case 'miss':
          claims.delete(note.key);
          wakeAll(note.key);
          return;
        case 'busy':
          if (note.to === id) for (const w of waiters.get(note.key) ?? []) w.busy();
          return;
        case 'answer':
          if (typeof note.key !== 'string' || typeof note.text !== 'string' || !Number.isFinite(note.at)) return;
          claims.delete(note.key);
          keep(note.key, { at: note.at, text: note.text, actions: -1, shared: true });
          return;
      }
    };
    post({ k: 'hello', id });
  }

  return {
    ask,
    spent,
    pausedFor: () => Math.max(0, pauseUntil - now()),
    peers: () => peers.size,
    hello: () => post({ k: 'hello', id }),
    bye: () => post({ k: 'bye', id }),
    async fetch(input, init, need) {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : null;
      if (url === null || (init?.method ?? 'GET').toUpperCase() !== 'POST' || !isInfoUrl(url) || typeof init?.body !== 'string') return net(input, init);
      const answer = await ask(url, init.body, init.signal ?? undefined, need);
      const empty = answer.status === 204 || answer.status === 205 || answer.status === 304;
      return new Response(empty ? null : answer.text, { status: answer.status, headers: { 'content-type': 'application/json', [AT]: String(answer.at) } });
    },
  };
}

/* ---------------------------------------------------------------------- the page's own -- */

let actionCount: () => number = () => 0;

/** Where the page counts its actions (`lib/trading/venue.ts`, `actionsSent`): an account's read never outlives one. */
export function countActions(count: () => number): void {
  actionCount = count;
}

let page: InfoGate | null = null;

/** A page of a browser — not a server, not a test: there the reads go straight to the network. */
const inPage = (): boolean => typeof window !== 'undefined' && typeof document !== 'undefined' && typeof document.addEventListener === 'function';

/** The browser's cache for the lists (Cache Storage, not the service worker's `rxn-sw-*`): shared by its tabs, kept across reloads. */
export const SHELF = 'rxn-hl-info-v1';
const shelfUrl = (key: string) => `https://hl.rxn.invalid/?k=${encodeURIComponent(key)}`;
/**
 * The longest a list on the shelf can serve a page — the longest freshness, out of sight, on a busy minute (1.5 h). An
 * older one is never taken, and is cleared away: a history keyed by its hour leaves a new one every hour.
 */
export const SHELF_MS = Math.max(...Object.values(FRESH_MS)) * HIDDEN_TIMES * BUSY_TIMES;
/**
 * The longest candles on the shelf can serve a page: as long as a last answer may stand in for the venue's (`LAST_MS`,
 * ten minutes). They are the heaviest answers a page keeps, so they leave the shelf first.
 */
export const CANDLES_SHELF_MS = LAST_MS;
/** How long an answer on the shelf may serve, by its key (`keyOf`): candles ten minutes, every other list `SHELF_MS`. */
export const shelfLife = (key: string): number => (key.includes('"type":"candleSnapshot"') ? CANDLES_SHELF_MS : SHELF_MS);
/** How often a page clears the shelf: with its first answer put there, then every so often. */
const SWEEP_MS = 10 * 60_000;

/** The shelf in a browser's Cache Storage (`store`); none where the browser has none. */
export function cacheShelf(store: CacheStorage | undefined = typeof caches === 'undefined' ? undefined : caches, now: () => number = Date.now): Shelf | null {
  if (!store) return null;
  let sweptAt = -Infinity;
  const atOf = (found: Response | undefined) => Number(found?.headers.get(AT) ?? NaN);
  const keyIn = (url: string): string => new URL(url).searchParams.get('k') ?? '';
  const sweep = async (cache: Cache) => {
    for (const request of await cache.keys()) {
      const at = atOf(await cache.match(request));
      if (!(Number.isFinite(at) && at > now() - shelfLife(keyIn(request.url)))) await cache.delete(request);
    }
  };
  return {
    async get(key) {
      const found = await (await store.open(SHELF)).match(shelfUrl(key));
      if (!found) return null;
      const at = atOf(found);
      return Number.isFinite(at) && at > now() - shelfLife(key) ? { at, text: await found.text() } : null;
    },
    put(key, at, text) {
      void store
        .open(SHELF)
        .then(async (cache) => {
          await cache.put(shelfUrl(key), new Response(text, { headers: { 'content-type': 'application/json', [AT]: String(at) } }));
          if (now() - sweptAt < SWEEP_MS) return;
          sweptAt = now();
          await sweep(cache);
        })
        .catch(() => {});
    },
  };
}

/** This tab's weight and pause across its reloads (`sessionStorage`: the tab's own, gone with it). */
const MEMO = 'rxn.hl.info.v1';

function sessionMemo(): Memo | null {
  try {
    const store = window.sessionStorage;
    return {
      load: () => JSON.parse(store.getItem(MEMO) ?? 'null') as Memory | null,
      save: (memory) => store.setItem(MEMO, JSON.stringify(memory)),
    };
  } catch {
    return null;
  }
}

function pageGate(): InfoGate {
  if (page) return page;
  let channel: ChannelLike | null = null;
  try {
    channel = typeof BroadcastChannel === 'function' ? (new BroadcastChannel('rxn.hl.info') as unknown as ChannelLike) : null;
  } catch {
    channel = null;
  }
  const desktopFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : null;
    const bridge = (
      window as unknown as {
        __RXN_DESKTOP__?: { network?: { info?: (body: string) => Promise<Readonly<{ status: number; body: string }> | null> } };
      }
    ).__RXN_DESKTOP__?.network?.info;
    if (bridge && url && isInfoUrl(url) && typeof init?.body === 'string') {
      const via = await bridge(init.body);
      if (via !== null) return new Response(via.body, { status: via.status, headers: { 'content-type': 'application/json' } });
    }
    return globalThis.fetch(input, init);
  };
  const gate = createInfoGate({ fetch: desktopFetch, channel, shelf: cacheShelf(), memo: sessionMemo(), hidden: () => document.visibilityState === 'hidden', actions: () => actionCount(), first: earlyFirst() });
  window.addEventListener('pagehide', () => gate.bye());
  window.addEventListener('pageshow', (event) => {
    if ((event as PageTransitionEvent).persisted) gate.hello();
  });
  page = gate;
  return gate;
}

/**
 * `fetch` for Hyperliquid's `/info` on a page: through the page's one reader — shared, kept a moment, paced, paused on a
 * 429. Anything else, and anywhere but a page, goes straight to the network.
 */
export function hlFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return inPage() ? pageGate().fetch(input, init) : globalThis.fetch(input, init);
}

/** How long the venue's pause of this browser has left, ms (a 429 it said, to this tab or another); 0 — none. */
export function hlPausedFor(): number {
  return inPage() ? pageGate().pausedFor() : 0;
}

/**
 * `hlFetch` for what the trading code reads (`lib/trading/venue.ts`): the same reader — its weight counted, a short pause
 * waited out — but only ever the venue's own answer, to this read or to the same one sent a moment before; never one kept.
 */
export function hlFetchFresh(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return inPage() ? pageGate().fetch(input, init, 'fresh') : globalThis.fetch(input, init);
}

/**
 * `hlFetchFresh` for what the page reads by itself every few seconds (the account's tick, `lib/trading/store.ts`): the
 * venue's own answer as well, but never out of the reserve past the ceiling — that is kept for the reads an order, a
 * close, the Guard or «Panic» make.
 */
export function hlFetchTick(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return inPage() ? pageGate().fetch(input, init, 'tick') : globalThis.fetch(input, init);
}

/**
 * How full the venue's minute is for this browser: the weight every tab spent the last minute, how long a pause after a
 * 429 has left, and how many other tabs read the venue. For reads a page makes by itself that can wait (the screener's candles): they go only while
 * there is room, and never into a pause. Null anywhere but a page.
 */
export function hlLoad(): Readonly<{ spent: number; pausedFor: number; peers: number }> | null {
  if (!inPage()) return null;
  const gate = pageGate();
  return { spent: gate.spent(), pausedFor: gate.pausedFor(), peers: gate.peers() };
}
