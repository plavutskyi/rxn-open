/**
 * The brief of an outcome event (HIP-4): the figures behind its four cards — what the bet is on, the price now,
 * what it costs and what can go wrong — each worked from the market's own data, never a guess of what will happen.
 *
 * - **The clock.** Time left to the result; short once an hour or less is left.
 * - **The price.** The side's chance now (the page's own rule, handed in), how far it moved over an hour, a day and a week,
 *   and its highest and lowest of the week — from the side's hourly closes.
 * - **The reach** (a coin's price against a level). How far the coin is from the level, and in what share of past windows
 *   as long as the time left it moved at least that far — a count of the coin's own candles, not a forecast.
 * - **The cost.** A buy of the dollars named, as the ticket prices a market order: whole shares walked through the asks,
 *   the size cut so that even at the order's furthest price (1 % past the deepest level, as the ticket names it) it costs
 *   no more than the dollars; RXN's rate on the buy and on a sale, Hyperliquid's on a sale and on a win's settlement (none
 *   on a buy); the price the person's own order moves; the bid at which a sale before the result gives back everything
 *   paid; and what selling every share into the bids now would bring.
 * - **The risks.** Only those the data shows: nobody buying, a book too thin to leave without a loss, too little time, a
 *   price at the edge, an outside source deciding, and the stake lost whole on a loss.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD } from './market.ts';
import { outcomeFeeTenths } from './outcome-fee.ts';
import { outcomeSaleRate, outcomeTickOf } from './outcome-position.ts';

export type BriefLevel = Readonly<{ price: number; size: number }>;
/** One side's own book, best level first on each side; prices 0–1 a share. */
export type BriefBook = Readonly<{ bids: readonly BriefLevel[]; asks: readonly BriefLevel[] }>;
/** A side's price at a moment (ms), 0–1. */
export type BriefPoint = Readonly<{ t: number; p: number }>;
/** A candle of the coin a price market follows: its start (ms), high, low and close. */
export type BriefCandle = Readonly<{ t: number; h: number; l: number; c: number }>;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown): v is number => finite(v) && v > 0;
const share = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1;

/* ------------------------------------------------------------------ the clock */

/** An hour or less to the result: little time left. */
export const SHORT_LEFT_MS = HOUR;

export type BriefClock = Readonly<{
  /** Ms to the result; null where the market names no time. 0 once past. */
  left: number | null;
  /** A contest already under way (its start passed, its result not yet). */
  started: boolean;
  /** The result's time has passed: the market is settling. */
  over: boolean;
  short: boolean;
}>;

export function clockOf(now: number, closesAt: number | null, startsAt: number | null = null): BriefClock {
  const left = finite(closesAt) ? Math.max(0, closesAt - now) : null;
  const over = left !== null && left <= 0;
  return { left, started: finite(startsAt) && startsAt <= now && !over, over, short: left !== null && !over && left <= SHORT_LEFT_MS };
}

/* ------------------------------------------------------------------ the price */

/** The other side's path: on one merged book a Yes price p is a No price 1 − p. */
export function sideHistory(points: readonly BriefPoint[], side: 0 | 1): readonly BriefPoint[] {
  return points.filter((pt) => finite(pt.t) && share(pt.p)).map((pt) => (side === 0 ? pt : { t: pt.t, p: 1 - pt.p })).sort((a, b) => a.t - b.t);
}

/**
 * The price at a moment past: the last point at or before it — once the path reaches back that far (its first point no
 * later than a tenth of the span after it, at least ten minutes); null where it does not.
 */
export function priceAt(points: readonly BriefPoint[], when: number, span: number): number | null {
  if (points.length === 0) return null;
  const slack = Math.max(10 * MINUTE, span / 10);
  if (points[0]!.t > when + slack) return null;
  let found: BriefPoint = points[0]!;
  for (const pt of points) {
    if (pt.t > when) break;
    found = pt;
  }
  return found.p;
}

