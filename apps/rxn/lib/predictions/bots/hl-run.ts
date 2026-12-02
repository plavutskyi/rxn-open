import { create } from 'zustand';
import type { LadderTop } from '../../../engine/predict-ladder-hl.ts';
import type { Book } from '../../book/book.ts';
import { NETWORK } from '../../network.ts';
import { holdBook } from '../feed.ts';
import type { PredictionEvent } from '../hip4.ts';
import { loadHlTrade, type HlTrade } from './hl-door.ts';
import { hlLoop, type HlReady } from './hl-loop.ts';
import { emptyHl, hlKey, hlLive, HL_STORE_KEY, placeAnswerOf, readHl, startHl, stopHl, type HlOpen, type HlRecord, type HlRun, type HlStartProblem, type HlStatus } from './hl.ts';
import { timedCall } from './wire.ts';

/**
 * The ladder bot's live run on Hyperliquid as the page holds it: read from this browser when the bot's board
 * opens, moved by its loop while the page is open (`hl-loop.ts`), every order through the trade tools of this page — the
 * event ticket's own `placeOutcome`, RXN's key «RXN», the account's spot USDC. Its orders rest on Hyperliquid whether or
 * not the page is open: shut, nothing takes them off — the board says so before the start — and opened again before the
 * end, the run reads Hyperliquid's word on each of them and carries on.
 *
 * Offered only where the deployment's switch says on (`RXN_PREDICT_BOTS_HL`, asked of `GET /api/predictions/bots`) and the
 * build trades on the Predictions tab (`hl-door.ts`). Asked again every minute while the board is open, and by the loop at
 * every look: off, a run that is on stops and takes its orders off.
 */

/** How often an open board asks the switch again. */
const SWITCH_EVERY_MS = 60_000;
/** A book older than this is not the market now: on outcome markets a whole book comes about every 8 s, changed or not. */
const BOOK_AGE_MS = 30_000;
/** The address's request budget is read again after this long. */
const BUDGET_EVERY_MS = 30_000;
/** The lock a start takes for its check and its write: two tabs pressing Start at once start one run. */
const START_LOCK = 'rxn-predict-bots-hl-start';

/** The spot USDC free for the account signed in: read, being read, or not read. */
export type HlBalance = Readonly<{ owner: string; usd: number | null; state: 'read' | 'reading' | 'error' }>;

export type HlStartArgs = Readonly<{ event: PredictionEvent; budgetUsd: number; stepUsd: number }>;

type State = {
  record: HlRecord;
  read: boolean;
  /** The deployment's switch (`RXN_PREDICT_BOTS_HL`), with a build that can trade here; null until asked. */
  on: boolean | null;
  /** The trading code is loaded: RXN's key, the ticket's tool and fee. */
  trade: HlTrade | null;
  lockable: boolean;
  resumedAt: number | null;
  balance: HlBalance | null;
  /** RXN's fee on the bot's buy, as a share of the shares' cost: the ticket's own for a post-only limit buy. */
  rate: number | null;
  load(): void;
  ask(): Promise<boolean | null>;
  readBalance(): Promise<void>;
  start(args: HlStartArgs): Promise<HlStartProblem | 'OFF' | 'KEY' | 'LOCKS' | null>;
  stop(): void;
  clear(): void;
};

/** Whether this build can run the bot at all: it trades on the Predictions tab. Without it, the board is Demo. */
export const HL_ABLE = loadHlTrade !== null;

function stored(): HlRecord {
  try {
    return readHl(localStorage.getItem(HL_STORE_KEY));
  } catch {
    return emptyHl();
  }
}

function keep(record: HlRecord): void {
  try {
    localStorage.setItem(HL_STORE_KEY, JSON.stringify(record));
  } catch {
    /* A browser that keeps nothing: the run lasts while this page does — its orders are still found by their ids. */
  }
}

const fine = (status: number) => status >= 200 && status < 300;

