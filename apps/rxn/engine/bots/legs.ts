/**
 * Two legs: one unit of two positions that open and close together — a long on one
 * market and a short on another, the same dollars each.
 *
 * - **Funding between dexes** — the same asset on two dexes (or on Hyperliquid's own perps and a HIP-3 dex): short where
 *   funding is higher, long where it is lower, and the gap is what it holds them for. It opens only when the funding it
 *   expects over its horizon at the rates of the last hours is at least twice what both legs cost to open and close
 *   (`LEGS.cover`, `roundTrip`: every fee, the spread and the slippage of the leg that takes) — and closes when that gap
 *   turns against it.
 * - **Pair** — two markets the person sets one against the other («long NVDA, short AMD»): the bot holds the pair and
 *   closes both legs together when the spread between them moves against it by the stop the person set — the stop on the
 *   ratio Hyperliquid does not hold.
 *
 * How a unit opens, and what happens when the second leg does not fill — said here, tested:
 * 1. **The thin leg first, post-only**, at its own side of the book, no larger than a tenth of what its book holds within
 *    25 bps. It rests two minutes at most; not filled — cancelled, and the bot waits for the next try.
 * 2. **The liquid leg at once as an IOC**, for the dollars the first one filled, its limit at most `slipBps` past the price
 *    the bot saw then.
 * 3. **The second leg not wholly filled** — the price ran past the cap, the book was gone — **the unit is unwound**: both
 *    legs' coins are closed at once, reduce-only IOC within 0.5 % of the mark, and the bot never holds one leg alone
 *    beyond that step. One unwind is counted; after two the bot ends (`UNWOUND`): the books are too thin for a pair.
 * 4. **Both legs close together**: on the spread stop, when either leg's margin passes half of what it can lose before
 *    liquidation (long before the Guard), before a report or a closure of a leg's stock (`event`), at the end of the
 *    horizon, or — funding — when the gap turns. An exit that did not fill is sent again; an exit is never stopped.
 *
 * Hyperliquid's limits it keeps: **one action — one dex**, and one action carries one builder rate — so the
 * legs on two dexes, or on two rates (0.5 bps on a market in growth mode, 1 bp post-only, 2 bps taking), go as separate
 * actions (`legActions`). Margin lives on each dex apart and a bot's key moves no money between them: the person tops a
 * dex's margin up themselves — a known limit, said at the start. At most 2× on each leg.
 *
 * Where it loses, said before the start: the legs part ways — the spread to its stop, and a gap of one leg past it; the
 * funding gap closes or turns; the fees and slippage of two legs in and out; a leg that fills alone and is unwound.
 *
 * Pure: two markets and the bot's state in, its actions out — the same in Practice, the test on history and live.
 * Relative imports only: `node --test` imports this module directly.
 */

import { dexOf } from "../allow.ts";
import { MIN_ORDER_USD, wirePrice, wireSize } from "../market.ts";
import { MANDATE, orderRiskUsd, type LaunchRisk } from "../mandate.ts";
import { botTenths } from "../bot-rates.ts";
import { DEFAULT_COSTS, type Bar, type Costs, type FundingRow } from "../backtest.ts";

export const LEGS_VERSION = 1;
export const LEGS = {
  modes: ["funding", "pair"] as const,
  leverageMax: 2,
  /** A leg is at most this share of what its book holds within `depthBps` of the middle. */
  depthShare: 0.1,
  depthBps: 25,
  /** The liquid leg's IOC: at most this far past the price the bot saw, bps. */
  slipBpsMin: 2,
  slipBpsMax: 50,
  /** The thin leg rests post-only this long, then is cancelled. */
  restMs: 120_000,
  /** Second legs not filled this many times and the bot ends. */
  unwindsMax: 2,
  /** Funding: the funding expected over the horizon is at least this many round trips. */
  cover: 2,
  /** Both close when a leg's margin has lost this share of what it can lose before liquidation. */
  marginExit: 0.5,
  /** An exit's IOC takes the book within this of the mark. */
  exitBand: 0.005,
  spreadStopBpsMin: 20,
  spreadStopBpsMax: 2_000,
  horizonHoursMax: 30 * 24,
} as const;

export type LegsMode = (typeof LEGS.modes)[number];
export type LegId = "a" | "b";
export type Side = "long" | "short";

export type LegMarket = Readonly<{
  coin: string;
  szDecimals: number;
  /** The market is in growth mode on its HIP-3 dex: RXN takes 0.5 bps there. */
  growth: boolean;
}>;

