import { create } from 'zustand';
import { watchGrids } from '../algo-watch.ts';
import { ownTotal } from '../../../engine/funding.ts';
import { legCloid, type LegOutcome } from '../../../engine/intent.ts';
import { dexOfCoin } from '../../../engine/dexes.ts';
import { sentLegs } from '../../../engine/venue-order.ts';
import type { PerpFill } from '../../../engine/info.ts';
import { chartFeed } from '../../chart/feed.ts';
import { useMarket } from '../../market/store.ts';
import { rememberGuard, guardWanted } from '../guards.ts';
import { accountFor, useTrading } from '../store.ts';
import { isGuardCloid } from '../tools/guard.ts';
import type { TradeTools } from '../tools/tools.ts';
import type { OrderRequest, ToolOutcome } from '../tools/types.ts';
import { PLAN } from '../../network.ts';
import { leftOutWords, problemWords, say as tr, withRulesWords } from '../words.ts';
import { heldLegRefusal, heldLegWords, sharesHeldWords } from '../shares-words.ts';
import { heldRefusalOf } from '../sub-builders.ts';
import { isDayLimitProblem } from '../../../engine/day-limit.ts';
import { isGateProblem } from '../../order-gate.ts';
import { followStart, followTerms, gridFollow, parseFollow, type FollowState, type FollowTerms } from '../../../engine/grid-range.ts';
import { isRateLimited, maySpend, RESERVE, requestsLeft, type Budget } from './budget.ts';
import { filledOf } from './chase.ts';
import { GRID_STORE } from './grid-kept.ts';
import { handGridsToBotsPage } from './grid-bots-page.ts';
import { applyFill, closeOutside, outsideTakes, gridInventory, gridNet, gridOperation, gridKey, gridPreview, gridRules, gridStart, gridStopReason, gridSync, gridUnrealised, isGridCloid, slotOf, type GridPlan, type GridSlot, type GridSpacing } from './grid.ts';

/**
 * The live grid, behind its own build flag (`RXN_GRID`, off by default; `lib/network.ts`): the grid's
 * arithmetic (`grid.ts`) on Hyperliquid through the trade tools — the same engine, ids and «never sent twice» as every
 * order. One grid a market, two at most, on Hyperliquid's own perps.
 *
 * - **Safe with the page closed.** Hyperliquid refuses `scheduleCancel` to an account under $1M traded
 *   (`engine/signing.ts`), so nothing cancels the grid's orders for it when the page dies; they stay as they are: post-only,
 *   each at a line inside the range, the closing ones reduce-only — none takes liquidity, a long grid never shorts — and
 *   no more opening orders than the cap allows, so the largest position they can build is known before it starts. It
 *   trades isolated, so that position can lose no more than its margin; the Guard is turned on for its market
 *   and stands on what it builds.
 * - **Its orders are found by their id**: every order carries the grid's tag and key (`gridOperation`); each id is
 *   written down before it goes. Opened again — or in a tab that takes over — the page reads the account's open orders
 *   and asks Hyperliquid for each order it wrote down that no longer rests: what filled while it was away, part fills
 *   too, turns the slots before anything new is placed.
 * - **What it reads.** The page's own reads of the open orders and the account (every five seconds in view), Hyperliquid's
 *   word on an order that left them, the fills (every fee, Hyperliquid's and RXN's, and any fill on the market that is
 *   not the grid's — the Guard, a close, a liquidation — which ends it) and the funding of its market since it began.
 * - **What stops it**: a step past either end of its range, its result down to the loss set, free margin under the
 *   floor, its orders cancelled outside it, the position changed outside it, the Guard turned off, the request budget
 *   at the reserve kept for the Guard and Panic (`budget.ts`), «Panic», «Stop grid». Each cancels every order it
 *   placed, by their ids in one action; the position stays, with its Guard. A key change pauses it with its orders resting.
 * - **Its position gone outside it** ends it too, said by what took it (`foreignEnd`): a liquidation (Hyperliquid's
 *   `liquidatedUser` on the fill, or an order of it taken off as `liquidatedCanceled`), the Guard's stop (its id), any
 *   other close. Every order of it comes off as at any end, and then the market's Guard is made true from a fresh read —
 *   nothing held, no Guard left — before the grid is over.
 * - **One tab drives** an account's grids (Web Locks, `rxn.grids.<account>`); another shows them and can stop them
 *   (`BroadcastChannel`, `rxn.grids`), and takes over when the driving tab closes.
 * - **It leads its range** in a build whose `RXN_GRID_FOLLOW` is on (`lib/network.ts`, off by
 *   default; a grid started without it keeps stopping at its ends): the engine's `gridFollow` (`engine/grid-range.ts`)
 *   decides each step from the grid's state and the mark. Past the far end for the pause: every order cancelled by its
 *   id, then the new range's orders. At the stop's side, or at its loss limit inside the range: what its own slots hold
 *   closed at the market first, reduce-only and only on its own side (the tools' own `closePosition`, never stopped by
 *   the budget), then every order of it off in one action — each asked off once; again only when that cancel was not
 *   answered or a read after it still shows the order. The account and its orders are read afresh before that first close
 *   (that read not back: every order of it asked for by its id, all at once), so it takes the fills of a moment ago too —
 *   and never more than its slots hold.
 * - **On top of its own, someone else's — whose fills Hyperliquid has not shown yet.** The account alone cannot tell a hand
 *   that bought on top of the grid's coins from one that sold them and bought its own: it holds the same. The close takes
 *   the grid's own coins out of it either way — what its slots hold, never more — since leaving its own past its stop is
 *   the loss it is there to stop; once those fills show, someone else's position ends it (`OUTSIDE`), and nothing of it is
 *   closed after.
 * - **Its close is its own, counted once.** Each close is written down by its id before it goes (`closes`) and counted
 *   in its slots from Hyperliquid's answer — the coins and the price it filled at — its id taken among the grid's, so its
 *   fills are never read as someone else's nor counted twice. A close whose answer did not come is asked for by its id.
 *   A close goes again only for what its slots still hold, less what a close not yet known may have taken, and only on
 *   reads that came back after the last one: its fills read whole and the account read afresh — never after a failed
 *   read. A position on the other side is refused (`SIDE`): someone else's, and the grid ends (`OUTSIDE`).
 * - **Then only someone else's.** Its own slots counted at nothing — or flat after its close — a position on its market
 *   is someone else's: the grid ends (`OUTSIDE`) and closes none of it. A new range — after the pause, and only from what
 *   is left of the loss limit — waits for its closes read whole in its fills (their fees in its loss left) and for a fresh
 *   read of the account. A cancel while its stop or a move's close is under way is its own, from a page opened again too.
 *   Every move is kept on the grid (`follow`). The switch is read at every step too: off, a grid that led its range
 *   stops at its ends again (as `main`), its follow kept but not taken — and one off in the middle of a stop or its pause
 *   ends there, never trading its old range again.
 */

export type GridOrderRecord = Readonly<{ slot: number; side: 'buy' | 'sell'; price: number; size: number; filled: number; oid: number | null; at: number }>;

export type LiveGridEnd = 'HAND' | 'BELOW' | 'ABOVE' | 'LOSS' | 'MARGIN' | 'ELSEWHERE' | 'OUTSIDE' | 'GUARD' | 'CLOSED' | 'LIQUIDATED' | 'GUARD_OFF' | 'BUDGET' | 'PANIC' | 'REFUSED' | 'SPENT' | 'NO_RANGE';

/** The ends where its position left the account outside the grid — liquidated, closed by the Guard or by hand. */
const GONE: ReadonlySet<LiveGridEnd> = new Set(['LIQUIDATED', 'GUARD', 'CLOSED']);

/**
 * What a fill on the grid's market that is not its own says ended it: a liquidation of this account (Hyperliquid's
 * `liquidation.liquidatedUser`, or a direction that names it), the Guard's stop by its id, any other close, or a fill
 * that opens — someone else's position.
 */
export function foreignEnd(fill: Readonly<{ direction: string; cloid?: string | null; liquidatedUser?: string | null }>, owner: string): LiveGridEnd {
  if ((fill.liquidatedUser ?? '') === owner.toLowerCase() || /liquidat/i.test(fill.direction)) return 'LIQUIDATED';
  if (isGuardCloid(fill.cloid)) return 'GUARD';
  return fill.direction.toLowerCase().includes('close') ? 'CLOSED' : 'OUTSIDE';
}

/** A live grid that leads its range: its terms, the engine's state of it (its moves), what it waits for now. */
export type LiveGridFollow = Readonly<{ terms: FollowTerms; state: FollowState; wait: Readonly<{ why: 'PAUSE' | 'DAY'; until: number }> | null }>;

/**
 * A close at the market a grid that leads its range sent, written down before it goes: counted in the grid's
 * slots once its coins are known — from Hyperliquid's answer, or asked by its id — and read whole in its fills after.
 */
