/**
 * RXN's trade tools: place an order, cancel it, move it, close a position, size from a risk, set the leverage and the
 * margin, read the positions and the orders, Hyperliquid's TWAP, «Panic», and the Guard (`guard.ts`). The ticket, the chart and the book call these; and
 * an agent calls the same ones through MCP — one layer of plain functions on the engine, with no page under it.
 *
 * - **Where they run is given, not assumed** (`TradeIo` — the engine's own: sign, send, read, the clock): the page gives
 *   the RXN key in the browser and Hyperliquid on the build's network; a proof gives a test key; `node --test` gives a
 *   fake venue. No DOM, no React, no store.
 * - **Every figure and every action is the engine's** (unchanged): the quote's arithmetic is the ticket's
 *   (`quote.ts`), the orders are `ticketOrders`, `movedOrder`, `closeOrder`, `positionTpslOrders`, `panicPlan`, and each
 *   goes through `IntentEngine.run` — its preflight, its ids, its expiry, its «never sent twice».
 * - **RXN's builder rides** only when Hyperliquid pays it and the person's approved ceiling covers it (`builder()`): at
 *   2 bps on an order that may take liquidity, 0.5 bps on a HIP-3 market in growth mode, and at 0 on post-only — no fee,
 *   the volume still the builder's. A TWAP and a moved order carry none: their actions have no such field.
 *   What RXN's algorithms rest (a chase, a scale) pays 1 bp on post-only, never above the market's taker rate
 *   (`../algo/fee.ts`); a post-only order by hand still pays nothing.
 * - **Every dex**: Hyperliquid's own perps and the HIP-3 dexes the page trades (`dexes()`). A HIP-3 market
 *   («xyz:TSLA») trades on its own dex's margin — its account and orders are read with `dex`; positions, orders and
 *   «Panic» cover each dex.
 * - **A way out is never stopped**: a cancel, a close, a reduce-only order go whatever the guard, the budget or the panic.
 * - **The account's day limit** (`day.ts`): every action that adds risk — an order that opens, a flip, a chase's
 *   step, a scale, a TWAP, the grid's orders, shares bought, more leverage — asks the engine's one check first, whoever
 *   sends it; what reduces never does.
 * - **A unified account** keeps its money in spot, one balance per token (`../unified.ts`): the tools' own
 *   read of an account asks where its margin is (`userAbstraction`, once — an unread mode is never taken for standard)
 *   and weighs a dex's positions against its collateral token in spot, as the page does (`readDexAccount`).
 * - **Outcome markets** (HIP-4): `placeOutcome` buys Yes or No, or sells shares held, on Hyperliquid's ordinary
 *   order through the same engine and builder (`outcome.ts`) — paid in full from the account's spot balance, no leverage.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseRunFills, runFills, type RunFills } from '../../../engine/run-fills.ts';
import { parseAccount, parseAccountMode, parseFills, parseMarkets, parseOpenOrders, type AccountMode, type PerpAccount, type PerpFill, type PerpMarket, type PerpOrder } from '../../../engine/info.ts';
import { parseUserFunding, type OwnFunding } from '../../../engine/funding.ts';
import { dexBody, dexOfCoin, marketsBody, parseCollateralToken, parseDexMarkets, parsePerpDexs, type PerpDex } from '../../../engine/dexes.ts';
import { IntentEngine, legCloid, operationOf, readOrderStatus, TRAILING_MAX_PCT, type EngineIo, type Intent, type IntentListener, type IntentOrder, type IntentSpec, type RunInput, type VenueOrder } from '../../../engine/intent.ts';
import { venueGate } from '../../../engine/venue-order.ts';
import { bookAlready, bookCleared, bookCloseId, bookCloseNone, bookCloseOf, bookClosePlan, bookRetries, heldMark, isBookCloid, type BookClose, type BookResting } from '../../../engine/book-close.ts';
import { withBookLock } from '../book-lock.ts';
import { dropAt } from '../../../engine/chart-trading.ts';
import { passivePrice } from '../../../engine/smart-order.ts';
import { isCloid, twapCancelAction, twapOrderAction, type Cloid } from '../../../engine/actions.ts';
import { twapSlices } from '../../../engine/twap-slices.ts';
import { HYPERLIQUID_BASE_TAKER_RATE, MARKET_CLOSE_SLIPPAGE, wirePrice, wireSize } from '../../../engine/market.ts';
import { cancelAllScope, closeOrder, panicPlan, positionsOrUnread } from '../../../engine/scalp.ts';
import { movedOrder, positionTpslOrders, ryntraTenthsFor, ticketOrders, trailingPercent, type TicketMarket } from '../../../engine/ticket.ts';
import type { L1Action } from '../../../engine/signing.ts';
import type { VenueGate, VenueHeld, VenueKnown, VenueNote } from '../../../engine/venue-order.ts';
import { parseBook } from '../../book/book.ts';
import { parseRateLimit, type RateLimit } from '../algo/budget.ts';
import { algoPassiveTenths } from '../algo/fee.ts';
import { breakevenPrice, ladderOrders } from '../algo/position.ts';
import { scaleOrders, scaleQuote, type ScaleLadder } from '../algo/scale.ts';
import { algoOfCloid, scaleOperation } from '../../algo-tags.ts';
import { parseSpot, unifiedDex, USDC_TOKEN } from '../unified.ts';
import { exitId, isExitCloid, positionExits, waitingLegs, waitingLegsOf, type ExitKind } from './exits.ts';
import { guardId, guardOrders, guardPlan, guardViews, isGuardCloid, type GuardStep, type GuardView } from './guard.ts';
import { createDay, heldKey, type DayView, type DexHeld, type PageFills } from './day.ts';
import type { DayAction, DayLimit, DayVerdict } from '../../../engine/day-limit.ts';
import { deskExitRoom } from '../../../engine/desk-risk.ts';
import { gateStep } from '../../order-gate.ts';
import { atHeldTerms, heldTerms, hyperliquidRateOn, quoteOrder, sizeForRisk, type DepthBook, type OrderQuote, type QuoteRates } from './quote.ts';
import { OUTCOME_COIN, outcomeAsset, outcomeCoin, parseOutcomeHoldings, quoteOutcome, type OutcomeHoldings, type OutcomeQuote, type OutcomeRequest } from './outcome.ts';
import { spotTools } from './spot.ts';
import type {
  AlgoOrderRequest,
  BreakevenOrderRequest,
  CancelRequest,
  CloseRequest,
  ExitLadderRequest,
  ScaleRequest,
  TrailingRequest,
  GuardKeepOutcome,
  GuardRequest,
  MarginRequest,
  LeverageRequest,
  ModifyRequest,
  OrderRequest,
  OrderView,
  PanicOutcome,
  PositionTpslRequest,
  PositionView,
  ToolOutcome,
  TwapCancelRequest,
  TwapOutcome,
  TwapRequest,
  TwapView,
} from './types.ts';

export type TradeIo = EngineIo;

/** RXN's builder as it stands for this account: its address and the ceiling the person approved, in tenths of a bp. */
export type BuilderStanding = Readonly<{ address: string; approvedTenths: number }> | null;

/** A market as an order names it — on a HIP-3 dex with its HIP-3 id — and whether it is in growth mode there. */
export type TradeMarket = PerpMarket & Readonly<{ growth?: boolean }>;

/** What the tools read of Hyperliquid; each may be given by a page that already holds it. `dex` — «» for Hyperliquid's own. */
export type TradeReads = Readonly<{
  /**
   * The markets orders are named on: Hyperliquid's own and every HIP-3 dex traded. `dex` — a way out on one dex: at least
   * that dex's markets, and the tools' own read reads no other (Hyperliquid's own perps without the list of dexes); a
   * reader that already holds every dex's (the page's list) gives them all.
   */
  markets(dex?: string): Promise<readonly TradeMarket[]>;
  account(dex?: string): Promise<PerpAccount>;
  orders(dex?: string): Promise<readonly PerpOrder[]>;
  book(coin: string): Promise<DepthBook | null>;
  twaps(): Promise<readonly TwapView[]>;
  /** The spot balance an outcome trade spends and the shares it sells (HIP-4). */
  outcomeHoldings(): Promise<OutcomeHoldings>;
}>;

export type ToolsOptions = Readonly<{
  io: TradeIo;
  engine?: IntentEngine;
  /** RXN's builder for this account, or null when Hyperliquid does not pay it yet. */
  builder?: () => BuilderStanding | Promise<BuilderStanding>;
  /** The HIP-3 dexes traded beside Hyperliquid's own perps (their short names, «xyz»); none when not said. */
  dexes?: () => readonly string[] | Promise<readonly string[]>;
  /**
   * Where the account keeps its margin, when the caller already knows it (`userAbstraction`): «unified» — one balance per
   * token in spot. Read once by the tools when not given; only the tools' own account read uses it.
   */
  mode?: () => AccountMode | Promise<AccountMode>;
  /** The person's own rates on Hyperliquid; the base rates while not known. */
  rates?: () => Readonly<{ taker: number | null; maker: number | null }> | Promise<Readonly<{ taker: number | null; maker: number | null }>>;
  reads?: Partial<TradeReads>;
  maxCostShare?: number;
  holdHours?: number;
  /** Every state an intent passes reaches here — the page draws its lines from it. */
  listener?: IntentListener;
  /** Outcome markets trade (HIP-4): only where the build's Predictions tab trades (`RXN_PREDICTIONS=trade`); off when not said. */
  outcomes?: boolean;
  /** RXN's fee on an outcome buy and sale at 0.05 % (`RXN_OUTCOME_BUY_FEE`); off when not said — a buy at 0, a sale at 0.02 %. */
  outcomeBuyFee?: boolean;
  /** Spot trades (`spot.ts`): only where the build names `RXN_SPOT_TRADE`; off when not said. With the account's own spot rates. */
  spot?: boolean;
  spotRates?: () => Readonly<{ taker: number | null; maker: number | null }> | null;
  /** The account's day limit, asked before every action that adds risk; null or not given — none. */
  dayLimit?: () => DayLimit | null | Promise<DayLimit | null>;
  /** The device's offset from UTC at a moment (`Date#getTimezoneOffset()`): the day starts at its midnight. */
  dayOffset?: (at: number) => number;
  /**
   * The positions of the dexes a page reads on its own clock, and when (its tick): while fresh, the day's look reads
   * nothing for them — only for the dexes the page does not read.
   */
  daySeen?: () => Readonly<{ at: number; held: readonly DexHeld[] }> | null;
  /**
   * The account's fills a page read on its own clock, every row from a moment on, and when (`readNewFills`): while they
   * reach back to where the day's next read would start, they stand for it — one read of the fills for both.
   */
  dayFills?: () => PageFills | null;
  /** Whether a page reads nothing heavy within a minute of a moment (its list of markets): the day's whole read waits for one. */
  dayQuiet?: (at: number) => boolean;
  /**
   * Hyperliquid's own rules on every order the tools send (`RXN_VENUE_RULES`; `engine/venue-order.ts`): a close
   * on a dex closed to the account goes reduce-only, an order that only opens there is refused. Off when not said — every
   * action is what it always was. Only for the engine the tools make; one given in `engine` keeps its own.
   */
  venueRules?: boolean;
  /**
   * The reader Hyperliquid's own rules read through (`venueRules`): the page gives one that never draws on the reserve kept
   * for the way out (`hlFetchTick`). Not given — the tools' own `io.info`.
   */
  gateInfo?: (body: unknown, signal?: AbortSignal) => Promise<unknown>;
  /** The rules' gate itself, where the caller made the engine with it (`engine`): a quote and a TWAP ask the same one. */
  venueGate?: VenueGate;
}>;

/** RXN's rate on an order that may take liquidity, in tenths of a bp: the engine's 20 (0.02 %). */
export const ORDER_TENTHS = ryntraTenthsFor('market', 'Ioc');

/** RXN's rate on an order that may take liquidity on this market: 20, or 5 on a HIP-3 market in growth mode. */
export function orderTenthsOn(market: Pick<TradeMarket, 'growth'> | null | undefined): number {
  return ryntraTenthsFor('market', 'Ioc', market?.growth === true);
}
/** How «Panic» names a dex that did not answer in what it could not do. */
export const UNANSWERED = 'no answer from';
/** «Panic» looks at every dex for money where the venue lists at most this many (about a dozen on Hyperliquid, 01.11). */
export const SWEEP_DEXES = 32;
/** How long the account's margin mode, once read, is taken as it stands. */
export const MODE_KEEP_MS = 300_000;
/** Hyperliquid's own bounds for a TWAP: five minutes to seven days, at least $100 in all (docs, 31.10). */
export const TWAP_MIN_MINUTES = 5;
export const TWAP_MAX_MINUTES = 10_080;
export const TWAP_MIN_USD = 100;

/** A size cut up to the market's lot — the smallest size at or above `size` Hyperliquid takes. */
export function lotUp(size: number, szDecimals: number): string {
  if (!(size > 0) || !Number.isFinite(size)) return '0';
  const factor = 10 ** szDecimals;
  const up = Math.ceil(size * factor - 1e-9) / factor;
  return wireSize(up + 0.5 / factor / 10, szDecimals);
}

/**
 * What a run of RXN's own algorithms asks of an order it sends (`algoOrder`, `placeOrder`): its word that it may no longer
 * send, asked by the engine before it signs and again right before the action leaves; an expiry on the action; and
 * `keepUnheard` — a lost answer is never settled as «never placed» by the engine: the run goes on asking by the order's
 * id itself. Without it an order goes as it always has.
 */
export type OwnRunGate = Readonly<{ stopped?: () => boolean; needsExpiry?: boolean; keepUnheard?: boolean }>;
const gateInput = (own: OwnRunGate | undefined): Readonly<{ stopped?: () => boolean; needsExpiry?: boolean; keepUnheard?: boolean }> =>
  own ? { ...(own.stopped ? { stopped: own.stopped } : {}), ...(own.needsExpiry ? { needsExpiry: true } : {}), ...(own.keepUnheard ? { keepUnheard: true } : {}) } : {};

/** The builder rides when the ceiling the person approved covers RXN's rate on an order. */
export function builderRides(standing: BuilderStanding): boolean {
  return standing !== null && standing.approvedTenths >= ORDER_TENTHS;
}

const refused = (problems: readonly string[], detail: string | null = null): ToolOutcome => ({ ok: false, state: 'refused', id: null, problems, legs: [], detail });
/** An order of the account's list as a close on the book weighs it (`engine/book-close.ts`). */
const restingOf = (o: PerpOrder): BookResting => ({ oid: o.oid, cloid: o.cloid, side: o.side, size: o.size, reduceOnly: o.reduceOnly, trigger: o.type !== 'limit' && o.type !== 'market' });

/** An intent's end as a tool's answer: it went when Hyperliquid confirmed it and no order of it was refused alone. */
/**
 * An action's outcome, the page's hold on it let go when it stopped before anything was signed (`refused`): nothing of
 * it is on its way. One that was signed — sent, answered or not — stays held until the account shows it, or its time.
 */
export function settled<O extends Readonly<{ state: string }>>(release: () => void, outcome: O): O {
  if (outcome.state === 'refused') release();
  return outcome;
}

/** A refusal before signing that carries its quote: the page's hold let go, the quote as it was. */
function settledQuote<Q>(release: () => void, quote: Q): Q {
  release();
  return quote;
}