export type LegsParams = Readonly<{
  mode: LegsMode;
  a: LegMarket;
  b: LegMarket;
  /** A pair: the side of leg a (b is the other). Funding: the side of a at the start's rates — the bot picks it. */
  sideA: Side;
  /** Dollars each leg holds. */
  usd: number;
  leverage: number;
  /** The leg that goes first, post-only: the thinner book. */
  thin: LegId;
  slipBps: number;
  /** The spread moving this far against the unit closes both legs. */
  spreadStopBps: number;
  horizonHours: number;
}>;

const symbolOf = (coin: string) => (coin.includes(":") ? coin.slice(coin.indexOf(":") + 1) : coin);

export type LegsProblem = "SAME" | "MODE" | "FUNDING_ASSET" | "AMOUNT" | "LEVERAGE" | "SLIPPAGE" | "SPREAD_STOP" | "HORIZON";

/** Why two legs cannot run as set — or null. Funding wants the same asset on two dexes; a pair, two markets. */
export function legsProblem(p: LegsParams): LegsProblem | null {
  if (p.a.coin === p.b.coin) return "SAME";
  if (!(LEGS.modes as readonly string[]).includes(p.mode)) return "MODE";
  if (p.mode === "funding" && (symbolOf(p.a.coin).toUpperCase() !== symbolOf(p.b.coin).toUpperCase() || dexOf(p.a.coin) === dexOf(p.b.coin))) return "FUNDING_ASSET";
  if (!(p.usd >= MIN_ORDER_USD)) return "AMOUNT";
  if (!(Number.isInteger(p.leverage) && p.leverage >= 1 && p.leverage <= LEGS.leverageMax)) return "LEVERAGE";
  if (!(p.slipBps >= LEGS.slipBpsMin && p.slipBps <= LEGS.slipBpsMax)) return "SLIPPAGE";
  if (!(p.spreadStopBps >= LEGS.spreadStopBpsMin && p.spreadStopBps <= LEGS.spreadStopBpsMax)) return "SPREAD_STOP";
  if (!(Number.isInteger(p.horizonHours) && p.horizonHours >= 1 && p.horizonHours <= LEGS.horizonHoursMax)) return "HORIZON";
  return null;
}

const other = (leg: LegId): LegId => (leg === "a" ? "b" : "a");
const flip = (side: Side): Side => (side === "long" ? "short" : "long");
export const sideOf = (p: Pick<LegsParams, "sideA">, leg: LegId): Side => (leg === "a" ? p.sideA : flip(p.sideA));
const market = (p: LegsParams, leg: LegId) => (leg === "a" ? p.a : p.b);

/** Funding: the side of leg a that receives the gap — short where it is higher. Null when the rates are not known. */
export function fundingSide(rateA: number | null, rateB: number | null): Side | null {
  if (rateA === null || rateB === null || !Number.isFinite(rateA) || !Number.isFinite(rateB)) return null;
  return rateA >= rateB ? "short" : "long";
}

/** The unit's funding an hour, as a share of one leg's dollars: above zero — received. A long pays a rate above zero. */
export function netFundingRate(p: Pick<LegsParams, "sideA">, rateA: number, rateB: number): number {
  const leg = (side: Side, rate: number) => (side === "long" ? -rate : rate);
  return leg(sideOf(p, "a"), rateA) + leg(sideOf(p, "b"), rateB);
}

export type LegRates = Readonly<{ maker: number; taker: number }>;

/** RXN's rate on a leg's order, tenths of a bp: 0.5 bps on a market in growth mode, 1 bp post-only, 2 bps taking (`bot-rates.ts`). */
export const legTenths = botTenths;

/**
 * What both legs cost to open and close, in dollars: the thin leg in as a maker and out as a taker, the liquid one in and
 * out as a taker; half the book's spread on every fill that takes and the liquid leg's slippage cap in and out. Fees are
 * each leg's — Hyperliquid's for the account on that market and RXN's — as fractions.
 */
export function roundTrip(p: LegsParams, rates: Readonly<Record<LegId, LegRates>>, spreadBps: Readonly<Record<LegId, number>> = { a: 0, b: 0 }): number {
  const thin = p.thin;
  const liquid = other(thin);
  const fees = p.usd * (rates[thin].maker + rates[thin].taker) + p.usd * 2 * rates[liquid].taker;
  const spread = p.usd * ((spreadBps[thin] / 2 + spreadBps[liquid]) / 10_000);
  const slip = p.usd * ((2 * p.slipBps) / 10_000);
  return fees + spread + slip;
}

/**
 * The unit's worst case, the mandate's loss: the spread to its stop on one leg's dollars, a gap of one leg
 * past it (2 %), every fee and slippage in and out — and an unwind's too, for each the bot may make — and the funding of
 * its horizon if the gap turns against it, at 1.5 × the rate it pays then. It may hold both legs' dollars.
 */