export type GridClose = Readonly<{
  cloid: string;
  /** Coins asked at most. */
  asked: number;
  /** When it went. */
  at: number;
  /** Hyperliquid's id for it, once known. */
  oid: number | null;
  /** Coins it took, counted in the slots; null — not known yet: it may have taken up to `asked`. */
  coins: number | null;
  /** The price its coins were counted at: Hyperliquid's average, the mark when the answer named none, its fills' once read. */
  price: number | null;
  /** When its coins became known: the account and its fills are weighed only on reads after this. */
  known: number | null;
  /** Its fills read whole: its fees counted, its price theirs. */
  read: boolean;
}>;

export type LiveGrid = Readonly<{
  id: string;
  key: string;
  owner: string;
  coin: string;
  plan: GridPlan;
  slots: readonly GridSlot[];
  leverage: number;
  maxLoss: number;
  floor: number;
  startedAt: number;
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  end: LiveGridEnd | null;
  endedAt: number | null;
  /** The grid's orders that may rest, by id — written before each goes. */
  orders: Readonly<Record<string, GridOrderRecord>>;
  /** Every order of the grid Hyperliquid named: its fills are the grid's. */
  oids: readonly number[];
  realised: number;
  pairs: number;
  fills: number;
  fees: number;
  funding: number;
  outside: number;
  /** Fills of the market not the grid's, already counted — and their fees (a grid that leads its range reads them again). */
  foreign: readonly string[];
  outsideFees?: number;
  words: string | null;
  final: Readonly<{ mark: number; unrealised: number }> | null;
  /** Driven by another tab: shown here, stopped from here, never driven. */
  away?: boolean;
  /** It leads its range: started in a build with `RXN_GRID_FOLLOW` on; none — it stops at its ends. */
  follow?: LiveGridFollow | null;
  /** The closes it sent for its stop, a move or its loss limit, until each is read whole in its fills. */
  closes?: readonly GridClose[];
}>;

/** What the person's own rules say of an order: it goes, or it waits — and why in one sentence (none: still read). */
export type GridRulesAnswer = Readonly<{ ok: true } | { ok: false; why: string | null }>;

/** The person's rules, as every order that opens hears them: asked of the order a grid would build, and told it went. */
export type GridRules = Readonly<{ ask: (request: OrderRequest) => GridRulesAnswer; sent: (request: OrderRequest, ok: boolean) => void }>;

let ownRules: GridRules | null = null;

/**
 * The rules a grid's start asks: set as the live grid's panel loads (`components/trading/LiveGrid.tsx`), from
 * the plan's gate, so this store reaches none of the plan's code. In a build with `RXN_PLAN` on and nothing set yet, a grid waits as an
 * order does while the rules are read.
 */
export function setGridRules(rules: GridRules | null): void {
  ownRules = rules;
}

/**
 * The order a grid stands for as the person's rules ask it: the largest position its orders can build, on its side, at
 * their average price and the grid's leverage, isolated — post-only limits, as its orders rest.
 */
export function gridAsOrder(coin: string, plan: GridPlan, leverage: number): OrderRequest {
  const largest = gridPreview(plan, { makerRate: 0, leverage, maxLeverage: leverage });
  const price = largest.maxCoins > 0 ? largest.maxValue / largest.maxCoins : plan.lines[0]!;
  return { coin, side: plan.side, type: 'limit', tif: 'Alo', price, size: { coins: largest.maxCoins }, leverage, margin: 'isolated', reduceOnly: false };
}

type State = {
  grids: readonly LiveGrid[];
  budget: Budget;
  /** The sentence the person's own rules held the last start with, on its market; none — they did not. */
  ruled: Readonly<{ coin: string; why: string }> | null;
  /**
   * «Start grid». With the panel's spacing and dollars an order and the fees a fill pays (`LiveGrid.tsx`), in a build with
   * `RXN_GRID_FOLLOW` on, the grid leads its range by the engine's rules; `pauseMs` and `perDay` the panel never
   * names — a testnet run may shorten the pause to see a move within its minutes, and says so in its receipt.
   */
  start(input: Readonly<{ coin: string; plan: GridPlan; leverage: number; maxLoss: number; floor: number; spacing?: GridSpacing; perOrderUsd?: number; takerRate?: number; makerRate?: number; pauseMs?: number; perDay?: number; maxLeverage?: number; follow?: boolean }>): Promise<string | null>;
  stop(coin: string, end?: LiveGridEnd): Promise<void>;
  dismiss(coin: string): void;
};

const STORE = GRID_STORE;
const TICK_MS = 2_000;
const FILLS_EVERY_MS = 15_000;
const FUNDING_EVERY_MS = 60_000;
const BUDGET_EVERY_MS = 30_000;
/** An order placed this long ago and not yet in the page's read of open orders is asked for by its id. */
const UNSEEN_MS = 8_000;
/**
 * The switch, `RXN_GRID_FOLLOW`, as `next.config.ts` writes it (`lib/network.ts` `gridFollowOf`): read where a grid
 * starts and at its every step — the build carries it as a constant. A grid started without it keeps stopping at its
 * ends; one started with it, in a build with it off, stops at its ends again (`leads`).
 */
const followOn = (): boolean => process.env.NEXT_PUBLIC_RXN_GRID_FOLLOW === 'on';
/** Whether the grid leads its range now: started with the switch on, in a build that still has it on. */
const leads = (g: LiveGrid): boolean => Boolean(g.follow) && followOn();
/** A close the grid asked for is asked again no sooner than this while the position still stands; its reads too. */
const CLOSE_AGAIN_MS = 5_000;
/** At most this many orders in one action, and this many that open in a minute: the engine's guard takes 30 in all. */
const PER_ACTION = 10;
const OPENS_PER_MINUTE = 15;
export const MAX_GRIDS = 2;

const live = (g: LiveGrid) => g.state === 'running' || g.state === 'paused' || g.state === 'stopping';
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const id = () => Math.random().toString(36).slice(2, 10);

type Kept = Record<string, Record<string, LiveGrid>>;