/** The deployment's switch now: on, off, or null — no answer. */
async function switchNow(): Promise<boolean | null> {
  try {
    const r = await timedCall('/api/predictions/bots', { cache: 'no-store' });
    if (!fine(r.status)) return null;
    const b = r.body as { hl?: unknown } | null;
    return typeof b?.hl === 'boolean' ? b.hl : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ the books the loop reads */

type Seen = Readonly<{ book: Book; came: number }>;
const books = new Map<string, Seen>();
let held: { coins: string; release: () => void } | null = null;

/** Both sides' books held while a run may still place or take off: each comes about every 8 s. */
function holdBooks(run: HlRun | null): void {
  const want = run && (!run.stopped || hlLive(run)) ? `${run.yes.coin}|${run.no.coin}` : null;
  if (held?.coins === want) return;
  held?.release();
  held = null;
  books.clear();
  if (!run || !want) return;
  const off = [run.yes.coin, run.no.coin].map((coin) => holdBook(coin, (book) => books.set(coin, { book, came: Date.now() })));
  held = { coins: want, release: () => off.forEach((f) => f()) };
}

const freshBook = (coin: string): Book | null => {
  const seen = books.get(coin);
  return seen && Date.now() - seen.came <= BOOK_AGE_MS ? seen.book : null;
};
const topOf = (book: Book | null): LadderTop | null => (book ? { bid: book.bids[0]?.price ?? null, ask: book.asks[0]?.price ?? null } : null);

/* ------------------------------------------------------------------ the trading tools, for the loop */

let budget: { owner: string; left: number; at: number } | null = null;

const sideOf = (side: 'yes' | 'no'): 0 | 1 => (side === 'yes' ? 0 : 1);

function readyOf(trade: HlTrade | null, run: HlRun): HlReady {
  if (!trade || run.network !== NETWORK) return { place: false, cancel: false };
  const st = trade.useTrading.getState();
  if (st.owner?.toLowerCase() !== run.owner || !st.tools()) return { place: false, cancel: false };
  return { place: trade.accessOf(st) === 'ready', cancel: true };
}

const loop = hlLoop({
  get: () => useHlBot.getState().record,
  stored,
  put: (record, written) => {
    useHlBot.setState({ record });
    if (written) keep(record);
    holdBooks(record.run);
  },
  switchOn: async () => {
    const on = await switchNow();
    if (on !== null && on !== useHlBot.getState().on) useHlBot.setState({ on });
    return on;
  },
  ready: (run) => readyOf(useHlBot.getState().trade, run),
  tops: (run) => {
    const yes = topOf(freshBook(run.yes.coin));
    const no = topOf(freshBook(run.no.coin));
    return yes || no ? { yes, no } : null;
  },
  openOrders: async (run): Promise<readonly HlOpen[] | null> => {
    const trade = useHlBot.getState().trade;
    if (!trade) return null;
    const orders = await trade.readOutcomeOrders(run.owner).catch(() => null);
    return orders ? orders.filter((o) => o.coin === run.yes.coin || o.coin === run.no.coin).map((o) => ({ cloid: o.cloid, oid: o.oid, size: o.size, originalSize: o.originalSize })) : null;
  },
  status: async (run, cloid): Promise<HlStatus | null | undefined> => {
    const t = useHlBot.getState().trade?.useTrading.getState().tools();
    if (!t) return undefined;
    const order = await t.orderByCloid(cloid);
    return order ? { oid: order.oid, status: order.status, size: order.size, originalSize: order.originalSize } : order;
  },
  place: async (run, order) => {
    const t = useHlBot.getState().trade?.useTrading.getState().tools();
    if (!t) return { kind: 'void', detail: 'KEY' };
    const side = sideOf(order.side);
    const book = freshBook(order.side === 'yes' ? run.yes.coin : run.no.coin);
    /* The order the engine sized, as the ticket sends a post-only limit buy: its shares are what these dollars buy at its price, RXN's fee in. */
    const outcome = await t.placeOutcome(
      { outcome: run.outcome, side, action: 'buy', type: 'limit', tif: 'Alo', amount: { usd: order.shares * order.price * (1 + run.rate) + 1e-7 }, price: order.price },
      { quote: run.quote, feeScale: run.feeScale, book: book ? { bids: book.bids, asks: book.asks } : undefined, id: order.cloid },
    );
    if (budget) budget = { ...budget, left: budget.left - 1 };
    return placeAnswerOf(outcome);
  },
  cancel: async (run, orders) => {
    const t = useHlBot.getState().trade?.useTrading.getState().tools();
    if (!t) return false;
    const out = await t.cancelOutcomes(orders.map((o) => ({ outcome: run.outcome, side: sideOf(o.side), oid: o.oid })));
    return out.ok;
  },
  requestsLeft: async (run) => {
    const t = useHlBot.getState().trade?.useTrading.getState().tools();
    if (!t) return null;
    if (budget && budget.owner === run.owner && Date.now() - budget.at < BUDGET_EVERY_MS) return budget.left;
    const limit = await t.rateLimit().catch(() => null);
    if (!limit) return null;
    budget = { owner: run.owner, left: Math.max(0, limit.cap + limit.surplus - limit.used), at: Date.now() };
    return budget.left;
  },
  now: () => Date.now(),
  every: (ms, fn) => {
    const timer = setInterval(fn, ms);
    return () => clearInterval(timer);
  },
  locks: () => (typeof navigator !== 'undefined' ? navigator.locks : undefined),
});

/** The free spot USDC of the account, as the ticket reads it: what Hyperliquid leaves free after its perps' maintenance. */
async function spotFree(trade: HlTrade, owner: string, quote: string): Promise<number | null> {
  const holdings = await trade.readOutcomeHoldings(owner).catch(() => null);
  return holdings ? (holdings.tokens.get(quote) ?? 0) : null;
}

const randomId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export const useHlBot = create<State>((set, get) => ({
  record: emptyHl(),
  read: false,
  on: null,
  trade: null,
  lockable: true,
  resumedAt: null,
  balance: null,
  rate: null,
  load: () => {
    if (get().read) return;
    const record = stored();
    set({ record, read: true, lockable: typeof navigator !== 'undefined' && !!navigator.locks, resumedAt: record.run && !record.run.stopped ? Date.now() : null });
    holdBooks(record.run);
    window.addEventListener('storage', (event) => {
      if (event.key !== HL_STORE_KEY) return;
      const next = readHl(event.newValue);
      set({ record: next });
      holdBooks(next.run);
      loop.ensure();
    });
    if (!loadHlTrade) {
      set({ on: false });
      return;
    }
    void loadHlTrade().then((trade) => {
      set({ trade, rate: trade.outcomeRyntraTenths('buy', 'limit', 'Alo') / 100_000 });
      /* A run kept here moves whatever the switch says now: stopped by it, it still takes its orders off. */
      if (get().record.run) loop.ensure();
      void get().ask();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void get().ask();
    });
    setInterval(() => void get().ask(), SWITCH_EVERY_MS);
  },
  ask: async () => {
    if (!loadHlTrade) return false;
    const on = await switchNow();
    if (on === null) return null;
    set({ on });
    if (get().record.run) loop.ensure();
    return on;
  },
  readBalance: async () => {
    const trade = get().trade;
    const owner = trade?.useTrading.getState().owner?.toLowerCase() ?? null;
    if (!trade || !owner) return set({ balance: null });
    set({ balance: { owner, usd: get().balance?.owner === owner ? (get().balance?.usd ?? null) : null, state: 'reading' } });
    const usd = await spotFree(trade, owner, 'USDC');
    set({ balance: { owner, usd, state: usd === null ? 'error' : 'read' } });
  },
  start: async ({ event, budgetUsd, stepUsd }) => {
    const trade = get().trade;
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (!locks) return 'LOCKS';
    if (!trade || get().rate === null) return 'OFF';
    if ((await get().ask()) !== true) return 'OFF';
    const st = trade.useTrading.getState();
    const owner = st.owner?.toLowerCase() ?? null;
    if (!owner || trade.accessOf(st) !== 'ready' || !st.tools()) return 'KEY';
    const market = event.markets[0];
    const free = market ? await spotFree(trade, owner, market.quote) : null;
    /* The check and the write under one lock: a second tab's Start waits, then finds this run and starts none. */
    const out: { problem: HlStartProblem | null } = { problem: null };
    await locks.request(START_LOCK, async () => {
      const now = Date.now();
      const started = startHl(stored(), { id: randomId(), key: hlKey(), owner, network: NETWORK, event, budgetUsd, stepUsd, rate: get().rate ?? 0, spotFreeUsd: free, now });
      if (started.problem) {
        out.problem = started.problem;
        if (started.problem === 'BUSY') set({ record: stored() });
        return;
      }
      const record: HlRecord = { v: 1, run: started.run };
      keep(record);
      set({ record, resumedAt: null });
      holdBooks(started.run);
    });
    if (out.problem) return out.problem;
    loop.ensure();
    return null;
  },
  stop: () => {
    const record = stored();
    if (!record.run || record.run.stopped) return;
    const next: HlRecord = { ...record, run: stopHl(record.run, Date.now(), 'person') };
    set({ record: next });
    keep(next);
    loop.kick();
  },
  clear: () => {
    const run = stored().run;
    /* An order still on the book or on its way keeps the run on screen until it is off. */
    if (run && (!run.stopped || hlLive(run))) return;
    loop.stop();
    holdBooks(null);
    set({ record: emptyHl(), resumedAt: null });
    keep(emptyHl());
  },
}));