export function legsRisk(p: LegsParams, rates: Readonly<Record<LegId, LegRates>>, fundingAgainstPerHour: number, spreadBps?: Readonly<Record<LegId, number>>): LaunchRisk {
  const toStop = (p.usd * p.spreadStopBps) / 10_000;
  const trip = roundTrip(p, rates, spreadBps);
  const fees = trip * (1 + LEGS.unwindsMax);
  const gap = (p.usd * MANDATE.gapBps) / 10_000;
  const funding = Math.max(0, fundingAgainstPerHour) * p.horizonHours * p.usd * MANDATE.fundingSafety;
  return { usd: toStop + fees + gap + funding, toStop, fees, gap, funding, notional: 2 * p.usd, coins: 0 };
}

/**
 * What a unit may hold, the ceiling its mandate signs: both legs' dollars, each leg raised to its lot (2 %) and Hyperliquid's
 * $10 once more — as a DCA's (`dcaHeld`). Without it a pair's second leg, its size raised to the lot, would stand a few
 * cents above the ceiling and be turned away.
 */
export function legsHeld(p: Pick<LegsParams, "usd">): number {
  return Math.ceil(2 * (p.usd * 1.02 + MIN_ORDER_USD));
}

/** Whether funding pays for the unit: the gap expected over the horizon at least `cover` round trips. */
export function fundingCovers(p: LegsParams, rateA: number, rateB: number, trip: number): Readonly<{ expected: number; needed: number; ok: boolean }> {
  const expected = netFundingRate(p, rateA, rateB) * p.horizonHours * p.usd;
  const needed = LEGS.cover * trip;
  return { expected, needed, ok: expected >= needed };
}

/** The size a leg may take: no more than a tenth of its book within 25 bps; null when the book was not read. */
export function depthAllows(usd: number, depthUsd: number | null): boolean {
  return depthUsd !== null && Number.isFinite(depthUsd) && usd <= depthUsd * LEGS.depthShare + 1e-9;
}

/**
 * A leg's bound as the mandate counts an order (`orderProblem`): its price moved against it by half the unit's spread
 * stop — each leg's half of what the unit may lose to its stop, the two together the whole. The legs carry no stop of
 * their own on the exchange: a stop on one leg would leave the other alone in a move of both; the Guard stands on each,
 * by its liquidation.
 */
export function legBound(side: "buy" | "sell", price: number, spreadStopBps: number): number {
  const half = spreadStopBps / 2 / 10_000;
  return side === "buy" ? price * (1 - half) : price * (1 + half);
}

/**
 * What a unit stands to lose now and what it holds, as its mandate counts an order (`orderRiskUsd`): each leg held, at its
 * mark, to its bound (`legBound`) — the way there, the exit's fee and the slippage of both orders. A leg whose mark is not
 * read counts at its entry. The thin leg's rest is not here: it is counted as the order it is when it goes, and nothing
 * else opens while it rests.
 */
export function legsOpenRisk(p: Pick<LegsParams, "sideA" | "spreadStopBps">, s: Pick<LegsState, "held" | "entry">, marks: Readonly<Record<LegId, number | null>> | null, exitRate: number): Readonly<{ riskUsd: number; notionalUsd: number }> {
  let riskUsd = 0;
  let notionalUsd = 0;
  for (const leg of ["a", "b"] as const) {
    const coins = s.held[leg];
    const price = marks?.[leg] ?? s.entry[leg] ?? 0;
    if (!(coins > 0) || !(price > 0)) continue;
    notionalUsd += coins * price;
    riskUsd += orderRiskUsd(price, legBound(sideOf(p, leg) === "long" ? "buy" : "sell", price, p.spreadStopBps), coins, exitRate);
  }
  return { riskUsd, notionalUsd };
}

/**
 * What a leg's margin has lost of its way from the entry to its liquidation, a share — rule 4 closes both legs at
 * `LEGS.marginExit` of it. Null when the mark or the liquidation is not known, or there is no way between them.
 */
export function legMarginLost(input: Readonly<{ long: boolean; entry: number; liquidation: number | null; mark: number | null }>): number | null {
  if (input.mark === null || input.liquidation === null) return null;
  const way = Math.abs(input.entry - input.liquidation);
  if (!(way > 0)) return null;
  return Math.max(0, input.long ? input.entry - input.mark : input.mark - input.entry) / way;
}

/** The spread's move since the entry, against the unit when below zero: what leg a made less what leg b lost, a share of a leg. */
export function spreadMove(p: Pick<LegsParams, "sideA">, entry: Readonly<Record<LegId, number>>, now: Readonly<Record<LegId, number>>): number {
  const dir = p.sideA === "long" ? 1 : -1;
  return dir * (now.a / entry.a - now.b / entry.b);
}