export type BriefPrice = Readonly<{
  /** The side's chance now, 0–1; null where the book and the trades say none. */
  now: number | null;
  /** The change of the chance over each span, in points of 0–1 (now − then); null where the path does not reach back. */
  hour: number | null;
  day: number | null;
  week: number | null;
  /** The week's highest and lowest, now among them; null with no path. */
  high: number | null;
  low: number | null;
}>;

export const BRIEF_WEEK_MS = 7 * DAY;

/** The side's chance and its path: `points` — its own (`sideHistory`), `chance` — now, by the page's rule. */
export function priceOf(points: readonly BriefPoint[], chance: number | null, now: number): BriefPrice | null {
  const own = sideHistory(points, 0).filter((pt) => pt.t <= now && pt.t >= now - BRIEF_WEEK_MS - DAY);
  const current = share(chance) ? chance : (own.at(-1)?.p ?? null);
  if (current === null) return null;
  const move = (span: number) => {
    const then = priceAt(own, now - span, span);
    return then === null ? null : current - then;
  };
  const week = own.filter((pt) => pt.t >= now - BRIEF_WEEK_MS).map((pt) => pt.p);
  const all = [...week, current];
  return { now: current, hour: move(HOUR), day: move(DAY), week: move(BRIEF_WEEK_MS), high: week.length > 0 ? Math.max(...all) : null, low: week.length > 0 ? Math.min(...all) : null };
}

/* ------------------------------------------------------------------ the reach */

/** How a price market is decided: above a level at its time, or touching it at any moment before its time. */
export type ReachKind = 'above' | 'touch';

/**
 * Which candles count a coin's past moves over `left` ms, and how far back: short windows by the minute, long ones by the
 * hour or longer — always enough history for many windows as long. Null under five minutes left: too short to count.
 */
export function reachCandles(left: number): Readonly<{ interval: '1m' | '5m' | '1h' | '4h' | '1d'; ms: number; back: number }> | null {
  if (!finite(left) || left < 5 * MINUTE) return null;
  if (left <= HOUR) return { interval: '1m', ms: MINUTE, back: 3 * DAY };
  if (left <= 6 * HOUR) return { interval: '5m', ms: 5 * MINUTE, back: 14 * DAY };
  if (left <= 3 * DAY) return { interval: '1h', ms: HOUR, back: 120 * DAY };
  if (left <= 30 * DAY) return { interval: '4h', ms: 4 * HOUR, back: 730 * DAY };
  return { interval: '1d', ms: DAY, back: 1825 * DAY };
}

/** At least this many windows, overlapping, and this many that do not overlap, before a share is said. */
export const REACH_MIN_WINDOWS = 30;
export const REACH_MIN_APART = 5;

export type Reach = Readonly<{
  kind: ReachKind;
  /** How far the coin must move to the level, as a share of its price now: +0.032 — up 3.2 %, −0.021 — down 2.1 %. */
  need: number;
  /**
   * The share of past windows as long as the time left in which a move from their start would have ended on Yes's side —
   * above the level at the end (`above`), or touching it on the way (`touch`); null where the history is too short.
   */
  yesShare: number | null;
  /** How many windows were counted. */
  windows: number;
  /** The window's length (ms) and the history counted (ms). */
  span: number;
  back: number;
}>;

export type ReachInput = Readonly<{
  kind: ReachKind;
  /** The coin's price now. */
  spot: number;
  /** The level the market names. */
  target: number;
  left: number;
  /** The coin's candles, any order; `ms` — their length. */
  candles: readonly BriefCandle[];
  ms: number;
}>;

/**
 * How far a coin is from its level and how often it moved that far in as long before. Above a level at a time: a window
 * counts for Yes when its end over its start is past the level over the price now. Touching a level: when its highest
 * (its lowest, for a level below) over its start reaches it.
 */
