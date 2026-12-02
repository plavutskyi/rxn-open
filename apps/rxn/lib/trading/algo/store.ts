import { create } from 'zustand';
import { dexOfCoin } from '../../../engine/dexes.ts';
import { legCloid } from '../../../engine/intent.ts';
import { MARKET_SLIPPAGE, marketLimitPrice } from '../../../engine/market.ts';
import { chartFeed } from '../../chart/feed.ts';
import { useMarket } from '../../market/store.ts';
import { BOTS_AWAY, SMART_ORDER } from '../../network.ts';
import { CHASES_CHANNEL, CHASES_KEPT, setChaseHandle, type ChaseWord } from '../../bots-where.ts';
import { orderStarting } from '../../speed/meter.ts';
import { accountFor, builderStanding, liveMarket, useTrading } from '../store.ts';
import { builderRides } from '../tools/index.ts';
import { atHeldTerms, quoteOrder } from '../tools/quote.ts';
import type { OrderRequest, ToolOutcome } from '../tools/types.ts';
import type { TradeTools } from '../tools/tools.ts';
import { coinWord, outcomeWords, problemWords, say as tr } from '../words.ts';
import { budgetWords, isRateLimited, maySpend, type Budget } from './budget.ts';
import { chaseOperation } from '../../algo-tags.ts';
import { watchChases } from '../algo-watch.ts';
import { chasePrice, crossed, filledOf, firstSizeWithin, MAX_MOVES, nextStep, remaining, startPrice, takePrice, underMinimum, type ChasePlan } from './chase.ts';

/**
 * The chases of this page: each one a loop that keeps a post-only order at the best price of its side
 * (`chase.ts`) through the trade tools — the same engine, ids and «never sent twice» as every order.
 *
 * - **One tab drives an account's chases** (Web Locks, `rxn.chases.<account>`): the tab that starts one, or finds one
 *   written down, holds the lock while any lives and lets it go after. It alone writes them (`rxn.chases.v3`) and sends.
 *   Another tab of the browser shows them as they stand there and can stop them — «Stop», «Flatten», «Panic» reach the
 *   driving tab (`BroadcastChannel`, `rxn.chases`) — but starts and resumes none while they live; when the driving tab
 *   closes, the next tab takes over and finds them.
 * - **While the page is open.** Closed or reloaded, the last order stays on Hyperliquid as a plain post-only limit. Each
 *   order's id is written down before it goes; back, the chase shows paused with what became of its order: «Resume» goes
 *   on, «Cancel» takes the order off. A chase whose order is gone by then is said and closed.
 * - **A key change** (trading turned off, another key, another wallet) pauses every chase of the account; RXN's switch
 *   closed (`RXN_PAUSED`) pauses one before it would place an order that may open.
 * - **«Panic»** stops every chase at once and, for a while after it, none starts or sends; «Stop» waits for an order in
 *   flight — the first one too — then takes the chase's order off. «Stop» or «Flatten» on a market cancels a chase that is
 *   still being started there.
 * - **The budget**: a chase reads the address's request limit when it starts and every half minute, counts each order
 *   and each cancel it sends between the reads, and stops with the reason before it would reach the reserve kept for the
 *   Guard and Panic (`budget.ts`). Hyperliquid's «too many requests» stops it too, and so do five post-only refusals in a
 *   row or half a minute without a live book. The chases keep to 20 orders that open a minute: the engine's guard takes 30.
 */

export type ChaseState = 'running' | 'paused' | 'done' | 'stopped';

export type Chase = Readonly<{
  id: string;
  owner: string;
  plan: ChasePlan;
  /** Coins filled by the chase's orders that are over. */
  filled: number;
  /** Coins filled so far on the order resting now, as last read. */
  resting: number;
  cloid: string | null;
  price: number | null;
  /** The id of an order on its way: written before it goes, so a page closed meanwhile still finds it. */
  sending: string | null;
  /** The order on its way is the take of the rest — at the market, within the worst price — not one that rests. */
  taking?: boolean;
  placedAt: number;
  moves: number;
  /** Post-only refusals in a row: the book went through the price on the way. */
  refusals: number;
  /** Steps in a row the day not read held: each waits twice as long as the last (`unreadWait`). */
  unread?: number;
  lastMoveAt: number;
  startedAt: number;
  state: ChaseState;
  /** «Stop» is taking its order off: nothing else runs on it. */
  stopping?: boolean;
  /** Written down before its first order went: no step runs on it until that order is answered. */
  opening?: boolean;
  /** Driven by another tab of this browser: shown, never driven, from here. */
  away?: boolean;
  /** The chase's own line: where it rests, why it stopped. */
  words: string | null;
}>;

type State = {
  chases: readonly Chase[];
  budget: Budget;
  /** Start a chase from the ticket's order: post-only at the best price of its side, then kept there. */
  start(request: OrderRequest, plan: Readonly<{ cap: number; takeAfterMs: number | null }>): Promise<boolean>;
  stop(id: string): Promise<void>;
  resume(id: string): Promise<void>;
  dismiss(id: string): void;
  /**
   * Stop every chase on a market — one being started there too — its order taken off. True once none is left there; false
   * when one is still being stopped after `withinMs` (a step waiting on Hyperliquid), or runs in another tab.
   */
  stopMarket(coin: string, withinMs?: number): Promise<boolean>;
  /**
   * Flatten a market: its chases stopped, the position closed at the market as Hyperliquid has it now, then every order
   * left there cancelled — the Guard goes with the position. A way out: never stopped by a pause or the budget.
   */
  flatten(coin: string): Promise<void>;
};

const STORE = CHASES_KEPT;
const TICK_MS = 400;
const STATUS_EVERY_MS = 1_000;
const BUDGET_EVERY_MS = 30_000;
/** An order Hyperliquid never heard of this long after it was placed is gone, not late. */
const UNKNOWN_AFTER_MS = 6_000;
/** Post-only refusals in a row after which a chase stops: the book moves faster than it can follow. */
const MAX_REFUSALS = 5;
/** How long a chase waits without a live book before it stops. */
const BLIND_MS = 30_000;
/** «Take the rest» due while a chase was paused goes this long after it is resumed — said, never at once. */
const TAKE_AFTER_RESUME_MS = 30_000;
/** How long after a «Panic» in any tab no chase of this browser starts or sends an order. */
const PANIC_QUIET_MS = 15_000;
/** How often a tab that does not drive the chases looks again: the driving tab may close without a word. */
const VIEW_EVERY_MS = 3_000;
/** How long Flip waits for a market's chase to stop before it refuses. */
const FLIP_WAIT_MS = 5_000;
/**
 * Orders that open the chases send in a minute, all together: the engine's Scalp Guard takes 30 a minute in all
 * (`DEFAULT_GUARD`), and ten are left for the person's own. Past it a chase waits with its order resting.
 */
export const ALGO_OPENS_PER_MINUTE = 20;
/** At most this many chases at once; one per market. */
export const MAX_CHASES = 3;

const id = () => Math.random().toString(36).slice(2, 10);
const live = (c: Chase) => c.state === 'running' || c.state === 'paused';
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Kept = Record<string, Record<string, Chase>>;