// ---------- The unit's steps ----------

export type LegsPhase = "idle" | "first" | "second" | "open" | "unwinding" | "closing" | "done";
export type LegsEnd = "UNWOUND" | "SPREAD" | "MARGIN" | "EVENT" | "HORIZON" | "FUNDING" | "HAND";

export type LegOrder = Readonly<{ key: string; leg: LegId; side: "buy" | "sell"; kind: "alo" | "ioc"; price: string; size: string; reduce: boolean; at: number }>;

export type LegsState = Readonly<{
  phase: LegsPhase;
  startedAt: number;
  /** Coins each leg holds, never signed: the side is the params'. */
  held: Readonly<Record<LegId, number>>;
  /** Each leg's average entry. */
  entry: Readonly<Record<LegId, number | null>>;
  /** The orders out now. */
  resting: LegOrder | null;
  ioc: readonly LegOrder[];
  /** When the unit opened (both legs in). */
  openedAt: number | null;
  unwinds: number;
  units: number;
  /** Why it closes, while closing; why it ended. */
  closing: LegsEnd | null;
  ended: LegsEnd | null;
  /** The last reason it waited, said once. */
  waiting: string | null;
}>;

export const legsStart = (now: number): LegsState => ({ phase: "idle", startedAt: now, held: { a: 0, b: 0 }, entry: { a: null, b: null }, resting: null, ioc: [], openedAt: null, unwinds: 0, units: 0, closing: null, ended: null, waiting: null });

export type LegQuote = Readonly<{ bid: number; ask: number; mark: number; depthUsd: number | null }>;

export type LegsQuote = Readonly<{
  now: number;
  a: LegQuote;
  b: LegQuote;
  /** Each leg's hourly funding, averaged over the last hours; null — not read. */
  funding: Readonly<Record<LegId, number | null>>;
  /** What each leg's margin has lost of what it can lose before liquidation, a share; null — not known. */
  margin: Readonly<Record<LegId, number | null>>;
  /** No new unit now: a leg's exchange closes soon or is closed. */
  blackout: boolean;
  /** A report or a closure of a leg's stock within its lead: an open unit closes before it. */
  event: boolean;
  /** Each leg's round trip, as `roundTrip` counts it for the funding test. */
  trip: number;
}>;

export type LegsAction =
  | Readonly<{ kind: "place"; order: LegOrder }>
  | Readonly<{ kind: "cancel"; key: string; leg: LegId }>
  | Readonly<{ kind: "wait"; why: "BLACKOUT" | "DEPTH" | "FUNDING" | "PRICE" }>
  | Readonly<{ kind: "unwind" }>
  | Readonly<{ kind: "close"; why: LegsEnd }>
  | Readonly<{ kind: "end"; why: LegsEnd }>;

const lot = (coins: number, szDecimals: number) => Number(wireSize(coins, szDecimals));
/** Coins worth at least `usd` at a price: raised to the lot. */
const coinsAtLeast = (usd: number, price: number, szDecimals: number) => {
  const step = 10 ** szDecimals;
  return Number(wireSize(Math.ceil((Math.max(usd, MIN_ORDER_USD) / price) * step - 1e-9) / step, szDecimals));
};
const buyOf = (side: Side, opening: boolean): "buy" | "sell" => ((side === "long") === opening ? "buy" : "sell");
const quoteOf = (q: LegsQuote, leg: LegId) => (leg === "a" ? q.a : q.b);

/** The exit orders of both legs: reduce-only IOC within 0.5 % of the mark, one each for what it holds. */
function exits(p: LegsParams, s: LegsState, q: LegsQuote, key: () => string): readonly LegOrder[] {
  const out: LegOrder[] = [];
  for (const leg of ["a", "b"] as const) {
    const coins = s.held[leg];
    if (!(coins > 0)) continue;
    const m = market(p, leg);
    const side = buyOf(sideOf(p, leg), false);
    const mark = quoteOf(q, leg).mark;
    out.push({ key: key(), leg, side, kind: "ioc", price: wirePrice(side === "buy" ? mark * (1 + LEGS.exitBand) : mark * (1 - LEGS.exitBand), m.szDecimals), size: wireSize(coins, m.szDecimals), reduce: true, at: q.now });
  }
  return out;
}

/**
 * What the unit does now. Idle — the thin leg post-only when nothing holds it back; first — its rest cancelled after two
 * minutes, the liquid leg's IOC once it filled; open — both legs closed together on any exit; unwinding or closing — the
 * exits sent again while anything is held. `key` — a fresh key for a new order.
 */