export function reachOf(input: ReachInput): Reach | null {
  if (!positive(input.spot) || !positive(input.target) || !positive(input.ms) || !finite(input.left) || input.left <= 0) return null;
  const need = input.target / input.spot - 1;
  const candles = input.candles.filter((c) => finite(c.t) && positive(c.c) && positive(c.h) && positive(c.l)).slice().sort((a, b) => a.t - b.t);
  const k = Math.max(1, Math.round(input.left / input.ms));
  const windows = candles.length - k;
  const back = candles.length > 0 ? candles.at(-1)!.t - candles[0]!.t + input.ms : 0;
  const base = { kind: input.kind, need, span: k * input.ms, back };
  if (windows < REACH_MIN_WINDOWS || candles.length / k < REACH_MIN_APART) return { ...base, yesShare: null, windows: Math.max(0, windows) };
  const up = need >= 0;
  let yes = 0;
  for (let i = 0; i < windows; i += 1) {
    const start = candles[i]!.c;
    if (input.kind === 'above') {
      if (candles[i + k]!.c / start - 1 > need) yes += 1;
      continue;
    }
    let reached = false;
    for (let j = i + 1; j <= i + k && !reached; j += 1) reached = up ? candles[j]!.h / start - 1 >= need : candles[j]!.l / start - 1 <= need;
    if (reached) yes += 1;
  }
  return { ...base, yesShare: yes / windows, windows };
}

/* ------------------------------------------------------------------ the cost */

/** The dollars a brief prices when none are typed. */
export const BRIEF_TYPICAL_USD = 100;
/** The room a market order has past the deepest level it reaches, as the ticket names it: 1 %, at least one tick. */
export const BRIEF_ORDER_ROOM = 0.01;
const TICK = 0.00001;

/** Whole shares walked through `levels`, best first: by shares, or by dollars with a rate on top of each. */
function walk(levels: readonly BriefLevel[], want: Readonly<{ shares: number }> | Readonly<{ usd: number; rate: number }>): Readonly<{ shares: number; cost: number; deepest: number | null; exhausted: boolean }> {
  let shares = 0;
  let cost = 0;
  let deepest: number | null = null;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    let take = Math.floor(level.size + 1e-9);
    if ('shares' in want) take = Math.min(take, want.shares - shares);
    else take = Math.min(take, Math.floor((want.usd - cost * (1 + want.rate)) / (level.price * (1 + want.rate)) + 1e-9));
    if (take <= 0) return { shares, cost, deepest, exhausted: false };
    shares += take;
    cost += take * level.price;
    deepest = level.price;
    if ('shares' in want && shares >= want.shares) return { shares, cost, deepest, exhausted: false };
  }
  const exhausted = 'shares' in want ? shares < want.shares : deepest !== null && want.usd - cost * (1 + want.rate) >= deepest * (1 + want.rate);
  return { shares, cost, deepest, exhausted };
}

/** The price a market order names past the deepest level it reaches: 1 % on, at least a tick, on the tick. */
const furthest = (deepest: number, way: 'up' | 'down') => outcomeTickOf(way === 'up' ? deepest + Math.max(deepest * BRIEF_ORDER_ROOM, TICK) : deepest - Math.max(deepest * BRIEF_ORDER_ROOM, TICK), way);

export type BriefRates = Readonly<{
  /** RXN's rate on a buy and on a sale, as a share of the order (0.0002 — 0.02 %). */
  rxnBuy: number;
  rxnSell: number;
}>;

/**
 * RXN's baseline rate on an outcome buy with the buy-fee switch off (0 tenths). When `buyFee` is true (`RXN_OUTCOME_BUY_FEE`),
 * `briefRates(true)` reads 0.05 % both ways directly from `engine/outcome-fee.ts` (`outcomeFeeTenths`).
 */
export const BRIEF_RXN_BUY_TENTHS = outcomeFeeTenths('buy', 'market', 'Ioc', false);