function readKept(): Kept {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Kept;
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

function remembered(owner: string): readonly Chase[] {
  const mine = readKept()[owner];
  return mine && typeof mine === 'object' ? Object.values(mine).filter((c) => c && typeof c.id === 'string' && c.plan && typeof c.plan.coin === 'string') : [];
}

/** The driving tab's chases written down: its live ones kept, its ended ones taken off — a record it never loaded left as it is. */
function remember(owner: string, chases: readonly Chase[]): void {
  if (driving?.owner !== owner) return;
  try {
    const all = readKept();
    const mine: Record<string, Chase> = { ...(all[owner] ?? {}) };
    for (const c of chases) {
      if (c.owner !== owner || c.away) continue;
      if (live(c)) mine[c.id] = { ...c, stopping: undefined };
      else delete mine[c.id];
    }
    if (Object.keys(mine).length > 0) all[owner] = mine;
    else delete all[owner];
    window.localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* Kept for this visit only. */
  }
}

/** A record that never became a chase — a refused first order — taken off by its id. */
function forget(owner: string, chaseId: string): void {
  if (driving?.owner !== owner) return;
  try {
    const all = readKept();
    if (!all[owner]?.[chaseId]) return;
    delete all[owner][chaseId];
    if (Object.keys(all[owner]).length === 0) delete all[owner];
    window.localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* Kept for this visit only. */
  }
}

/** The account whose chases this tab drives, and the lock that says so. */
let driving: Readonly<{ owner: string; release: () => void }> | null = null;

/** A request for the lock under way: two callers wait for the same answer. */
let asking: Readonly<{ owner: string; answer: Promise<boolean> }> | null = null;

/** This tab drives the account's chases now, or becomes the one that does; false while another tab does. */
function drive(owner: string): Promise<boolean> {
  if (driving?.owner === owner) return Promise.resolve(true);
  if (asking?.owner === owner) return asking.answer;
  const answer = askDrive(owner).finally(() => {
    if (asking?.answer === answer) asking = null;
  });
  asking = { owner, answer };
  return answer;
}

function askDrive(owner: string): Promise<boolean> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (driving) letDrive();
  if (!locks) {
    driving = { owner, release: () => {} };
    return Promise.resolve(true);
  }
  return new Promise((done) => {
    void locks
      .request(`rxn.chases.${owner}`, { ifAvailable: true }, (lock) => {
        if (!lock) {
          done(false);
          return undefined;
        }
        return new Promise<void>((release) => {
          /* The wallet changed while the lock was asked for: it is let go at once, never kept for the old one. */
          if (currentOwner() !== owner) {
            release();
            done(false);
            return;
          }
          driving = { owner, release };
          done(true);
        });
      })
      .catch(() => done(false));
  });
}

function letDrive(): void {
  driving?.release();
  driving = null;
  /* A tab that takes the lock again finds what was written meanwhile. */
  recoveredFor = null;
}

/** The account the page trades for now — set by the store below. */
let currentOwner: () => string | null = () => null;

/** Each market's best bid and ask, from the page's one socket, held while a chase runs there. */
const tops = new Map<string, { bid: number | null; ask: number | null; release: () => void }>();

function holdTop(coin: string): void {
  if (tops.has(coin)) return;
  const entry = { bid: null as number | null, ask: null as number | null, release: () => {} };
  tops.set(coin, entry);
  entry.release = chartFeed().holdBook(coin, 'full', (view) => {
    entry.bid = view.top?.bid?.price ?? view.book.bids[0]?.price ?? null;
    entry.ask = view.top?.ask?.price ?? view.book.asks[0]?.price ?? null;
  });
}

function letTops(keep: ReadonlySet<string>): void {
  for (const [coin, entry] of tops) {
    if (keep.has(coin)) continue;
    entry.release();
    tops.delete(coin);
  }
}

let timer: ReturnType<typeof setInterval> | null = null;
let viewTimer: ReturnType<typeof setInterval> | null = null;
/** The step each chase is in now — its first order too: «Stop» waits for it. */
const inflight = new Map<string, Promise<void>>();
/** Chases being started, by market: a «Stop» or «Flatten» there cancels the start and waits for it. */
const starts = new Map<string, { cancelled: boolean; done: Promise<boolean> }>();
const statusAt = new Map<string, number>();
const blindSince = new Map<string, number>();
/** The stops under way: a second «Stop» — from Flatten, Flip, a key — waits for the first to be final. */
const stoppings = new Map<string, Promise<void>>();
let budgetAt = 0;
let recoveredFor: string | null = null;
/** When a «Panic» was last pressed in any tab of this browser. */
let panicAt = 0;
/** When the chases sent orders that open: the engine's guard counts them too. */
let opens: number[] = [];
const opensNow = () => (opens = opens.filter((at) => Date.now() - at < 60_000)).length;
const opened = () => opens.push(Date.now());

/** What the tabs of this browser say to each other about an account's chases: a panic, or a market or a chase to stop. */
type Word = ChaseWord;
const channel: BroadcastChannel | null = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHASES_CHANNEL) : null;
const say = (word: Word) => {
  try {
    channel?.postMessage(word);
  } catch {
    /* No other tab hears it: this tab still acts on its own. */
  }
};
const quiet = () => Date.now() - panicAt < PANIC_QUIET_MS;

/**
 * A chase's first order — the ticket's own, post-only at `price` — and never more coins than the chase was asked as
 * (`firstSizeWithin`): a size by margin is counted at the price it was quoted at (the ticket's chase price, a
 * key's middle) and again at the first order's, both by the trade tools' own count, and the smaller goes.
 */
function firstOrder(request: OrderRequest, price: number): OrderRequest {
  const first: OrderRequest = { ...request, type: 'limit', tif: 'Alo', price, algo: true };
  if ('coins' in request.size) return first;
  const trading = useTrading.getState();
  const listed = trading.markets?.find((m) => m.coin === request.coin) ?? null;
  if (!listed) return first;
  const market = liveMarket(listed, useMarket.getState().ctx[request.coin]);
  const account = accountFor(trading.accounts, request.coin);
  const rates = { taker: trading.profile?.takerRate ?? null, maker: trading.profile?.makerRate ?? null, builderRides: builderRides(builderStanding(trading.config, trading.profile)) };
  const coinsAt = (r: OrderRequest) => quoteOrder({ request: atHeldTerms(r, account), market, account, rates, book: null }).ticket.sizeNumber;
  return { ...first, size: firstSizeWithin(request.size, coinsAt(request), coinsAt(first)) };
}