export function legsStep(p: LegsParams, s: LegsState, q: LegsQuote, key: () => string): Readonly<{ state: LegsState; actions: readonly LegsAction[] }> {
  if (s.phase === "done") return { state: s, actions: [] };
  const actions: LegsAction[] = [];
  const thin = p.thin;
  const liquid = other(thin);
  const priced = q.a.mark > 0 && q.b.mark > 0 && q.a.bid > 0 && q.b.bid > 0 && q.a.ask > 0 && q.b.ask > 0;

  if (s.phase === "unwinding" || s.phase === "closing") {
    if (s.held.a <= 0 && s.held.b <= 0) {
      if (s.phase === "unwinding") {
        const unwinds = s.unwinds + 1;
        if (unwinds >= LEGS.unwindsMax) return { state: { ...s, phase: "done", ioc: [], unwinds, ended: "UNWOUND" }, actions: [{ kind: "end", why: "UNWOUND" }] };
        return { state: { ...s, phase: "idle", ioc: [], unwinds, entry: { a: null, b: null } }, actions };
      }
      const why = s.closing ?? "HAND";
      /* Funding closes when the gap turns, and may open again when it pays; every other exit ends the bot. */
      if (why === "FUNDING") return { state: { ...s, phase: "idle", ioc: [], closing: null, entry: { a: null, b: null }, openedAt: null }, actions };
      return { state: { ...s, phase: "done", ioc: [], ended: why }, actions: [{ kind: "end", why }] };
    }
    if (s.ioc.length > 0 || !priced) return { state: s, actions };
    const out = exits(p, s, q, key);
    for (const order of out) actions.push({ kind: "place", order });
    return { state: { ...s, ioc: out }, actions };
  }

  if (s.phase === "open") {
    const entry = s.entry;
    let why: LegsEnd | null = null;
    if (priced && entry.a && entry.b && spreadMove(p, { a: entry.a, b: entry.b }, { a: q.a.mark, b: q.b.mark }) <= -p.spreadStopBps / 10_000) why = "SPREAD";
    else if ((q.margin.a ?? 0) >= LEGS.marginExit || (q.margin.b ?? 0) >= LEGS.marginExit) why = "MARGIN";
    else if (q.event) why = "EVENT";
    else if (s.openedAt !== null && q.now - s.openedAt >= p.horizonHours * 3_600_000) why = "HORIZON";
    else if (p.mode === "funding" && q.funding.a !== null && q.funding.b !== null && netFundingRate(p, q.funding.a, q.funding.b) < 0) why = "FUNDING";
    if (!why) return { state: s, actions };
    actions.push({ kind: "close", why });
    const out = priced ? exits(p, s, q, key) : [];
    for (const order of out) actions.push({ kind: "place", order });
    return { state: { ...s, phase: "closing", closing: why, ioc: out }, actions };
  }

  if (s.phase === "second") {
    /* The IOC's answer is the executor's (`legsAnswered`): nothing to do until it came. */
    return { state: s, actions };
  }

  if (s.phase === "first") {
    const r = s.resting;
    const filled = s.held[thin];
    if (r && q.now - r.at < LEGS.restMs) return { state: s, actions };
    if (r) actions.push({ kind: "cancel", key: r.key, leg: thin });
    if (!(filled > 0)) return { state: { ...s, phase: "idle", resting: null }, actions };
    /* Part of the thin leg filled and its rest is over: the liquid leg for what did. */
    return secondLeg(p, { ...s, resting: null }, q, key, actions);
  }

  /* Idle: a new unit, when nothing holds it back. */
  if (!priced) return waitFor(s, "PRICE", actions);
  if (q.blackout) return waitFor(s, "BLACKOUT", actions);
  if (!depthAllows(p.usd, q.a.depthUsd) || !depthAllows(p.usd, q.b.depthUsd)) return waitFor(s, "DEPTH", actions);
  if (p.mode === "funding") {
    if (q.funding.a === null || q.funding.b === null) return waitFor(s, "FUNDING", actions);
    if (!fundingCovers(p, q.funding.a, q.funding.b, q.trip).ok) return waitFor(s, "FUNDING", actions);
  }
  const m = market(p, thin);
  const tq = quoteOf(q, thin);
  const side = buyOf(sideOf(p, thin), true);
  const price = side === "buy" ? tq.bid : tq.ask;
  const size = coinsAtLeast(p.usd, price, m.szDecimals);
  if (!(size * price >= MIN_ORDER_USD - 1e-9)) return waitFor(s, "PRICE", actions);
  const order: LegOrder = { key: key(), leg: thin, side, kind: "alo", price: wirePrice(price, m.szDecimals), size: wireSize(size, m.szDecimals), reduce: false, at: q.now };
  actions.push({ kind: "place", order });
  return { state: { ...s, phase: "first", resting: order, waiting: null }, actions };
}