/** RXN's rates on an outcome order that takes, as shares of it: driven by `engine/outcome-fee.ts` (`outcomeFeeTenths`). */
export function briefRates(buyFee = false): BriefRates {
  return {
    rxnBuy: outcomeFeeTenths('buy', 'market', 'Ioc', buyFee) / 100_000,
    rxnSell: outcomeFeeTenths('sell', 'market', 'Ioc', buyFee) / 100_000,
  };
}

export type CostInput = Readonly<{
  /** The dollars to spend, fees in. */
  usd: number;
  /** The side's own book. */
  book: BriefBook | null;
  /** The market's deployer fee scale (0–10); null where the list says none. */
  feeScale: number | null;
  rates: BriefRates;
  /** The least order the venue takes, at the price the order names. */
  least?: number;
}>;

export type BriefCost = Readonly<{
  usd: number;
  shares: number;
  /** The best ask, and what a share fills at on average. */
  best: number;
  average: number;
  /** The shares at that price; RXN's fee on the buy; everything the buy takes (no fee of Hyperliquid's on a buy). */
  notional: number;
  rxnIn: number;
  paid: number;
  /** What the shares pay if their side wins — 1 a share less Hyperliquid's fee on the settlement; and that fee. */
  payout: number;
  settleFee: number;
  /** How far the person's own order moves the price: average over best, in price and as a share of best. */
  slip: number;
  slipShare: number;
  /** Rates on a sale before the result: Hyperliquid's (taking) and RXN's. */
  exitRate: Readonly<{ hyperliquid: number; rxn: number }>;
  /** The bid at which selling every share before the result gives back `paid`, fees out; null past 99.999¢ (never). */
  breakEven: number | null;
  /** Selling every share into the bids now: what it brings after both fees, the fees, and the loss on `paid`; null with no bid. */
  exitNow: Readonly<{ net: number; hyperliquid: number; rxn: number; loss: number; lossShare: number; all: boolean }> | null;
  /** The book on screen cannot fill the dollars: fewer shares than they would buy. */
  short: boolean;
  /** The shares fall under the least order: the least dollars that would go, or null where the book cannot make it. */
  belowLeast: Readonly<{ usd: number | null }> | null;
}>;

/** The least dollars a market buy may name and still be worth the least order at the price it names; null where the book runs out. */
export function leastBuyUsd(asks: readonly BriefLevel[], rxnBuy: number, least: number = MIN_ORDER_USD): number | null {
  const top = asks.find((l) => positive(l.price) && positive(l.size))?.price;
  if (top === undefined) return null;
  let shares = Math.max(1, Math.ceil(least / Math.min(1 - TICK, furthest(top, 'up')) - 1e-9));
  for (let tries = 0; tries < 400; tries += 1, shares += 1) {
    const filled = walk(asks, { shares });
    if (filled.shares < shares || filled.deepest === null) return null;
    const price = furthest(filled.deepest, 'up');
    if (shares * price >= least - 1e-9) return Math.ceil(shares * price * (1 + rxnBuy) * 100 - 1e-6) / 100;
  }
  return null;
}