export function outcomeOf(intent: Intent): ToolOutcome {
  const confirmed = intent.state === 'confirmed';
  const unknown = intent.state === 'sent' && intent.detail === 'unknown';
  return {
    ok: confirmed && intent.legs.every((leg) => leg.kind !== 'error'),
    state: unknown ? 'unknown' : intent.state === 'rejected' && intent.problems.length > 0 ? 'refused' : intent.state,
    id: intent.spec.kind === 'place' ? intent.id : null,
    problems: intent.problems,
    legs: intent.legs,
    detail: intent.detail,
    settledBy: intent.settledBy,
    /* What Hyperliquid's own rules did to it — only where they did something (`RXN_VENUE_RULES`). */
    ...(intent.rules ? { rules: intent.rules } : {}),
    /* What became of a priority asked for — only where one was. */
    ...(intent.priority ? { priority: intent.priority } : {}),
  };
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** The words Hyperliquid's TWAP history ends a TWAP with: anything else — running, waiting for its trigger — is live. */
export const TWAP_ENDED: ReadonlySet<string> = new Set(['finished', 'terminated', 'stopped', 'error']);

/**
 * `twapHistory`: every TWAP of the account Hyperliquid remembers, newest first — one entry per change of its status, the
 * newest word kept. The history names a TWAP by its market, side, size, minutes and start, not by its id: the id comes
 * with the answer to `twapOrder` and on the slices' fills (`withTwapIds`).
 */
export function parseTwaps(body: unknown): readonly TwapView[] | null {
  if (!Array.isArray(body)) return null;
  const latest = new Map<string, { view: TwapView; at: number }>();
  for (const raw of body) {
    const entry = record(raw);
    const state = record(entry?.state);
    if (!entry || !state || typeof state.coin !== 'string') continue;
    const said = record(entry.status);
    const status = typeof said?.status === 'string' ? said.status : typeof entry.status === 'string' ? entry.status : 'unknown';
    const startedAt = num(state.timestamp) ?? 0;
    const at = num(entry.time) ?? num(said?.time) ?? startedAt;
    const stopPx = num(state.stopPx);
    const view: TwapView = {
      twapId: num(entry.twapId) ?? num(state.twapId),
      coin: state.coin,
      side: state.side === 'B' ? 'long' : 'short',
      size: num(state.sz) ?? 0,
      executed: num(state.executedSz) ?? 0,
      executedUsd: num(state.executedNtl) ?? 0,
      minutes: num(state.minutes) ?? 0,
      reduceOnly: state.reduceOnly === true,
      startedAt,
      status,
      running: status === 'activated',
      live: !TWAP_ENDED.has(status),
      ...(stopPx !== null && stopPx > 0 ? { stopPx } : {}),
    };
    const key = view.twapId !== null ? `id:${view.twapId}` : `${view.coin}|${view.side}|${view.size}|${view.minutes}|${startedAt}`;
    const kept = latest.get(key);
    if (!kept || at > kept.at || (at === kept.at && kept.view.running && !view.running)) latest.set(key, { view, at });
  }
  return [...latest.values()].map((entry) => entry.view).sort((a, b) => b.startedAt - a.startedAt);
}

/** A TWAP this page started: its id from Hyperliquid's answer, and what the history will say of it. */
export type KnownTwap = Readonly<{ twapId: number; coin: string; side: TwapView['side']; size: number; minutes: number; at: number }>;

/**
 * The history's TWAPs with their ids where known: Hyperliquid's own, else the one this page started with the same market,
 * side, size and minutes within a minute of its start, else the id on one of its slices' fills.
 */
export function withTwapIds(twaps: readonly TwapView[], known: readonly KnownTwap[], slices: readonly Readonly<{ twapId: number; coin: string; time: number }>[] = []): readonly TwapView[] {
  const taken = new Set(twaps.map((t) => t.twapId).filter((id): id is number => id !== null));
  return twaps.map((t) => {
    if (t.twapId !== null) return t;
    const mine = known.find((k) => !taken.has(k.twapId) && k.coin === t.coin && k.side === t.side && Math.abs(k.size - t.size) < 1e-9 && k.minutes === t.minutes && Math.abs(k.at - t.startedAt) < 60_000);
    const sliced = mine ? null : slices.find((f) => !taken.has(f.twapId) && f.coin === t.coin && f.time >= t.startedAt && f.time <= t.startedAt + t.minutes * 60_000 + 60_000);
    const id = mine?.twapId ?? sliced?.twapId ?? null;
    if (id === null) return t;
    taken.add(id);
    return { ...t, twapId: id };
  });
}

/** Hyperliquid's answer to a TWAP action: its id when it runs, «success» for a cancel, or its words. */
export function readTwapAnswer(body: unknown): Readonly<{ ok: boolean; twapId: number | null; detail: string | null }> {
  const answer = record(body);
  if (!answer) return { ok: false, twapId: null, detail: 'no answer' };
  if (answer.status !== 'ok') return { ok: false, twapId: null, detail: typeof answer.response === 'string' ? answer.response.slice(0, 200) : 'refused' };
  const status = record(record(answer.response)?.data)?.status;
  if (status === 'success') return { ok: true, twapId: null, detail: null };
  const said = record(status);
  const running = num(record(said?.running)?.twapId);
  if (running !== null) return { ok: true, twapId: running, detail: null };
  if (typeof said?.error === 'string') return { ok: false, twapId: null, detail: said.error.slice(0, 200) };
  return { ok: false, twapId: null, detail: 'unknown status' };
}

export function positionViews(account: PerpAccount, markOf: (coin: string) => number | null): readonly PositionView[] {
  return account.positions
    .filter((p) => p.size !== 0)
    .map((p) => {
      const mark = markOf(p.coin) ?? (p.value !== null && p.size ? Math.abs(p.value / p.size) : null);
      return {
        coin: p.coin,
        side: p.size > 0 ? 'long' : 'short',
        size: Math.abs(p.size),
        entry: p.entry,
        mark,
        value: p.value,
        pnl: p.pnl,
        roe: p.roe,
        liquidation: p.liquidation,
        liquidationDistance: p.liquidation !== null && mark ? Math.abs(mark - p.liquidation) / mark : null,
        margin: p.margin,
        leverage: p.leverage?.value ?? null,
        marginMode: p.leverage ? (p.leverage.type === 'cross' ? 'cross' : 'isolated') : null,
        fundingPaid: p.fundingPaid,
      } satisfies PositionView;
    });
}

/**
 * The position on a market as the tools just read it, for Hyperliquid's own rules (`RunInput.positionOf`): signed coins and
 * its margin; null — nothing held there; undefined — another market, or not read.
 */
export function heldIn(account: PerpAccount | null, coin: string): (asked: string) => VenueHeld | undefined {
  return (asked) => {
    if (!account || asked !== coin) return undefined;
    const p = account.positions.find((x) => x.coin === coin && x.size !== 0);
    return p ? { size: p.size, margin: p.leverage ? (p.leverage.type === 'cross' ? 'cross' : 'isolated') : null } : null;
  };
}

export function orderViews(orders: readonly PerpOrder[]): readonly OrderView[] {
  return orders.map((o) => ({ oid: o.oid, cloid: o.cloid, coin: o.coin, side: o.side, type: o.type, price: o.limitPrice, trigger: o.triggerPrice, size: o.size, reduceOnly: o.reduceOnly, tif: o.tif, positionTpsl: o.positionTpsl }));
}

export type TradeTools = ReturnType<typeof createTradeTools>;

export function createTradeTools(options: ToolsOptions) {
  const io = options.io;
  /* Hyperliquid's own rules (`venueRules`): one gate for the engine and for a TWAP, which goes past the engine. */
  const rules = options.venueGate ?? (options.venueRules ? venueGate({ user: io.user, info: options.gateInfo ?? ((body) => io.info(body)), now: () => io.now() }) : null);
  const engine = options.engine ?? (rules ? new IntentEngine(io, { venue: rules }) : new IntentEngine(io));
  const user = () => io.user.toLowerCase();
  /** Every dex traded: Hyperliquid's own first, then each HIP-3 dex named, once. */
  const dexList = async (): Promise<readonly string[]> => ['', ...new Set((options.dexes ? await options.dexes() : []).filter((dex) => dex !== ''))];
  /* The venue's list of dexes — their indexes number a HIP-3 market's id — read once; a new dex only adds to its end. */
  let listed: Promise<readonly PerpDex[]> | null = null;
  const perpDexs = () =>
    (listed ??= io.info({ type: 'perpDexs' }).then((body) => {
      const dexes = parsePerpDexs(body);
      if (!dexes) throw new Error('dexes');
      return dexes;
    })).catch((error: unknown) => {
      listed = null;
      throw error;
    });

  /* Where the account keeps its margin — read once in a while (a person changes it on Hyperliquid, rarely): an unread mode
     fails the read, never stands for standard. */
  let modeRead: Readonly<{ at: number; mode: Promise<AccountMode> }> | null = null;
  const accountMode = (): Promise<AccountMode> => {
    if (options.mode) return Promise.resolve(options.mode());
    if (!modeRead || io.now() - modeRead.at >= MODE_KEEP_MS) {
      const mode = io.info({ type: 'userAbstraction', user: user() }).then((body) => {
        const parsed = parseAccountMode(body);
        if (!parsed) throw new Error('mode');
        return parsed;
      });
      modeRead = { at: io.now(), mode };
    }
    const kept = modeRead;
    return kept.mode.catch((error: unknown) => {
      if (modeRead === kept) modeRead = null;
      throw error;
    });
  };
  /* Each dex's collateral token — the spot token a unified account's margin there is — learned with its markets. */
  const collateral = new Map<string, number>();
  const learnCollateral = (dex: string, body: unknown) => {
    const token = parseCollateralToken(body);
    if (token !== null) collateral.set(dex, token);
  };
  const collateralOf = async (dex: string): Promise<number> => {
    const known = collateral.get(dex);
    if (known !== undefined) return known;
    const body = await io.info(dexBody({ type: 'metaAndAssetCtxs' }, dex));
    learnCollateral(dex, body);
    /* Hyperliquid's own perps are margined in USDC; a HIP-3 dex that does not say its token is not guessed. */
    const token = collateral.get(dex) ?? (dex === '' ? USDC_TOKEN : null);
    if (token === null) throw new Error('collateral');
    return token;
  };

  /* One HIP-3 dex's markets, numbered by the venue's list of dexes. A dex that does not answer leaves its markets out — an
     order there is «NO_MARKET», never another id. */
  const dexMarkets = async (name: string): Promise<readonly TradeMarket[]> => {
    const dex = (await perpDexs()).find((d) => d.name === name);
    if (!dex) return [];
    const body = await io.info(marketsBody(dex)).catch(() => null);
    learnCollateral(dex.name, body);
    return parseDexMarkets(body, dex) ?? [];
  };

  const reads: TradeReads = {
    async markets(only?: string) {
      /* A way out on a HIP-3 dex reads that dex alone; one on Hyperliquid's own perps, no list of dexes at all. */
      if (only !== undefined && only !== '') return dexMarkets(only);
      const main = await io.info({ type: 'metaAndAssetCtxs' });
      const markets = parseMarkets(main);
      if (!markets) throw new Error('markets');
      learnCollateral('', main);
      if (only === '') return markets;
      const others = (await dexList()).filter((dex) => dex !== '');
      if (others.length === 0) return markets;
      const more = await Promise.all(others.map((name) => dexMarkets(name)));
      return [...markets, ...more.flat()];
    },
    /** A dex's account as an order is weighed against it: for a unified account, with its collateral token in spot. */
    async account(dex = '') {
      const unified = (await accountMode()) === 'unified';
      const [body, spotBody, token] = await Promise.all([
        io.info(dexBody({ type: 'clearinghouseState', user: user() }, dex)),
        unified ? io.info({ type: 'spotClearinghouseState', user: user() }) : Promise.resolve(null),
        unified ? collateralOf(dex) : Promise.resolve(USDC_TOKEN),
      ]);
      const account = parseAccount(body);
      if (!account) throw new Error('account');
      const time = num(record(body)?.time);
      if (time !== null) engine.observeVenueTime(time);
      if (!unified) return account;
      /* The money of a unified account is in spot: a spot answer not in Hyperliquid's shape is unknown, never zero. */
      const spot = parseSpot(spotBody);
      if (!spot) throw new Error('spot');
      return unifiedDex(account, spot, token);
    },
    async orders(dex = '') {
      const orders = parseOpenOrders(await io.info(dexBody({ type: 'frontendOpenOrders', user: user() }, dex)));
      if (!orders) throw new Error('orders');
      /* An outcome market's resting orders (`#…`, HIP-4) are listed beside the perps': not perps — `cancelOutcome` takes them. */
      return orders.filter((o) => !OUTCOME_COIN.test(o.coin));
    },
    async book(coin) {
      return parseBook(await io.info({ type: 'l2Book', coin }));
    },
    async twaps() {
      return parseTwaps(await io.info({ type: 'twapHistory', user: user() })) ?? [];
    },
    async outcomeHoldings() {
      const holdings = parseOutcomeHoldings(await io.info({ type: 'spotClearinghouseState', user: user() }));
      if (!holdings) throw new Error('spot');
      return holdings;
    },
    ...options.reads,
  };

  const standing = async (): Promise<BuilderStanding> => (options.builder ? await options.builder() : null);
  const rates = async (): Promise<QuoteRates & Readonly<{ standing: BuilderStanding }>> => {
    const [own, builder] = await Promise.all([options.rates ? options.rates() : { taker: null, maker: null }, standing()]);
    return { taker: own.taker, maker: own.maker, builderRides: builderRides(builder), standing: builder };
  };

  const marketIn = (markets: readonly TradeMarket[], coin: string) => markets.find((m) => m.coin === coin) ?? null;

  /** How long a read of a position stands for a step out, ms: a chase's steps a second apart read it once. */
  const POSITION_MS = 1_000;
  /** How long a read of a dex's orders stands for a step out, ms — a fresh read of the side's orders five seconds old at most. */
  const ORDERS_MS = 5_000;
  /** When every dex was last swept at the day's loss, and the dexes that held a position or an order then. */
  let sweptAll = -Infinity;
  /** When the day's loss was last swept: a gap longer than a sweep's pace begins a new day's loss — every dex read again. */
  let sweptLast = -Infinity;
  /** Exits taken off at the day's loss and not placed again yet, reduce-only: the next sweep places them first. */
  const unplaced = new Map<number, { market: TradeMarket; order: PerpOrder; size: number }>();
  const sweptBusy = new Set<string>();
  /** How often the day's sweep reads every dex — between, only those that held something. */
  const SWEEP_ALL_MS = 5 * 60_000;
  /** How long a room of none — nothing held on the side that closes — stands before the venue is asked again, ms. */
  const NO_ROOM_MS = 3_000;
  const positionsRead = new Map<string, Readonly<{ at: number; account: PerpAccount }>>();
  const ordersRead = new Map<string, Readonly<{ at: number; orders: readonly PerpOrder[] }>>();
  const noRoom = new Map<string, number>();

  /**
   * The room a step on `side` of `coin` has while the day is stopped — only toward nothing, as the venue holds the
   * account (`deskExitRoom`): read fresh from Hyperliquid, never a page's reads — the position at most a second old, the
   * orders at most five. `held` — whether the position is on the side the step closes: none there, there is no room, and
   * no order is read (a room of none stands `NO_ROOM_MS`). On the side that closes, the room is the position less every
   * order of that side not reduce-only — a limit or a stop that could close it and turn it over — and, while any such
   * stands, less the reduce-only limits of the side too, which would take the position first. Reduce-only orders alone
   * never take room: none of them can turn the position over. Throws when a read fails.
   */
  async function exitRoom(coin: string, side: 'buy' | 'sell'): Promise<Readonly<{ room: number; held: boolean }>> {
    const key = `${coin}|${side}`;
    const now = io.now();
    const none = noRoom.get(key);
    if (none !== undefined && now - none < NO_ROOM_MS) return { room: 0, held: false };
    const dex = dexOfCoin(coin);
    let seen = positionsRead.get(dex);
    if (!seen || now - seen.at >= POSITION_MS) {
      const account = parseAccount(await io.info(dexBody({ type: 'clearinghouseState', user: user() }, dex)));
      if (!account) throw new Error('exit room');
      seen = { at: io.now(), account };
      positionsRead.set(dex, seen);
    }
    const position = seen.account.positions.find((p) => p.coin === coin)?.size ?? 0;
    if (deskExitRoom({ side, position, resting: 0 }) <= 0) {
      noRoom.set(key, now);
      return { room: 0, held: false };
    }
    noRoom.delete(key);
    let listed = ordersRead.get(dex);
    if (!listed || now - listed.at >= ORDERS_MS) {
      const orders = parseOpenOrders(await io.info(dexBody({ type: 'frontendOpenOrders', user: user() }, dex)));
      if (!orders) throw new Error('exit room');
      listed = { at: io.now(), orders };
      ordersRead.set(dex, listed);
    }
    const mine = listed.orders.filter((o) => o.coin === coin && o.side === side);
    const opening = mine.filter((o) => !o.reduceOnly).reduce((sum, o) => sum + o.size, 0);
    const exits = mine.filter((o) => o.reduceOnly && o.triggerPrice === null).reduce((sum, o) => sum + o.size, 0);
    return { room: deskExitRoom({ side, position, resting: opening > 0 ? opening + exits : 0 }), held: true };
  }

  /**
   * A step's own fill moved the position: the next step reads it again. The orders are kept their five seconds — a step
   * at the market rests nothing, and a chase's own order is reduce-only while the day is stopped: it takes no room alone.
   */
  const exitMoved = (coin: string): void => {
    positionsRead.delete(dexOfCoin(coin));
  };
  /**
   * A market the venue delisted, from its dex's own answer: only a close of a position the venue still holds there names
   * it (`closePosition`) — no list of markets holds it, and nothing opens on it. Null where the venue does not name it so.
   */
  const delistedMarket = async (dex: string, coin: string): Promise<TradeMarket | null> => {
    if (dex === '') return parseMarkets(await io.info({ type: 'metaAndAssetCtxs' }).catch(() => null), { delisted: true })?.find((m) => m.coin === coin && m.delisted) ?? null;
    const listed = (await perpDexs()).find((d) => d.name === dex);
    if (!listed) return null;
    return parseDexMarkets(await io.info(marketsBody(listed)).catch(() => null), listed, { delisted: true })?.find((m) => m.coin === coin && m.delisted) ?? null;
  };
  /** Every dex's account (or open orders) read side by side — what positions, orders and «Panic» cover. */
  /* Every dex must answer: a dex that did not would read as «no position» there — an error is said instead. */
  const everyDex = async <T,>(read: (dex: string) => Promise<T>): Promise<readonly Readonly<{ dex: string; value: T }>[]> => {
    const dexes = await dexList();
    return Promise.all(dexes.map(async (dex) => ({ dex, value: await read(dex) })));
  };
  /**
   * The dexes «Panic» goes through: those traded and — where the venue lists few enough dexes to look at each (Hyperliquid
   * lists about a dozen; its testnet hundreds) — every HIP-3 dex where the account holds money, so a position opened
   * elsewhere is never left out.
   */
  const panicDexes = async (): Promise<readonly string[]> => {
    const traded = await dexList();
    const listed = await perpDexs().catch(() => null);
    if (!listed || listed.length > SWEEP_DEXES) return traded;
    const holding = await Promise.all(
      listed
        .filter((dex) => dex.index > 0 && !traded.includes(dex.name))
        .map(async (dex) => {
          const account = await reads.account(dex.name).catch(() => null);
          /* A unified account's dex shows its token in spot as money: what counts is what the dex holds of its own. */
          const own = (account as { unified?: { own: number } } | null)?.unified?.own ?? account?.accountValue ?? 0;
          return account && (own > 0 || account.positions.length > 0) ? dex.name : null;
        }),
    );
    return [...traded, ...holding.filter((name): name is string => name !== null)];
  };
  /** The markets «Panic» closes on a dex: those the tools read, and a dex found holding money read on its own. */
  const marketsFor = async (dex: string): Promise<readonly TradeMarket[]> => {
    const markets = await reads.markets();
    if (dex === '' || markets.some((m) => dexOfCoin(m.coin) === dex)) return markets;
    const listed = (await perpDexs()).find((d) => d.name === dex);
    const more = listed ? ((await io.info(marketsBody(listed)).then((body) => parseDexMarkets(body, listed)).catch(() => null)) ?? []) : [];
    return [...markets, ...more];
  };
  const ticketMarket = (m: PerpMarket): TicketMarket => ({ asset: m.asset, coin: m.coin, szDecimals: m.szDecimals });
  const midOfMarket = (m: PerpMarket) => m.mid ?? m.mark;

  /* The day so far: a fill of RXN's own changes it, so the next order that opens reads its new fills first. */
  const day = createDay({
    info: (body) => io.info(body),
    user,
    now: () => io.now(),
    limit: options.dayLimit,
    offset: options.dayOffset,
    /* Before a check that counts the day: the dexes where the account holds positions, wherever they were opened — a
       stop that filled on another dex moved the day. Only their positions (weight 2), never a unified account's spot. */
    look: async (dex) => {
      const account = parseAccount(await io.info(dexBody({ type: 'clearinghouseState', user: user() }, dex)));
      if (!account) throw new Error('account');
      return heldKey(account);
    },
    /* Where a position may be: the dexes traded and — where the venue lists few enough to look at each — every dex it lists. */
    dexes: async () => {
      const listed = await perpDexs().catch(() => null);
      const every = listed && listed.length <= SWEEP_DEXES ? listed.filter((d) => d.index > 0).map((d) => d.name) : [];
      return [...new Set([...(await dexList()), ...every])];
    },
    seen: options.daySeen,
    fills: options.dayFills,
    quiet: options.dayQuiet,
  });
  /** One intent through the engine; `heard` — the caller's own ear on its states, beside the page's (`options.listener`). */
  const run = async (spec: IntentSpec, input: RunInput = {}, id?: Cloid, heard?: IntentListener) => {
    const listener = options.listener;
    const both = (i: Intent) => {
      try {
        listener?.(i);
      } finally {
        heard?.(i);
      }
    };
    const intent = await engine.run(spec, input, heard ? both : listener, id);
    if (intent.legs.some((leg) => leg.kind === 'filled')) day.filled(spec.kind === 'place' ? [...new Set(spec.orders.map((o) => dexOfCoin(o.coin)))] : []);
    return intent;
  };

  /**
   * The market's leverage and margin mode set before an order that opens with no position held — sent every time, so
   * the order opens at the leverage quoted even when it was changed elsewhere. With a position held nothing is changed:
   * an order adds at the position's own terms (`heldTerms`), unless the person changes them on purpose (`setLeverage`).
   */
  async function setLeverageOn(market: PerpMarket, leverage: number, margin: 'isolated' | 'cross', account: PerpAccount | null, force = false): Promise<ToolOutcome | null> {
    const held = heldTerms(account, market.coin);
    if (held && !force) return held.leverage === leverage && held.margin === margin ? null : refused(['HELD_TERMS']);
    const outcome = outcomeOf(await run({ kind: 'leverage', asset: market.asset, coin: market.coin, isCross: margin === 'cross', leverage }));
    return outcome.ok ? null : outcome;
  }

  /** The builder an order of this rate carries: RXN's whenever it rides — at 0 on post-only too. */
  const builderOn = (rate: number, builder: BuilderStanding) => (builder && builderRides(builder) ? { address: builder.address, tenthsBps: rate } : null);

  /**
   * A way out — a close, TP and SL, the Guard, the panic's closes — never waits on RXN's fee: refused for the builder (an
   * approval taken back elsewhere, a builder Hyperliquid stopped paying), it goes once more without it — under a new id
   * of the same kind (`id`), when it has one of its own.
   */
  async function exit(spec: Extract<IntentSpec, { kind: 'place' }>, input: RunInput, id?: () => Cloid): Promise<ToolOutcome> {
    const first = outcomeOf(await run(spec, input, id?.()));
    const aboutBuilder = (text: string | null | undefined) => typeof text === 'string' && /builder/i.test(text);
    const refusedForBuilder = spec.builder && (first.problems.includes('BUILDER') || (first.state === 'rejected' && (aboutBuilder(first.detail) || first.legs.some((leg) => leg.kind === 'error' && aboutBuilder(leg.detail)))));
    if (!refusedForBuilder) return onBook(spec, input, first, id);
    const without = { ...spec, builder: null };
    return onBook(without, { ...input, builderApproved: null }, outcomeOf(await run(without, { ...input, builderApproved: null }, id?.())), id);
  }

  /**
   * The ids this page put on closes left on the book under a caller's own kind of id (a grid's): beside the
   * close-on-book tag, what a later close knows as its own fallback to replace. Lower case.
   */
  const bookIds = new Set<string>();
  const ownBook = (cloid: string | null) => cloid !== null && (isBookCloid(cloid) || bookIds.has(cloid.toLowerCase()));

  /**
   * A close Hyperliquid refused at the market for its oracle (`engine/book-close.ts`) goes again at once as a
   * reduce-only limit on its own side of the book — under a new id of the caller's kind, or a close-on-book id. Read
   * first, fresh: the book, the mark, the position and the orders resting there. **One fallback a position**: the one this
   * page left before on that market comes off first (`bookClosePlan`, `replaces`) — not taken off, nothing new goes — and
   * the new one is the larger of the two (`kept`), never larger than the position held now. **One move at a time on a
   * market** within this page (`withBookLock`): a second Close, «Panic» or the autopilot's «Stop all and close» waits and
   * reads what the first left. **Read again right before it goes**: a close-on-book another tab or window left there
   * meanwhile — none goes beside it (`bookAlready`, «waiting»); that read failed — it goes all the same, and says so
   * (`unchecked`). **Within 1 % of the mark** (`BOOK_CLOSE_BAND_BPS`):
   * further, nothing goes and the person is told why. What comes back is that second order's outcome, with what each such
   * close did (`onBook`): `ok` only when all of it filled.
   */
  async function onBook(spec: Extract<IntentSpec, { kind: 'place' }>, input: RunInput, out: ToolOutcome, id?: () => Cloid): Promise<ToolOutcome> {
    if (out.state !== 'confirmed' && out.state !== 'rejected') return out;
    const retries = bookRetries(spec.orders, out.legs);
    if (retries.length === 0) return out;
    return withBookLock(
      retries.map((o) => o.coin),
      () => onBookHeld(spec, input, out, retries, id),
    );
  }

  async function onBookHeld(spec: Extract<IntentSpec, { kind: 'place' }>, input: RunInput, out: ToolOutcome, retries: readonly IntentOrder[], id?: () => Cloid): Promise<ToolOutcome> {
    const dexes = [...new Set(retries.map((o) => dexOfCoin(o.coin)))];
    /* The mark of each dex's markets, a dex «Panic» found holding money read on its own (`marketsFor`): never only those traded here. */
    const [tops, marked, accounts, listed] = await Promise.all([
      Promise.all(retries.map((o) => reads.book(o.coin).then((b) => (b ? { bid: b.bids[0]?.price ?? null, ask: b.asks[0]?.price ?? null } : null), () => null))),
      Promise.all(dexes.map((dex) => marketsFor(dex).catch(() => null))),
      Promise.all(dexes.map((dex) => reads.account(dex).catch(() => null))),
      Promise.all(dexes.map((dex) => reads.orders(dex).catch(() => null))),
    ]);
    const said: BookClose[] = [];
    const plans: { order: IntentOrder; replaces: readonly BookResting[]; kept: string | null; asked: string }[] = [];
    retries.forEach((o, at) => {
      const d = dexes.indexOf(dexOfCoin(o.coin));
      const account = accounts[d];
      const orders = listed[d];
      /* Without the position and the orders resting there, a fallback left before could stand beside a new one: nothing goes. */
      const known = account && orders;
      const position = account?.positions.find((p) => p.coin === o.coin);
      const markets = marked[d];
      const plan = bookClosePlan({
        refused: o,
        top: known ? (tops[at] ?? null) : null,
        /* The market's own mark; its markets not read — the one the position itself is valued at (`heldMark`). */
        mark: (markets ? marketIn(markets, o.coin)?.mark : null) ?? heldMark(position),
        held: position?.size ?? 0,
        resting: (orders ?? []).filter((x) => x.coin === o.coin).map(restingOf),
        own: ownBook,
      });
      if (plan.kind === 'order') plans.push({ ...plan, asked: o.size });
      /* Nothing held on that side any more: closed meanwhile — nothing to leave on the book, and Hyperliquid's refusal stands. */
      else if (plan.why !== 'held') said.push(bookCloseNone(o, plan));
    });
    /* Every fallback left before comes off first, in one action; not answered — none of those markets gets another. */
    const off = plans.flatMap((p) => p.replaces.map((r) => ({ p, r })));
    let blocked = new Set<string>();
    if (off.length > 0) {
      const byCloid = off.filter(({ r }) => r.cloid !== null && isCloid(r.cloid.toLowerCase()));
      const byOid = off.filter((x) => !byCloid.includes(x));
      const runs = [
        ...(byCloid.length ? [run({ kind: 'cancel', by: 'cloid', cancels: byCloid.map(({ p, r }) => ({ asset: p.order.asset, coin: p.order.coin, cloid: r.cloid!.toLowerCase() as Cloid })) })] : []),
        ...(byOid.length ? [run({ kind: 'cancel', by: 'oid', cancels: byOid.map(({ p, r }) => ({ asset: p.order.asset, coin: p.order.coin, oid: r.oid })) })] : []),
      ];
      const cancelled = (await Promise.all(runs)).map(outcomeOf);
      /* Off the book only by Hyperliquid's word on each (`bookCleared`): an action it refused whole took nothing off. */
      if (cancelled.some((c) => !bookCleared(c))) blocked = new Set(off.map(({ p }) => p.order.coin));
    }
    for (const p of plans) if (blocked.has(p.order.coin)) said.push({ coin: p.order.coin, size: p.order.size, price: p.order.price, filled: 0, state: 'refused', detail: 'the fallback left on the book before could not be taken off', replaced: 0 });
    /*
     * The orders read once more, right before the new limits go: another tab or window may have left its own close on the
     * book since the first read. One there — none goes beside it. Not read — it goes all the same, and its line says the
     * orders were not read again (`unchecked`): the one left before is off by now, and a position never keeps less of a
     * way out than it had. Reduce-only, it never closes more than is held, even beside another tab's.
     */
    const ready = plans.filter((p) => !blocked.has(p.order.coin));
    const again = ready.length > 0 ? await Promise.all(dexes.map((dex) => (ready.some((p) => dexOfCoin(p.order.coin) === dex) ? reads.orders(dex).catch(() => null) : Promise.resolve([])))) : [];
    const unchecked = new Set<string>();
    const going = ready.filter((p) => {
      const now = again[dexes.indexOf(dexOfCoin(p.order.coin))];
      if (now === null || now === undefined) {
        unchecked.add(p.order.coin);
        return true;
      }
      const there = bookAlready({ isBuy: p.order.isBuy, resting: now.filter((x) => x.coin === p.order.coin).map(restingOf), gone: p.replaces.map((r) => r.oid), own: ownBook });
      if (there) said.push({ coin: p.order.coin, size: String(there.size), price: null, filled: 0, state: 'waiting', detail: null });
      return there === null;
    });
    if (going.length === 0) return { ...out, ok: false, onBook: said };
    const orders = going.map((p) => p.order);
    const name = (id ?? bookCloseId)();
    if (id) bookIds.add(legCloid(name, 0).toLowerCase());
    const placed = outcomeOf(await run({ kind: 'place', orders, grouping: 'na', builder: spec.builder }, input, name));
    const answered = placed.state === 'confirmed' || placed.state === 'rejected';
    const went = going.map((p, at) => ({ ...bookCloseOf(p.order, placed.legs[at], answered), ...(p.replaces.length ? { replaced: p.replaces.length } : {}), ...(p.kept !== null ? { asked: p.asked } : {}), ...(unchecked.has(p.order.coin) ? { unchecked: true as const } : {}) }));
    const all = [...went, ...said];
    return { ...placed, ok: placed.state === 'confirmed' && all.every((b) => b.state === 'filled'), onBook: all };
  }

  const done: ToolOutcome = { ok: true, state: 'confirmed', id: null, problems: [], legs: [{ kind: 'success' }], detail: null };

  /** Resting orders on outcome markets (HIP-4) cancelled by Hyperliquid's ids in one action — a way out, never stopped. */
  async function cancelOutcomes(requests: readonly Readonly<{ outcome: number; side: 0 | 1; oid: number }>[]): Promise<ToolOutcome> {
    if (requests.length === 0) return done;
    return outcomeOf(await run({ kind: 'cancel', by: 'oid', cancels: requests.map((r) => ({ asset: outcomeAsset(r.outcome, r.side), coin: outcomeCoin(r.outcome, r.side), oid: r.oid })) }));
  }

  /**
   * `goes` — which of the position's own exits of the kinds set (`exits.ts`) come off: all, the one a move replaces, or
   * none. With `ladder` the exits are its rungs, each a share of the position, in place of one TP or SL on all of it.
   */
  async function positionTpsl(request: PositionTpslRequest, goes: (order: PerpOrder) => boolean = () => true, ladder: ExitLadderRequest | null = null): Promise<ToolOutcome> {
    const dex = dexOfCoin(request.coin);
    /* A way out reads its own dex's markets alone (`TradeReads.markets`). */
    const [markets, account, orders, rate] = await Promise.all([reads.markets(dex), reads.account(dex), reads.orders(dex), rates()]);
    const market = marketIn(markets, request.coin);
    const position = account.positions.find((p) => p.coin === request.coin && p.size !== 0);
    if (!market) return refused(['NO_MARKET']);
    if (!position) return refused(['NO_POSITION']);
    const long = position.size > 0;
    /* A trigger fires on the mark; the page sees the book's middle too — on the wrong side of either, it would fire at once. */
    const prices = [midOfMarket(market), market.mark].filter((p): p is number => typeof p === 'number' && p > 0);
    const stops = ladder ? (ladder.kind === 'sl' ? ladder.rungs.map((r) => r.price) : []) : request.sl ? [request.sl] : [];
    if (request.tp && prices.some((p) => (long ? request.tp! <= p : request.tp! >= p))) return refused(['TP_SIDE']);
    if (request.sl && prices.some((p) => (long ? request.sl! >= p : request.sl! <= p))) return refused(['SL_SIDE']);
    if (position.liquidation && stops.some((sl) => (long ? sl <= position.liquidation! : sl >= position.liquidation!))) return refused(['SL_PAST_LIQUIDATION']);
    /* A trade's own ladder cuts the trade's coins, never more than is held; else the whole position. */
    const cut = ladder?.coins != null && ladder.coins > 0 ? Math.sign(position.size) * Math.min(ladder.coins, Math.abs(position.size)) : position.size;
    const laid = ladder ? ladderOrders(ticketMarket(market), cut, ladder.kind, ladder.rungs, prices) : null;
    if (laid?.problem) return refused([laid.problem]);
    const placing = laid ? laid.orders : positionTpslOrders(ticketMarket(market), position.size, request.tp ?? null, request.sl ?? null);
    if (placing.length === 0) return refused(['EMPTY']);
    const mid = midOfMarket(market);
    /* The new exits go first, then the old ones of the same kind are taken off: the position is never left without one.
       A ladder's rungs are parts of the position — sent as orders of their own, under the exits' id all the same. */
    const placed = await exit({ kind: 'place', orders: placing, grouping: laid ? 'na' : 'positionTpsl', builder: builderOn(orderTenthsOn(market), rate.standing) }, { midOf: (coin) => (coin === market.coin ? mid : null), builderApproved: rate.standing?.approvedTenths ?? null }, () => exitId());
    if (placed.state !== 'confirmed') return placed;
    /* What stands now, raw: an exit set a moment ago is among what goes, and only here does the venue name a waiting order's legs.
       The position too: an order that filled meanwhile makes what covered all of it a part. */
    const [body, account2] = await Promise.all([io.info(dexBody({ type: 'frontendOpenOrders', user: user() }, dex)).catch(() => null), reads.account(dex).catch(() => null)]);
    const after = parseOpenOrders(body);
    const legs = waitingLegsOf(body);
    const held = account2 ? (account2.positions.find((p) => p.coin === request.coin && p.size !== 0) ?? null) : position;
    const ours = placed.id as Cloid | null;
    const listed = (at: number) => after !== null && ours !== null && after.some((o) => o.cloid === legCloid(ours, at));
    /* Hyperliquid's answer says of each leg; found by asking after a silence, a leg not found only «waits»: the list decides. */
    const stood = (at: number) => placed.legs[at] !== undefined && placed.legs[at].kind !== 'error' && (placed.settledBy !== 'status' || placed.legs[at].kind !== 'waiting' || listed(at));
    /* Only of a kind whose new exits all stand: a leg refused or not seen leaves the old ones of its kind where they are —
       a ladder with a rung missing never takes away what covered the whole position. */
    const ofKind = (kind: ExitKind) => placing.map((order, at) => ({ order, at })).filter(({ order }) => 'trigger' in order.kind && order.kind.trigger.tpsl === kind);
    const stands = (kind: ExitKind) => ofKind(kind).length > 0 && ofKind(kind).every(({ at }) => stood(at));
    const unseen = placing.some((_, at) => placed.legs[at]?.kind !== 'error' && !stood(at));
    const said = unseen ? { ...placed, ok: false, problems: [...placed.problems, 'NEW_EXIT_UNSEEN'] } : placed;
    /* Hyperliquid has closed the position meanwhile: it took its exits off too. */
    if (!held) return said;
    /* Older than ours, or there before it: a newer one is another tab's or an agent's, and each taking the other's off would leave none.
       A leg that waited before this place stays, though its order has filled since. */
    const ownTime = after?.find((o) => o.cloid !== null && operationOf(o.cloid) === ours)?.time ?? null;
    const before = new Set(orders.map((o) => o.oid));
    const waited = new Set(waitingLegs(orders).map((o) => o.oid));
    const replaced = (['tp', 'sl'] as const)
      .filter(stands)
      .flatMap((kind) => positionExits(after ?? orders, market.coin, held.size, kind, legs))
      .filter((o) => (o.cloid === null || operationOf(o.cloid) !== ours) && (before.has(o.oid) || (ownTime !== null && o.time < ownTime)) && !waited.has(o.oid))
      .filter(goes);
    if (replaced.length === 0) return said;
    /* A cancel that could not even be signed is a cancel refused: the new exits stand, and the list says what is left. */
    const off = await run({ kind: 'cancel', by: 'oid', cancels: replaced.map((o) => ({ asset: market.asset, coin: market.coin, oid: o.oid })) }).then(outcomeOf, () => null);
    if (off?.ok) return said;
    /* A refused cancel may only mean the old exit is already gone (fired, or taken off by Hyperliquid): the list decides.
       One still listed is said — the nearer of two would fire first. */
    const still = await reads.orders(dex).catch(() => null);
    const left = still === null || replaced.some((o) => still.some((l) => l.oid === o.oid));
    return left ? { ...said, ok: false, problems: [...said.problems, 'OLD_EXIT_LEFT'] } : said;
  }

  /**
   * The account, its orders and its Guards as they stand now — on every dex traded: a HIP-3 position lives on
   * its dex's account, its Guard among that dex's orders.
   */
  async function guardState() {
    const dexes = await dexList();
    const [markets, read, rate] = await Promise.all([
      reads.markets(),
      /* A dex that does not answer is left out whole — its positions and its Guards alike, so nothing there is placed,
         moved or cancelled on half a reading — and named; the others are kept as they answered. */
      Promise.all(dexes.map(async (dex) => ({ dex, both: await Promise.all([reads.account(dex), reads.orders(dex)]).catch(() => null) }))),
      rates(),
    ]);
    const answered = read.filter((r) => r.both !== null).map((r) => ({ dex: r.dex, account: r.both![0], orders: r.both![1] }));
    if (answered.length === 0) throw new Error('account');
    const base = (answered.find((r) => r.dex === '') ?? answered[0]!).account;
    const account: PerpAccount = { ...base, positions: answered.flatMap((r) => r.account.positions) };
    const orders = answered.flatMap((r) => r.orders);
    const unanswered = read.filter((r) => r.both === null).map((r) => r.dex);
    return { markets, account, orders, rate, unanswered, views: guardViews(account, orders, (coin) => marketIn(markets, coin)) };
  }

  /**
   * One step of keeping a Guard: placed as the engine's TP/SL on the whole position under a Guard id, RXN's fee on its
   * fill; moved in place under the same id and resized to the position (Hyperliquid keeps the id and the builder through
   * the move — testnet, 1.11); or cancelled.
   */
  async function guardStep(step: GuardStep, s: Awaited<ReturnType<typeof guardState>>): Promise<ToolOutcome> {
    const market = marketIn(s.markets, step.coin) ?? marketIn(await marketsFor(dexOfCoin(step.coin)), step.coin);
    if (!market) return refused(['NO_MARKET']);
    const mid = midOfMarket(market);
    const midOf = (coin: string) => (coin === market.coin ? mid : null);
    if (step.kind === 'cancel') return outcomeOf(await run({ kind: 'cancel', by: 'oid', cancels: step.oids.map((oid) => ({ asset: market.asset, coin: market.coin, oid })) }));
    const position = s.account.positions.find((p) => p.coin === step.coin && p.size !== 0);
    if (!position) return refused(['NO_POSITION']);
    if (step.kind === 'place') {
      const orders = positionTpslOrders(ticketMarket(market), position.size, null, step.trigger);
      if (orders.length === 0) return refused(['EMPTY']);
      /* RXN's rate on the Guard's fill is a close's on this market: 2 bps, 0.5 bps on HIP-3 in growth mode. */
      return exit({ kind: 'place', orders, grouping: 'positionTpsl', builder: builderOn(orderTenthsOn(market), s.rate.standing) }, { midOf, builderApproved: s.rate.standing?.approvedTenths ?? null }, () => guardId());
    }
    const listed = s.orders.find((o) => o.oid === step.oid);
    const moved = listed ? movedOrder({ ...listed, size: Math.abs(position.size) }, ticketMarket(market), step.trigger) : null;
    if (!moved || !isCloid(step.cloid)) return refused(['NOT_MOVABLE']);
    return outcomeOf(await run({ kind: 'modify', target: step.cloid, order: moved, keepCloid: step.cloid }, { midOf }));
  }

  const api = {
    engine,
    reads,

    /**
     * The quote of an order now — what the ticket shows before the button. Reads the market, the account and the book; with
     * Hyperliquid's own rules (`venueRules`), what they do to it (`rules`) — a refusal first among the problems.
     */
    async quote(request: OrderRequest): Promise<Readonly<{ quote: OrderQuote | null; problems: readonly string[]; rules?: readonly VenueNote[] }>> {
      const markets = await reads.markets();
      const market = marketIn(markets, request.coin);
      if (!market) return { quote: null, problems: ['NO_MARKET'] };
      const [account, rate, book] = await Promise.all([reads.account(dexOfCoin(market.coin)).catch(() => null), rates(), reads.book(request.coin).catch(() => null)]);
      const quote = quoteOrder({ request: atHeldTerms(request, account), market, account, rates: rate, book, maxCostShare: options.maxCostShare, holdHours: options.holdHours });
      const problems = quote.problem ? [quote.problem] : [];
      /* Hyperliquid's own rules said before anything goes (`venueRules`): sent reduce-only, or refused — asked of
         what the ticket would send even beside a problem of its own (`asked`), and a refusal said first: a dex that takes
         nothing from this account refuses the order whatever money is moved there, whatever its size or leverage. */
      const ruled = rules && quote.asked ? await rules({ kind: 'place', orders: quote.asked.orders, grouping: quote.asked.grouping, builder: null }, heldIn(account, market.coin)).catch(() => null) : null;
      if (!ruled) return { quote, problems };
      return { quote, problems: ruled.ok ? problems : ['VENUE_RULE', ...problems], rules: ruled.ok ? ruled.notes : [ruled.note] };
    },

    /**
     * What Hyperliquid's own rules will do to these orders (`venueRules`), asked before they go — nothing is signed:
     * sent as they are, sent reduce-only (with why), or refused. `held` — the position the caller already read (the page's).
     * Null without the rules, and for what only reduces (no read is made for it).
     */
    async venueNotes(orders: readonly IntentOrder[], grouping: Extract<IntentSpec, { kind: 'place' }>['grouping'], held?: VenueKnown): Promise<Readonly<{ ok: boolean; notes: readonly VenueNote[] }> | null> {
      if (!rules || orders.length === 0 || orders.every((o) => o.reduceOnly)) return null;
      const ruled = await rules({ kind: 'place', orders, grouping, builder: null }, held).catch(() => null);
      return ruled ? (ruled.ok ? { ok: true, notes: ruled.notes } : { ok: false, notes: [ruled.note] }) : null;
    },

    /** «I can lose $X at this stop»: the size, the value and what it puts up. */
    async sizeForRisk(input: Readonly<{ coin: string; side: OrderRequest['side']; entry: number; stop: number; risk: number; leverage: number; margin: OrderRequest['margin'] }>) {
      const market = marketIn(await reads.markets(), input.coin);
      if (!market) return null;
      return sizeForRisk({ ...input, market, rates: await rates() });
    },

    /**
     * Place an order — market, limit (GTC, IOC, post-only) or stop — with TP and SL as its bracket. With a position held
     * on the market it adds at that position's leverage and margin mode; with none, the market's leverage is set first —
     * only once the order has passed every check the engine makes before it signs.
     */
    async placeOrder(request: OrderRequest, live?: Readonly<{ market?: TradeMarket; book?: DepthBook | null; priceAgeMs?: number | null; id?: Cloid; exitId?: Cloid; rest?: Readonly<{ bid: number; ask: number }>; own?: OwnRunGate }>): Promise<ToolOutcome & Readonly<{ quote: OrderQuote | null }>> {
      const listed = live?.market ?? marketIn(await reads.markets(), request.coin);
      if (!listed) return { ...refused(['NO_MARKET']), quote: null };
      /* The smart order's Passive, `rest` — the top it was pressed on: a post-only priced here, from that top and
         the very middle the check below reads (the engine's `passivePrice`), so the check never refuses it for a middle a
         moment apart from the book. Without `rest` an order goes at the price it names, as ever. */
      if (live?.rest) {
        if (request.type !== 'limit' || request.tif !== 'Alo') return { ...refused(['NO_PRICE']), quote: null };
        const at = passivePrice(request.side, live.rest.bid, live.rest.ask, midOfMarket(listed), listed.szDecimals);
        if (at === null) return { ...refused(['NO_PRICE']), quote: null };
        request = { ...request, price: at };
      }
      const [account, rate] = await Promise.all([reads.account(dexOfCoin(listed.coin)), rates()]);
      const book = live?.book !== undefined ? live.book : await reads.book(request.coin).catch(() => null);
      const terms = atHeldTerms(request, account);
      const quote = quoteOrder({ request: terms, market: listed, account, rates: rate, book, maxCostShare: options.maxCostShare, holdHours: options.holdHours });
      if (quote.problem || !quote.orders) return { ...refused([quote.problem ?? 'NO_PRICE']), quote };
      /* The positions just read: one changed since last seen (a stop, the Guard, a liquidation filled) moved the day. */
      day.observe(dexOfCoin(listed.coin), heldKey(account));
      /* The day is stopped and the order only closes: it goes as a way out — reduce-only, within the room toward nothing —
         never as an order that could turn the position over once something else has brought it down. */
      if (request.reduceOnly !== true && quote.ticket.opening <= 0) {
        const side = request.side === 'long' ? ('buy' as const) : ('sell' as const);
        const word = gateStep('live', [{ kind: 'perp', coin: listed.coin, side, size: quote.ticket.sizeNumber, price: quote.ticket.entry }]);
        if (word.exitOnly && word.code) {
          const lot = 10 ** -listed.szDecimals;
          const read = await exitRoom(listed.coin, side).catch(() => null);
          if (read === null) return { ...refused(['page:UNREAD']), quote };
          const coins = Math.floor((Math.min(quote.ticket.sizeNumber, read.room) + lot * 1e-6) / lot) * lot;
          /* No room while an order of the side that could turn the position over still stands: said so — the desk makes it
             reduce-only in a moment — never as the day's loss itself. */
          if (!(coins > 0)) return { ...refused([read.held ? 'page:WAIT' : `page:${word.code}`]), quote };
          exitMoved(listed.coin);
          return api.placeOrder({ ...request, reduceOnly: true, size: { coins: Number(wireSize(coins, listed.szDecimals)) } }, live);
        }
      }
      const gate = await day.gated({ opens: quote.ticket.opening > 0 && request.reduceOnly !== true, valueUsd: quote.ticket.sizeNumber * quote.ticket.entry, leverage: quote.leverage, order: { kind: 'perp', coin: listed.coin, side: request.side === 'long' ? ('buy' as const) : ('sell' as const), size: quote.ticket.sizeNumber, price: quote.ticket.entry } });
      if (gate.problems.length > 0) return { ...refused(gate.problems), quote };
      const mid = midOfMarket(listed);
      const spec: IntentSpec = { kind: 'place', orders: quote.orders, grouping: quote.grouping, builder: builderOn(quote.ryntraTenths, rate.standing), ...(request.priority ? { priority: request.priority } : {}) };
      const input: RunInput = {
        midOf: (coin) => (coin === listed.coin ? mid : null),
        required: quote.ticket.opening > 0 ? quote.ticket.total : null,
        available: account.withdrawable,
        liquidationPrice: quote.ticket.liquidationPrice,
        builderApproved: rate.standing?.approvedTenths ?? null,
        priceAgeMs: live?.priceAgeMs ?? null,
        positionOf: heldIn(account, listed.coin),
        ...gateInput(live?.own),
      };
      if (quote.ticket.opening > 0 && !heldTerms(account, listed.coin)) {
        /* Nothing is changed on the account for an order that would be refused anyway. */
        const early = engine.halted ? ['HALTED'] : engine.check(spec, input);
        if (early.length > 0) return { ...refused(early), quote: settledQuote(gate.release, quote) };
        const lever = await setLeverageOn(listed, quote.leverage, terms.margin, account);
        if (lever) return { ...lever, problems: [...lever.problems, 'LEVERAGE'], quote: settledQuote(gate.release, quote) };
      }
      /* A bracket's TP and SL under the exits' id: once its order fills they are the position's, whatever it grows to. */
      /* `id` — the operation id the caller wrote down before the order went (a chase's first order). */
      /* `exitId` — a bracket's id the caller made, still the exits' shape (a market agent's, `lib/agents/tag.ts`). */
      const intent = await run(spec, input, quote.grouping === 'normalTpsl' ? (live?.exitId && isExitCloid(live.exitId) ? live.exitId : exitId()) : live?.id);
      return { ...settled(gate.release, outcomeOf(intent)), ...(live?.own ? { expiresAfter: intent.expiresAfter } : {}), quote };
    },

    /**
     * A trade in an outcome market (HIP-4): buy Yes or No with the dollars named, or sell shares held — the quote
     * of `outcome.ts`, then one order through the engine (its preflight, its id, «never sent twice»), RXN's builder on it
     * as on every market. The quote token and the deployer's fee scale come from the event the page shows (`market`).
     * `id` — the operation id the caller wrote down before the order went (the ladder bot's): asked for by it
     * afterwards, the order is never placed twice.
     */
    async placeOutcome(request: OutcomeRequest, live: Readonly<{ quote: string; feeScale: number | null; book?: DepthBook | null; priceAgeMs?: number | null; id?: Cloid }>): Promise<ToolOutcome & Readonly<{ quote: OutcomeQuote | null }>> {
      if (options.outcomes !== true) return { ...refused(['NOT_ENABLED']), quote: null };
      const side = { outcome: request.outcome, side: request.side, coin: outcomeCoin(request.outcome, request.side), asset: outcomeAsset(request.outcome, request.side), quote: live.quote, feeScale: live.feeScale };
      const [holdings, rate] = await Promise.all([reads.outcomeHoldings(), rates()]);
      const book = live.book !== undefined ? live.book : await reads.book(side.coin).catch(() => null);
      const available = holdings.tokens.get(live.quote) ?? 0;
      const held = holdings.shares.get(side.coin)?.free ?? 0;
      const quote = quoteOutcome({ request, side, book, available, held, builderRides: rate.builderRides, buyFee: options.outcomeBuyFee === true, approvedTenths: rate.standing?.approvedTenths ?? null });
      if (quote.problem || !quote.orders || !quote.price) return { ...refused([quote.problem ?? 'NO_PRICE']), quote };
      const price = Number(quote.price);
      const buying = request.action === 'buy';
      const limited = await day.problems({ opens: buying, valueUsd: quote.notional, leverage: null });
      if (limited.length > 0) return { ...refused(limited), quote };
      const spec: IntentSpec = { kind: 'place', orders: quote.orders, grouping: 'na', builder: builderOn(quote.ryntraTenths, rate.standing) };
      const input: RunInput = {
        midOf: (coin) => (coin === side.coin ? price : null),
        required: buying ? quote.total : null,
        available: buying ? available : null,
        builderApproved: rate.standing?.approvedTenths ?? null,
        priceAgeMs: live.priceAgeMs ?? null,
      };
      return { ...outcomeOf(await run(spec, input, live.id)), quote };
    },

    /** Spot: buy or sell a perp's spot pair, cancel a resting spot order — `spot.ts`. */
    ...spotTools({ on: options.spot === true, holdings: () => reads.outcomeHoldings(), book: (coin) => reads.book(coin), rates, spotRates: options.spotRates, dayGate: (action) => day.gated(action), run: (spec, input) => run(spec, input), outcomeOf }),

    /** Cancel a resting order on an outcome market by Hyperliquid's id (HIP-4) — a way out, never stopped. */
    async cancelOutcome(request: Readonly<{ outcome: number; side: 0 | 1; oid: number }>): Promise<ToolOutcome> {
      return cancelOutcomes([request]);
    },

    /** Cancel resting outcome orders in one action — «Panic» takes them all after the perps'. */
    cancelOutcomes,

    /**
     * Cancel an open order by Hyperliquid's id — never stopped by anything, but the Guard: it is turned off with
     * `setGuard` (cancelled alone, the page that keeps it would place it again).
     */
    async cancelOrder(request: CancelRequest): Promise<ToolOutcome> {
      const market = marketIn(await reads.markets(dexOfCoin(request.coin)), request.coin);
      if (!market) return refused(['NO_MARKET']);
      if (isGuardCloid((await reads.orders(dexOfCoin(request.coin)).catch(() => [] as readonly PerpOrder[])).find((o) => o.oid === request.oid)?.cloid)) return refused(['GUARD_ORDER']);
      return outcomeOf(await run({ kind: 'cancel', by: 'oid', cancels: [{ asset: market.asset, coin: market.coin, oid: request.oid }] }));
    },

    /**
     * Move a resting order to a new price — the engine's `movedOrder` in one action: a limit stays maker-only, a TP or SL
     * moves its trigger. Never across the price now (a limit would fill, a trigger would fire), never a stop-loss past
     * the liquidation; an entry stop and a trailing stop do not move in place. A TP or SL on the whole position (listed
     * with no size of its own) is replaced instead: the new one first, then the old one off.
     */
    async modifyOrder(request: ModifyRequest): Promise<ToolOutcome> {
      const dex = dexOfCoin(request.coin);
      const [markets, orders, account] = await Promise.all([reads.markets(), reads.orders(dex), reads.account(dex).catch(() => null)]);
      const market = marketIn(markets, request.coin);
      const order = orders.find((o) => o.oid === request.oid && o.coin === request.coin);
      if (!market) return refused(['NO_MARKET']);
      if (!order) return refused(['NO_ORDER']);
      /* The Guard moves itself, with the liquidation price: a hand that moved it would be undone on the next read. */
      if (isGuardCloid(order.cloid)) return refused(['GUARD_ORDER']);
      const position = account?.positions.find((p) => p.coin === market.coin && p.size !== 0) ?? null;
      const kind = order.type === 'limit' ? 'limit' : order.type === 'takeProfitMarket' || order.type === 'takeProfitLimit' ? 'tp' : 'sl';
      const drop = dropAt({ kind, side: order.side, draft: false }, request.price, { now: midOfMarket(market), mark: market.mark, szDecimals: market.szDecimals, liquidation: position?.liquidation ?? null, positionSide: position ? (position.size > 0 ? 'buy' : 'sell') : null });
      if (drop.problem) return refused([drop.problem]);
      /* A TP or SL on the whole position has no size of its own to move with: it is replaced. A sized one moves in place. */
      if (kind !== 'limit' && order.reduceOnly && !(order.size > 0)) {
        if (!position) return refused(['NO_POSITION']);
        return positionTpsl({ coin: market.coin, tp: kind === 'tp' ? (drop.price ?? request.price) : null, sl: kind === 'sl' ? (drop.price ?? request.price) : null }, (o) => o.oid === order.oid);
      }
      const moved = movedOrder(order, ticketMarket(market), request.price);
      if (!moved) return refused(['NOT_MOVABLE']);
      const keep = order.cloid && isCloid(order.cloid) ? order.cloid : null;
      return outcomeOf(await run({ kind: 'modify', target: keep ?? order.oid, order: moved, keepCloid: keep }, { midOf: (coin) => (coin === market.coin ? midOfMarket(market) : null) }));
    },

    /**
     * Turn a position round: one order at the market for twice the position as Hyperliquid has it now — never the
     * size a page read seconds ago — at its own leverage and margin mode, with every check of an order that opens.
     */
    async flipPosition(request: Readonly<{ coin: string }>, live?: Readonly<{ market?: TradeMarket; book?: DepthBook | null }>): Promise<ToolOutcome & Readonly<{ quote: OrderQuote | null }>> {
      const account = await reads.account(dexOfCoin(request.coin));
      const position = account.positions.find((p) => p.coin === request.coin && p.size !== 0);
      const held = heldTerms(account, request.coin);
      if (!position || !held) return { ...refused(['NO_POSITION']), quote: null };
      return api.placeOrder({ coin: request.coin, side: position.size > 0 ? 'short' : 'long', type: 'market', size: { coins: Math.abs(position.size) * 2 }, leverage: held.leverage, margin: held.margin, reduceOnly: false }, live);
    },

    /**
     * Close a position at the market, whole or a share — and never more than `coins`, and with `side` only a position on
     * that side, against what Hyperliquid holds now: reduce-only, so it can never open the other way. `id` names the
     * close before it goes (a grid writes it down first): one for each try, the builder's refusal tried again.
     */
    async closePosition(request: CloseRequest, id?: () => Cloid): Promise<ToolOutcome> {
      const share = request.share ?? 1;
      if (!(share > 0 && share <= 1)) return refused(['SHARE']);
      if (request.coins !== undefined && !(Number.isFinite(request.coins) && request.coins > 0)) return refused(['SIZE']);
      if (request.side !== undefined && request.side !== 'long' && request.side !== 'short') return refused(['SIDE']);
      /* A way out reads its own dex's markets alone (`TradeReads.markets`): a close on Hyperliquid's own perps reads no list
         of dexes and no other dex, and Hyperliquid's own rules read nothing for it (`venueAsks`). */
      const dex = dexOfCoin(request.coin);
      const [markets, account, rate] = await Promise.all([reads.markets(dex), reads.account(dex), rates()]);
      const position = account.positions.find((p) => p.coin === request.coin && p.size !== 0);
      /* A market its venue delisted is in no list orders are named on; a position the venue still holds there is closed on
         that market's own entry, reduce-only — whether it takes the close is the venue's word. */
      const market = marketIn(markets, request.coin) ?? (position ? await delistedMarket(dex, request.coin) : null);
      if (!market) return refused(['NO_MARKET']);
      if (!position) return refused(['NO_POSITION']);
      if (request.side !== undefined && (position.size > 0 ? 'long' : 'short') !== request.side) return refused(['SIDE']);
      const mid = midOfMarket(market);
      const whole = share === 1 ? position.size : Math.sign(position.size) * Number(wireSize(Math.abs(position.size) * share, market.szDecimals));
      const part = request.coins === undefined || Math.abs(whole) <= request.coins ? whole : Math.sign(whole) * Number(wireSize(request.coins, market.szDecimals));
      const order = mid && part ? closeOrder(ticketMarket(market), part, mid, MARKET_CLOSE_SLIPPAGE) : null;
      if (!order) return refused([mid ? 'SIZE' : 'NO_PRICE']);
      /* A close on a delisted market carries no fee of RXN's: it is the way out of a market that no longer trades, and a
         builder on it only gives the venue one more reason to turn it away. */
      const builder = market.delisted ? null : builderOn(orderTenthsOn(market), rate.standing);
      return exit({ kind: 'place', orders: [order], grouping: 'na', builder }, { midOf: (coin) => (coin === market.coin ? mid : null), builderApproved: builder ? (rate.standing?.approvedTenths ?? null) : null }, id);
    },

    /**
     * TP and SL on the whole position (Hyperliquid's position TP/SL), in place of the ones it had of the same kind — or
     * beside them (`keep`): a bracket's stop put back after a refusal, which must not move an older stop away.
     */
    setPositionTpsl: (request: PositionTpslRequest, options?: Readonly<{ keep?: boolean }>) => positionTpsl(request, options?.keep ? () => false : undefined),

    /**
     * TP or SL in parts: each rung closes its share of the position at its trigger, at the market once it fires.
     * In place of the position's own exits of that kind and of an older ladder — the new one stands first (the rule).
     */
    setExitLadder: (request: ExitLadderRequest) => positionTpsl({ coin: request.coin, tp: null, sl: null }, request.coins != null ? () => false : undefined, request),

    /**
     * A trade's own stop moved to the breakeven of the trade's own average entry: the entry moved by both fees,
     * as `breakeven` counts them, set on that one order in place — no other stop of the position is touched, the
     * position's entry is never read for it. Refused while the price is not past it.
     */
    async breakevenOrder(request: BreakevenOrderRequest): Promise<ToolOutcome> {
      const dex = dexOfCoin(request.coin);
      const [markets, orders, rate] = await Promise.all([reads.markets(dex), reads.orders(dex), rates()]);
      const market = marketIn(markets, request.coin);
      const order = orders.find((o) => o.oid === request.oid && o.coin === request.coin);
      if (!market) return refused(['NO_MARKET']);
      if (!order || !order.reduceOnly || (order.type !== 'stopMarket' && order.type !== 'stopLimit')) return refused(['NO_ORDER']);
      const taker = hyperliquidRateOn(rate.taker !== null && rate.taker > 0 ? rate.taker : HYPERLIQUID_BASE_TAKER_RATE, market);
      const fee = taker + (rate.builderRides ? orderTenthsOn(market) / 100_000 : 0);
      /* A stop that sells closes a long. */
      const sl = breakevenPrice(order.side === 'sell', request.entry, fee, market.szDecimals);
      if (sl === null) return refused(['NO_PRICE']);
      const outcome = await api.modifyOrder({ coin: market.coin, oid: order.oid, price: sl });
      return outcome.state === 'refused' && outcome.problems.includes('FIRES') ? refused(['NOT_IN_PROFIT']) : outcome;
    },

    /**
     * The stop-loss at breakeven: the entry moved by the fee paid to open and the one the stop pays to close, in
     * place of the position's own stop. Refused while the price is not past it — a stop there would fire at once.
     */
    async breakeven(request: Readonly<{ coin: string }>): Promise<ToolOutcome> {
      const dex = dexOfCoin(request.coin);
      const [markets, account, rate] = await Promise.all([reads.markets(dex), reads.account(dex), rates()]);
      const market = marketIn(markets, request.coin);
      const position = account.positions.find((p) => p.coin === request.coin && p.size !== 0);
      if (!market) return refused(['NO_MARKET']);
      if (!position) return refused(['NO_POSITION']);
      const taker = hyperliquidRateOn(rate.taker !== null && rate.taker > 0 ? rate.taker : HYPERLIQUID_BASE_TAKER_RATE, market);
      const fee = taker + (rate.builderRides ? orderTenthsOn(market) / 100_000 : 0);
      const sl = breakevenPrice(position.size > 0, position.entry, fee, market.szDecimals);
      if (sl === null) return refused(['NO_PRICE']);
      const outcome = await positionTpsl({ coin: market.coin, tp: null, sl });
      return outcome.state === 'refused' && outcome.problems[0] === 'SL_SIDE' ? refused(['NOT_IN_PROFIT']) : outcome;
    },

    /**
     * Hyperliquid's trailing stop on the whole position: it lives on Hyperliquid, with this page closed too, and
     * follows the price by `percent` — from `activation` or at once. Reduce-only; Hyperliquid's action has no builder field,
     * so RXN takes nothing on it.
     */
    async placeTrailing(request: TrailingRequest): Promise<ToolOutcome> {
      const dex = dexOfCoin(request.coin);
      const [markets, account] = await Promise.all([reads.markets(dex), reads.account(dex)]);
      const market = marketIn(markets, request.coin);
      const position = account.positions.find((p) => p.coin === request.coin && p.size !== 0);
      if (!market) return refused(['NO_MARKET']);
      if (!position) return refused(['NO_POSITION']);
      const pct = trailingPercent(request.percent);
      if (!pct || request.percent > TRAILING_MAX_PCT) return refused(['NO_TRAIL']);
      const long = position.size > 0;
      const mid = midOfMarket(market);
      const activation = request.activation ?? null;
      /* An activation price behind the price now is reached at once: said, not sent. */
      if (activation !== null && mid && (long ? activation <= mid : activation >= mid)) return refused(['ACTIVATION_SIDE']);
      const spec: IntentSpec = {
        kind: 'trailing',
        asset: market.asset,
        coin: market.coin,
        szDecimals: market.szDecimals,
        isBuy: !long,
        /* A trade's own fill, never more than is held; else the whole position. */
        size: wireSize(request.coins != null && request.coins > 0 ? Math.min(request.coins, Math.abs(position.size)) : Math.abs(position.size), market.szDecimals),
        reduceOnly: true,
        retracementPct: pct,
        activationPx: activation === null ? null : wirePrice(activation, market.szDecimals),
      };
      return outcomeOf(await run(spec, { midOf: (coin) => (coin === market.coin ? mid : null) }));
    },

    /**
     * A scale: the size as a ladder of post-only limits between two prices, in one action — RXN's algorithm rate
     * on each. The margin, the leverage and every check are the ticket's for the whole of it at its average
     * price, before anything is set on the account.
     */
    async placeScale(request: ScaleRequest, live?: Readonly<{ market?: TradeMarket; book?: DepthBook | null }>): Promise<ToolOutcome & Readonly<{ quote: OrderQuote | null; ladder: ScaleLadder | null }>> {
      const listed = live?.market ?? marketIn(await reads.markets(), request.coin);
      if (!listed) return { ...refused(['NO_MARKET']), quote: null, ladder: null };
      const [account, rate] = await Promise.all([reads.account(dexOfCoin(listed.coin)), rates()]);
      const book = live?.book !== undefined ? live.book : await reads.book(request.coin).catch(() => null);
      const outcome = scaleQuote(request, listed, account, rate, book);
      const { quote, ladder } = outcome;
      if (outcome.problem || !quote || !ladder) return { ...refused([outcome.problem ?? 'NO_PRICE']), quote, ladder };
      day.observe(dexOfCoin(listed.coin), heldKey(account));
      /* The day is stopped and the ladder only closes: it goes as a way out — every rung reduce-only, the ladder within the
         room toward nothing — as a person's order does. */
      if (request.reduceOnly !== true && quote.ticket.opening <= 0) {
        const side = request.side === 'long' ? ('buy' as const) : ('sell' as const);
        const word = gateStep('live', [{ kind: 'perp', coin: listed.coin, side, size: quote.ticket.sizeNumber, price: quote.ticket.entry }]);
        if (word.exitOnly && word.code) {
          const lot = 10 ** -listed.szDecimals;
          const read = await exitRoom(listed.coin, side).catch(() => null);
          if (read === null) return { ...refused(['page:UNREAD']), quote, ladder };
          const coins = Math.floor((Math.min(quote.ticket.sizeNumber, read.room) + lot * 1e-6) / lot) * lot;
          if (!(coins > 0)) return { ...refused([read.held ? 'page:WAIT' : `page:${word.code}`]), quote, ladder };
          return api.placeScale({ ...request, reduceOnly: true, size: { coins: Number(wireSize(coins, listed.szDecimals)) } }, live);
        }
      }
      /* Every rung is an order of its own, each a trade it may come to: the page's gate weighs the ladder whole. */
      const gate = await day.gated({ opens: quote.ticket.opening > 0 && request.reduceOnly !== true, valueUsd: quote.ticket.sizeNumber * quote.ticket.entry, leverage: quote.leverage, orders: ladder.rungs.map((rung) => ({ kind: 'perp' as const, coin: listed.coin, side: request.side === 'long' ? ('buy' as const) : ('sell' as const), size: Number(rung.size), price: Number(rung.price) })) });
      if (gate.problems.length > 0) return { ...refused(gate.problems), quote, ladder };
      const orders = scaleOrders(ladder, { side: request.side, reduceOnly: request.reduceOnly === true }, ticketMarket(listed));
      const mid = midOfMarket(listed);
      const terms = atHeldTerms({ coin: request.coin, side: request.side, type: 'limit', tif: 'Alo', size: { coins: 1 }, leverage: request.leverage, margin: request.margin, reduceOnly: request.reduceOnly, algo: true }, account);
      const spec: IntentSpec = { kind: 'place', orders, grouping: 'na', builder: builderOn(quote.ryntraTenths, rate.standing) };
      const input: RunInput = {
        midOf: (coin) => (coin === listed.coin ? mid : null),
        required: quote.ticket.opening > 0 ? quote.ticket.total : null,
        available: account.withdrawable,
        liquidationPrice: quote.ticket.liquidationPrice,
        builderApproved: rate.standing?.approvedTenths ?? null,
        positionOf: heldIn(account, listed.coin),
      };
      if (quote.ticket.opening > 0 && !heldTerms(account, listed.coin)) {
        const early = engine.halted ? ['HALTED'] : engine.check(spec, input);
        if (early.length > 0) return { ...refused(early), quote: settledQuote(gate.release, quote), ladder };
        const lever = await setLeverageOn(listed, quote.leverage, terms.margin, account);
        if (lever) return { ...lever, problems: [...lever.problems, 'LEVERAGE'], quote: settledQuote(gate.release, quote), ladder };
      }
      /* The ticket's DCA orders: each rung with the trade's take-profit and stop of its own size, in an action of
         its own (`normalTpsl` ties one order to its legs) — so a rung that fills is guarded on Hyperliquid, with this page
         closed and the entry taken off. The rungs go in their order; a refusal stops the rest, and what went stands guarded. */
      const exits = request.exits ?? null;
      if (exits && !request.reduceOnly && (exits.tp !== null || exits.sl !== null)) {
        const long = request.side === 'long';
        for (const rung of ladder.rungs) {
          const px = Number(rung.price);
          if (exits.tp !== null && (long ? exits.tp <= px : exits.tp >= px)) return { ...refused(['TP_SIDE']), quote: settledQuote(gate.release, quote), ladder };
          if (exits.sl !== null && (long ? exits.sl >= px : exits.sl <= px)) return { ...refused(['SL_SIDE']), quote: settledQuote(gate.release, quote), ladder };
        }
        const went: ToolOutcome[] = [];
        for (const rung of ladder.rungs) {
          const bracket = ticketOrders({ side: request.side, type: 'limit', tif: 'Alo', stopMarket: true, limitPrice: Number(rung.price), triggerPrice: null, tp: exits.tp, sl: exits.sl, reduceOnly: false }, { size: rung.size }, ticketMarket(listed), mid ?? Number(rung.price));
          const one = outcomeOf(await run({ ...spec, orders: bracket.orders, grouping: bracket.grouping }, input, scaleOperation() as Cloid));
          went.push(one);
          if (!one.ok) break;
        }
        const last = went[went.length - 1]!;
        const ok = went.length === ladder.rungs.length && went.every((o) => o.ok);
        /* No rung signed: nothing of the ladder is on its way. */
        if (went.every((o) => o.state === 'refused')) gate.release();
        /* One answer for the ladder: each rung's own leg (its first), in the rungs' order; the first rung's id. */
        return { ...last, ok, id: went[0]?.id ?? null, legs: went.map((o) => o.legs[0] ?? ({ kind: 'waiting' } as const)), problems: went.flatMap((o) => o.problems), detail: went.find((o) => !o.ok)?.detail ?? last.detail, quote, ladder };
      }
      // The ladder's id names it a scale's (`lib/algo-tags.ts`), so its fills can be counted apart on a results card.
      return { ...settled(gate.release, outcomeOf(await run(spec, input, scaleOperation() as Cloid))), quote, ladder };
    },

    /**
     * One order of an algorithm (a chase's), with no reads but the list of markets: post-only to rest — RXN's
     * algorithm rate on it — or immediate-or-cancel to take what is left, at the rate of an order that takes. The caller
     * sized it from an order already checked whole (`placeOrder`); the engine's preflight still checks the tick, the lot,
     * the $10 and the panic. `id` — the operation id, when the caller keeps it before the order goes (a chase does).
     */
    async algoOrder(request: AlgoOrderRequest, id?: Cloid, own?: OwnRunGate): Promise<ToolOutcome> {
      const market = marketIn(await reads.markets(), request.coin);
      if (!market) return refused(['NO_MARKET']);
      /* A chase's step: what moved is read at its pace (`DAY_MOVED_MS`) — a chase filling in parts moves the day every second.
         A step (`step`) is no new order to the page's gate — it weighed the algorithm as it began — but a day lost stops it. */
      const gate = await day.gated({ opens: !request.reduceOnly, valueUsd: Number(request.price) * Number(request.size), order: { kind: 'perp', coin: market.coin, side: request.side === 'long' ? ('buy' as const) : ('sell' as const), size: Number(request.size), price: Number(request.price) }, step: request.step === true }, dexOfCoin(market.coin), true);
      if (gate.problems.length > 0) return refused(gate.problems);
      /* The day is stopped: every step goes only as a way out — one sent reduce-only too, which the day's check never
         asks — reduce-only, so the venue never lets it turn the position over, and no more than the room toward nothing as
         the venue holds it now (`exitRoom`): read fresh here, never the page's view of a moment ago. */
      const side = request.side === 'long' ? ('buy' as const) : ('sell' as const);
      const asked = request.step === true && request.reduceOnly ? gateStep('live', [{ kind: 'perp', coin: market.coin, side, size: Number(request.size), price: Number(request.price) }]) : null;
      const exitOnly = gate.exitOnly ?? (asked?.exitOnly && asked.code ? { code: asked.code } : null);
      let size = request.size;
      let reduceOnly = request.reduceOnly;
      if (exitOnly) {
        const lot = 10 ** -market.szDecimals;
        const read = await exitRoom(market.coin, side).catch(() => null);
        /* The account could not be read: a moment's wait, tried again — never a step's end. */
        if (read === null) return refused(['page:UNREAD'], 'WAIT');
        const coins = Math.floor((Math.min(Number(request.size), read.room) + lot * 1e-6) / lot) * lot;
        /* No room while orders stand on the side (the desk takes off those that could open in a moment, or the person
           does): a wait, tried again — never the end of a run out. Nothing held on the side: none to take. */
        if (!(coins > 0)) return read.held ? refused(['page:UNREAD'], 'WAIT') : refused([`page:${exitOnly.code}`]);
        exitMoved(market.coin);
        size = wireSize(coins, market.szDecimals);
        reduceOnly = true;
      }
      const rate = await rates();
      const isBuy = request.side === 'long';
      const order = { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy, price: request.price, size, reduceOnly, kind: { limit: { tif: request.tif } } };
      const tenths = request.tif === 'Alo' ? algoPassiveTenths(market.growth === true) : orderTenthsOn(market);
      const mid = midOfMarket(market);
      const intent = await run({ kind: 'place', orders: [order], grouping: 'na', builder: builderOn(tenths, rate.standing) }, { midOf: (coin) => (coin === market.coin ? mid : null), builderApproved: rate.standing?.approvedTenths ?? null, ...gateInput(own) }, id);
      const outcome = settled(gate.release, outcomeOf(intent));
      return own ? { ...outcome, expiresAfter: intent.expiresAfter } : outcome;
    },

    /**
     * A grid's orders in one action, under the operation id the grid made and wrote down before it goes
     * (`gridOperation` — the grid's tag in every leg's id): post-only limits at its lines, RXN's algorithm rate on each
     *; the ones that close, reduce-only. The grid sized them (`grid.ts`) and checked the account whole when
     * it began; the engine's preflight still checks the tick, the lot, the $10 and the panic. A batch of n orders is n of
     * Hyperliquid's requests. `first` — the first batch of a grid that has placed nothing yet: «Start grid» is the person's
     * act, so the day limit reads what moved before it, as before an order the person sends; every batch after it is an
     * algorithm's step. `signing` — told once the action is signed and before it goes, with what Hyperliquid's own rules
     * did to it (empty — nothing): the orders they left out are not among its legs, so the grid writes each id
     * down under the order that goes with it before it can be filled.
     */
    async placeGridOrders(request: Readonly<{ coin: string; orders: readonly Readonly<{ side: 'buy' | 'sell'; price: number; size: number; reduceOnly: boolean }>[]; first?: boolean }>, id: Cloid, signing?: (rules: readonly VenueNote[]) => void): Promise<ToolOutcome> {
      const market = marketIn(await reads.markets(), request.coin);
      if (!market) return refused(['NO_MARKET']);
      if (request.orders.length === 0 || request.orders.length > 40) return refused(['NO_AMOUNT']);
      /* The grid sends its closing orders alone when the day stops its opening ones (`grid-store.ts`): those always go. */
      const opening = request.orders.filter((o) => !o.reduceOnly);
      /* A grid's batch is an algorithm's step, read at its pace (`DAY_MOVED_MS`) — but its first: the person began it now. */
      /* Each order of the batch that opens is weighed by the page's gate: a trade it may come to, its side's coins together. */
      const gate = await day.gated({ opens: opening.length > 0, valueUsd: opening.reduce((sum, o) => sum + o.price * o.size, 0), orders: opening.map((o) => ({ kind: 'perp' as const, coin: market.coin, side: o.side, size: o.size, price: o.price })) }, dexOfCoin(market.coin), request.first !== true);
      if (gate.problems.length > 0) return refused(gate.problems);
      const rate = await rates();
      const orders = request.orders.map((o) => ({ asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy: o.side === 'buy', price: wirePrice(o.price, market.szDecimals), size: wireSize(o.size, market.szDecimals), reduceOnly: o.reduceOnly, kind: { limit: { tif: 'Alo' as const } } }));
      const mid = midOfMarket(market);
      const heard = signing ? (intent: Intent) => void (intent.state === 'signed' && intent.id === id && signing(intent.rules ?? [])) : undefined;
      return settled(gate.release, outcomeOf(await run({ kind: 'place', orders, grouping: 'na', builder: builderOn(algoPassiveTenths(market.growth === true), rate.standing) }, { midOf: (coin) => (coin === market.coin ? mid : null), builderApproved: rate.standing?.approvedTenths ?? null }, id, heard)));
    },

    /** The account's fills since a moment (`userFillsByTime`), oldest first, each with Hyperliquid's fee and the builder's; null when not read. */
    async fillsSince(from: number): Promise<readonly PerpFill[] | null> {
      const fills = parseFills(await io.info({ type: 'userFillsByTime', user: user(), startTime: Math.floor(from), aggregateByTime: false }).catch(() => null));
      return fills ? [...fills].sort((a, b) => a.time - b.time) : null;
    },

    /**
     * The fills of some orders of the page's own by their ids since a moment (`userFillsByTime`), on every perp dex — a
     * HIP-3 market's too — summed by the engine (`run-fills.ts`); null when not read.
     */
    async runFillsSince(from: number, cloids: readonly string[]): Promise<RunFills | null> {
      const fills = parseRunFills(await io.info({ type: 'userFillsByTime', user: user(), startTime: Math.floor(from), aggregateByTime: false }).catch(() => null), cloids);
      return fills ? runFills(fills) : null;
    },

    /** What the account paid or received in funding since a moment, each hour of each market (`userFunding`); null when not read. */
    async fundingSince(from: number): Promise<readonly OwnFunding[] | null> {
      return parseUserFunding(await io.info({ type: 'userFunding', user: user(), startTime: Math.floor(from) }).catch(() => null));
    },

    /**
     * Every open order of a market in one action — but the Guard, and with `keepExits` the TP, SL and trailing stops that
     * guard a position held there (the engine's «Cancel all» scope). With `only`, of those just the orders named: what a
     * question showed, never one placed since it was asked. A way out: never stopped.
     */
    async cancelMarketOrders(request: Readonly<{ coin: string; keepExits: boolean; only?: readonly number[] }>): Promise<ToolOutcome> {
      const dex = dexOfCoin(request.coin);
      const [markets, orders, account] = await Promise.all([reads.markets(), reads.orders(dex), reads.account(dex).catch(() => null)]);
      const market = marketIn(markets, request.coin);
      if (!market) return refused(['NO_MARKET']);
      const mine = orders.filter((o) => o.coin === market.coin && !isGuardCloid(o.cloid));
      const scope = request.keepExits ? cancelAllScope(mine, positionsOrUnread(account?.positions ?? null, mine)).cancels : mine;
      const named = request.only ? new Set(request.only) : null;
      const going = named ? scope.filter((o) => named.has(o.oid)) : scope;
      if (going.length === 0) return done;
      return outcomeOf(await run({ kind: 'cancel', by: 'oid', cancels: going.map((o) => ({ asset: market.asset, coin: market.coin, oid: o.oid })) }));
    },

    /**
     * Every order that could open a position or turn one over — a perp's not reduce-only on every dex traded, a spot buy — cancelled at
     * once, read fresh from Hyperliquid: what the desk does as the day's loss is reached, so that nothing already resting
     * can fill past it on its own. Reduce-only orders (exits, a position's take-profit and stop-loss) and the Guard stay. A
     * dex that does not answer is said in `missing`. Always a way out: never stopped by the panic or the budget.
     */
    async cancelOpening(): Promise<ToolOutcome & Readonly<{ cancelled: number; converted: number; missing: readonly string[] }>> {
      const markets = await reads.markets();
      const missing: string[] = [];
      const going: { asset: number; coin: string; oid: number }[] = [];
      const turning: { market: TradeMarket; order: PerpOrder; size: number }[] = [];
      /* Every dex at the first sweep and every few minutes; between them only the dexes that held a position or an order. */
      const now = io.now();
      const full = now - sweptAll >= SWEEP_ALL_MS || now - sweptLast > 2 * 30_000;
      sweptLast = now;
      const dexes = full ? await dexList() : (await dexList()).filter((dex) => dex === '' || sweptBusy.has(dex));
      const busy = new Set<string>();
      /* The positions as this sweep read them, by coin: an exit waiting to be placed again goes only on one still held. */
      const heldNow = new Map<string, number>();
      /* The dexes this sweep actually read: only on them does a missing position mean none. */
      const readDexes = new Set<string>();
      for (const dex of dexes) {
        const [orders, account] = await Promise.all([
          io.info(dexBody({ type: 'frontendOpenOrders', user: user() }, dex)).then(parseOpenOrders, () => null),
          io.info(dexBody({ type: 'clearinghouseState', user: user() }, dex)).then(parseAccount, () => null),
        ]);
        if (!orders || !account) {
          missing.push(dex || 'Hyperliquid');
          busy.add(dex);
          continue;
        }
        readDexes.add(dex);
        if (orders.length > 0 || account.positions.some((p) => p.size !== 0)) busy.add(dex);
        for (const p of account.positions) heldNow.set(p.coin, p.size);
        /* The side that closes a position keeps its exits — placed again reduce-only, together no more than the position
           (the reduce-only limits already there counted first): none of them can then turn the position over. What does not
           fit, and every order of a side that adds, is taken off. */
        const keeps = new Set<number>();
        for (const p of account.positions) {
          if (p.size === 0) continue;
          const side = p.size > 0 ? 'sell' : 'buy';
          const market = marketIn(markets, p.coin);
          if (!market) continue;
          const lot = 10 ** -market.szDecimals;
          const cut = (n: number) => Math.floor((n + lot * 1e-6) / lot) * lot;
          /* An order of RXN's own grid or chase is the algorithm's to place again, reduce-only, as the day lets it — taken
             off here, never placed again beside it under an id it does not know. */
          const closing = orders.filter((o) => o.coin === p.coin && o.side === side && !o.reduceOnly && !isGuardCloid(o.cloid) && algoOfCloid(o.cloid) !== 'grid' && algoOfCloid(o.cloid) !== 'chase');
          /* A trigger — a stop-loss, a take-profit set without reduce-only — placed again reduce-only, cut to the position:
             each its own, never sharing the room of the limits — a reduce-only trigger never turns a position over. One of a
             kind that cannot be placed again (a trailing stop) is left as it is, and said. */
          for (const o of closing.filter((x) => x.triggerPrice !== null)) {
            const size = cut(Math.min(o.size, Math.abs(p.size)));
            if (!(size > 0)) continue;
            keeps.add(o.oid);
            if (!movedOrder({ ...o, reduceOnly: true, size }, ticketMarket(market), o.triggerPrice ?? o.limitPrice)) {
              missing.push(`exit ${o.coin}`);
              continue;
            }
            turning.push({ market, order: o, size });
          }
          /* The limits share the position: the reduce-only limits already resting first, then the nearest to the market. */
          let budget = Math.abs(p.size) - orders.filter((o) => o.coin === p.coin && o.side === side && o.reduceOnly && o.triggerPrice === null).reduce((sum, o) => sum + o.size, 0);
          for (const o of closing.filter((x) => x.triggerPrice === null).sort((a, b) => (side === 'sell' ? a.limitPrice - b.limitPrice : b.limitPrice - a.limitPrice))) {
            const size = cut(Math.min(o.size, budget));
            if (!(size > 0)) continue;
            keeps.add(o.oid);
            budget -= size;
            turning.push({ market, order: o, size });
          }
        }
        for (const o of orders) {
          if (o.reduceOnly || keeps.has(o.oid) || OUTCOME_COIN.test(o.coin) || isGuardCloid(o.cloid)) continue;
          /* A spot pair («@107», «PURR/USDC» the first): only a buy adds; its asset is 10 000 and the pair's index. */
          const pair = /^@(\d+)$/.exec(o.coin);
          if (pair || o.coin.includes('/')) {
            if (o.side === 'buy') going.push({ asset: 10_000 + (pair ? Number(pair[1]) : 0), coin: o.coin, oid: o.oid });
            continue;
          }
          const market = marketIn(markets, o.coin);
          if (market) going.push({ asset: market.asset, coin: market.coin, oid: o.oid });
          else missing.push(o.coin);
        }
      }
      /* Every order that goes — and each exit kept, which Hyperliquid will not turn reduce-only in place (a change of the
         mark is «an invalid new order») — taken off first, in one action: never an exit and its reduce-only twin standing
         together. */
      let cancelled = 0;
      let outcome: ToolOutcome = done;
      const off = [...going, ...turning.map((t) => ({ asset: t.market.asset, coin: t.market.coin, oid: t.order.oid }))];
      const gone = new Set<number>();
      if (off.length > 0) {
        outcome = outcomeOf(await run({ kind: 'cancel', by: 'oid', cancels: off }));
        const each = outcome.legs.length === off.length ? outcome.legs.map((leg) => leg.kind !== 'error') : off.map(() => outcome.ok);
        off.forEach((o, i) => each[i] && gone.add(o.oid));
        /* Some taken off, some not: those that went are counted — said to the person all the same. */
        cancelled = going.filter((o) => gone.has(o.oid)).length;
      }
      /* Then each exit placed again as itself, reduce-only, cut to the position: at its price, its trigger — a limit as
         good-till-cancelled, so one the price went through meanwhile fills at once, reduce-only, rather than being refused
         as post-only. One that does not go (the venue's limit of requests, the network) is kept to be placed again — the
         sweep is not done until it is, and is asked again shortly. */
      for (const t of turning) if (gone.has(t.order.oid)) unplaced.set(t.order.oid, t);
      let converted = 0;
      for (const [oid, t] of [...unplaced]) {
        /* Its position gone, or turned (read on a dex this sweep read): no exit is wanted any more. */
        const held = heldNow.get(t.market.coin);
        const swept = readDexes.has(dexOfCoin(t.market.coin));
        if (swept && (held === undefined || (t.order.side === 'sell' ? held <= 0 : held >= 0))) {
          unplaced.delete(oid);
          continue;
        }
        const lot = 10 ** -t.market.szDecimals;
        const size = held === undefined ? t.size : Math.floor((Math.min(t.size, Math.abs(held)) + lot * 1e-6) / lot) * lot;
        const moved = movedOrder({ ...t.order, reduceOnly: true, size }, ticketMarket(t.market), t.order.triggerPrice ?? t.order.limitPrice);
        const order = moved && 'limit' in moved.kind ? { ...moved, kind: { limit: { tif: 'Gtc' as const } } } : moved;
        const placed = order ? await run({ kind: 'place', orders: [order], grouping: 'na', builder: null }, { midOf: (coin) => (coin === t.market.coin ? midOfMarket(t.market) : null) }).then(outcomeOf, () => null) : null;
        if (placed?.ok) {
          converted += 1;
          unplaced.delete(oid);
        } else missing.push(`exit ${t.market.coin}`);
      }
      /* Hyperliquid's own TWAPs that may still buy or sell past the position: stopped — one reduce-only can only close. An
         answer not in Hyperliquid's shape is «not read», never «no TWAP». */
      const twaps = await (options.reads?.twaps ? reads.twaps() : io.info({ type: 'twapHistory', user: user() }).then((body) => parseTwaps(body) ?? Promise.reject(new Error('twaps')))).then(
        (list) => list.filter((t) => t.running && !t.reduceOnly),
        () => null,
      );
      if (twaps === null) missing.push('TWAP');
      for (const twap of twaps ?? []) {
        const market = marketIn(markets, twap.coin) ?? marketIn(await marketsFor(dexOfCoin(twap.coin)).catch(() => [] as readonly TradeMarket[]), twap.coin);
        if (!market || twap.twapId === null) {
          missing.push(`TWAP ${twap.coin}`);
          continue;
        }
        const stopped = await sendTwap(twapCancelAction(market.asset, twap.twapId) as unknown as L1Action, false);
        if (stopped.ok) cancelled += 1;
        else missing.push(`TWAP ${twap.coin}`);
      }
      if (full) sweptAll = now;
      /* What the sweep took off and placed again: the room of a step out is read anew. */
      ordersRead.clear();
      positionsRead.clear();
      for (const dex of busy) sweptBusy.add(dex);
      if (full) for (const dex of [...sweptBusy]) if (!busy.has(dex)) sweptBusy.delete(dex);
      /* What could not be read or taken off is said: never «done» with an order that may still open. */
      return { ...outcome, ok: outcome.ok && missing.length === 0, cancelled, converted, missing };
    },

    /** An order of the page's own by its id — always a way out: never stopped by the panic or the budget. */
    async cancelByCloid(request: Readonly<{ coin: string; cloid: string }>): Promise<ToolOutcome> {
      const market = marketIn(await reads.markets(), request.coin);
      if (!market) return refused(['NO_MARKET']);
      if (!isCloid(request.cloid)) return refused(['NO_ORDER']);
      return outcomeOf(await run({ kind: 'cancel', by: 'cloid', cancels: [{ asset: market.asset, coin: market.coin, cloid: request.cloid }] }));
    },

    /**
     * Orders of the page's own on one market by their ids, in one action — a way out, never stopped: a grid's stop takes
     * every order it has off at once, not one request an order.
     */
    async cancelByCloids(request: Readonly<{ coin: string; cloids: readonly string[] }>): Promise<ToolOutcome> {
      const cloids = [...new Set(request.cloids.map((c) => c.toLowerCase()))].filter(isCloid);
      if (cloids.length === 0) return refused(['NO_ORDER']);
      const market = marketIn(await reads.markets(), request.coin);
      if (!market) return refused(['NO_MARKET']);
      return outcomeOf(await run({ kind: 'cancel', by: 'cloid', cancels: cloids.map((cloid) => ({ asset: market.asset, coin: market.coin, cloid })) }));
    },

    /** Hyperliquid's word on an order by the page's id: open, filled, cancelled — null when it never heard of it, undefined when not read. */
    async orderByCloid(cloid: string): Promise<VenueOrder | null | undefined> {
      if (!isCloid(cloid)) return null;
      try {
        return readOrderStatus(await io.info({ type: 'orderStatus', user: user(), oid: cloid }));
      } catch {
        return undefined;
      }
    },

    /**
     * Hyperliquid's word on an order by its own id: open, filled, or cancelled with what was left of it (`size`) — null
     * when it never heard of it, undefined when not read. A spot order moved by hand places again only what was left.
     */
    async orderByOid(oid: number): Promise<VenueOrder | null | undefined> {
      if (!Number.isSafeInteger(oid) || oid <= 0) return null;
      try {
        return readOrderStatus(await io.info({ type: 'orderStatus', user: user(), oid }));
      } catch {
        return undefined;
      }
    },

    /**
     * Hyperliquid's own clock read now (`clearinghouseState.time`, a read of weight 2 — never an answer kept), taken by the
     * engine for the expiry of the actions it signs next; null when not read.
     */
    async venueClock(): Promise<number | null> {
      const time = num(record(await io.info({ type: 'clearinghouseState', user: user() }).catch(() => null))?.time);
      if (time === null || time <= 0) return null;
      engine.observeVenueTime(time);
      return time;
    },

    /** Where the address stands with Hyperliquid's request limit (`userRateLimit`); null when not read. */
    async rateLimit(): Promise<RateLimit | null> {
      return parseRateLimit(await io.info({ type: 'userRateLimit', user: user() }).catch(() => null));
    },

    /** The account's day limit as it stands: the limit, the day so far, what is left and when it lifts. */
    dayLimit: (): Promise<DayView> => day.view(),

    /**
     * Whether an action that adds risk may go now — the same check every tool here makes before it signs; `dex`, where it
     * goes; `paced` — an algorithm's step (the grid's batch, but its first): what moved is read at its pace, not at every step.
     */
    dayCheck: (action: DayAction, dex?: string, paced = false): Promise<DayVerdict> => day.check(action, dex, paced),

    /** The day limit's newest own read of the account's fills, as sent (`day.read`): the page's list takes it too — one read of the fills for both. */
    dayFillsRead: (): PageFills | null => day.read(),
    /** Whether an algorithm's step asks the day limit now: it reads what moved on its own pace, and the page may wait for that read (`day.pacing`). */
    dayPacing: (): boolean => day.pacing(),
    /** The day moved where RXN did not send it (new fills the page read, positions changed): the next order a person or an agent sends reads its fills first. */
    dayForget: (at?: number): void => day.forget(at),
    /** An order of RXN's own that these tools did not send filled, whole or in part (a chase's, a grid's, a TWAP's; another instance of them on the same account), on `dexes` when known: as `dayForget`. */
    dayFilled: (dexes?: readonly string[]): void => day.filled(dexes),
    /** The day itself, for another input of the same page that asks the limit before it sends (the autopilot): one look and one read for both. */
    day,

    /** The market's leverage and margin mode, on purpose — over a held position too, where Hyperliquid allows it. */
    async setLeverage(request: LeverageRequest): Promise<ToolOutcome> {
      const market = marketIn(await reads.markets(), request.coin);
      if (!market) return refused(['NO_MARKET']);
      if (request.margin === 'cross' && market.isolatedOnly) return refused(['ISOLATED_ONLY']);
      const account = await reads.account(dexOfCoin(market.coin)).catch(() => null);
      /* Lowering a position's leverage lessens its risk: only raising it past the day limit's ceiling is refused. */
      const limited = await day.leverage(request.leverage, heldTerms(account, market.coin)?.leverage ?? null);
      if (limited.length > 0) return refused(limited);
      return (await setLeverageOn(market, request.leverage, request.margin, account, true)) ?? done;
    },

    /** Margin into (`usd` above zero) or out of an isolated position: its liquidation price moves — and its Guard with it. */
    async adjustMargin(request: MarginRequest): Promise<ToolOutcome> {
      const usd = Math.round(request.usd * 100) / 100;
      if (!Number.isFinite(usd) || usd === 0) return refused(['NO_AMOUNT']);
      /* A HIP-3 position's margin is its dex's: what is free there is what can go in. */
      const [markets, account] = await Promise.all([reads.markets(), reads.account(dexOfCoin(request.coin))]);
      const market = marketIn(markets, request.coin);
      const position = account.positions.find((p) => p.coin === request.coin && p.size !== 0);
      if (!market) return refused(['NO_MARKET']);
      if (!position) return refused(['NO_POSITION']);
      if (position.leverage?.type !== 'isolated') return refused(['NOT_ISOLATED']);
      if (usd > account.withdrawable + 1e-9) return refused(['NOT_ENOUGH']);
      if (usd < 0 && position.margin !== null && -usd >= position.margin) return refused(['MARGIN_LEFT']);
      return outcomeOf(await run({ kind: 'margin', asset: market.asset, coin: market.coin, usd }));
    },

    /** Every position's Guard: whether one stands, where, where it should, how far before the liquidation, and why it cannot. */
    async readGuards(): Promise<readonly GuardView[]> {
      return (await guardState()).views;
    },

    /**
     * One market's Guard on or off. On — placed where it belongs, or moved there; refused when the position has no
     * liquidation price, or the price is already inside the Guard's room. Off — every Guard order of the market cancelled.
     */
    async setGuard(request: GuardRequest): Promise<ToolOutcome> {
      const s = await guardState();
      if (!request.on) {
        const oids = guardOrders(s.orders, request.coin).map((o) => o.oid);
        return oids.length > 0 ? guardStep({ kind: 'cancel', coin: request.coin, oids }, s) : done;
      }
      const view = s.views.find((v) => v.coin === request.coin);
      if (!view) return refused(['NO_POSITION']);
      if (view.problem === 'NO_LIQUIDATION' || view.problem === 'NO_MARKET') return refused([view.problem]);
      const steps = guardPlan([view], guardOrders(s.orders, request.coin), () => true);
      if (steps.length === 0) return view.on ? done : refused([view.problem ?? 'NO_PRICE']);
      let outcome = done;
      for (const step of steps) {
        outcome = await guardStep(step, s);
        if (!outcome.ok) return outcome;
      }
      return outcome;
    },

    /**
     * Keep the Guards where they belong, once: on every market in `coins` placed, moved with the liquidation price and
     * resized with the position; on every other market cancelled — of the markets in `only`, when it is given (a market
     * the page waits on after a refusal is left as it stands). The page calls it after each read of the account; an
     * agent, when it wants. Steps run one by one; each says how it went.
     */
    async keepGuards(request: Readonly<{ coins: readonly string[]; only?: readonly string[] }>): Promise<GuardKeepOutcome> {
      const s = await guardState();
      const wanted = new Set(request.coins);
      const only = request.only ? new Set(request.only) : null;
      const steps: { step: GuardStep; outcome: ToolOutcome }[] = [];
      for (const step of guardPlan(s.views, s.orders, (coin) => wanted.has(coin))) {
        if (only && !only.has(step.coin)) continue;
        /* A step that throws (its signature, a read) sent nothing: said for it alone, the others' ends kept. */
        steps.push({ step, outcome: await guardStep(step, s).catch(() => refused(['NOT_SENT'])) });
      }
      return { views: s.views, steps, unanswered: s.unanswered };
    },

    async readPositions(): Promise<readonly PositionView[]> {
      const [accounts, markets] = await Promise.all([everyDex((dex) => reads.account(dex)), reads.markets().catch(() => [] as readonly TradeMarket[])]);
      return accounts.flatMap(({ value }) => positionViews(value, (coin) => marketIn(markets, coin)?.mark ?? null));
    },

    async readOrders(): Promise<readonly OrderView[]> {
      return (await everyDex((dex) => reads.orders(dex))).flatMap(({ value }) => orderViews(value));
    },

    async readTwaps(): Promise<readonly TwapView[]> {
      return reads.twaps();
    },

    /** Start Hyperliquid's own TWAP. Never sent twice: a TWAP Hyperliquid did not answer is «unknown» — look before trying again. */
    async placeTwap(request: TwapRequest): Promise<TwapOutcome> {
      const no = (problems: readonly string[], detail: string | null = null): TwapOutcome => ({ ...refused(problems, detail), twapId: null });
      if (!Number.isInteger(request.minutes) || request.minutes < TWAP_MIN_MINUTES || request.minutes > TWAP_MAX_MINUTES) return no(['MINUTES']);
      if (engine.halted && !request.reduceOnly) return no(['HALTED']);
      const [markets, account] = await Promise.all([reads.markets(), reads.account(dexOfCoin(request.coin))]);
      const market = marketIn(markets, request.coin);
      if (!market) return no(['NO_MARKET']);
      const mid = midOfMarket(market);
      if (!mid) return no(['NO_PRICE']);
      /* Dollars are a floor: the size goes up to the lot, so the TWAP is at least the sum named (Hyperliquid's $100 holds). */
      const size = 'coins' in request.size ? wireSize(request.size.coins, market.szDecimals) : lotUp(request.size.usd / mid, market.szDecimals);
      if (!(Number(size) > 0)) return no(['NO_AMOUNT']);
      if (Number(size) * mid < TWAP_MIN_USD - 1e-9) return no(['TWAP_MINIMUM']);
      const position = account.positions.find((p) => p.coin === market.coin && p.size !== 0);
      if (request.reduceOnly && (!position || (position.size > 0) === (request.side === 'long'))) return no(['NO_POSITION']);
      /* Hyperliquid's own rules (`venueRules`) as on any order: against the position on a dex closed to this
         account, the TWAP goes reduce-only; on the position's own side, or with nothing held, it is refused there. Without
         them the TWAP is what it always was. */
      let reduceOnly = request.reduceOnly === true;
      let notes: readonly VenueNote[] = [];
      if (rules && !reduceOnly) {
        const asked: IntentOrder = { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy: request.side === 'long', price: wirePrice(mid, market.szDecimals), size, reduceOnly: false, kind: { limit: { tif: 'Ioc' } } };
        const ruled = await rules({ kind: 'place', orders: [asked], grouping: 'na', builder: null }, heldIn(account, market.coin)).catch(() => null);
        if (ruled && !ruled.ok) return { ...no(['VENUE_RULE']), rules: [ruled.note] };
        if (ruled?.ok && ruled.spec.kind === 'place' && ruled.spec.orders[0]?.reduceOnly) {
          reduceOnly = true;
          notes = ruled.notes;
        }
      }
      day.observe(dexOfCoin(market.coin), heldKey(account));
      /* Without a leverage of its own a TWAP adds at the position's: that one is asked against the ceiling. */
      /* A TWAP is each of its slices, one every 30 seconds: the page's gate weighs every trade it may come to. */
      const gate = await day.gated({ opens: !reduceOnly, valueUsd: Number(size) * mid, leverage: request.leverage ?? heldTerms(account, market.coin)?.leverage ?? null, order: { kind: 'perp', coin: market.coin, side: request.side === 'long' ? ('buy' as const) : ('sell' as const), size: Number(size), price: mid, count: twapSlices(request.minutes) } });
      if (gate.problems.length > 0) return no(gate.problems);
      if (!reduceOnly && request.leverage !== undefined && !heldTerms(account, market.coin)) {
        const lever = await setLeverageOn(market, Math.max(1, Math.floor(request.leverage)), request.margin ?? 'isolated', account);
        if (lever) {
          gate.release();
          return { ...lever, problems: [...lever.problems, 'LEVERAGE'], twapId: null };
        }
      }
      const action = twapOrderAction({ asset: market.asset, isBuy: request.side === 'long', size, reduceOnly, minutes: request.minutes, randomize: request.randomize === true }) as unknown as L1Action;
      return { ...settled(gate.release, await sendTwap(action, true)), size, ...(notes.length > 0 ? { rules: notes } : {}) };
    },

    async cancelTwap(request: TwapCancelRequest): Promise<TwapOutcome> {
      const market = marketIn(await reads.markets(), request.coin);
      if (!market) return { ...refused(['NO_MARKET']), twapId: null };
      return sendTwap(twapCancelAction(market.asset, request.twapId) as unknown as L1Action, false);
    },

    /**
     * «Panic»: nothing new opens while it runs; every open order of every market is cancelled, every position closed at
     * the market (reduce-only), every running TWAP stopped; the TP, SL and trailing stops of a position go only once it
     * is closed — a position the panic could not close keeps its protection. A second pass catches what an order in
     * flight left; what it says is the account as Hyperliquid lists it afterwards.
     */
    async panic(): Promise<PanicOutcome> {
      engine.halted = true;
      try {
        /* Dex by dex — each has its own margin, orders and positions; the TWAPs (one list for the account) with the first. A
           dex that fails to answer is said and the others still go. */
        const dexes = await panicDexes();
        const each: PanicOutcome[] = [];
        for (const [at, dex] of dexes.entries()) {
          try {
            each.push(await panicOn(dex, at === 0));
          } catch {
            /* The dex is said; the account's TWAPs, stopped with its first dex, are stopped all the same. */
            const twaps = at === 0 ? await stopTwaps(await reads.markets().catch(() => [] as readonly TradeMarket[])).catch(() => ({ steps: [], stopped: 0, unknown: ['TWAP'] })) : { steps: [], stopped: 0, unknown: [] };
            each.push({ ok: false, cancelled: 0, closed: [], open: [], twapsStopped: twaps.stopped, missing: [`${UNANSWERED} ${dex || 'Hyperliquid'}`, ...twaps.unknown], dexes: [dex], steps: twaps.steps });
          }
        }
        return {
          ok: each.every((o) => o.ok),
          cancelled: each.reduce((sum, o) => sum + o.cancelled, 0),
          closed: each.flatMap((o) => o.closed),
          open: each.flatMap((o) => o.open),
          twapsStopped: each.reduce((sum, o) => sum + o.twapsStopped, 0),
          missing: each.flatMap((o) => o.missing),
          dexes,
          steps: each.flatMap((o) => o.steps),
          onBook: each.flatMap((o) => o.onBook ?? []),
        };
      } finally {
        engine.halted = false;
      }
    },
  };
  return api;

  /** Every running TWAP of the account stopped — one whose market or id is not known is said, never skipped. */
  async function stopTwaps(markets: readonly TradeMarket[]): Promise<Readonly<{ steps: { step: 'twap'; outcome: ToolOutcome }[]; stopped: number; unknown: string[] }>> {
    const steps: { step: 'twap'; outcome: ToolOutcome }[] = [];
    const unknown: string[] = [];
    let stopped = 0;
    const running = await reads.twaps().then(
      (twaps) => twaps.filter((t) => t.running),
      () => null,
    );
    /* TWAPs not read are said — never «flat» with a TWAP that may still run. */
    if (running === null) return { steps, stopped, unknown: ['TWAPs (not read)'] };
    for (const twap of running) {
      const market = marketIn(markets, twap.coin) ?? marketIn(await marketsFor(dexOfCoin(twap.coin)).catch(() => [] as readonly TradeMarket[]), twap.coin);
      if (!market || twap.twapId === null) {
        unknown.push(`TWAP ${twap.coin}`);
        continue;
      }
      const outcome = await sendTwap(twapCancelAction(market.asset, twap.twapId) as unknown as L1Action, false);
      steps.push({ step: 'twap', outcome });
      if (outcome.ok) stopped += 1;
    }
    return { steps, stopped, unknown };
  }

  /** «Panic» on one dex: its orders, its positions, their guards — and, with `twaps`, every running TWAP of the account. */
  async function panicOn(dex: string, twaps: boolean): Promise<PanicOutcome> {
    const steps: { step: 'cancel' | 'close' | 'twap' | 'guards'; outcome: ToolOutcome }[] = [];
    const unknownTwaps: string[] = [];
    const missing = new Set<string>();
    let twapsStopped = 0;
    const [startAccount, startOrders] = await Promise.all([reads.account(dex), reads.orders(dex)]);
    const held = startAccount.positions.filter((p) => p.size !== 0).map((p) => p.coin);
    for (let pass = 0; pass < 2; pass += 1) {
      /* The second pass reads again; a read that fails there is said, and what the first pass did stands. */
      const now = pass === 0 ? [await marketsFor(dex), startAccount, startOrders, await rates()] as const : await Promise.all([marketsFor(dex), reads.account(dex), reads.orders(dex), rates()]).catch(() => null);
      /* What it ends as is the venue's list read once more below; only a dex that answers neither is said. */
      if (now === null) break;
      const [markets, account, listed, rate] = now;
      /* A close the pass before left on the book waits there: neither cancelled nor sent again beside it. */
      const waiting = new Set(pass > 0 ? listed.filter((o) => isBookCloid(o.cloid)).map((o) => o.coin) : []);
      const orders = pass > 0 ? listed.filter((o) => !isBookCloid(o.cloid)) : listed;
      const marketOf = (coin: string) => {
        const m = marketIn(markets, coin);
        return m ? ticketMarket(m) : null;
      };
      const midOf = (coin: string) => {
        const m = marketIn(markets, coin);
        return m ? midOfMarket(m) : null;
      };
      const planned = panicPlan(orders, account.positions, marketOf, midOf, MARKET_CLOSE_SLIPPAGE);
      const plan = waiting.size === 0 ? planned : { ...planned, closes: planned.closes.filter((o) => !waiting.has(o.coin)) };
      if (pass > 0 && plan.cancels.length === 0 && plan.closes.length === 0) break;
      plan.missing.forEach((coin) => missing.add(coin));
      if (plan.cancels.length > 0) steps.push({ step: 'cancel', outcome: outcomeOf(await run({ kind: 'cancel', by: 'oid', cancels: plan.cancels })) });
      if (pass === 0 && twaps) {
        const stopped = await stopTwaps(markets);
        steps.push(...stopped.steps);
        unknownTwaps.push(...stopped.unknown);
        twapsStopped += stopped.stopped;
      }
      /* One action carries one builder rate: the closes go in one action per rate — 2 bps, and 0.5 bps for the markets in
         growth mode. */
      const byRate = new Map<number, typeof plan.closes>();
      for (const order of plan.closes) {
        const tenths = orderTenthsOn(marketIn(markets, order.coin));
        byRate.set(tenths, [...(byRate.get(tenths) ?? []), order]);
      }
      for (const [tenths, closes] of byRate) steps.push({ step: 'close', outcome: await exit({ kind: 'place', orders: closes, grouping: 'na', builder: builderOn(tenths, rate.standing) }, { midOf, builderApproved: rate.standing?.approvedTenths ?? null }) });
      /* The guards of every market now flat go — those Hyperliquid has not already taken off with the position. */
      if (plan.guards.length > 0) {
        const [after, listed] = await Promise.all([reads.account(dex).catch(() => null), reads.orders(dex).catch(() => null)]);
        const stillHeld = new Set((after ?? account).positions.filter((p) => p.size !== 0).map((p) => p.coin));
        const present = listed ? new Set(listed.map((o) => o.oid)) : null;
        const guards = plan.guards.filter((g) => !stillHeld.has(g.coin) && (present === null || present.has(g.oid)));
        if (guards.length > 0) steps.push({ step: 'guards', outcome: outcomeOf(await run({ kind: 'cancel', by: 'oid', cancels: guards })) });
      }
    }
    const [endAccount, endOrders] = await Promise.all([reads.account(dex).catch(() => null), reads.orders(dex).catch(() => null)]);
    if (endAccount === null || endOrders === null) missing.add(`${UNANSWERED} ${dex || 'Hyperliquid'}`);
    const open = endAccount ? endAccount.positions.filter((p) => p.size !== 0).map((p) => p.coin) : held;
    const left = new Set((endOrders ?? startOrders).map((o) => o.oid));
    const cancelled = startOrders.filter((o) => !left.has(o.oid)).length;
    const said = [...missing, ...unknownTwaps];
    /* The closes left on the book, the last word on each market: one still open waits there. */
    const onBook = new Map<string, BookClose>();
    for (const step of steps) for (const b of step.outcome.onBook ?? []) onBook.set(b.coin, b);
    return { ok: endAccount !== null && endOrders !== null && open.length === 0 && endOrders.length === 0 && said.length === 0, cancelled, closed: held.filter((coin) => !open.includes(coin)), open, twapsStopped, missing: said, dexes: [dex], steps, onBook: [...onBook.values()].filter((b) => open.includes(b.coin)) };
  }

  /** Sign and send a TWAP action without an expiry: it has no id to ask about, so a silence is «unknown», never sent again. */
  async function sendTwap(action: L1Action, placing: boolean): Promise<TwapOutcome> {
    const signed = await io.sign(action, null);
    let body: unknown;
    try {
      body = await io.post({ action, nonce: signed.nonce, signature: signed.signature, vaultAddress: null });
    } catch {
      return { ok: false, state: 'unknown', id: null, problems: [], legs: [], detail: placing ? 'Hyperliquid did not answer: look at your TWAPs before trying again.' : 'unknown', twapId: null };
    }
    const answer = readTwapAnswer(body);
    return { ok: answer.ok, state: answer.ok ? 'confirmed' : 'rejected', id: null, problems: [], legs: answer.ok ? [{ kind: 'success' }] : [{ kind: 'error', detail: answer.detail ?? 'refused' }], detail: answer.detail, twapId: answer.twapId };
  }
}