function waitFor(s: LegsState, why: "BLACKOUT" | "DEPTH" | "FUNDING" | "PRICE", actions: LegsAction[]): Readonly<{ state: LegsState; actions: readonly LegsAction[] }> {
  if (s.waiting === why) return { state: s, actions };
  return { state: { ...s, waiting: why }, actions: [...actions, { kind: "wait", why }] };
}

/** The liquid leg's IOC for the dollars the thin leg filled, its limit `slipBps` past the price seen now. */
function secondLeg(p: LegsParams, s: LegsState, q: LegsQuote, key: () => string, actions: LegsAction[]): Readonly<{ state: LegsState; actions: readonly LegsAction[] }> {
  const thin = p.thin;
  const liquid = other(thin);
  const m = market(p, liquid);
  const lq = quoteOf(q, liquid);
  const side = buyOf(sideOf(p, liquid), true);
  const seen = side === "buy" ? lq.ask : lq.bid;
  const usd = s.held[thin] * (s.entry[thin] ?? quoteOf(q, thin).mark);
  const size = lot(usd / seen, m.szDecimals);
  if (!(seen > 0) || !(size > 0) || size * seen < MIN_ORDER_USD - 1e-9) {
    /* Too little filled for a second leg of $10: the first is unwound. */
    actions.push({ kind: "unwind" });
    const out = exits(p, s, q, key);
    for (const order of out) actions.push({ kind: "place", order });
    return { state: { ...s, phase: "unwinding", ioc: out }, actions };
  }
  const limit = side === "buy" ? seen * (1 + p.slipBps / 10_000) : seen * (1 - p.slipBps / 10_000);
  const order: LegOrder = { key: key(), leg: liquid, side, kind: "ioc", price: wirePrice(limit, m.szDecimals), size: wireSize(size, m.szDecimals), reduce: false, at: q.now };
  actions.push({ kind: "place", order });
  return { state: { ...s, phase: "second", ioc: [order] }, actions };
}

/** A fill of one of its orders: the coins and the entry counted. The thin leg filled whole goes on to the liquid leg. */
export function legsFill(p: LegsParams, s: LegsState, fill: Readonly<{ key: string; size: number; price: number }>): LegsState {
  const order = s.resting?.key === fill.key ? s.resting : s.ioc.find((o) => o.key === fill.key);
  if (!order || !(fill.size > 0)) return s;
  const leg = order.leg;
  const held = { ...s.held };
  const entry = { ...s.entry };
  if (order.reduce) held[leg] = Math.max(0, held[leg] - fill.size);
  else {
    const was = held[leg];
    held[leg] = was + fill.size;
    entry[leg] = ((entry[leg] ?? 0) * was + fill.price * fill.size) / held[leg];
  }
  let next: LegsState = { ...s, held, entry };
  if (order.kind === "alo" && s.resting) {
    const left = Number(s.resting.size) - fill.size;
    next = { ...next, resting: left > 1e-12 ? { ...s.resting, size: wireSize(left, market(p, leg).szDecimals) } : null };
  }
  return next;
}

/**
 * The answer of the IOCs out: what filled is counted already (`legsFill`); this says they are done. The second leg not
 * wholly filled — the unit is unwound (rule 3); an exit not wholly filled — sent again on the next step.
 */
export function legsAnswered(p: LegsParams, s: LegsState, q: LegsQuote, key: () => string): Readonly<{ state: LegsState; actions: readonly LegsAction[] }> {
  if (s.phase === "second") {
    const thin = p.thin;
    const liquid = other(thin);
    const tm = market(p, thin);
    const want = s.held[thin] * (s.entry[thin] ?? 0);
    const got = s.held[liquid] * (s.entry[liquid] ?? 0);
    /* Matched within a lot of the liquid leg: the unit is open. */
    const lotUsd = 10 ** -market(p, liquid).szDecimals * (s.entry[liquid] ?? quoteOf(q, liquid).mark) + 10 ** -tm.szDecimals * (s.entry[thin] ?? 0);
    if (got > 0 && Math.abs(want - got) <= Math.max(lotUsd, want * 0.002)) return { state: { ...s, phase: "open", ioc: [], openedAt: q.now, units: s.units + 1 }, actions: [] };
    const actions: LegsAction[] = [{ kind: "unwind" }];
    const out = exits(p, { ...s, ioc: [] }, q, key);
    for (const order of out) actions.push({ kind: "place", order });
    return { state: { ...s, phase: "unwinding", ioc: out }, actions };
  }
  if (s.phase === "unwinding" || s.phase === "closing") return { state: { ...s, ioc: [] }, actions: [] };
  return { state: s, actions: [] };
}