/** A market buy of `usd` and what follows from it; null where nobody sells (no ask) or the dollars buy no share. */
export function costOf(input: CostInput): BriefCost | null {
  const least = input.least ?? MIN_ORDER_USD;
  const rxnBuy = finite(input.rates.rxnBuy) && input.rates.rxnBuy > 0 ? input.rates.rxnBuy : 0;
  const rxnSell = finite(input.rates.rxnSell) && input.rates.rxnSell > 0 ? input.rates.rxnSell : 0;
  const asks = input.book?.asks ?? [];
  const bids = input.book?.bids ?? [];
  const best = asks.find((l) => positive(l.price) && positive(l.size))?.price ?? null;
  if (!positive(input.usd) || best === null) return null;
  const first = walk(asks, { usd: input.usd, rate: rxnBuy });
  if (first.shares <= 0 || first.deepest === null) return null;
  const price = furthest(first.deepest, 'up');
  const shares = Math.min(first.shares, Math.floor(input.usd / (price * (1 + rxnBuy)) + 1e-9));
  if (shares <= 0) return null;
  const filled = walk(asks, { shares });
  const average = filled.shares > 0 ? filled.cost / filled.shares : best;
  const notional = shares * average;
  const rxnIn = notional * rxnBuy;
  const paid = notional + rxnIn;
  const settleRate = outcomeSaleRate(input.feeScale);
  const settleFee = shares * settleRate;
  const hyperliquid = outcomeSaleRate(input.feeScale);
  const keep = 1 - hyperliquid - rxnSell;
  const even = keep > 0 ? paid / (shares * keep) : Infinity;
  const sold = walk(bids, { shares });
  const exitNow =
    sold.shares > 0
      ? (() => {
          const gross = sold.cost;
          const fees = { hyperliquid: gross * hyperliquid, rxn: gross * rxnSell };
          const net = gross - fees.hyperliquid - fees.rxn;
          return { net, ...fees, loss: paid - net, lossShare: (paid - net) / paid, all: sold.shares >= shares };
        })()
      : null;
  return {
    usd: input.usd,
    shares,
    best,
    average,
    notional,
    rxnIn,
    paid,
    payout: shares - settleFee,
    settleFee,
    slip: average - best,
    slipShare: (average - best) / best,
    exitRate: { hyperliquid, rxn: rxnSell },
    breakEven: even <= 1 - TICK + 1e-12 ? outcomeTickOf(even, 'up') : null,
    exitNow,
    short: first.exhausted || filled.shares < shares,
    belowLeast: shares * price < least - 1e-9 ? { usd: leastBuyUsd(asks, rxnBuy, least) } : null,
  };
}

/* ------------------------------------------------------------------ a field of outcomes */

export type BriefField = Readonly<{
  /** How many outcomes may win — one of them does. */
  count: number;
  /** The chosen outcome's place by chance, 1 the likeliest; null where its chance is unknown. */
  rank: number | null;
  /** The outcomes' chances added up (1.04 — 104 %), over those with a chance; null where fewer than two have one. */
  sum: number | null;
}>;

/** A question of several outcomes, one of which wins: the chosen one's place among them, and their chances' sum. */
export function fieldOf(chances: readonly (number | null)[], chosen: number): BriefField | null {
  if (chances.length < 2 || chosen < 0 || chosen >= chances.length) return null;
  const known = chances.filter(share);
  const own = chances[chosen];
  const rank = share(own) ? 1 + known.filter((c) => c > own + 1e-12).length : null;
  return { count: chances.length, rank, sum: known.length >= 2 ? known.reduce((a, c) => a + c, 0) : null };
}

/* ------------------------------------------------------------------ the risks */

/** Leaving at once costs this share of the stake or more: the book is thin for this amount. */
export const THIN_EXIT_SHARE = 0.05;
/** A price this near 0 or 1: at the edge. */
export const EDGE_PRICE = 0.05;

export type Risk =
  /** No order on either side: nothing can be bought or sold now. */
  | Readonly<{ kind: 'empty' }>
  /** Nobody buys now: shares bought cannot be sold before the result. */
  | Readonly<{ kind: 'no-bids' }>
  /** The book on screen holds fewer shares than the dollars buy. */
  | Readonly<{ kind: 'depth'; shares: number }>
  /** Selling every share at once loses this share of the stake — spread, depth and fees. */
  | Readonly<{ kind: 'thin'; lossShare: number; loss: number }>
  | Readonly<{ kind: 'short-time'; left: number }>
  /** The price at the edge: near 1 a win pays little over it; near 0 the market gives it little chance. */
  | Readonly<{ kind: 'edge'; price: number; end: 'high' | 'low' }>
  /** The result is decided by a source outside the venue's own prices: its name, or '' where the market names none. */
  | Readonly<{ kind: 'external'; source: string }>
  /** On a loss the whole stake is gone. */
  | Readonly<{ kind: 'all-or-nothing'; stake: number }>;