export const useAlgos = create<State>((set, get) => {
  currentOwner = () => useTrading.getState().owner;
  const patch = (chaseId: string, change: Partial<Chase>) => {
    set({ chases: get().chases.map((c) => (c.id === chaseId ? { ...c, ...change } : c)) });
    const owner = get().chases.find((c) => c.id === chaseId)?.owner;
    if (owner && driving?.owner === owner) remember(owner, get().chases);
  };
  const find = (chaseId: string) => get().chases.find((c) => c.id === chaseId) ?? null;
  const toolsFor = (c: Chase): TradeTools | null => (useTrading.getState().owner === c.owner ? useTrading.getState().tools() : null);
  /** What a chase filled, for its words: «0.002 of 0.005 BTC». */
  const of = (c: Chase, done: number = c.filled) => ({ done: trim(done), total: trim(c.plan.total), coin: coinWord(c.plan.coin) });
  /** «Its order rests at 2,100.5. » — or nothing, with no order resting. */
  const rests = (c: Chase) => ({ rests: c.cloid ? 'yes' : 'no', price: String(c.price) });
  const tell = (text: string, ok = false) => useTrading.getState().tell(text, ok);

  const readBudget = async (t: TradeTools) => {
    const limit = await t.rateLimit().catch(() => null);
    budgetAt = Date.now();
    if (limit) set({ budget: { limit, spent: 0 } });
    return limit;
  };
  const spend = (cost: number) => set({ budget: { ...get().budget, spent: get().budget.spent + cost } });

  /**
   * Hyperliquid's word on an order of the chase: asked until it answers, six times at most. `taken` — Hyperliquid just
   * took a cancel of it: its read of the order runs a moment behind the exchange and may still say «open», so «open» is
   * asked again too, never taken for the order's last word (a chase on rxn.gg stopped so on its first move, its order
   * cancelled 3.7 s after it was placed and the read after it still open). Still open after every try — or never
   * answered — is what it was before: not learned.
   */
  const finalOf = async (t: TradeTools, cloid: string, taken = false) => {
    let last: Awaited<ReturnType<TradeTools['orderByCloid']>> = undefined;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      last = await t.orderByCloid(cloid);
      if (last !== undefined && !(taken && last?.status === 'open')) return last;
      await pause(300 * (attempt + 1));
    }
    return last;
  };

  /** The tops of the markets a chase runs or is being started on; the others let go. */
  const keepTops = () => letTops(new Set([...get().chases.filter((x) => x.state === 'running' && !x.away).map((x) => x.plan.coin), ...starts.keys()]));

  /** End a chase, or pause it: its words, and its market's top let go. */
  const end = (chaseId: string, state: 'done' | 'stopped' | 'paused', words: string, change: Partial<Chase> = {}) => {
    /* Once over, a chase stays over: a late answer never brings it back. */
    const was = find(chaseId);
    if (!was || was.away || was.state === 'done' || was.state === 'stopped') return;
    patch(chaseId, { ...change, state, words, stopping: undefined });
    tell(state === 'paused' ? tr('chase.pausedOn', { coin: coinWord(was.plan.coin), words }) : words, state === 'done');
    keepTops();
    if (!get().chases.some((x) => x.state === 'running' && !x.away) && timer) {
      clearInterval(timer);
      timer = null;
    }
    if (state !== 'paused') void useTrading.getState().reread();
    settle();
  };

  /**
   * None left alive here and none being started: the lock goes, and another tab may start its own — or, with chases still
   * written down by another tab, this one shows them.
   */
  const settle = () => {
    if (get().chases.some((x) => live(x) && !x.away) || starts.size > 0 || !driving) return;
    const owner = driving.owner;
    letDrive();
    if (remembered(owner).some(live)) void view();
  };

  /**
   * The chase's order as just read filled more than `before`: a fill of RXN's own, made on Hyperliquid — the account's day
   * limit reads it before the next order a person or an agent sends.
   */
  const told = (t: TradeTools, c: Chase, order: Readonly<{ originalSize: number; size: number; status: string }> | null | undefined, before: number) => {
    if (order && filledOf(order) > before) t.dayFilled([dexOfCoin(c.plan.coin)]);
  };

  /**
   * The order resting now taken off, and what it filled read once it is final. Null — it could not be learned: nothing
   * more is placed on a guess. With `neverIsGone` (a «Stop»), an order Hyperliquid never heard of rests nowhere. The cancel
   * counts in the budget: Hyperliquid counts it in the same requests.
   */
  const takeOff = async (t: TradeTools, c: Chase, neverIsGone = false): Promise<Readonly<{ filled: number; gone: 'ours' | 'filled' | 'elsewhere' }> | null> => {
    if (!c.cloid) return { filled: 0, gone: 'ours' };
    const off = await t.cancelByCloid({ coin: c.plan.coin, cloid: c.cloid }).catch(() => null);
    if (off && off.state !== 'refused') spend(1);
    const final = await finalOf(t, c.cloid, off?.ok === true);
    if (final === null && neverIsGone) return { filled: 0, gone: 'ours' };
    if (!final || final.status === 'open') return null;
    told(t, c, final, c.resting);
    /* A cancel Hyperliquid did not answer, whose order is now cancelled, was ours all the same. */
    const gone = final.status === 'filled' ? 'filled' : off?.ok || off?.state === 'unknown' || off?.state === 'sent' ? 'ours' : 'elsewhere';
    return { filled: filledOf(final), gone };
  };

  /** Whether the chase may place an order that may open now: RXN's switch open — a reduce-only chase always may. */
  const mayOpen = async (c: Chase): Promise<boolean | null> => (c.plan.reduceOnly ? true : await useTrading.getState().isOpen().catch(() => null));

  /** A wait said once on the chase's own line. */
  const waiting = (c: Chase, words: string) => void (c.words !== words && patch(c.id, { words }));

  /** One order of the chase sent, its id written down first: what Hyperliquid said, the budget spent, the chase moved on. */
  /**
   * How long a chase waits after its `n`-th step in a row the day not read held: 3 s, then twice as long each time, a
   * half-minute at most — a chase waiting out a ledger or a midnight never spends the venue's limit of requests.
   */
  const unreadWait = (n: number | undefined): number => Math.min(30_000, 3_000 * 2 ** Math.max(0, n ?? 0));

  const send = async (t: TradeTools, c: Chase, price: string, size: string): Promise<void> => {
    const now0 = find(c.id);
    if (!now0 || now0.state !== 'running' || now0.stopping) return;
    if (useTrading.getState().busy === 'panic' || quiet()) return end(c.id, 'stopped', tr('chase.stoppedPanic', of(c)));
    const operation = chaseOperation();
    const cloid = legCloid(operation, 0);
    patch(c.id, { sending: cloid });
    /* The chase's step (`step`): its first order was the one a page's own limits weighed; a day lost still stops it. */
    const outcome: ToolOutcome = await t.algoOrder({ coin: c.plan.coin, side: c.plan.side, size, price, tif: 'Alo', reduceOnly: c.plan.reduceOnly, step: true }, operation).catch(() => ({ ok: false, state: 'refused', id: null, problems: ['NOT_SENT'], legs: [], detail: null }) as ToolOutcome);
    if (outcome.state !== 'refused') spend(1);
    if (outcome.state !== 'refused' && !c.plan.reduceOnly) opened();
    const leg = outcome.legs[0];
    const now = Date.now();
    const after = find(c.id)!;
    /* The engine's guard is full — the person's own orders took the minute: the chase waits a few seconds and tries again. */
    if (outcome.state === 'refused' && outcome.problems.includes('GUARD_RATE')) return patch(c.id, { sending: null, lastMoveAt: now + 4_000, words: tr('chase.waitingRate') });
    /* The day not read for a moment (midnight, the ledger, an old price): the chase waits and tries again — only the day's
       loss ends it. */
    if (outcome.state === 'refused' && outcome.problems.includes('page:UNREAD')) return patch(c.id, { sending: null, lastMoveAt: now + unreadWait(after.unread), unread: (after.unread ?? 0) + 1, words: problemWords('page:UNREAD') });
    if (outcome.ok && leg?.kind === 'resting') return patch(c.id, { cloid, sending: null, price: Number(price), placedAt: now, resting: 0, moves: after.moves + 1, refusals: 0, unread: 0, lastMoveAt: now, words: null });
    /* A post-only order Hyperliquid settled as filled after a silence: counted, and the next step decides. */
    if (outcome.ok && leg?.kind === 'filled') return patch(c.id, { filled: after.filled + leg.size, sending: null, cloid: null, price: null, lastMoveAt: now, refusals: 0 });
    const detail = leg?.kind === 'error' ? leg.detail : outcome.detail;
    /* With the smart order (`RXN_SMART`) RXN's own refusal of a post-only that would cross is placed again too. */
    if (crossed(detail, SMART_ORDER && outcome.state === 'refused' ? outcome.problems : [])) {
      /* The book moved through the price on the way: placed again at the next one, never taken — five times at most. */
      const refusals = after.refusals + 1;
      if (refusals >= MAX_REFUSALS) return end(c.id, 'stopped', tr('chase.refusedTimes', { times: String(MAX_REFUSALS), ...of(after) }), { sending: null, cloid: null, price: null });
      return patch(c.id, { sending: null, cloid: null, price: null, lastMoveAt: now, refusals });
    }
    if (isRateLimited(detail)) return end(c.id, 'stopped', tr('chase.budgetSpent', of(after)), { sending: null });
    /* Not answered: its id is kept (`sending`), and the next look — or «Cancel» — finds it, if it rests. */
    if (outcome.state === 'unknown' || (outcome.state === 'sent' && !outcome.ok)) return end(c.id, 'paused', tr('chase.silentPaused', of(after)), { placedAt: now });
    end(c.id, 'stopped', tr('chase.stoppedWhy', { why: outcome.state === 'refused' ? problemWords(outcome.problems[0] ?? '') : outcomeWords(outcome, 'order', c.plan.coin), ...of(after) }), { sending: null });
  };

  /** One step of one chase; never two at once for the same chase. */
  const step = async (chaseId: string): Promise<void> => {
    const first = find(chaseId);
    if (!first || first.state !== 'running' || first.stopping || first.away || first.opening) return;
    const t = toolsFor(first);
    if (!t) return end(chaseId, 'paused', first.cloid ? tr('chase.pausedOffRests', { price: String(first.price) }) : tr('chase.pausedOff'));
    /* After a «Panic» anywhere: its order off too — the panic may have run before it was placed. */
    if (useTrading.getState().busy === 'panic' || quiet()) {
      const off = first.cloid ? await takeOff(t, first, true) : { filled: 0 };
      return end(chaseId, 'stopped', tr('chase.stoppedPanic', of(first, first.filled + (off?.filled ?? 0))), { cloid: null, price: null });
    }
    if (Date.now() - budgetAt > BUDGET_EVERY_MS) await readBudget(t);
    let c = find(chaseId)!;
    /* An order that was on its way when the page closed or Hyperliquid went quiet: found first — nothing new goes while it
       may rest. */
    if (c.sending) {
      const order = await t.orderByCloid(c.sending);
      c = find(chaseId)!;
      if (c.state !== 'running' || c.stopping || !c.sending) return;
      if (order === undefined) return waiting(c, tr('chase.asking'));
      told(t, c, order, 0);
      /* A first order whose answer never came: the chase's size is that order's — and with no such order, it never began. */
      if (order && c.plan.total === 0) patch(chaseId, { plan: { ...c.plan, total: order.originalSize }, opening: undefined });
      if (order && order.status === 'open') patch(chaseId, { cloid: c.sending, sending: null, price: order.limitPrice, resting: filledOf(order), placedAt: Date.now(), words: null });
      else if (order) patch(chaseId, { sending: null, filled: c.filled + filledOf(order) });
      else if (Date.now() - c.placedAt > UNKNOWN_AFTER_MS) {
        if (c.plan.total === 0) return end(chaseId, 'stopped', tr('chase.neverReached'), { sending: null });
        patch(chaseId, { sending: null });
      } else return;
      c = find(chaseId)!;
    }
    /* What the order resting now did: filled, part filled, or taken off by someone else. */
    if (c.cloid && Date.now() - (statusAt.get(chaseId) ?? 0) >= STATUS_EVERY_MS) {
      statusAt.set(chaseId, Date.now());
      const order = await t.orderByCloid(c.cloid);
      c = find(chaseId)!;
      if (c.state !== 'running' || c.stopping) return;
      if (order === null && Date.now() - c.placedAt > UNKNOWN_AFTER_MS) return end(chaseId, 'stopped', tr('chase.notOnVenue', of(c)), { cloid: null, price: null });
      told(t, c, order, c.resting);
      if (order && order.status === 'open') patch(chaseId, { resting: filledOf(order) });
      else if (order && order.status !== 'open') {
        const filled = c.filled + filledOf(order);
        patch(chaseId, { filled, resting: 0, cloid: null, price: null });
        c = find(chaseId)!;
        if (order.status !== 'filled' && remaining(c.plan.total, filled, c.plan.szDecimals) !== '0') return end(chaseId, 'stopped', tr('chase.cancelledVenue', of(c)));
      }
    }
    c = find(chaseId)!;
    const top = tops.get(c.plan.coin);
    /* No live book: nothing is placed or moved on an old price; half a minute of it stops the chase. */
    const seeing = chartFeed().socketUp() && !!top?.bid && !!top?.ask;
    if (!seeing) {
      const since = blindSince.get(chaseId) ?? Date.now();
      blindSince.set(chaseId, since);
      if (Date.now() - since > BLIND_MS) return end(chaseId, 'stopped', tr('chase.blind', { ...rests(c), ...of(c) }), { cloid: null, price: null });
      return;
    }
    blindSince.delete(chaseId);
    const next = nextStep({ plan: c.plan, filled: c.filled + c.resting, resting: c.price, moves: c.moves, lastMoveAt: c.lastMoveAt, now: Date.now(), bestBid: top!.bid, bestAsk: top!.ask });
    if (next.kind === 'wait') return;
    if (next.kind === 'done') return end(chaseId, 'done', tr('chase.filled', of(c)), { filled: c.filled + c.resting, resting: 0 });
    if (next.kind === 'short') {
      const done = c.filled + c.resting;
      const rest = trim(c.plan.total - done);
      /* Its order rests on: it is no longer the chase's, the Orders tab has it. */
      return end(chaseId, 'done', tr(c.cloid ? 'chase.shortRests' : 'chase.shortNone', { ...of(c, done), rest, price: String(c.price) }), { filled: done, resting: 0, cloid: null, price: null });
    }
    if (next.kind === 'stop') return end(chaseId, 'stopped', tr('chase.maxMoves', { moves: String(MAX_MOVES), ...rests(c), ...of(c) }), { cloid: null, price: null });
    /* An order that may open waits for RXN's switch: closed, the chase pauses with its order where it is. */
    const open = await mayOpen(c);
    /* RXN's server did not answer: the chase waits, its order where it is. */
    if (open === null) return waiting(c, tr('chase.serverSilent'));
    if (!open) return end(chaseId, 'paused', tr('chase.pausedRxn', rests(c)));
    c = find(chaseId)!;
    if (c.state !== 'running' || c.stopping) return;
    /* The engine's guard takes 30 orders that open a minute: the chases keep to 20, and wait with the order resting. */
    if (!c.plan.reduceOnly && opensNow() >= ALGO_OPENS_PER_MINUTE) return waiting(c, c.cloid ? tr('chase.waitingMinuteRests') : tr('chase.waitingMinute'));
    /* A move is a cancel and an order, both counted; the take, a cancel and an order too. */
    const verdict = maySpend(get().budget, next.kind === 'place' ? 1 : 2);
    if (!verdict.ok) return end(chaseId, 'stopped', tr('chase.budget', { budget: budgetWords(verdict), ...rests(c), ...of(c) }), { cloid: null, price: null });
    if (next.kind === 'place') return send(t, c, next.price, next.size);
    /* Before the cancel, from what is known now: the rest under $10 at the new price keeps its order where it is; a take
       with the book already past the worst price keeps it too — an order inside the limit is never pulled for nothing. */
    const leftNow = remaining(c.plan.total, c.filled + c.resting, c.plan.szDecimals);
    const target = chasePrice(c.plan.side, top!.bid, top!.ask, c.plan.cap, c.plan.szDecimals);
    if (next.kind === 'move' && c.cloid && underMinimum(c.plan, leftNow, target)) return end(chaseId, 'done', tr('chase.moveUnderMinimum', { ...of(c, c.filled + c.resting), rest: trim(c.plan.total - c.filled - c.resting), price: String(c.price) }), { filled: c.filled + c.resting, resting: 0, cloid: null, price: null });
    const pastCap = c.plan.side === 'long' ? top!.ask! > c.plan.cap : top!.bid! < c.plan.cap;
    if (next.kind === 'take' && pastCap) return end(chaseId, 'stopped', tr('chase.pastLimit', { ...rests(c), ...of(c, c.filled + c.resting) }), { filled: c.filled + c.resting, resting: 0, cloid: null, price: null });
    /* A move or the take: the order resting now off first, and what it filled read once it is final. */
    const before = c;
    const off = await takeOff(t, c);
    c = find(chaseId)!;
    if (!off) return end(chaseId, 'stopped', tr('chase.unknownOrder', of(c)));
    const filled = before.filled + off.filled;
    patch(chaseId, { filled, resting: 0, cloid: null, price: null });
    c = find(chaseId)!;
    const left = remaining(c.plan.total, filled, c.plan.szDecimals);
    if (left === '0') return end(chaseId, 'done', tr('chase.filled', of(c)));
    /* Cancelled by someone else — the person, another tab, an agent: the chase goes no further. */
    if (off.gone === 'elsewhere') return end(chaseId, 'stopped', tr('chase.cancelledVenue', of(c)));
    /* A fill between the last look and the cancel left less than Hyperliquid's $10: no order can carry it now. */
    if (underMinimum(c.plan, left, next.kind === 'move' ? target : (before.price ?? top?.bid ?? null))) return end(chaseId, 'done', tr('chase.shortNone', { ...of(c), rest: trim(c.plan.total - filled) }));
    if (c.state !== 'running' || c.stopping) return;
    if (next.kind === 'move') return send(t, c, target === null ? next.price : String(target), left);
    /* Take the rest: at the market, never past the chase's worst price — the rate of an order that takes. */
    const mid = useMarket.getState().mids[c.plan.coin] ?? (top?.bid && top?.ask ? (top.bid + top.ask) / 2 : null);
    if (!mid) return end(chaseId, 'stopped', tr('chase.noPriceRest', of(c)));
    const price = takePrice(c.plan.side, Number(marketLimitPrice(mid, c.plan.side === 'long', c.plan.szDecimals, MARKET_SLIPPAGE)), c.plan.cap, c.plan.szDecimals);
    /* A «Panic» or «Stop» that came during the cancel: the rest does not go. */
    if (useTrading.getState().busy === 'panic' || quiet()) return end(chaseId, 'stopped', tr('chase.stoppedPanic', of(c)));
    if (find(chaseId)!.stopping) return;
    /* The cancel took a while: RXN's switch is asked again right before an order that opens. */
    if (!c.plan.reduceOnly && (await mayOpen(c)) !== true) return end(chaseId, 'paused', tr('chase.pausedRxnOrSilent'));
    if (!c.plan.reduceOnly) opened();
    /* The take is the chase's own order as every one of it is: its id carries the chase's tag, written down before
       it goes as a move's is — its fills are the chase's on Hyperliquid's record, its run counts them. The order is the same. */
    const operation = chaseOperation();
    patch(chaseId, { sending: legCloid(operation, 0), taking: true });
    const outcome = await t.algoOrder({ coin: c.plan.coin, side: c.plan.side, size: left, price, tif: 'Ioc', reduceOnly: c.plan.reduceOnly, step: true }, operation).catch(() => null);
    if (outcome && outcome.state !== 'refused') spend(1);
    c = find(chaseId)!;
    if (outcome && (outcome.state === 'unknown' || (outcome.state === 'sent' && !outcome.ok))) return end(chaseId, 'stopped', tr('chase.restSilent', of(c)));
    /* Answered: the take is over, nothing of it on its way. */
    const over = { sending: null, taking: undefined };
    /* The day not read for a moment: the take waits and is tried again. */
    if (outcome?.state === 'refused' && outcome.problems.includes('page:UNREAD')) return patch(chaseId, { ...over, lastMoveAt: Date.now() + unreadWait(c.unread), unread: (c.unread ?? 0) + 1, words: problemWords('page:UNREAD') });
    /* Not sent, or refused before Hyperliquid: said as it is — not as a price past the limit. */
    if (!outcome || outcome.state === 'refused') return end(chaseId, 'stopped', tr('chase.restNotSent', { why: outcome ? problemWords(outcome.problems[0] ?? '') : tr('chase.nothingSent'), ...of(c) }), over);
    const leg = outcome.legs[0];
    if (leg?.kind === 'error') return end(chaseId, 'stopped', tr('chase.restRefused', { detail: leg.detail, ...of(c) }), over);
    const took = leg?.kind === 'filled' ? leg.size : 0;
    const total = c.filled + took;
    const rest = remaining(c.plan.total, total, c.plan.szDecimals);
    if (rest === '0') return end(chaseId, 'done', tr('chase.restTaken', of(c)), { filled: total, ...over });
    return end(chaseId, 'stopped', tr('chase.restPart', { took: took > 0 ? 'some' : 'none', ...of(c, total) }), { filled: total, ...over });
  };

  /** A step, remembered while it runs; a step that throws stops its chase with words. */
  const runStep = (chaseId: string) => {
    if (inflight.has(chaseId)) return;
    const going = step(chaseId)
      .catch(() => {
        const c = find(chaseId);
        if (c && c.state === 'running') end(chaseId, 'stopped', tr('chase.failed', of(c)));
      })
      .finally(() => inflight.delete(chaseId));
    inflight.set(chaseId, going);
  };

  const run = () => {
    for (const c of get().chases) if (c.state === 'running' && !c.away) holdTop(c.plan.coin);
    if (timer || !get().chases.some((c) => c.state === 'running' && !c.away)) return;
    timer = setInterval(() => {
      for (const c of get().chases) if (c.state === 'running' && !c.away) runStep(c.id);
    }, TICK_MS);
  };

  /**
   * The chases this device remembers for an account, once its key is here and this tab drives them: each paused, with
   * what became of its order — one still resting (or the one on its way when the page closed) can go on or be cancelled;
   * one gone is said and closed.
   */
  const recover = async (owner: string) => {
    const t = useTrading.getState().tools();
    if (!t || recoveredFor === owner || driving?.owner !== owner) return;
    recoveredFor = owner;
    const kept = remembered(owner).filter((c) => !get().chases.some((x) => x.id === c.id && !x.away));
    set({ chases: get().chases.filter((c) => !c.away && !kept.some((k) => k.id === c.id)) });
    if (kept.length === 0) return settle();
    const back: Chase[] = [];
    for (const c of kept) {
      const base = { ...c, away: undefined, stopping: undefined, opening: undefined };
      /* The order of the chase, or the one on its way when the page closed. */
      const cloid = c.cloid ?? c.sending;
      /* Between two orders when the page closed: nothing rests, and the chase can go on. */
      if (!cloid) {
        back.push(c.plan.total > 0 ? { ...base, state: 'paused', words: tr('chase.closedBetween') } : { ...base, state: 'stopped', words: tr('chase.didNotBegin') });
        continue;
      }
      const order = await t.orderByCloid(cloid);
      /* Another wallet meanwhile: these records are not its own — left as written, for that wallet's next visit. */
      if (currentOwner() !== owner) return;
      /* Closed before its first order was answered: its size is that order's. */
      const plan = c.plan.total > 0 || !order ? c.plan : { ...c.plan, total: order.originalSize };
      const done = c.filled + (order && order.status !== 'open' ? filledOf(order) : 0);
      if (order && order.status === 'open') back.push({ ...base, plan, cloid, sending: null, price: order.limitPrice, state: 'paused', resting: filledOf(order), words: tr('chase.closedRests', { price: String(order.limitPrice) }) });
      else if (order === null && c.plan.total === 0) back.push({ ...base, sending: null, state: 'stopped', words: tr('chase.neverReachedBefore') });
      else if (order === undefined) back.push({ ...base, cloid: null, sending: cloid, price: null, state: 'paused', words: tr('chase.closedUnknown') });
      else back.push({ ...base, plan, state: 'stopped', cloid: null, price: null, sending: null, filled: done, words: tr('chase.endedClosed', of(c, done)) });
    }
    set({ chases: [...get().chases, ...back] });
    remember(owner, get().chases);
    const paused = back.filter((c) => c.state === 'paused').map((c) => coinWord(c.plan.coin));
    if (paused.length > 0) tell(tr('chase.pausedBefore', { coins: paused.join(', ') }));
    /* Only ended ones found: the lock goes again. */
    settle();
  };

  /**
   * A tab that does not drive the account's chases shows them as the driving tab wrote them, and every few seconds tries
   * to take over: the driving tab may have closed. Taking over, it finds them as after a reload.
   */
  const view = async () => {
    const owner = useTrading.getState().owner;
    if (!owner || driving?.owner === owner) return stopViewing();
    /* Nothing written down: nothing to drive or to show — the lock is taken only by a chase. */
    if (!remembered(owner).some(live)) {
      stopViewing();
      set({ chases: get().chases.filter((c) => !c.away) });
      return;
    }
    if (useTrading.getState().tools() && (await drive(owner))) {
      stopViewing();
      recoveredFor = null;
      return recover(owner);
    }
    if (driving?.owner === owner) return stopViewing();
    const there = remembered(owner)
      .filter(live)
      .map((c): Chase => ({ ...c, away: true, words: c.state === 'running' ? tr('chase.runsElsewhere') : tr('chase.pausedElsewhere') }));
    set({ chases: [...get().chases.filter((c) => !c.away && c.owner === owner), ...there] });
    if (!viewTimer) viewTimer = setInterval(() => void view(), VIEW_EVERY_MS);
  };
  const stopViewing = () => {
    if (viewTimer) clearInterval(viewTimer);
    viewTimer = null;
  };

  /** What another tab said about this account: a panic stops every chase here and every start; a stop, the ones it names. */
  const hear = (word: Word) => {
    if (word.owner !== useTrading.getState().owner) return;
    if (word.kind === 'panic') {
      panicAt = Date.now();
      for (const s of starts.values()) s.cancelled = true;
      for (const c of get().chases) if (live(c) && !c.away) void get().stop(c.id);
      return;
    }
    if (word.kind === 'stop') {
      const s = starts.get(word.coin);
      if (s) s.cancelled = true;
    }
    for (const c of get().chases) if (live(c) && !c.away && (word.kind === 'stop' ? c.plan.coin === word.coin : c.id === word.id)) void get().stop(c.id);
  };

  /** «Stop» itself: a chase here waits for its step — its first order too — then its order taken off, read once final. */
  const stopNow = async (chaseId: string): Promise<void> => {
    const c = find(chaseId);
    if (!c || !live(c) || c.stopping) return;
    /* Driven by another tab: that tab stops it, its order taken off. */
    if (c.away) return say({ owner: c.owner, kind: 'stopId', id: chaseId });
    patch(chaseId, { stopping: true, words: tr('chase.stopping') });
    await inflight.get(chaseId)?.catch(() => undefined);
    const now = find(chaseId);
    if (!now || !live(now)) return;
    const t = useTrading.getState().owner === now.owner ? useTrading.getState().tools() : null;
    if (!t) return end(chaseId, 'paused', tr('chase.offCannotCancel'));
    /* Its order, or the one still on its way; one Hyperliquid never heard of rests nowhere. */
    const target = now.cloid ?? now.sending;
    const off = target ? await takeOff(t, { ...now, cloid: target }, true) : { filled: 0, gone: 'ours' as const };
    if (!off) return end(chaseId, 'paused', tr('chase.cannotCancel'));
    /* Read again: the first order's answer may have landed meanwhile and named the chase's size. */
    const last = find(chaseId) ?? now;
    const filled = last.filled + off.filled;
    end(chaseId, 'stopped', last.plan.total > 0 ? tr('chase.stopped', of(last, filled)) : tr('chase.stoppedBefore'), { filled, cloid: null, sending: null, price: null, resting: 0 });
  };

  /* A key change or another wallet pauses every chase of the account; a key back recovers what this device remembers —
     in the tab that drives the account's chases, or shows them as another tab drives them. «Panic» stops them all. */
  if (typeof window !== 'undefined') {
    useTrading.subscribe((now, before) => {
      if (now.busy === 'panic' && before.busy !== 'panic' && now.owner) {
        panicAt = Date.now();
        say({ owner: now.owner, kind: 'panic' });
        for (const s of starts.values()) s.cancelled = true;
        /* Each chase stopped with its order taken off — Panic cancels too, but a dex it could not reach keeps nothing of ours untracked. */
        for (const c of get().chases) if (live(c) && !c.away) void get().stop(c.id);
      }
      const keyGone = now.owner !== before.owner || now.agent?.address !== before.agent?.address;
      if (keyGone) {
        for (const c of get().chases) if (c.state === 'running' && !c.away) end(c.id, 'paused', c.cloid ? tr('chase.keyChangedRests', { price: String(c.price) }) : tr('chase.keyChanged'));
        if (now.owner !== before.owner) {
          recoveredFor = null;
          letDrive();
          stopViewing();
          set({ chases: [] });
        }
      }
      if (now.owner && now.agent && now.profile && recoveredFor !== now.owner && driving?.owner !== now.owner && !viewTimer) void view();
      else if (now.owner && now.agent && now.profile && recoveredFor !== now.owner && driving?.owner === now.owner) void recover(now.owner);
    });
    window.addEventListener('storage', (event) => {
      if (event.key === STORE && driving?.owner !== useTrading.getState().owner) void view();
    });
    if (channel) channel.onmessage = (event: MessageEvent<Word>) => hear(event.data);
  }

  return {
    chases: [],
    budget: { limit: null, spent: 0 },

    start(request, plan) {
      const trading = useTrading.getState();
      const t = trading.tools();
      const owner = trading.owner;
      if (!t || !owner) return Promise.resolve(false);
      if (quiet() || trading.busy === 'panic') {
        tell(tr('chase.panicRecent'));
        return Promise.resolve(false);
      }
      /* The market is taken at once, before anything is awaited: a second press finds it taken. */
      if (starts.has(request.coin) || get().chases.some((c) => live(c) && c.plan.coin === request.coin)) {
        tell(problemWords('CHASE_RUNNING'));
        return Promise.resolve(false);
      }
      if (get().chases.filter(live).length + starts.size >= MAX_CHASES) {
        tell(tr('chase.atMost', { max: String(MAX_CHASES) }));
        return Promise.resolve(false);
      }
      /* A new order holds the page's one `order` lock, a chase's start too: with another order on its way, or a step of the
         wallet, it does not start — as the ticket's second press does not. */
      if (trading.busy !== null) {
        tell(trading.busy === 'order' || trading.busy === 'twap' ? tr('store.waitOrder') : tr('store.finishWallet'));
        return Promise.resolve(false);
      }
      const token = { cancelled: false, done: Promise.resolve(false) };
      /* Held from the press until the first order takes it over (`place`, in the same moment) or the start is over: Q, W
         and the ticket wait for it meanwhile, as it would for theirs. Let go of by its own mark only: a Panic meanwhile frees
         the lock, and Q or the ticket may hold it after — their order in flight is not this start's to end. */
      const mark = trading.takeLock('order');
      const release = () => useTrading.getState().freeLock(mark);
      /* The Scalp desk's meter (`RXN_SPEED`): a chase a press started is timed to its first order's answer — that
         order alone, by the id it claims once made; refused before, the window is silent. */
      const timed = orderStarting();
      /* Cancelled meanwhile — a «Stop», «Flatten» or «Panic» on this market: said, and nothing goes. */
      const called = () => {
        if (!token.cancelled && !quiet() && useTrading.getState().owner === owner && driving?.owner === owner) return false;
        tell(tr('chase.cancelledBefore'));
        return true;
      };
      token.done = (async (): Promise<boolean> => {
        if (!(await drive(owner))) {
          tell(tr('chase.otherTab'));
          void view();
          return false;
        }
        /* Just took the lock: what another tab left written down is found first, never written over. */
        if (recoveredFor !== owner) await recover(owner);
        if (called()) return false;
        /* What was found may take this market, or the last place. */
        if (get().chases.some((c) => live(c) && c.plan.coin === request.coin)) {
          tell(problemWords('CHASE_RUNNING'));
          return false;
        }
        if (get().chases.filter(live).length + starts.size > MAX_CHASES) {
          tell(tr('chase.atMost', { max: String(MAX_CHASES) }));
          return false;
        }
        const limit = await readBudget(t);
        const verdict = maySpend({ limit, spent: 0 }, 2);
        if (!verdict.ok) {
          tell(budgetWords(verdict));
          return false;
        }
        holdTop(request.coin);
        /* A market just held hears its first top a moment later. */
        for (let wait = 0; wait < 15 && !(tops.get(request.coin)?.bid && tops.get(request.coin)?.ask); wait += 1) await pause(100);
        if (called()) return false;
        const top = tops.get(request.coin);
        const market = trading.markets?.find((m) => m.coin === request.coin);
        const szDecimals = market?.szDecimals ?? useMarket.getState().known[request.coin]?.szDecimals ?? null;
        /* With the smart order (`RXN_SMART`) the first order keeps off a middle that lags the top, as Passive does. */
        const price = szDecimals === null ? null : SMART_ORDER ? startPrice(request.side, top?.bid ?? null, top?.ask ?? null, plan.cap, useMarket.getState().mids[request.coin] ?? null, szDecimals) : chasePrice(request.side, top?.bid ?? null, top?.ask ?? null, plan.cap, szDecimals);
        if (price === null || szDecimals === null || !chartFeed().socketUp()) {
          tell(problemWords('NO_PRICE'));
          return false;
        }
        /* Written down before the first order goes, with that order's id: a page closed meanwhile still finds it. */
        const chaseId = id();
        const operation = chaseOperation();
        const first = legCloid(operation, 0);
        timed?.claim(first);
        const begun = Date.now();
        const draft: Chase = {
          id: chaseId,
          owner,
          plan: { coin: request.coin, side: request.side, total: 0, szDecimals, reduceOnly: request.reduceOnly === true, cap: plan.cap, takeAt: plan.takeAfterMs === null ? null : begun + plan.takeAfterMs },
          filled: 0,
          resting: 0,
          cloid: null,
          price: null,
          sending: first,
          placedAt: begun,
          moves: 0,
          refusals: 0,
          lastMoveAt: begun,
          startedAt: begun,
          state: 'running',
          opening: true,
          words: null,
        };
        set({ chases: [...get().chases.filter((c) => live(c) || Date.now() - c.startedAt < 600_000), draft] });
        remember(owner, get().chases);
        /* The first order is the ticket's own — post-only at the best price, every check of an order and the leverage set.
           It is in flight like any step: «Stop», «Flatten» and «Panic» wait for it, then take it off. */
        if (!request.reduceOnly) opened();
        /* The lock passes to the first order: `place` takes it at once, nothing runs between. */
        release();
        const placing = useTrading.getState().place(firstOrder(request, price), { id: operation });
        inflight.set(chaseId, placing.then(() => undefined, () => undefined));
        const outcome = await placing.finally(() => inflight.delete(chaseId));
        const quote = (outcome as (ToolOutcome & { quote?: { ticket: { sizeNumber: number } } | null }) | null)?.quote;
        const total = quote?.ticket.sizeNumber ?? 0;
        const leg = outcome?.legs[0];
        /* Not answered: it may rest — kept paused with its id; «Resume» or «Cancel» finds it. */
        if (outcome && !outcome.problems.includes('LEVERAGE') && (outcome.state === 'unknown' || (outcome.state === 'sent' && !outcome.ok))) {
          if (find(chaseId)?.stopping) return false;
          patch(chaseId, { opening: undefined, plan: { ...draft.plan, total }, price, placedAt: Date.now() });
          end(chaseId, 'paused', tr('chase.firstSilent'));
          return false;
        }
        if (!outcome || !outcome.ok || leg?.kind !== 'resting') {
          /* Refused before it went, or by Hyperliquid: nothing rests — the record goes. */
          set({ chases: get().chases.filter((c) => c.id !== chaseId) });
          forget(owner, chaseId);
          if (outcome?.ok && leg?.kind === 'filled') tell(tr('chase.filledAtOnce', { size: String(leg.size), coin: coinWord(request.coin) }), true);
          return false;
        }
        spend(outcome.legs.length + 1);
        patch(chaseId, { opening: undefined, plan: { ...draft.plan, total }, cloid: first, price, sending: null, placedAt: Date.now() });
        /* Stopped, ended or panicked while its first order went: «Stop» takes it off; else it goes now — the chase does not begin. */
        const after = find(chaseId);
        if (after?.stopping) return false;
        if (!after || after.state !== 'running' || token.cancelled || quiet() || useTrading.getState().busy === 'panic') {
          if (after) patch(chaseId, { stopping: true });
          const off = after ? await takeOff(t, after, true).catch(() => null) : null;
          if (after && live(after)) {
            if (off) end(chaseId, 'stopped', tr('chase.firstTakenOff'), { cloid: null, price: null, filled: off.filled });
            else end(chaseId, 'paused', tr('chase.firstMayRest', { price: String(price) }));
          } else tell(tr('chase.firstMayRestTold', { price: String(price) }));
          return false;
        }
        tell(tr('chase.chasing', { coin: coinWord(request.coin), price: String(price) }), true);
        run();
        return true;
      })().finally(() => {
        timed?.settle();
        release();
        starts.delete(request.coin);
        /* A start that did not become a chase holds no book, and no lock. */
        keepTops();
        settle();
      });
      starts.set(request.coin, token);
      return token.done;
    },

    stop(chaseId) {
      /* A stop under way is the one waited for: Flatten and Flip after a «Stop» wait until the chase is final. */
      const going = stoppings.get(chaseId);
      if (going) return going;
      const ending = stopNow(chaseId).finally(() => stoppings.delete(chaseId));
      stoppings.set(chaseId, ending);
      return ending;
    },

    async resume(chaseId) {
      const c = find(chaseId);
      if (!c || c.state !== 'paused' || c.stopping) return;
      if (c.away) return tell(tr('chase.drivenElsewhere'));
      if (!toolsFor(c)) return tell(tr('chase.turnOn'));
      if (quiet()) return tell(tr('chase.panicRecentResume'));
      if (get().chases.some((x) => x.id !== chaseId && x.state === 'running' && x.plan.coin === c.plan.coin)) return tell(problemWords('CHASE_RUNNING'));
      budgetAt = 0;
      /* «Take the rest» that fell due while it was paused is not done at once: it goes half a minute on, and says so. */
      const late = c.plan.takeAt !== null && c.plan.takeAt <= Date.now();
      patch(chaseId, { opening: undefined, state: 'running', words: late ? tr('chase.takeSoon') : null, lastMoveAt: 0, placedAt: Date.now(), refusals: 0, plan: late ? { ...c.plan, takeAt: Date.now() + TAKE_AFTER_RESUME_MS } : c.plan });
      run();
    },

    dismiss(chaseId) {
      const c = find(chaseId);
      if (!c || live(c)) return;
      set({ chases: get().chases.filter((x) => x.id !== chaseId) });
    },

    async stopMarket(coin, withinMs) {
      const owner = useTrading.getState().owner;
      /* Every tab hears it: a chase there driven by another tab stops too. A start under way is cancelled and waited for. */
      if (owner) say({ owner, kind: 'stop', coin });
      const start = starts.get(coin);
      if (start) {
        start.cancelled = true;
        await start.done.catch(() => false);
      }
      const all = Promise.allSettled(get().chases.filter((c) => live(c) && !c.away && c.plan.coin === coin).map((c) => get().stop(c.id)));
      if (withinMs === undefined) await all;
      else await Promise.race([all, pause(withinMs)]);
      /* Another tab's chase: a moment for it to say it stopped. */
      for (let wait = 0; owner && wait < 30 && get().chases.some((c) => live(c) && c.away && c.plan.coin === coin); wait += 1) {
        await pause(100);
        if (wait % 10 === 9) await view();
      }
      return !get().chases.some((c) => live(c) && c.plan.coin === coin) && !starts.has(coin);
    },

    async flatten(coin) {
      await get().stopMarket(coin);
      await useTrading.getState().close(coin);
      /* Flat only by Hyperliquid's word after the close: a close that filled in part leaves the rest with its exits. */
      const t = useTrading.getState().tools();
      const after = t ? await t.reads.account(dexOfCoin(coin)).catch(() => null) : null;
      const left = after ? (after.positions.find((p) => p.coin === coin && p.size !== 0)?.size ?? 0) : null;
      const flat = left === 0;
      const cancelled = await useTrading.getState().cancelMarket(coin, !flat);
      if (flat && cancelled?.ok) tell(tr('chase.flat', { coin: coinWord(coin) }), true);
      else if (left !== null && left !== 0) tell(tr('chase.notFlat', { coin: coinWord(coin), left: String(Math.abs(left)) }));
      else if (left === null) tell(tr('chase.flatUnknown', { coin: coinWord(coin) }));
    },
  };
});

/* The algorithm journal reads the chases as they change: their start, their orders, their end. Never a word back. */
watchChases(useAlgos, useTrading);

/*
 * The chases this page drives, handed to the desktop app's executor (`lib/bots-where.ts`): it counts them — the
 * app keeps them running with the terminal closed — and its «Stop all» stops them, one another tab drives asked of that
 * tab. Handed as this store loads, so only a page with the trading screen has it: the executor never loads this store, its
 * channel or its lock itself. Only in a build with the bots with the terminal closed (`RXN_BOTS_AWAY`): without it nothing
 * is handed, as before.
 */
if (BOTS_AWAY) {
  setChaseHandle({
    chases: () => useAlgos.getState().chases,
    stop: (id) => useAlgos.getState().stop(id),
    subscribe: (listener) => useAlgos.subscribe(listener),
  });
}

/** How long Flip waits for a market's chase to stop before it refuses. */
export { FLIP_WAIT_MS };

/** Coins as a line says them: no float tail. */
function trim(value: number): string {
  return String(Number(value.toFixed(8)));
}