/** «Stop»: what rests is cancelled and both legs are closed together. */
export function legsStop(p: LegsParams, s: LegsState, q: LegsQuote, key: () => string): Readonly<{ state: LegsState; actions: readonly LegsAction[] }> {
  if (s.phase === "done") return { state: s, actions: [] };
  const actions: LegsAction[] = [];
  if (s.resting) actions.push({ kind: "cancel", key: s.resting.key, leg: s.resting.leg });
  if (s.held.a <= 0 && s.held.b <= 0) return { state: { ...s, phase: "done", resting: null, ended: "HAND" }, actions: [...actions, { kind: "end", why: "HAND" }] };
  actions.push({ kind: "close", why: "HAND" });
  const out = exits(p, s, q, key);
  for (const order of out) actions.push({ kind: "place", order });
  return { state: { ...s, phase: "closing", closing: "HAND", resting: null, ioc: out }, actions };
}

// ---------- Hyperliquid's actions ----------

/** One exchange action of the unit: one dex, one builder rate, its orders. */
export type LegAction = Readonly<{ dex: string; tenths: number; orders: readonly LegOrder[] }>;

/**
 * The orders sent at one moment, as Hyperliquid's actions: one action a dex, and one builder rate an action — legs on two
 * dexes or on two rates go apart. Each action's orders are independent («na»): one leg's refusal
 * never takes the other with it, and the unit's rule 3 answers for a leg left alone.
 */
export function legActions(p: Pick<LegsParams, "a" | "b">, orders: readonly LegOrder[]): readonly LegAction[] {
  const out: { dex: string; tenths: number; orders: LegOrder[] }[] = [];
  for (const o of orders) {
    const m = o.leg === "a" ? p.a : p.b;
    const dex = dexOf(m.coin);
    const tenths = legTenths(o.kind, m.growth);
    const found = out.find((x) => x.dex === dex && x.tenths === tenths);
    if (found) found.orders.push(o);
    else out.push({ dex, tenths, orders: [o] });
  }
  return out;
}

// ---------- The test on history ----------

export type LegsReport = Readonly<{
  from: number;
  to: number;
  bars: number;
  net: number;
  fees: number;
  /** Above zero — received. */
  funding: number;
  slippage: number;
  fills: number;
  makerFills: number;
  units: number;
  unwinds: number;
  maxDrawdown: number;
  ended: LegsEnd | null;
  equity: readonly (readonly [t: number, equity: number])[];
}>;

/**
 * Two legs over two markets' hourly candles and funding, every fee and slippage paid. At each candle's open the unit
 * decides on the open prices; the thin leg's post-only fills when the candle trades through it; the liquid leg's IOC
 * fills at that candle's close — the price after the latency, unknown inside the hour — less the slippage, or not at all
 * when the close ran past its cap: then the unit is unwound at the next open. Exits fill at the next open, less the
 * slippage. Funding each hour on what each leg holds. A simulation, never a result.
 */