export type RiskInput = Readonly<{
  book: BriefBook | null;
  cost: BriefCost | null;
  clock: BriefClock;
  /** The side's chance now, 0–1. */
  chance: number | null;
  /**
   * The source that decides it, where it is outside the venue's own prices: its name, or '' where the market names none
   * (its deployer decides by an event off the venue); null where a price on Hyperliquid decides it.
   */
  external: string | null;
}>;

/** The risks the data shows, the gravest first; none it does not. */
export function risksOf(input: RiskInput): readonly Risk[] {
  const out: Risk[] = [];
  const any = (levels: readonly BriefLevel[] | undefined) => (levels ?? []).some((l) => positive(l.price) && positive(l.size));
  const bids = any(input.book?.bids);
  const asks = any(input.book?.asks);
  if (!bids && !asks) out.push({ kind: 'empty' });
  else if (!bids) out.push({ kind: 'no-bids' });
  const cost = input.cost;
  if (cost?.short) out.push({ kind: 'depth', shares: cost.shares });
  if (cost?.exitNow && cost.exitNow.lossShare >= THIN_EXIT_SHARE) out.push({ kind: 'thin', lossShare: cost.exitNow.lossShare, loss: cost.exitNow.loss });
  if (input.clock.short && input.clock.left !== null) out.push({ kind: 'short-time', left: input.clock.left });
  const price = cost?.average ?? (share(input.chance) ? input.chance : null);
  if (price !== null && price >= 1 - EDGE_PRICE) out.push({ kind: 'edge', price, end: 'high' });
  else if (price !== null && price <= EDGE_PRICE) out.push({ kind: 'edge', price, end: 'low' });
  if (input.external !== null && input.external !== undefined) out.push({ kind: 'external', source: input.external });
  if (cost) out.push({ kind: 'all-or-nothing', stake: cost.paid });
  return out;
}

/* ------------------------------------------------------------------ the brief */

export type BriefInput = Readonly<{
  now: number;
  closesAt: number | null;
  startsAt?: number | null;
  /** The side's chance now, by the page's rule; null where it says none. */
  chance: number | null;
  /** The side's own path (`sideHistory` of the first side's for the second). */
  history: readonly BriefPoint[];
  /** The side's own book. */
  book: BriefBook | null;
  /** Dollars typed; null — the typical sum. */
  usd: number | null;
  feeScale: number | null;
  rates: BriefRates;
  /** The source that decides it, where it is outside the venue's own prices ('' — unnamed); null — a price on the venue. */
  external?: string | null;
  /** A coin's price market: its reach. */
  reach?: Omit<ReachInput, 'left'> | null;
  /** A question of several outcomes: each outcome's chance and the chosen one's place. */
  field?: Readonly<{ chances: readonly (number | null)[]; chosen: number }> | null;
}>;

export type Brief = Readonly<{
  clock: BriefClock;
  price: BriefPrice | null;
  reach: Reach | null;
  cost: BriefCost | null;
  risks: readonly Risk[];
  field: BriefField | null;
  /** Whether the dollars were typed or the typical sum. */
  typed: boolean;
}>;

/** Every figure of the brief, from the market's data alone. */
export function outcomeBrief(input: BriefInput): Brief {
  const clock = clockOf(input.now, input.closesAt, input.startsAt ?? null);
  const typed = positive(input.usd);
  const usd = typed ? input.usd! : BRIEF_TYPICAL_USD;
  const price = priceOf(input.history, input.chance, input.now);
  const cost = clock.over ? null : costOf({ usd, book: input.book, feeScale: input.feeScale, rates: input.rates });
  const reach = input.reach && clock.left !== null && !clock.over ? reachOf({ ...input.reach, left: clock.left }) : null;
  const risks = clock.over ? [] : risksOf({ book: input.book, cost, clock, chance: price?.now ?? null, external: input.external ?? null });
  const field = input.field ? fieldOf(input.field.chances, input.field.chosen) : null;
  return { clock, price, reach, cost, risks, field, typed };
}