function readKept(): Kept {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Kept;
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

function remembered(owner: string): readonly LiveGrid[] {
  const mine = readKept()[owner];
  if (!mine || typeof mine !== 'object') return [];
  /* A follow read figure by figure: one that is not whole is none, and the grid stops at its ends. */
  return Object.values(mine)
    .filter((g) => g && typeof g.coin === 'string' && g.plan && Array.isArray(g.slots))
    .map((g) => ({ ...(g.follow === undefined || g.follow === null ? g : { ...g, follow: keptFollow(g.follow) }), closes: keptCloses(g.closes) }));
}

/** The closes this device kept, read back: each whole, or left out. */
function keptCloses(raw: unknown): readonly GridClose[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const orNull = (v: unknown) => v === null || num(v);
  return raw.filter((c): c is GridClose => Boolean(c && typeof c === 'object' && typeof c.cloid === 'string' && num(c.asked) && num(c.at) && orNull(c.oid) && orNull(c.coins) && orNull(c.price) && orNull(c.known) && typeof c.read === 'boolean'));
}

const closesOf = (g: LiveGrid): readonly GridClose[] => g.closes ?? [];
/** Its closes not known yet: each may have taken up to what it asked. */
const pendingOf = (g: LiveGrid) => closesOf(g).filter((c) => c.coins === null);
/** When the last of its closes became known: reads of the account and of its fills count after it. */
const knownAt = (g: LiveGrid) => closesOf(g).reduce((at, c) => Math.max(at, c.known ?? 0), 0);
/** Every close of it read whole in its fills — and none not known. */
const settled = (g: LiveGrid) => closesOf(g).every((c) => c.read);
/** A stop, or a move's close, under way. */
const underWay = (f: LiveGridFollow | null | undefined) => Boolean(f && (f.state.closing !== null || f.state.stopped !== null || f.state.lost !== null));

/** A follow this device kept, read back: its terms and state the engine's way (`parseFollow`), its wait checked. */
function keptFollow(raw: unknown): LiveGridFollow | null {
  const follow = parseFollow(raw);
  if (!follow) return null;
  const w = (raw as { wait?: unknown }).wait as Record<string, unknown> | null | undefined;
  const wait: LiveGridFollow['wait'] = w && (w.why === 'PAUSE' || w.why === 'DAY') && typeof w.until === 'number' && Number.isFinite(w.until) ? { why: w.why, until: w.until } : null;
  return { ...follow, wait };
}

/** The account's grids written down by the tab that drives them: the live ones kept, the ended ones taken off. */
function remember(owner: string, grids: readonly LiveGrid[]): void {
  if (driving?.owner !== owner) return;
  try {
    const all = readKept();
    const mine: Record<string, LiveGrid> = {};
    for (const g of grids) if (g.owner === owner && !g.away && live(g)) mine[g.coin] = { ...g, away: undefined };
    if (Object.keys(mine).length > 0) all[owner] = mine;
    else delete all[owner];
    window.localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* Kept for this visit only. */
  }
}

let driving: Readonly<{ owner: string; release: () => void }> | null = null;

/** This tab drives the account's grids, or becomes the one that does; false while another tab does. */
function drive(owner: string): Promise<boolean> {
  if (driving?.owner === owner) return Promise.resolve(true);
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (driving) letDrive();
  if (!locks) {
    driving = { owner, release: () => {} };
    return Promise.resolve(true);
  }
  return new Promise((done) => {
    void locks
      .request(`rxn.grids.${owner}`, { ifAvailable: true }, (lock) => {
        if (!lock) {
          done(false);
          return undefined;
        }
        return new Promise<void>((release) => {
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
}

/** Each market's best bid and ask, from the page's one socket, held while a grid runs there. */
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

type Word = Readonly<{ owner: string; kind: 'stop'; coin: string }>;
const channel: BroadcastChannel | null = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rxn.grids') : null;

let timer: ReturnType<typeof setInterval> | null = null;
let viewTimer: ReturnType<typeof setInterval> | null = null;
const inflight = new Map<string, Promise<void>>();
/** Orders the grid itself is taking off: their cancel is its own, never «cancelled elsewhere». Each leaves it once read final, dropped, or its grid ended. */
const cancelling = new Set<string>();
/**
 * Each order a stop or a move's close took off, by its id: when its cancel went, and whether Hyperliquid
 * answered that action. An order whose word did not come back since is asked for again by its id — never cancelled again,
 * unless the cancel was not answered or a read made after it still shows the order resting.
 */
const cancelSent = new Map<string, Readonly<{ at: number; answered: boolean }>>();
/** An order the grid wrote down that is off its books now: no cancel of it is kept as under way. */
const letGo = (cloid: string) => {
  cancelling.delete(cloid);
  cancelSent.delete(cloid);
};
/**
 * A cancel that did not land or was not answered: thrown, refused before it was signed, refused whole by Hyperliquid (no
 * word an order — a rate limit), past its expiry, or silent. A word an order — «already gone» too — is an answer.
 */
const unanswered = (off: ToolOutcome | null): boolean => !off || off.state === 'refused' || off.state === 'unknown' || off.state === 'expired' || (off.state === 'rejected' && off.legs.length === 0);
/** A look at another tab's grids under way: one at a time. */
let viewing: Promise<void> | null = null;
const readAt = new Map<string, { fills: number; funding: number }>();
let budgetAt = 0;
let recoveredFor: string | null = null;
let opens: number[] = [];
/** The grids whose first batch has asked the account's day limit, by id: asked once as the person's «Start grid»; every batch after it is an algorithm's step. */
const dayAsked = new Set<string>();
/**
 * Grids whose orders that open Hyperliquid's own rules refused (`RXN_VENUE_RULES`), and when: for a while after,
 * the grid stands as at the day limit — its stop watched, its orders that close sent, nothing that opens asked again. The
 * orders that close never wait on it: the engine sends them in the very action whose order that opens it refuses.
 */
const venueHeld = new Map<string, { at: number; words: string }>();
const VENUE_HOLD_MS = 60_000;
/** When each grid that leads its range last asked Hyperliquid to close its position, by its id. */
const closeAsked = new Map<string, number>();
/** When each grid that leads its range last read the account and its fills again to settle a close of its own. */
const settleAt = new Map<string, number>();
/** When the last read of the account this store asked for, and that came back, began — by grid. */
const freshAt = new Map<string, number>();
/** When the last read of each grid's fills that came back, judged every fill (nothing of it unnamed) and ended nothing, began. */
const clearAt = new Map<string, number>();
/** When a close of each grid it had sent was dropped as never heard of: the next close waits for reads after it, as after a known one. */
const droppedAt = new Map<string, number>();
/** The stop or move's close each grid has begun — its account read afresh before its first close: that close's moment. */
const firstFor = new Map<string, number>();
const opensNow = () => (opens = opens.filter((at) => Date.now() - at < 60_000)).length;

/** How many orders that open the grids sent in the last minute, as their pace counts them. */
export function opensForTests(): number {
  return opensNow();
}

/** How many orders of the grid under `key` the store still holds as its own cancel under way: none once that grid ended. */
export function cancelsHeldForTests(key: string): number {
  return new Set([...cancelling, ...cancelSent.keys()].filter((cloid) => isGridCloid(cloid, key))).size;
}

/**
 * The orders of one step's action, at most `PER_ACTION` (`most`): what closes first, then what opens — each kind in the
 * order given, each order as it was. The same with every switch on or off: cut to the most an action takes, an order
 * that closes is never the one left for the next step — an order that opens is. Within an action the orders stand apart
 * (`grouping: "na"`, each post-only), so their places change nothing of how Hyperliquid takes each.
 */
export function gridBatch<O extends Readonly<{ reduceOnly: boolean }>>(place: readonly O[], most: number = PER_ACTION): O[] {
  return [...place.filter((o) => o.reduceOnly), ...place.filter((o) => !o.reduceOnly)].slice(0, most);
}

/** The grid's resting orders as the page's last read of open orders has them: its tag and key. */
function restingOf(g: LiveGrid) {
  return (useTrading.getState().orders ?? []).filter((o) => o.coin === g.coin && isGridCloid(o.cloid, g.key));
}


export const useGrids = create<State>((set, get) => {
  const find = (coin: string) => get().grids.find((g) => g.coin === coin && !g.away) ?? null;
  const patch = (coin: string, change: Partial<LiveGrid> | ((g: LiveGrid) => Partial<LiveGrid>)) => {
    set({ grids: get().grids.map((g) => (g.coin === coin && !g.away ? { ...g, ...(typeof change === 'function' ? change(g) : change) } : g)) });
    const owner = find(coin)?.owner;
    if (owner) remember(owner, get().grids);
  };
  const toolsFor = (g: LiveGrid): TradeTools | null => (useTrading.getState().owner === g.owner ? useTrading.getState().tools() : null);
  const spend = (n: number) => set({ budget: { ...get().budget, spent: get().budget.spent + n } });
  const readBudget = async (t: TradeTools) => {
    const limit = await t.rateLimit().catch(() => null);
    budgetAt = Date.now();
    if (limit) set({ budget: { limit, spent: 0 } });
    return limit;
  };
  const markOf = (coin: string) => useMarket.getState().ctx[coin]?.markPx ?? useMarket.getState().mids[coin] ?? null;

  /**
   * A fill of one of the grid's orders, counted against its slot: `delta` coins more than counted before. A fill of RXN's
   * own: the account's day limit reads it before the next order a person or an agent sends.
   */
  const fillOn = (t: TradeTools, coin: string, cloid: string, delta: number) => {
    if (!(delta > 0)) return;
    if (find(coin)?.orders[cloid]) t.dayFilled([dexOfCoin(coin)]);
    patch(coin, (g) => {
      const rec = g.orders[cloid];
      if (!rec) return {};
      const fill = applyFill(g.plan, g.slots, rec.slot, rec.side, rec.price, delta);
      const orders = { ...g.orders, [cloid]: { ...rec, filled: rec.filled + delta } };
      if (!fill) return { orders };
      return { slots: fill.slots, realised: g.realised + fill.realised, pairs: g.pairs + (fill.pair ? 1 : 0), fills: g.fills + 1, orders };
    });
  };

  /**
   * Hyperliquid's word on every order written down: what each filled since, those no longer resting taken off the record.
   * `ask` — orders asked by their id whatever the page's read of open orders shows: the ones it just took off itself, or
   * every one (`all`) when the account could not be read afresh.
   */
  const readOrders = async (t: TradeTools, coin: string, force: boolean, ask?: 'all' | ReadonlySet<string>): Promise<LiveGridEnd | null> => {
    const g = find(coin);
    if (!g) return null;
    const open = new Map(restingOf(g).map((o) => [o.cloid!.toLowerCase(), o]));
    /* Its stop or a move's close under way: every order of it comes off by its own hand — a page opened again too. */
    const clearing = leads(g) && underWay(g.follow);
    const restingNow = (cloid: string) => (ask === 'all' || ask?.has(cloid) ? undefined : open.get(cloid));
    /* Every order to ask Hyperliquid for, asked at once — never one after another: a stop's first close, the account not
       read afresh, waits for one round of these words, however many orders the grid has. */
    const asking = Object.entries(g.orders).filter(([cloid, rec]) => !restingNow(cloid) && (force || Date.now() - rec.at >= UNSEEN_MS));
    const words = new Map(await Promise.all(asking.map(async ([cloid]) => [cloid, await t.orderByCloid(cloid).catch(() => undefined)] as const)));
    let end: LiveGridEnd | null = null;
    for (const [cloid, rec] of Object.entries(g.orders)) {
      const resting = restingNow(cloid);
      if (resting) {
        fillOn(t, coin, cloid, Math.max(0, resting.originalSize - resting.size) - rec.filled);
        if (rec.oid === null) patch(coin, (x) => ({ orders: { ...x.orders, [cloid]: { ...x.orders[cloid]!, oid: resting.oid } }, oids: x.oids.includes(resting.oid) ? x.oids : [...x.oids, resting.oid] }));
        continue;
      }
      if (!words.has(cloid)) continue;
      const order = words.get(cloid);
      if (order === undefined) continue;
      if (order === null) {
        /* Never heard of: it never went — the slot rests nothing and places again. */
        if (Date.now() - rec.at > UNSEEN_MS) {
          letGo(cloid);
          patch(coin, (x) => ({ orders: Object.fromEntries(Object.entries(x.orders).filter(([k]) => k !== cloid)) }));
        }
        continue;
      }
      if (order.status === 'open') {
        /* Still resting: what of it filled so far is the slot's. */
        fillOn(t, coin, cloid, filledOf(order) - rec.filled);
        if (rec.oid === null) patch(coin, (x) => ({ orders: x.orders[cloid] ? { ...x.orders, [cloid]: { ...x.orders[cloid]!, oid: order.oid } } : x.orders, oids: x.oids.includes(order.oid) ? x.oids : [...x.oids, order.oid] }));
        continue;
      }
      fillOn(t, coin, cloid, filledOf(order) - rec.filled);
      const whole = order.status === 'filled';
      patch(coin, (x) => ({ orders: Object.fromEntries(Object.entries(x.orders).filter(([k]) => k !== cloid)), oids: x.oids.includes(order.oid) ? x.oids : [...x.oids, order.oid] }));
      /* Cancelled with nothing of ours asking: someone else took it off — the person, a «Cancel all», Hyperliquid. */
      const ours = cancelling.has(cloid) || clearing;
      letGo(cloid);
      /* Taken off by Hyperliquid at a liquidation of the account: the liquidation ended it. */
      if (!whole && !ours && find(coin)?.state === 'running') end ??= order.status === 'liquidatedCanceled' ? 'LIQUIDATED' : order.status === 'marginCanceled' ? 'MARGIN' : 'ELSEWHERE';
    }
    return end;
  };

  /**
   * Every fee of the grid's fills, and any fill on its market that was not the grid's: that ends it. `read` — the fills
   * came back (a failed read changes nothing and says so).
   *
   * Its own closes are the grid's by their ids: counted in its slots from their answers already, each read once
   * whole here — its price made its fills' — and never as someone else's. A close not known yet leaves the market's other
   * fills unjudged, as an order of it Hyperliquid has not named yet does.
   */
  const readFills = async (t: TradeTools, coin: string): Promise<Readonly<{ read: boolean; end: LiveGridEnd | null }>> => {
    const g = find(coin);
    if (!g) return { read: false, end: null };
    const began = Date.now();
    const fills = await t.fillsSince(g.startedAt).catch(() => null);
    if (!fills) return { read: false, end: null };
    const mine = new Set(g.oids);
    const ours = fills.filter((f) => f.coin === coin && mine.has(f.orderId));
    /* Its own fills' fees, read whole each time, and the fees of the fills outside it already counted: kept, never read again. */
    const fees = ours.reduce((sum, f) => sum + f.fee + f.builderFee, 0) + (g.outsideFees ?? 0);
    let end: LiveGridEnd | null = null;
    const foreign = fills.filter((f: PerpFill) => f.coin === coin && !mine.has(f.orderId) && !g.foreign.includes(`${f.orderId}:${f.tradeId}`));
    let next = { slots: g.slots, outside: g.outside, fees, foreign: [...g.foreign], outsideFees: g.outsideFees ?? 0 };
    /* An order of the grid Hyperliquid has not named yet, or a close of it not known yet: a fill of it would look foreign — the market's other fills wait. */
    const unnamed = Object.values(g.orders).some((r) => r.oid === null) || pendingOf(g).length > 0;
    /* Each close of its own read whole once: what it took at its fills' price, the count from its answer made true. */
    const lot = 10 ** -g.plan.szDecimals;
    const way = g.plan.side === 'long' ? 1 : -1;
    const closes = closesOf(g).map((c) => {
      if (c.read || c.oid === null || c.coins === null || c.price === null) return c;
      const of = ours.filter((f) => f.orderId === c.oid);
      const coins = of.reduce((sum, f) => sum + f.size, 0);
      if (coins < c.coins - lot / 2) return c;
      const price = of.reduce((sum, f) => sum + f.size * f.price, 0) / coins;
      next = { ...next, outside: next.outside + way * c.coins * (price - c.price) };
      return { ...c, price, read: true };
    });
    for (const f of unnamed ? [] : foreign) {
      /* Only a fill against its side took its coins (and is its fee); the person's own on its side is theirs: its slots stand. */
      const takes = outsideTakes(g.plan.side, f.side);
      const out = takes ? closeOutside(g.plan, next.slots, f.size, f.price) : { slots: next.slots, realised: 0 };
      const fee = takes ? f.fee + f.builderFee : 0;
      next = { slots: out.slots, outside: next.outside + out.realised, fees: next.fees + fee, foreign: [...next.foreign, `${f.orderId}:${f.tradeId}`], outsideFees: next.outsideFees + fee };
      end ??= foreignEnd(f, g.owner);
    }
    patch(coin, { slots: next.slots, outside: next.outside, fees: next.fees, foreign: next.foreign, outsideFees: next.outsideFees, ...(g.closes ? { closes } : {}) });
    if (!unnamed && !end) clearAt.set(g.id, began);
    return { read: true, end };
  };

  /**
   * A close of its own known: the coins it took counted in its slots at the price it filled at — the mark when
   * the answer named none, made true once its fills are read — and its id among the grid's, so its fills are its own.
   */
  const countClose = (coin: string, cloid: string, oid: number, coins: number, price: number | null) => {
    patch(coin, (x) => {
      const at = price ?? markOf(coin) ?? (x.plan.side === 'long' ? x.plan.stopBelow : x.plan.stopAbove);
      const out = closeOutside(x.plan, x.slots, coins, at);
      const closes = closesOf(x).map((c) => (c.cloid === cloid ? { ...c, oid, coins, price: at, known: Date.now() } : c));
      return { slots: out.slots, outside: x.outside + out.realised, oids: x.oids.includes(oid) ? x.oids : [...x.oids, oid], closes };
    });
  };
  /** A close that took nothing — refused, or never heard of: off the record; the next waits for reads that came back after it. */
  const dropClose = (coin: string, cloid: string) => {
    const g = find(coin);
    if (g) droppedAt.set(g.id, Date.now());
    patch(coin, (x) => ({ closes: closesOf(x).filter((c) => c.cloid !== cloid) }));
  };

  /** Hyperliquid's answer to a close, for each id it went under: what filled is counted, what never went is dropped. */
  const answered = (coin: string, ids: readonly string[], out: ToolOutcome | null) => {
    for (const cloid of ids) {
      /* No answer at all: not known — asked by its id later. */
      if (!out) continue;
      /* A try before the last (the builder's refusal tried again under a new id), or refused before it was signed: nothing went. */
      if (out.state === 'refused' || out.id === null || legCloid(out.id as `0x${string}`, 0) !== cloid) {
        dropClose(coin, cloid);
        continue;
      }
      const leg: LegOutcome | undefined = out.legs[0];
      if (leg?.kind === 'filled' && leg.size > 0) countClose(coin, cloid, leg.oid, leg.size, Number.isFinite(leg.averagePrice) && leg.averagePrice > 0 ? leg.averagePrice : null);
      else if (leg?.kind === 'error' || (out.state === 'rejected' && !leg)) dropClose(coin, cloid);
      /* Waiting, or Hyperliquid silent: not known yet. */
    }
  };

  /** Its closes not known yet, asked for by their ids: what each took counted, one never heard of dropped once it would be. */
  const settleCloses = async (t: TradeTools, coin: string) => {
    const g = find(coin);
    if (!g) return;
    const lot = 10 ** -g.plan.szDecimals;
    for (const c of pendingOf(g)) {
      const order = await t.orderByCloid(c.cloid);
      if (order === undefined) continue;
      if (order === null) {
        if (Date.now() - c.at > UNSEEN_MS) dropClose(coin, c.cloid);
        continue;
      }
      if (order.status === 'open') continue;
      const coins = filledOf(order);
      if (coins > lot / 2) countClose(coin, c.cloid, order.oid, coins, null);
      else dropClose(coin, c.cloid);
    }
  };

  /**
   * The account and its orders read again now, for a grid: true once they came back — its moment kept (`freshAt`). A read
   * that fails, or says so, is none: what the page showed before is not taken for it.
   */
  const readAgain = async (gid: string): Promise<boolean> => {
    const began = Date.now();
    const read = await useTrading
      .getState()
      .reread()
      .then(
        (r) => r !== false,
        () => false,
      );
    if (read) freshAt.set(gid, began);
    return read;
  };

  const readFunding = async (t: TradeTools, coin: string) => {
    const g = find(coin);
    if (!g) return;
    const rows = await t.fundingSince(g.startedAt).catch(() => null);
    if (rows) patch(coin, { funding: ownTotal(rows, g.startedAt, coin).net });
  };

  /** What the account holds on the grid's market, unsigned, and what of the grid rests: the page's last read of them. */
  const seenOf = (g: LiveGrid) => {
    const account = accountFor(useTrading.getState().accounts, g.coin);
    const position = account?.positions.find((p) => p.coin === g.coin && p.size !== 0) ?? null;
    const resting = new Set([...Object.keys(g.orders), ...restingOf(g).map((o) => o.cloid!.toLowerCase())]).size;
    return { account, held: position ? Math.abs(position.size) : 0, resting };
  };
  const netOf = (g: LiveGrid, mark: number | null) => gridNet({ realised: g.realised + g.outside, unrealised: gridUnrealised(g.plan, g.slots, mark), funding: g.funding, fees: g.fees });

  /**
   * One step of the range a live grid leads, done on Hyperliquid: the engine's action for the grid's state and
   * the mark. `go` — it trades on, its orders made true after this (on the new plan when it moved); `done` — this step is
   * over: the account not read yet, it is taking its orders off and closing, it waits after its stop, or it ended.
   *
   * - **Only its own.** A close takes what its slots hold and no more, on its own side; what is someone else's is never
   *   closed. Its own slots counted at nothing — or flat after its close — a position on its market ends it (`OUTSIDE`).
   * - **On reads that came back.** While a close of its own is under way, what the account holds is weighed only on a read
   *   made after that close became known, and its slots only once every close of it is known; a new range waits for each
   *   close read whole in its fills (`settled`), then for one more fresh read of the account. A read that failed is none.
   */
  const follow = async (t: TradeTools, coin: string, f: LiveGridFollow, mark: number | null): Promise<'go' | 'done'> => {
    let g = find(coin)!;
    let seen = seenOf(g);
    /* The account not read yet: nothing on a guess — no move, no close, no order of the range it leads. */
    if (!seen.account) return 'done';
    /* A close of its own under way: its answer, its fills and the account read again — at the grid's own pace — till all are known. */
    const unsettled = (x: LiveGrid) => !settled(x) || (freshAt.get(x.id) ?? 0) < knownAt(x);
    if (underWay(f) && unsettled(g) && Date.now() - (settleAt.get(g.id) ?? 0) > CLOSE_AGAIN_MS) {
      settleAt.set(g.id, Date.now());
      await settleCloses(t, coin);
      if ((freshAt.get(g.id) ?? 0) < knownAt(find(coin)!)) await readAgain(g.id);
      if (!settled(find(coin)!)) {
        const fills = await readFills(t, coin);
        if (fills.end) {
          await finish(coin, fills.end);
          return 'done';
        }
      }
      g = find(coin)!;
      seen = seenOf(g);
      if (!seen.account) return 'done';
    }
    const decide = (x: LiveGrid, at: typeof seen) => {
      /* Its own slots, once every close of it is known and the account was read after the last of them; else not known. */
      const own = pendingOf(x).length === 0 && (freshAt.get(x.id) ?? 0) >= knownAt(x) ? Math.abs(gridInventory(x.plan, x.slots)) : null;
      const rules = gridRules({ side: x.plan.side, lines: x.plan.lines.length, spacing: f.terms.spacing, perOrderUsd: f.terms.perOrderUsd, szDecimals: x.plan.szDecimals, makerRate: f.terms.rates.maker });
      const tick = { now: Date.now(), price: mark, net: netOf(x, mark), held: at.held, resting: at.resting, own, settled: settled(x), funding: useMarket.getState().ctx[coin]?.funding ?? null };
      return gridFollow({ terms: f.terms, state: f.state, plan: x.plan, tick, rules });
    };
    let { action, state } = decide(g, seen);
    if (action.kind === 'move') {
      /* A new range only on a fresh read of what the account holds: one that does not come back moves nothing. */
      if (!(await readAgain(g.id))) return 'done';
      const x = find(coin);
      if (!x || x.state !== 'running') return 'done';
      g = x;
      seen = seenOf(g);
      if (!seen.account) return 'done';
      ({ action, state } = decide(g, seen));
    }
    const wait = action.kind === 'wait' ? { why: action.why, until: action.until } : null;
    const same = state === f.state && (wait === null ? f.wait === null : f.wait !== null && f.wait.why === wait.why && f.wait.until === wait.until);
    if (action.kind === 'move') {
      closeAsked.delete(g.id);
      settleAt.delete(g.id);
      patch(coin, (x) => ({ plan: action.plan, slots: gridStart(action.plan), orders: {}, words: null, follow: { ...f, state, wait: null }, closes: closesOf(x).filter((c) => !c.read) }));
      return 'go';
    }
    if (!same) patch(coin, { follow: { ...f, state, wait } });
    if (action.kind === 'end') {
      await finish(coin, action.why);
      return 'done';
    }
    if (action.kind === 'close') return closeOwn(t, coin, state.closing ?? state.stopped ?? Date.now());
    /* Waiting after its stop, or with its orders already off for a move: nothing rests until the new range. */
    return state.stopped !== null || state.closing !== null ? 'done' : 'go';
  };

  /**
   * The engine's `close`: what its own slots hold closed at the market — the way out first — then every order of
   * it off in one action, each read once final. `since` — when this stop or move's close began: its first close reads the
   * account and its orders afresh before it goes, so it takes the fills of a moment ago too; a close again waits for reads
   * that came back after the last one.
   */
  const closeOwn = async (t: TradeTools, coin: string, since: number): Promise<'done'> => {
    let g = find(coin)!;
    const lot = 10 ** -g.plan.szDecimals;
    const first = firstFor.get(g.id) !== since && (closeAsked.get(g.id) ?? 0) < since && !closesOf(g).some((c) => c.at >= since);
    if (first) {
      firstFor.set(g.id, since);
      const fresh = await readAgain(g.id);
      await readOrders(t, coin, true, fresh ? undefined : 'all');
      /* Its fills too, before the first close goes: a hand that sold its coins and bought its own meanwhile ends it here,
         and closes nothing of the person's. A read that fails lets the close go, held to its own coins. */
      const fills = await readFills(t, coin);
      if (fills.end) {
        await finish(coin, fills.end);
        return 'done';
      }
      g = find(coin)!;
    }
    const seen = seenOf(g);
    /* Its own close waiting on the book (refused at the market for the oracle, sent as a reduce-only limit) is
       the way out itself: never taken off with the grid's lines. */
    const closing = new Set(pendingOf(g).map((c) => c.cloid.toLowerCase()));
    const ids = new Set([...Object.keys(g.orders), ...restingOf(g).map((o) => o.cloid!.toLowerCase())].filter((cloid) => !closing.has(cloid.toLowerCase())));
    /* Every order of it is coming off by its own hand: whatever becomes of one meanwhile is its own doing. */
    for (const cloid of ids) cancelling.add(cloid);
    const own = Math.abs(gridInventory(g.plan, g.slots));
    const room = Number((own - pendingOf(g).reduce((sum, c) => sum + c.asked, 0)).toFixed(g.plan.szDecimals + 2));
    /* Only what is its own and still there, and again only on reads that came back after its last close: never on a failed one. */
    const known = Math.max(knownAt(g), droppedAt.get(g.id) ?? 0);
    const again = !first && (pendingOf(g).length > 0 || !settled(g) || (freshAt.get(g.id) ?? 0) < known || (clearAt.get(g.id) ?? 0) < known);
    let sent = false;
    if (room > lot / 2 && seen.held > lot / 2 && !again && Date.now() - (closeAsked.get(g.id) ?? 0) > CLOSE_AGAIN_MS) {
      closeAsked.set(g.id, Date.now());
      /* Written down by its id before it goes: a page closed meanwhile finds it, and nothing counts it twice. */
      const named: string[] = [];
      const id = () => {
        const op = gridOperation(g.key);
        const cloid = legCloid(op, 0);
        named.push(cloid);
        patch(coin, (x) => ({ closes: [...closesOf(x), { cloid, asked: room, at: Date.now(), oid: null, coins: null, price: null, known: null, read: false }] }));
        return op;
      };
      /* A way out: reduce-only at the market, never stopped by the budget or the day — and only on its own side. */
      const out = await t.closePosition({ coin, coins: room, side: g.plan.side }, id).catch(() => null);
      if (out && out.state !== 'refused') spend(1);
      answered(coin, named, out);
      /* A position the other way on its market now is someone else's: it ends, and closes none of it. */
      if (out?.problems.includes('SIDE')) {
        await finish(coin, 'OUTSIDE');
        return 'done';
      }
      sent = named.length > 0;
    }
    /* Each order of it asked off once. Again only when that cancel was not answered, or a read of the account made after
       it still shows the order resting — at the close's own pace: an order whose word did not come back is asked for by
       its id at the step's next read, never cancelled again for it. */
    const shown = new Set(restingOf(g).map((o) => o.cloid!.toLowerCase()));
    const readSince = freshAt.get(g.id) ?? 0;
    const going = [...ids].filter((cloid) => {
      const was = cancelSent.get(cloid);
      return !was || (Date.now() - was.at > CLOSE_AGAIN_MS && (!was.answered || (shown.has(cloid) && readSince > was.at)));
    });
    if (going.length > 0) {
      const off = await t.cancelByCloids({ coin, cloids: going }).catch(() => null);
      const answered = !unanswered(off);
      if (answered) spend(going.length);
      for (const cloid of going) cancelSent.set(cloid, { at: Date.now(), answered });
      await readOrders(t, coin, true, new Set(going));
    }
    /* The account read again after what went — and, while its orders are still to be known, at the close's own pace. */
    if (sent || going.length > 0 || (ids.size > 0 && Date.now() - readSince > CLOSE_AGAIN_MS)) await readAgain(g.id);
    return 'done';
  };

  /** One step of one grid: what Hyperliquid did read first, then the stops, then its orders made true. */
  const step = async (coin: string): Promise<void> => {
    let g = find(coin);
    if (!g || g.state !== 'running' || g.away) return;
    const t = toolsFor(g);
    if (!t) return patch(coin, { state: 'paused', words: null });
    if (useTrading.getState().busy === 'panic') return finish(coin, 'PANIC');
    if (!guardWanted(useTrading.getState().guards, coin)) return finish(coin, 'GUARD_OFF');
    if (Date.now() - budgetAt > BUDGET_EVERY_MS) await readBudget(t);
    const due = readAt.get(coin) ?? { fills: 0, funding: 0 };
    const endOrders = await readOrders(t, coin, false);
    /* An order taken off by Hyperliquid itself — a reduce-only order left with nothing to reduce once a liquidation, the
       Guard or a close took the position — says why only in the fills: they are read first, and what took the position
       ends it. */
    if (endOrders) return finish(coin, (await readFills(t, coin).catch(() => null))?.end ?? endOrders);
    if (Date.now() - due.fills > FILLS_EVERY_MS) {
      due.fills = Date.now();
      const { end: endFills } = await readFills(t, coin);
      if (endFills) return finish(coin, endFills);
    }
    if (Date.now() - due.funding > FUNDING_EVERY_MS) {
      due.funding = Date.now();
      await readFunding(t, coin);
    }
    readAt.set(coin, due);
    g = find(coin)!;
    if (g.state !== 'running') return;
    const mark = markOf(coin);
    let unrealised = gridUnrealised(g.plan, g.slots, mark);
    let net = gridNet({ realised: g.realised + g.outside, unrealised, funding: g.funding, fees: g.fees });
    const account = accountFor(useTrading.getState().accounts, coin);
    /* A grid that leads its range, in a build that still has the switch on: the engine's step first — its ends
       move it, never stop it. The switch off: its ends stop it again, as `main`. */
    const led = leads(g);
    /* The switch off in the middle of a stop, its pause or a move's close: it ends there, as `main` at that end — never
       trading its old range again. */
    if (!led && underWay(g.follow)) {
      const u = g.follow!.state;
      const long = g.plan.side === 'long';
      return finish(coin, u.lost !== null ? 'LOSS' : u.stopped !== null ? (long ? 'BELOW' : 'ABOVE') : long ? 'ABOVE' : 'BELOW');
    }
    if (led) {
      const went = await follow(t, coin, g.follow!, mark);
      if (went === 'done') return;
      g = find(coin);
      if (!g || g.state !== 'running') return;
      unrealised = gridUnrealised(g.plan, g.slots, mark);
      net = gridNet({ realised: g.realised + g.outside, unrealised, funding: g.funding, fees: g.fees });
    }
    const stop = gridStopReason({ plan: g.plan, mark, net, maxLoss: g.maxLoss, free: account?.withdrawable ?? null, floor: g.floor, ends: !led });
    /* Stopping cancels every order and leaves the position: a margin read under a mode that may have changed never does it. */
    if (stop === 'MARGIN' && !(await useTrading.getState().marginSure())) return;
    if (stop) return finish(coin, stop);
    const top = tops.get(coin);
    if (!chartFeed().socketUp() || !top?.bid || !top?.ask) return;
    /* What rests: the page's read, and what was sent since and is not in it yet. */
    const resting = restingOf(g).map((o) => ({ key: o.cloid!.toLowerCase(), side: o.side, price: o.limitPrice, size: o.size }));
    for (const [cloid, rec] of Object.entries(g.orders)) if (!resting.some((r) => r.key === cloid)) resting.push({ key: cloid, side: rec.side, price: rec.price, size: rec.size - rec.filled });
    const sync = gridSync(g.plan, g.slots, top.bid, top.ask, resting);
    for (const key of sync.cancel) {
      if (!isGridCloid(key, g.key)) continue;
      cancelling.add(key);
      const off = await t.cancelByCloid({ coin, cloid: key }).catch(() => null);
      if (off && off.state !== 'refused') spend(1);
      /* Read once it is final: what it filled meanwhile is the slot's. */
      await readOrders(t, coin, true);
    }
    if (sync.place.length === 0) return void (find(coin)?.words && patch(coin, { words: null }));
    /* An order that opens waits for RXN's switch; the ones that close always go. */
    const opening = sync.place.filter((o) => !o.reduceOnly);
    let place = sync.place;
    let held: string | null = null;
    /* The first batch of a grid that has placed nothing yet: the person's «Start grid», not an algorithm's step. */
    let first = false;
    if (opening.length > 0) {
      const open = await useTrading.getState().isOpen().catch(() => null);
      if (open !== true) place = place.filter((o) => o.reduceOnly);
      /* The account's day limit: reached, the grid opens nothing more and its closing orders still go. */
      /* An algorithm's step: what moved is read at its pace (`DAY_MOVED_MS`), not at every tick — but the first batch
         after «Start grid», asked once as the order a person sends: what moved is read before it, whatever was read a
         moment ago. One read a grid: held at the limit from its start, it asks at the step's pace like any other. */
      first = open === true && !dayAsked.has(g.id) && g.oids.length === 0 && Object.keys(g.orders).length === 0;
      if (open === true) dayAsked.add(g.id);
      const day = open === true ? await t.dayCheck({ opens: true, valueUsd: opening.reduce((sum, o) => sum + o.price * o.size, 0) }, undefined, !first).catch(() => null) : null;
      if (open === true && !day?.ok) {
        place = place.filter((o) => o.reduceOnly);
        held = problemWords(day?.problem ?? 'DAY_UNREAD');
        patch(coin, { words: held });
      }
      const ruled = venueHeld.get(g.id);
      if (ruled && Date.now() - ruled.at < VENUE_HOLD_MS) {
        place = place.filter((o) => o.reduceOnly);
        held = ruled.words;
      }
      const room = Math.max(0, OPENS_PER_MINUTE - opensNow());
      let left = room;
      place = place.filter((o) => o.reduceOnly || left-- > 0);
    }
    place = gridBatch(place);
    if (place.length === 0) return;
    const verdict = maySpend(get().budget, place.length);
    /* Not read yet: the next tick reads it. At the reserve: the grid stops — the rest is the Guard's and Panic's. */
    if (!verdict.ok) return verdict.code === 'BUDGET_UNREAD' ? undefined : finish(coin, 'BUDGET');
    /* Every id written down before the action goes: a page closed meanwhile finds them. */
    const operation = gridOperation(g.key);
    const at = Date.now();
    const recs: Record<string, GridOrderRecord> = {};
    place.forEach((o, leg) => (recs[legCloid(operation, leg)] = { slot: o.slot, side: o.side, price: o.price, size: o.size, filled: 0, oid: null, at }));
    patch(coin, (x) => ({ orders: { ...x.orders, ...recs }, words: held }));
    /*
     * Leg n of the action is the order asked at `sent[n]`: every one, but those Hyperliquid's own rules left out —
     * an order left out moves every order after it one leg up, whichever kind it is. The records go under the ids the
     * orders went with the moment the action is signed, before it goes (`signing`): a fill heard before the answer, and a
     * page closed before it, find each order under its own record.
     */
    const signed: { sent: readonly number[] | null } = { sent: null };
    const rekey = (sent: readonly number[]) => {
      if (sent.length === place.length) return;
      /* The records as they stand now — a fill heard meanwhile is kept in them. */
      patch(coin, (x) => {
        const went = Object.fromEntries(sent.flatMap((asked, n) => (x.orders[legCloid(operation, asked)] ? [[legCloid(operation, n), x.orders[legCloid(operation, asked)]!] as const] : [])));
        return { orders: { ...Object.fromEntries(Object.entries(x.orders).filter(([k]) => !(k in recs))), ...went } };
      });
    };
    let thrown: unknown = null;
    const outcome = await t
      .placeGridOrders({ coin, orders: place, first }, operation, (rules) => {
        signed.sent = sentLegs(place.length, rules);
        rekey(signed.sent);
      })
      .catch((error: unknown) => ((thrown = error), null));
    const sent: readonly number[] = signed.sent ?? (outcome && outcome.state !== 'refused' ? sentLegs(place.length, outcome.rules) : place.map((_, i) => i));
    /* Hyperliquid's requests are the orders that went: one the rules left out never reached it, nor did what RXN's fee
       shares held — a batch refused whole before the key, or an entry refused at its leg beside closes that
       went: none of them is counted, as a request nor as an order that opened. */
    const went = outcome ? sent.filter((_, n) => heldLegRefusal(legCloid(operation, n)) === null) : heldRefusalOf(thrown) ? [] : sent;
    if (outcome && outcome.state !== 'refused') spend(went.length);
    for (const i of went) if (!place[i]!.reduceOnly) opens.push(Date.now());
    if (!outcome || outcome.state === 'refused') {
      patch(coin, (x) => ({ orders: Object.fromEntries(Object.entries(x.orders).filter(([k]) => !(k in recs))) }));
      if (outcome?.problems.includes('GUARD_RATE')) return;
      /* RXN's fee shares past the ceiling: the batch opened only and was held before the key — nothing went. The
         grid stands, as at the day limit, its orders that close still go, and it says why in the page's language; what
         opens waits (`venueHeld`). */
      const shares = outcome ? null : sharesHeldWords(thrown);
      if (shares) {
        venueHeld.set(g.id, { at: Date.now(), words: shares });
        return void patch(coin, { words: shares });
      }
      /* The day limit stops what opens, never the grid: it stands, its closing orders with it, and says why. */
      if (outcome?.problems.some(isDayLimitProblem)) return void patch(coin, { words: problemWords(outcome.problems[0] ?? '') });
      /* A page's own limits (the desk's day's loss) stop what opens, never the grid: it stands, its closing orders go alone
         a while (`venueHeld`) — never ended, never its reduce-only exits taken off — and it says why. */
      if (outcome?.problems.some(isGateProblem)) {
        const words = problemWords(outcome.problems.find(isGateProblem) ?? '');
        venueHeld.set(g.id, { at: Date.now(), words });
        return void patch(coin, { words });
      }
      /* Hyperliquid's own rules refuse what it opens here — a batch of orders that open only: an order that
         closes beside them would have gone, the rest of its action with it. The grid stands, as at the day limit — never
         ended, never without its stop — and what opens waits (`venueHeld`). */
      if (outcome?.problems.includes('VENUE_RULE')) {
        const words = withRulesWords(outcome, problemWords('VENUE_RULE'));
        venueHeld.set(g.id, { at: Date.now(), words });
        return void patch(coin, { words });
      }
      return finish(coin, 'REFUSED', outcome ? problemWords(outcome.problems[0] ?? '') : null);
    }
    if (isRateLimited(outcome.detail)) return finish(coin, 'BUDGET');
    /* Orders that open left out by Hyperliquid's own rules, the rest gone: their records are gone already, those
       that went under the ids they went with (`rekey` when it was signed — here only for tools that do not say it), and the
       grid stands as at a refusal — it says which did not go and why, and what opens waits (`venueHeld`). */
    if (sent.length < place.length) {
      const words = leftOutWords(outcome) ?? problemWords('VENUE_RULE');
      venueHeld.set(g.id, { at: Date.now(), words });
      if (signed.sent === null) rekey(sent);
      patch(coin, { words });
    }
    /* Each leg's answer: resting — its venue id; refused post-only (the book moved through the line) — its record goes,
       and the slot tries again; filled at once cannot be (post-only). */
    outcome.legs.forEach((leg, n) => {
      const cloid = legCloid(operation, n);
      if (leg.kind === 'resting') patch(coin, (x) => ({ orders: x.orders[cloid] ? { ...x.orders, [cloid]: { ...x.orders[cloid]!, oid: leg.oid } } : x.orders, oids: x.oids.includes(leg.oid) ? x.oids : [...x.oids, leg.oid] }));
      else if (leg.kind === 'error') patch(coin, (x) => ({ orders: Object.fromEntries(Object.entries(x.orders).filter(([k]) => k !== cloid)) }));
    });
    /* An order that closes refused for having nothing to reduce: what its slots hold has left the account outside the grid
       — a liquidation, the Guard, a close by hand. The next step reads the fills that say which, not a quarter-minute later. */
    if (outcome.legs.some((leg, n) => leg.kind === 'error' && place[sent[n] ?? n]?.reduceOnly && /reduce only/i.test(leg.detail))) readAt.set(coin, { ...(readAt.get(coin) ?? { funding: 0 }), fills: 0 });
    /* RXN's fee shares past the ceiling: of a batch that closes and opens, the closes went whole and the entries
       were held (their legs refused, their records gone above) — said in the page's language; what opens waits. */
    const sharesSplit = heldLegWords(outcome.legs.flatMap((leg, n) => (leg.kind === 'error' ? [legCloid(operation, n)] : [])));
    if (sharesSplit) {
      venueHeld.set(g.id, { at: Date.now(), words: sharesSplit });
      patch(coin, { words: sharesSplit });
    }
  };

  const runStep = (coin: string) => {
    if (inflight.has(coin)) return;
    const going = step(coin)
      .catch(() => undefined)
      .finally(() => inflight.delete(coin));
    inflight.set(coin, going);
  };

  const run = () => {
    for (const g of get().grids) if (g.state === 'running' && !g.away) holdTop(g.coin);
    if (timer || !get().grids.some((g) => g.state === 'running' && !g.away)) return;
    timer = setInterval(() => {
      for (const g of get().grids) if (g.state === 'running' && !g.away) runStep(g.coin);
      if (!get().grids.some((g) => g.state === 'running' && !g.away) && timer) {
        clearInterval(timer);
        timer = null;
      }
    }, TICK_MS);
  };

  /**
   * Every order the grid placed taken off — by their ids, in one action — and the grid over, its result kept. The step's
   * own stops come here straight: every order that step sent is written down, and the step in flight is the one asking —
   * it never waits for itself. A stop from outside the step goes through `halt`.
   */
  const finish = async (coin: string, end: LiveGridEnd, detail: string | null = null): Promise<void> => {
    const g = find(coin);
    if (!g || g.state === 'stopped') return;
    patch(coin, { state: 'stopping', end });
    const t = toolsFor(g);
    if (!t) return patch(coin, { state: 'paused', words: null });
    const now = find(coin)!;
    const ids = [...new Set([...Object.keys(now.orders), ...restingOf(now).map((o) => o.cloid!.toLowerCase())])];
    /* A way out is never stopped: every order of it off in one action, whatever the budget or the panic — and once more
       when that action did not go or never came back. Not one request an order. */
    if (ids.length > 0) {
      for (const cloid of ids) cancelling.add(cloid);
      let off = await t.cancelByCloids({ coin, cloids: ids }).catch(() => null);
      if (unanswered(off)) off = await t.cancelByCloids({ coin, cloids: ids }).catch(() => null);
      if (off && off.state !== 'refused') spend(ids.length);
    }
    await pause(400);
    /* Each order it just took off asked by its id, never judged by the page's read of open orders from before the cancel:
       one that filled meanwhile turns its slot, so what the grid holds of its own when it is over is whole. */
    await readOrders(t, coin, true, new Set(ids));
    await readFills(t, coin).catch(() => null);
    /*
     * Its position gone outside it — liquidated, or closed by the Guard or by hand: the market's Guard made true from a
     * fresh read before the grid is over (`keepGuards`, its one step for this market): with nothing held, every Guard order
     * left there comes off; a position still held keeps its Guard. So a grid that ends this way leaves no order of its own
     * and no Guard in the book, whenever the page's own keeper next looks. Any other end — «Stop grid», its stops — does
     * the same once the account read again now holds nothing on its market (the position closed by hand while it
     * stopped); a position still held then keeps its Guard as it is, the page keeper's and not the grid's.
     */
    const flat = !GONE.has(end) && (await readAgain(g.id)) && seenOf(find(coin)!).held === 0;
    if (GONE.has(end) || flat) {
      const kept = await Promise.resolve()
        .then(() => t.keepGuards({ coins: [coin], only: [coin] }))
        .catch(() => null);
      if (kept) spend(kept.steps.length);
    }
    const last = find(coin)!;
    const mark = markOf(coin);
    closeAsked.delete(last.id);
    settleAt.delete(last.id);
    freshAt.delete(last.id);
    clearAt.delete(last.id);
    droppedAt.delete(last.id);
    firstFor.delete(last.id);
    /* Its cancels under way end with it — an order whose last word never came back too: nothing of it is kept as one. */
    for (const cloid of [...cancelling, ...cancelSent.keys()]) if (isGridCloid(cloid, last.key)) letGo(cloid);
    patch(coin, { state: 'stopped', endedAt: Date.now(), orders: {}, words: detail, final: { mark: mark ?? 0, unrealised: gridUnrealised(last.plan, last.slots, mark) } });
    useTrading.getState().tell(tr('gridSaid.stopped', { coin, why: end }), end === 'HAND');
    letTops(new Set(get().grids.filter((x) => x.state === 'running').map((x) => x.coin)));
    void useTrading.getState().reread();
    settle();
  };

  /**
   * A stop from outside the step — the hand, «Panic», another tab, a grid found stopping: no step begins after it, and
   * the one in flight ends first, so every order it was sending is known before any is taken off. A stop already under
   * way keeps its reason, and is waited for the same way.
   */
  const halt = async (coin: string, end: LiveGridEnd): Promise<void> => {
    const g = find(coin);
    if (!g || g.state === 'stopped') return;
    if (g.state !== 'stopping') patch(coin, { state: 'stopping', end });
    await inflight.get(coin)?.catch(() => undefined);
    await finish(coin, find(coin)?.end ?? end);
  };

  const settle = () => {
    if (get().grids.some((g) => live(g) && !g.away) || !driving) return;
    letDrive();
  };

  /**
   * The grids this device remembers for the account, once its key is here and this tab drives them: each made true
   * against Hyperliquid first — what filled while the page was away, part fills too — then it goes on.
   */
  const recover = async (owner: string) => {
    const t = useTrading.getState().tools();
    if (!t || recoveredFor === owner || driving?.owner !== owner) return;
    recoveredFor = owner;
    const kept = remembered(owner);
    set({ grids: [...get().grids.filter((g) => !g.away && g.owner === owner && !kept.some((k) => k.coin === g.coin)), ...kept.map((g) => ({ ...g, away: undefined, state: g.state === 'stopping' ? ('stopping' as const) : ('running' as const), words: null }))] });
    for (const g of kept) {
      /* Orders of this grid resting that were never written down (a device that stopped mid-write): taken in. */
      const resting = restingOf(g);
      for (const o of resting) {
        const cloid = o.cloid!.toLowerCase();
        if (g.orders[cloid]) continue;
        const slot = slotOf(g.plan, o.side, o.limitPrice);
        if (slot === null) continue;
        patch(g.coin, (x) => ({ orders: { ...x.orders, [cloid]: { slot, side: o.side, price: o.limitPrice, size: o.originalSize, filled: 0, oid: o.oid, at: 0 } }, oids: [...x.oids, o.oid] }));
      }
      const end = await readOrders(t, g.coin, true);
      if (find(g.coin)?.state === 'stopping') {
        await halt(g.coin, find(g.coin)!.end ?? 'HAND');
        continue;
      }
      if (end) {
        await halt(g.coin, end);
        continue;
      }
      holdTop(g.coin);
    }
    run();
  };

  const view = (): Promise<void> => (viewing ??= look().finally(() => (viewing = null)));
  const look = async () => {
    const owner = useTrading.getState().owner;
    if (!owner || driving?.owner === owner) return stopViewing();
    if (remembered(owner).length === 0) {
      stopViewing();
      set({ grids: get().grids.filter((g) => !g.away) });
      return;
    }
    if (useTrading.getState().tools() && (await drive(owner))) {
      stopViewing();
      recoveredFor = null;
      return recover(owner);
    }
    set({ grids: [...get().grids.filter((g) => !g.away && g.owner === owner), ...remembered(owner).map((g) => ({ ...g, away: true }))] });
    viewTimer ??= setInterval(() => void view(), 3_000);
  };
  const stopViewing = () => {
    if (viewTimer) clearInterval(viewTimer);
    viewTimer = null;
  };

  if (typeof window !== 'undefined') {
    useTrading.subscribe((now, before) => {
      if (now.busy === 'panic' && before.busy !== 'panic') for (const g of get().grids) if (live(g) && !g.away) void halt(g.coin, 'PANIC');
      const keyGone = now.owner !== before.owner || now.agent?.address !== before.agent?.address;
      if (keyGone) {
        for (const g of get().grids) if (g.state === 'running' && !g.away) patch(g.coin, { state: 'paused' });
        if (now.owner !== before.owner) {
          recoveredFor = null;
          letDrive();
          stopViewing();
          set({ grids: [] });
        }
      }
      if (now.owner && now.agent && now.profile && recoveredFor !== now.owner) void view();
      /* A paused grid whose key is back goes on, made true first. */
      if (keyGone && now.owner && now.agent && driving?.owner === now.owner && get().grids.some((g) => g.state === 'paused' && !g.away)) {
        for (const g of get().grids) if (g.state === 'paused' && !g.away) patch(g.coin, { state: 'running' });
        recoveredFor = null;
        void recover(now.owner);
      }
    });
    if (channel)
      channel.onmessage = (event: MessageEvent<Word>) => {
        const word = event.data;
        if (word?.kind === 'stop' && word.owner === useTrading.getState().owner && find(word.coin)) void halt(word.coin, 'HAND');
      };
  }

  return {
    grids: [],
    budget: { limit: null, spent: 0 },
    ruled: null,

    async start(input) {
      set({ ruled: null });
      const trading = useTrading.getState();
      const t = trading.tools();
      const owner = trading.owner;
      if (!t || !owner) return 'NO_KEY';
      if (input.coin.includes(':')) return 'MARKET';
      if (get().grids.some((g) => g.coin === input.coin && live(g))) return 'RUNNING';
      if (get().grids.filter(live).length >= MAX_GRIDS) return 'MAX_GRIDS';
      if (!(await drive(owner))) return 'OTHER_TAB';
      if (recoveredFor !== owner) await recover(owner);
      /* A market with nothing of the person's on it: no position, no order. */
      const account = accountFor(trading.accounts, input.coin);
      const held = account?.positions.some((p) => p.coin === input.coin && p.size !== 0) ?? true;
      const orders = (trading.orders ?? []).some((o) => o.coin === input.coin);
      if (held || orders) return 'NOT_FLAT';
      /* The margin of the largest position its orders can build, free now — isolated, it is the most that position loses. */
      const largest = gridPreview(input.plan, { makerRate: 0, leverage: input.leverage, maxLeverage: input.leverage });
      if (!account || account.withdrawable < largest.margin) return 'MARGIN';
      /* Free margin under its floor already: the grid would stop the moment it began (`gridStopReason`) — refused instead. */
      if (account.withdrawable < input.floor) return 'FLOOR';
      /* The person's own rules, as every order that opens hears them: the grid is the position it can build. */
      const asked = PLAN ? gridAsOrder(input.coin, input.plan, input.leverage) : null;
      if (asked) {
        const answer: GridRulesAnswer = ownRules ? ownRules.ask(asked) : { ok: false, why: null };
        if (!answer.ok) {
          set({ ruled: { coin: input.coin, why: answer.why ?? tr('ticket.rulesReading') } });
          return 'PLAN';
        }
      }
      const limit = await readBudget(t);
      const slots = input.plan.lines.length - 1;
      if (!maySpend({ limit, spent: 0 }, slots).ok || (limit && requestsLeft(limit) - RESERVE < slots * 4)) return 'BUDGET';
      /* Isolated at the grid's leverage, set before the first order. */
      const lever = await t.setLeverage({ coin: input.coin, leverage: input.leverage, margin: 'isolated' }).catch(() => null);
      /* The person's own day limit holds a lower leverage: theirs to change, not Hyperliquid's refusal. */
      if (lever?.problems.includes('DAY_LEVERAGE')) return 'DAY_LEVERAGE';
      if (!lever || !lever.ok) return 'REFUSED';
      /* The Guard on for its market: it stands on the position the grid builds. */
      if (!guardWanted(trading.guards, input.coin)) useTrading.setState({ guards: rememberGuard(owner, input.coin, true) });
      const grid: LiveGrid = {
        id: id(),
        key: gridKey(),
        owner,
        coin: input.coin,
        plan: input.plan,
        slots: gridStart(input.plan),
        leverage: input.leverage,
        maxLoss: input.maxLoss,
        floor: input.floor,
        startedAt: Date.now(),
        state: 'running',
        end: null,
        endedAt: null,
        orders: {},
        oids: [],
        realised: 0,
        pairs: 0,
        fills: 0,
        fees: 0,
        funding: 0,
        outside: 0,
        foreign: [],
        words: null,
        final: null,
        /* `follow: false` — the person turned the moving range off: it stops a step past either end. */
        follow: input.follow !== false && followOn() && input.spacing && typeof input.perOrderUsd === 'number' && input.perOrderUsd > 0 ? { terms: followTerms(input.plan, { spacing: input.spacing, perOrderUsd: input.perOrderUsd, maxLoss: input.maxLoss, rates: { maker: input.makerRate ?? 0, taker: input.takerRate ?? 0 }, pauseMs: input.pauseMs, perDay: input.perDay, leverage: input.leverage, maxLeverage: input.maxLeverage }), state: followStart(), wait: null } : null,
      };
      set({ grids: [...get().grids.filter((g) => g.coin !== input.coin), grid] });
      remember(owner, get().grids);
      holdTop(input.coin);
      for (let wait = 0; wait < 15 && !(tops.get(input.coin)?.bid && tops.get(input.coin)?.ask); wait += 1) await pause(100);
      run();
      runStep(input.coin);
      useTrading.getState().tell(tr('gridSaid.started', { coin: input.coin }), true);
      if (asked) ownRules?.sent(asked, true);
      return null;
    },

    async stop(coin, end = 'HAND') {
      const g = get().grids.find((x) => x.coin === coin && live(x));
      if (!g) return;
      if (g.away) {
        try {
          channel?.postMessage({ owner: g.owner, kind: 'stop', coin } satisfies Word);
        } catch {
          /* No other tab hears it. */
        }
        return;
      }
      await halt(coin, end);
    },

    dismiss(coin) {
      set({ grids: get().grids.filter((g) => !(g.coin === coin && g.state === 'stopped')) });
    },
  };
});

/* The algorithm journal reads the grids as they change: their orders, their end. Never a word back. */
watchGrids(useGrids);
/* The bots' pages show them, stop them and know the account they trade for (`grid-bots-page.ts`). */
handGridsToBotsPage(useGrids);