export function legsBacktest(input: Readonly<{ p: LegsParams; a: readonly Bar[]; b: readonly Bar[]; fundingA: readonly FundingRow[]; fundingB: readonly FundingRow[]; rates: Readonly<Record<LegId, LegRates>>; costs?: Costs; step?: number; from?: number }>): LegsReport {
  const p = input.p;
  const costs = input.costs ?? DEFAULT_COSTS;
  const step = input.step ?? 3_600_000;
  const byT = new Map(input.b.map((bar) => [bar.t, bar]));
  const pairs = [...input.a].sort((x, y) => x.t - y.t).flatMap((a) => (byT.has(a.t) ? [{ t: a.t, a, b: byT.get(a.t)! }] : []));
  const avg = (rows: readonly FundingRow[], t: number) => {
    const seen = rows.filter((r) => r.t <= t && r.t > t - 8 * 3_600_000);
    return seen.length ? seen.reduce((sum, r) => sum + r.rate, 0) / seen.length : null;
  };
  const rateAt = (rows: readonly FundingRow[], t: number) => rows.find((r) => r.t >= t && r.t < t + step)?.rate ?? null;
  let n = 0;
  const key = () => `l:${(n += 1)}`;
  let s = legsStart(pairs[0]?.t ?? 0);
  let realised = 0;
  let fees = 0;
  let funding = 0;
  let slippage = 0;
  let fills = 0;
  let makerFills = 0;
  let peak = 0;
  let maxDrawdown = 0;
  const equity: (readonly [number, number])[] = [];
  const slip = costs.slippageBps / 10_000;
  const trip = roundTrip(p, input.rates);

  const fill = (order: LegOrder, price: number, maker: boolean) => {
    const size = Number(order.size);
    const leg = order.leg;
    const side = sideOf(p, leg);
    if (order.reduce) {
      const coins = Math.min(size, s.held[leg]);
      const entry = s.entry[leg] ?? price;
      realised += (price - entry) * coins * (side === "long" ? 1 : -1);
    }
    fees += price * size * (maker ? input.rates[leg].maker : input.rates[leg].taker);
    fills += 1;
    if (maker) makerFills += 1;
    s = legsFill(p, s, { key: order.key, size: order.reduce ? Math.min(size, s.held[leg]) : size, price });
  };
  const takes = (order: LegOrder, bar: Bar, at: "o" | "c") => {
    const buy = order.side === "buy";
    const raw = at === "o" ? bar.o : bar.c;
    const price = buy ? raw * (1 + slip) : raw * (1 - slip);
    const limit = Number(order.price);
    if (buy ? price > limit : price < limit) return false;
    slippage += Math.abs(price - raw) * Number(order.size);
    fill(order, price, false);
    return true;
  };

  for (let i = 0; i < pairs.length; i += 1) {
    const { t, a, b } = pairs[i]!;
    for (const [leg, rows, bar] of [["a", input.fundingA, a], ["b", input.fundingB, b]] as const) {
      const rate = rateAt(rows, t);
      const coins = s.held[leg];
      if (rate !== null && coins > 0) funding += (sideOf(p, leg) === "long" ? -1 : 1) * coins * bar.o * rate;
    }
    /* Exits and unwinds out since the last candle fill at this open. */
    if ((s.phase === "unwinding" || s.phase === "closing") && s.ioc.length) {
      for (const order of s.ioc) takes(order, order.leg === "a" ? a : b, "o");
      s = legsAnswered(p, s, quoteAt(a, b, t), key).state;
    }
    if (s.phase !== "done" && (input.from === undefined || t >= input.from)) {
      const out = legsStep(p, s, { ...quoteAt(a, b, t), funding: { a: avg(input.fundingA, t), b: avg(input.fundingB, t) }, trip }, key);
      s = out.state;
    }
    /* The thin leg resting: filled when the candle trades through it; then the liquid leg's IOC at this candle's close. */
    if (s.phase === "first" && s.resting) {
      const r = s.resting;
      const bar = r.leg === "a" ? a : b;
      const through = r.side === "buy" ? bar.l < Number(r.price) : bar.h > Number(r.price);
      if (through) {
        fill(r, Number(r.price), true);
        const out = legsStep(p, { ...s, resting: s.resting && Number(s.resting.size) > 0 ? { ...s.resting, at: -Infinity } : null }, { ...quoteAt(a, b, t), funding: { a: avg(input.fundingA, t), b: avg(input.fundingB, t) }, trip }, key);
        s = out.state;
        if (s.phase === "second") {
          for (const order of s.ioc) takes(order, order.leg === "a" ? a : b, "c");
          s = legsAnswered(p, s, quoteAt(a, b, t + step - 1, "c"), key).state;
        }
      }
    }
    const value = realised - fees + funding + (["a", "b"] as const).reduce((sum, leg) => sum + (s.held[leg] > 0 && s.entry[leg] ? (sideOf(p, leg) === "long" ? 1 : -1) * ((leg === "a" ? a.c : b.c) - s.entry[leg]!) * s.held[leg] : 0), 0);
    peak = Math.max(peak, value);
    maxDrawdown = Math.max(maxDrawdown, peak - value);
    equity.push([t + step, value]);
  }
  const last = equity.at(-1)?.[1] ?? 0;
  return { from: input.from ?? pairs[0]?.t ?? 0, to: (pairs.at(-1)?.t ?? 0) + step, bars: pairs.length, net: last, fees, funding, slippage, fills, makerFills, units: s.units, unwinds: s.unwinds, maxDrawdown, ended: s.ended, equity };

  function quoteAt(a: Bar, b: Bar, now: number, at: "o" | "c" = "o"): LegsQuote {
    const pa = at === "o" ? a.o : a.c;
    const pb = at === "o" ? b.o : b.c;
    return {
      now,
      /* The book is not known on history: deep enough — the report says so. */
      a: { bid: pa * (1 - 0.0001), ask: pa * (1 + 0.0001), mark: pa, depthUsd: 1e15 },
      b: { bid: pb * (1 - 0.0001), ask: pb * (1 + 0.0001), mark: pb, depthUsd: 1e15 },
      funding: { a: null, b: null },
      margin: { a: null, b: null },
      blackout: false,
      event: false,
      trip,
    };
  }
}
