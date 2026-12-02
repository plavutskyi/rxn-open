/**
 * The pro desk's risk limits: three limits the person sets for the whole desk, and the rule that holds them at
 * every order the desk would send — from an order book's click, a key, the chart — before anything goes.
 *
 * - **The day's loss.** What the day came to — the results of what closed since local midnight less every fee, with the
 *   open positions' result now on top (`deskDay`) — at or under minus the limit: the desk opens nothing until the next
 *   local midnight.
 * - **Trades a day.** Each order that filled since local midnight is one trade, however many fills it took; funding is
 *   none. At the limit the desk opens nothing more today: the order that reaches it goes, the next one does not.
 * - **The largest position.** No order may leave a market's position worth more than this many dollars at its price —
 *   counted with the person's other resting orders on the same side, as if they all filled: ten limits of $1,000 under a
 *   $5,000 limit are not five allowed and five more resting.
 * - **Only the way out.** At a limit the desk sends no new order but a way out: a reduce-only order (Close, the
 *   position's stop-loss) always goes; Reverse — which opens the other side — does not. A cancel never asks. Nothing is
 *   cancelled or closed by the limit itself: an order already resting stays where the person left it.
 * - **Not read is not zero.** With the day's loss or the trades limited, an order that opens while the day is not read
 *   (a live account's fills not read yet) is refused, never let through on a count of nothing.
 *
 * - **Every order that may still be a trade counts.** The trades limit counts the orders filled today, every order that
 *   rests and may still fill, and every order on its way that the account does not show yet (`deskTrades`): five
 *   post-only clicks at nine trades of ten are not five allowed and fourteen filled.
 * - **Spot counts too.** A live account's spot fills are trades of the day, their fee taken in the base token said in
 *   dollars at the fill's price (`spotDayFills`); a fill of today that cannot be said in dollars leaves the day unread.
 * - **An action is every order it places.** A scale of twenty rungs is twenty trades, a TWAP each of its slices, a grid's
 *   batch each of its orders (`deskAction`): the trades limit refuses the whole action when it would pass the limit, and
 *   the largest position weighs all of its orders on a side together. A TWAP that runs counts the slices it has still to
 *   send (`twapAhead`) as orders that may still fill.
 * - **The open result is one sum for both accounts** (`deskOpenResult`): the perpetuals' result, and spot's result of
 *   the day. Live and Demo count the same.
 * - **Spot counts from the day's start, never from what a coin once cost** (`spotDayResult`): a coin held at midnight at
 *   its price at midnight (`priceAtStart`), one bought today at what it cost, one sold today at what it fetched — all
 *   valued now at the best bid. A bag up $2 000 since it was bought, or a coin given for nothing, does not hide today's
 *   loss; a bag down since long ago does not stop the desk every day. Spot's fills are then trades of the day with no
 *   result of their own (`spotDayFills`): their result is in spot's day, once. A coin held at midnight whose price then
 *   is not known leaves the day unread.
 *
 * The whole account in the mode traded: Demo's paper accounts or the live one — each its own day.
 *
 * Pure, no words. Relative imports only: `node --test` imports this module directly.
 */

import { DAY_STABLES, dayBounds, type DayOffset } from "./day-limit.ts";
import type { ProPlan } from "./prodom.ts";
import type { ProKind } from "./tick.ts";
import { TWAP_SLICE_MS, twapSlices } from "./twap-slices.ts";

export type DeskRisk = Readonly<{
  /** The day's loss in dollars at which the desk stops opening; null — no limit. */
  dayLossUsd: number | null;
  /** Orders filled a day after which the desk stops opening; null — no limit. */
  tradesPerDay: number | null;
  /** The largest position a market may hold, in dollars at its price; null — no limit. */
  maxPositionUsd: number | null;
}>;

/** No limit at all: the desk as it was. Every limit is the person's to set. */
export const DESK_RISK_OFF: DeskRisk = { dayLossUsd: null, tradesPerDay: null, maxPositionUsd: null };

/** Each limit's range: past an end, that end — a limit set too strict stays strict, never «none». */
export const DESK_RISK_BOUNDS: Readonly<Record<keyof DeskRisk, readonly [number, number]>> = {
  dayLossUsd: [1, 100_000_000],
  tradesPerDay: [1, 10_000],
  maxPositionUsd: [10, 1_000_000_000],
};

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function bounded(key: keyof DeskRisk, raw: unknown): number | null {
  if (!finite(raw) || raw <= 0) return null;
  const [low, high] = DESK_RISK_BOUNDS[key];
  const held = Math.min(high, Math.max(low, raw));
  return key === "tradesPerDay" ? Math.round(held) : Math.round(held * 100) / 100;
}

/** The limits as a device kept them: each a positive number in its range, or none. */
export function deskRiskOf(raw: unknown): DeskRisk {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return { dayLossUsd: bounded("dayLossUsd", value.dayLossUsd), tradesPerDay: bounded("tradesPerDay", value.tradesPerDay), maxPositionUsd: bounded("maxPositionUsd", value.maxPositionUsd) };
}

/** Whether any limit is set. */
export const deskRiskSet = (limits: DeskRisk): boolean => limits.dayLossUsd !== null || limits.tradesPerDay !== null || limits.maxPositionUsd !== null;

/* ------------------------------------------------------------------ the day -- */

/**
 * A fill as the desk counts its day: when, the order it belongs to (one trade, however many fills), what it closed less
 * its fees (the venue's and the builder's), and whether it is a trade at all (funding is not).
 */
/** `closes` — the fill closed something of a position: what a book's list of the day's trades shows (an opening fill is its fee alone). */
export type DayFill = Readonly<{ time: number; order: string | number | null; result: number; trade: boolean; closes?: boolean }>;

export type DeskDay = Readonly<{
  /** The results of what closed since the day began, every fee off. */
  closed: number;
  /** The open positions' result now. */
  open: number;
  /** Both: what the day came to. Above zero — made. */
  result: number;
  /** Orders filled since the day began. */
  trades: number;
}>;

/** What the day came to from `since`: the closed results less fees, the open result on top, and the orders filled. */
export function deskDay(fills: readonly DayFill[], since: number, open: number): DeskDay {
  let closed = 0;
  const orders = new Set<string>();
  let loose = 0;
  for (const fill of fills) {
    if (!finite(fill.time) || fill.time < since) continue;
    if (finite(fill.result)) closed += fill.result;
    if (!fill.trade) continue;
    /* A fill without an order of its own is a trade of its own. */
    if (fill.order === null || fill.order === "") loose += 1;
    else orders.add(String(fill.order));
  }
  const openNow = finite(open) ? open : 0;
  return { closed, open: openNow, result: closed + openNow, trades: orders.size + loose };
}

/* ------------------------------------------------------------------ the state -- */

export type DeskRiskBlock = "DAY_LOSS" | "TRADES" | "UNREAD";

export type DeskRiskState = Readonly<{
  /** The day as counted; null — not read. */
  day: DeskDay | null;
  /** Why the desk opens nothing now; null — it may. */
  block: DeskRiskBlock | null;
  /** Dollars the day may still lose before the limit; null — no limit or not read. */
  lossLeft: number | null;
  /** Trades left today; null — no limit or not read. */
  tradesLeft: number | null;
  /** When the day ends and its limits start again: the next local midnight. */
  resetsAt: number;
}>;

/** Where the desk stands against its limits now: what blocks it, what is left, and when the day starts again. */
export function deskRiskState(limits: DeskRisk, day: DeskDay | null, now: number, offset: DayOffset): DeskRiskState {
  const { until } = dayBounds(now, offset);
  const daily = limits.dayLossUsd !== null || limits.tradesPerDay !== null;
  if (!day) return { day: null, block: daily ? "UNREAD" : null, lossLeft: null, tradesLeft: null, resetsAt: until };
  const lossLeft = limits.dayLossUsd === null ? null : Math.max(0, limits.dayLossUsd + day.result);
  const tradesLeft = limits.tradesPerDay === null ? null : Math.max(0, limits.tradesPerDay - day.trades);
  const block: DeskRiskBlock | null = limits.dayLossUsd !== null && day.result <= -limits.dayLossUsd + 1e-9 ? "DAY_LOSS" : limits.tradesPerDay !== null && day.trades >= limits.tradesPerDay ? "TRADES" : null;
  return { day, block, lossLeft, tradesLeft, resetsAt: until };
}

/* ------------------------------------------------------------------ an order -- */

/**
 * An order the desk would send, as the limits weigh it: its side, coins and price, whether it only reduces, the market's
 * position now (coins, signed: above zero long) and the coins the person's other orders rest with on the same side.
 */
export type DeskOrder = Readonly<{ side: "buy" | "sell"; size: number; price: number; reduceOnly: boolean; position: number; resting: number }>;

export type DeskRiskWhy = DeskRiskBlock | "MAX_SIZE";

/** The position an order would leave on its market, every resting order of its side filled too: coins, signed. */
export function positionAfter(order: DeskOrder): number {
  const sign = order.side === "buy" ? 1 : -1;
  const resting = finite(order.resting) && order.resting > 0 ? order.resting : 0;
  const size = finite(order.size) && order.size > 0 ? order.size : 0;
  return (finite(order.position) ? order.position : 0) + sign * (resting + size);
}

/**
 * Whether the limits let an order go: null — it goes; else why not. A way out (reduce-only) always goes. A day's limit
 * reached stops every order that opens; the largest position stops an order that would leave the position larger than
 * it was and over the limit — one that only brings the position down, or turns it over to no more than it was, goes.
 */
export function deskRiskCheck(limits: DeskRisk, state: DeskRiskState, order: DeskOrder): DeskRiskWhy | null {
  if (order.reduceOnly) return null;
  if (state.block) return state.block;
  if (limits.maxPositionUsd !== null) {
    const before = Math.abs(finite(order.position) ? order.position : 0);
    const after = Math.abs(positionAfter(order));
    if (after > before + 1e-12 && after * (finite(order.price) && order.price > 0 ? order.price : 0) > limits.maxPositionUsd + 1e-9) return "MAX_SIZE";
  }
  return null;
}

/**
 * The most coins a step on this side may take while only bringing the position toward nothing — every resting order of
 * its side filled first (`positionAfter`): a long of 10 with a sale of 6 resting leaves room to sell 4, so neither the
 * step nor the resting sale can turn the position over. None when the side adds, or nothing is held. A spot sale is
 * bounded by the coins themselves: no room is counted for it here.
 */
export function deskExitRoom(order: Omit<DeskOrder, "size" | "reduceOnly" | "price">): number {
  const held = finite(order.position) ? order.position : 0;
  const closing = order.side === "buy" ? held < 0 : held > 0;
  if (!closing) return 0;
  const resting = finite(order.resting) && order.resting > 0 ? order.resting : 0;
  return Math.max(0, Math.abs(held) - resting);
}

/** The most coins an order on this side may add before the largest position stops it; null — no limit. */
export function deskRoom(limits: DeskRisk, order: Omit<DeskOrder, "size" | "reduceOnly">): number | null {
  if (limits.maxPositionUsd === null || !(order.price > 0)) return null;
  const most = limits.maxPositionUsd / order.price;
  const sign = order.side === "buy" ? 1 : -1;
  const start = (finite(order.position) ? order.position : 0) + sign * (finite(order.resting) ? Math.max(0, order.resting) : 0);
  /* How far the position may move this way: up to the limit on its far side. */
  return Math.max(0, sign > 0 ? most - start : most + start);
}

/* ------------------------------------------------------------------ an order of the desk, weighed -- */

/** A plan the desk would send: anything but a refusal. */
export type DeskPlan = Exclude<ProPlan, { kind: "refuse" }>;

/**
 * A market as the limits weigh it: the person's resting limits and triggers on it — each with its side and coins, a
 * trigger with whether it only reduces (a take-profit, a stop-loss) — and the position, signed coins (above zero long).
 */
export type DeskHolding = Readonly<{
  orders: readonly Readonly<{ side: "buy" | "sell"; size: number; oid?: number }>[];
  stops: readonly Readonly<{ side: "buy" | "sell"; size: number; reduceOnly: boolean; oid?: number }>[];
  position: Readonly<{ size: number }> | null;
}>;

/**
 * An order as the day and the holdings both name it: its market (`perp:BTC`, `spot:@142`) and its id there. A fill and
 * the order it belongs to, resting still, are one order — counted once.
 */
export const deskOrderId = (market: string, oid: number | string): string => `${market}#${oid}`;

/** An order before the limits weigh it on its market: its side, coins and price, and whether it only reduces. */
export type DeskAsk = Readonly<{ side: "buy" | "sell"; size: number; price: number; reduceOnly: boolean }>;

/**
 * An order as the limits weigh it on its market: a spot sale only ever reduces (spot has no shorts); the position and
 * the coins the person's other orders rest with on the order's side — every resting limit, and every trigger that opens —
 * come from the market's holding.
 */
export function deskOrder(ask: DeskAsk, kind: ProKind, holding: DeskHolding): DeskOrder {
  const same = (o: Readonly<{ side: "buy" | "sell"; size: number }>) => o.side === ask.side && finite(o.size) && o.size > 0;
  const resting = holding.orders.filter(same).reduce((sum, o) => sum + o.size, 0) + holding.stops.filter((s) => same(s) && !s.reduceOnly).reduce((sum, s) => sum + s.size, 0);
  const position = holding.position && finite(holding.position.size) ? holding.position.size : 0;
  return { side: ask.side, size: ask.size, price: ask.price, reduceOnly: ask.reduceOnly || (kind === "spot" && ask.side === "sell"), position, resting };
}

/** A plan's coins, its price — a limit's, a market order's best, a stop's trigger — and whether it only reduces. */
export function deskAskOf(plan: DeskPlan): DeskAsk {
  const price = plan.kind === "limit" ? Number(plan.price) : plan.kind === "market" ? plan.price : Number(plan.trigger);
  return { side: plan.side, size: Number(plan.size), price, reduceOnly: plan.kind !== "limit" && plan.reduceOnly };
}

/** A plan as the limits weigh it on its market. */
export const deskOrderOf = (plan: DeskPlan, kind: ProKind, holding: DeskHolding): DeskOrder => deskOrder(deskAskOf(plan), kind, holding);

/* ------------------------------------------------------------------ what may still be a trade -- */

/**
 * The orders resting on every market of the account that may each still fill as a trade: every resting limit, and
 * every trigger that opens. A take-profit or a stop-loss is the way out, and of the two on a position only one fills:
 * neither is counted.
 */
export function deskResting(holdings: Iterable<DeskHolding>): number {
  let n = 0;
  for (const h of holdings) n += h.orders.length + h.stops.filter((s) => !s.reduceOnly).length;
  return n;
}

/** The orders of `deskResting`, by market, each named as the day names it (`deskOrderId`); one with no id, by its place. */
export function deskRestingIds(holdings: Readonly<Record<string, DeskHolding>>): string[] {
  const out: string[] = [];
  for (const [market, h] of Object.entries(holdings)) {
    h.orders.forEach((o, i) => out.push(deskOrderId(market, o.oid ?? `?${i}`)));
    h.stops.forEach((s, i) => s.reduceOnly || out.push(deskOrderId(market, s.oid ?? `?s${i}`)));
  }
  return out;
}

/**
 * The resting orders that are not trades of the day already: an order that filled in part today and rests still is one
 * trade, counted with its fills — never twice.
 */
export function restingBeyond(resting: readonly string[], fills: readonly DayFill[], since: number): number {
  const filled = new Set<string>();
  for (const f of fills) if (f.trade && finite(f.time) && f.time >= since && f.order !== null && f.order !== "") filled.add(String(f.order));
  return resting.filter((id) => !filled.has(id)).length;
}

/**
 * An action on its way, counted as trades until the account shows it — filled, or resting: when it went, the trades the
 * desk counted then (filled and resting), so an order is never counted twice once the account shows it, and how many
 * orders it is (`n`, one when not given): a scale's rungs, a TWAP's slices.
 */
export type DeskSent = Readonly<{ at: number; base: number; n?: number }>;

/** How long an order on its way counts before the account shows it, ms: the account's fills and orders are read sooner. */
export const DESK_SENT_MS = 10_000;

/**
 * The trades the limit counts now: the orders filled today, the orders resting that may still fill, and each order on
 * its way that the account does not show yet — each once. An order that went shows in the account as a fill or a
 * resting order and then counts there; one the venue refused counts no longer than `DESK_SENT_MS`.
 */
export function deskTrades(filled: number, resting: number, sent: readonly DeskSent[], now: number): number {
  let most = (finite(filled) ? filled : 0) + (finite(resting) ? resting : 0);
  for (const s of sent) if (finite(s.at) && now - s.at >= 0 && now - s.at < DESK_SENT_MS && finite(s.base)) most = Math.max(most, s.base + sentCount(s.n));
  return most;
}

/** How many orders an action on its way is: one when not said. */
const sentCount = (n: number | undefined): number => (finite(n) && n >= 1 ? Math.round(n) : 1);

/** A TWAP as the account lists it: when it started, its minutes, whether it only reduces, whether it runs or waits for its trigger. */
export type DeskTwap = Readonly<{ startedAt: number; minutes: number; reduceOnly: boolean; running: boolean; live: boolean }>;

/**
 * The slices the account's TWAPs have still to send that may each be a trade: a TWAP that only reduces is the way out
 * and counts none, one that ended none. One waiting for its trigger has all of them ahead; one that runs, every slice
 * but those sent more than a slice ago — the slice just sent may not be among the fills read yet.
 */
export function twapAhead(twaps: Iterable<DeskTwap>, now: number): number {
  let n = 0;
  for (const t of twaps) {
    if (!t.live || t.reduceOnly) continue;
    const slices = twapSlices(t.minutes);
    if (!t.running || !finite(t.startedAt)) {
      n += slices;
      continue;
    }
    const past = Math.max(0, Math.floor((now - t.startedAt) / TWAP_SLICE_MS));
    n += Math.max(0, slices - past);
  }
  return n;
}

/* ------------------------------------------------------------------ an action of many orders -- */

/**
 * One order of an action as the limits weigh it: its market (`perp:BTC`, `spot:@142`), kind, side, coins and price,
 * whether it only reduces, and how many orders it comes to (`count`, one when not said) — a TWAP its slices.
 */
export type DeskLeg = DeskAsk & Readonly<{ market: string; kind: ProKind; count?: number }>;

/** An action as the limits weigh it: its orders that open — one a side of a market — and the trades it may come to. */
export type DeskAction = Readonly<{ orders: readonly DeskOrder[]; trades: number }>;

/**
 * An action of many orders as the limits weigh it. Each order that opens is a trade it may come to (`count` of them for
 * a TWAP); the orders that open on one side of a market are weighed as one — their coins summed, at the highest price
 * among them, never worth less than any one of them — against the market's position and the person's other resting
 * orders on that side. A way out (reduce-only, a spot sale) is neither.
 */
export function deskAction(legs: readonly DeskLeg[], holdingOf: (market: string) => DeskHolding): DeskAction {
  const sides = new Map<string, { ask: DeskAsk; kind: ProKind; market: string }>();
  let trades = 0;
  for (const leg of legs) {
    const reduces = leg.reduceOnly || (leg.kind === "spot" && leg.side === "sell");
    if (reduces || !finite(leg.size) || leg.size <= 0) continue;
    trades += sentCount(leg.count);
    const key = `${leg.market}|${leg.side}`;
    const price = finite(leg.price) && leg.price > 0 ? leg.price : 0;
    const before = sides.get(key);
    if (!before) sides.set(key, { ask: { side: leg.side, size: leg.size, price, reduceOnly: false }, kind: leg.kind, market: leg.market });
    else before.ask = { ...before.ask, size: before.ask.size + leg.size, price: Math.max(before.ask.price, price) };
  }
  return { orders: [...sides.values()].map((s) => deskOrder(s.ask, s.kind, holdingOf(s.market))), trades };
}

/**
 * Whether the limits let an action go: null — it goes; else why not. An action with no order that opens is the way out
 * and always goes. A day's limit reached stops it; so does the trades limit when the action's trades would pass it — a
 * scale of twenty at no trades of ten is refused whole, never sent in part — and each side it opens is weighed against
 * the largest position. An action not weighed by its orders (none given: an outcome's share) is one trade.
 */
export function deskActionCheck(limits: DeskRisk, state: DeskRiskState, action: DeskAction): DeskRiskWhy | null {
  if (state.block) return state.block;
  if (limits.tradesPerDay !== null && state.day && state.day.trades + Math.max(1, action.trades) > limits.tradesPerDay) return "TRADES";
  for (const order of action.orders) {
    const why = deskRiskCheck(limits, state, order);
    if (why) return why;
  }
  return null;
}

/* ------------------------------------------------------------------ the live day -- */

/** A perpetual's fill as the account reads it: its market, when, its order, what it closed, Hyperliquid's fee and the builder's. */
export type PerpDayFill = Readonly<{ coin: string; time: number; orderId: number; closedPnl: number; fee: number; builderFee: number }>;

/** The live account's perpetual fills as the desk counts its day: what each closed less both fees, each a trade of its order. */
export function perpDayFills(fills: readonly PerpDayFill[]): DayFill[] {
  return fills.map((f) => ({ time: f.time, order: deskOrderId(`perp:${f.coin}`, f.orderId), result: (finite(f.closedPnl) ? f.closedPnl : 0) - (finite(f.fee) ? f.fee : 0) - (finite(f.builderFee) ? f.builderFee : 0), trade: true, closes: finite(f.closedPnl) && f.closedPnl !== 0 }));
}

/** The open positions' result now: the sum of each one's, a result not known counted as none. */
export function openResult(results: Iterable<number | null | undefined>): number {
  let sum = 0;
  for (const r of results) if (finite(r)) sum += r;
  return sum;
}

/**
 * The open result now, the same for the live account and Demo's: the perpetuals' result, and spot's result of the day
 * (`spotDayResult`, from the day's start).
 */
export function deskOpenResult(perps: Iterable<number | null | undefined>, spotDay: number): number {
  return openResult(perps) + (finite(spotDay) ? spotDay : 0);
}

/** A spot balance as the live account holds it: its token, its name, and all of it. */
export type SpotHeld = Readonly<{ token: number; coin?: string; total: number }>;

/** A spot pair as spot's day prices a token by it: its coin, its base token and name, its quote's name, its price now and whether it is the token's canonical pair. */
export type SpotPairNow = Readonly<{ coin: string; baseToken: number; base?: string; quote: string; mid: number | null; canonical?: boolean }>;

/**
 * The live account's spot as spot's day counts it (`spotDayResult`): each token once, by one pair quoted in a dollar
 * (`DAY_STABLES`) that trades it — its canonical pair first — with the coins held now, that pair's best bid (`bidOf`,
 * null where no fresh book shows one), its price now (`priceOf`: null — the venue lists no price for the pair; undefined
 * — not read yet, or too old to tell; the pair's listed price where no `priceOf` is given) and its price at the day's
 * start (`startOf`); today's trades on any dollar pair of the token, and today's moves of it in and out of spot that
 * were no trade (`moves`, by the token's name), are said under that one pair; `unread` — the pairs of tokens the ledger
 * moved in a way not known (`unknown`): spot's day is not read while there are any. A token with no such pair is left
 * out. A dollar itself (USDC, USDH as a pair's base) is money, not a position: never counted.
 */
export function liveSpotDay(
  balances: Iterable<SpotHeld>,
  pairs: readonly SpotPairNow[],
  trades: readonly SpotDayTrade[],
  prices: Readonly<{ bidOf: (coin: string) => number | null; priceOf?: (coin: string) => number | null | undefined; startOf: (coin: string) => number | null }>,
  moves: readonly SpotLedgerMove[] = [],
  unknown: readonly string[] = [],
): Readonly<{ coins: SpotDayCoin[]; trades: SpotDayTrade[]; moves: SpotDayMove[]; unread: string[] }> {
  const dollar = (name: string | undefined) => DAY_STABLES.has((name ?? "").toUpperCase());
  const by = new Map<number, SpotPairNow>();
  for (const pair of pairs) {
    if (!dollar(pair.quote) || dollar(pair.base)) continue;
    const before = by.get(pair.baseToken);
    if (!before || (pair.canonical === true && before.canonical !== true)) by.set(pair.baseToken, pair);
  }
  const tokenOf = new Map(pairs.map((pair) => [pair.coin, pair.baseToken]));
  const named = (coin: string): string | null => {
    const token = tokenOf.get(coin);
    return token === undefined ? null : (by.get(token)?.coin ?? null);
  };
  const said = trades.flatMap((t) => {
    const coin = named(t.coin);
    return coin ? [{ ...t, coin }] : [];
  });
  /* A move names its token by name («HYPE», or «HYPE:0x…» with its id): the pair whose base it is. */
  const byName = new Map<string, SpotPairNow>();
  for (const pair of by.values()) if (pair.base) byName.set(pair.base.toUpperCase(), pair);
  const pairNamed = (token: string): SpotPairNow | undefined => {
    const name = token.split(":")[0]!.toUpperCase();
    return dollar(name) ? undefined : byName.get(name);
  };
  const moved: SpotDayMove[] = moves.flatMap((m) => {
    const pair = pairNamed(m.token);
    return pair && finite(m.size) && m.size !== 0 ? [{ coin: pair.coin, size: m.size, usd: m.usd }] : [];
  });
  /* A kind not known that named no token (`?kind`): which pair it moved cannot be told — spot's day is not read. */
  const unread = [...new Set(unknown.flatMap((token) => (token.startsWith("?") ? [token] : (pairNamed(token)?.coin ?? []))))];
  const coins: SpotDayCoin[] = [];
  const seen = new Set<string>();
  const add = (pair: SpotPairNow, held: number) => {
    if (seen.has(pair.coin)) return;
    seen.add(pair.coin);
    const bid = prices.bidOf(pair.coin);
    if (!prices.priceOf) {
      coins.push({ coin: pair.coin, coins: held, bid, price: pair.mid, start: prices.startOf(pair.coin) });
      return;
    }
    const now = prices.priceOf(pair.coin);
    coins.push({ coin: pair.coin, coins: held, bid, price: finite(now) && now > 0 ? now : null, ...(now === undefined ? { stale: true } : {}), start: prices.startOf(pair.coin) });
  };
  for (const held of balances) {
    const pair = by.get(held.token);
    if (!pair || dollar(held.coin) || !finite(held.total) || held.total <= 0) continue;
    add(pair, held.total);
  }
  /* Sold out or moved out today: held at the start, none now — its start still counts. */
  for (const coin of [...said.map((t) => t.coin), ...moved.map((m) => m.coin)]) {
    const token = tokenOf.get(coin);
    const pair = token === undefined ? undefined : by.get(token);
    if (pair) add(pair, 0);
  }
  return { coins, trades: said, moves: moved, unread };
}

/* ------------------------------------------------------------------ spot's moves -- */

/**
 * A token moved in or out of the live account's spot today with no trade — sent to or from another account (a
 * sub-account, HyperEVM's bridge address among them), staked or unstaked, given at genesis, spent on a deploy — as the
 * account's ledger says it: the token's name, coins in (+) or out (−), and what they were worth in dollars then, where the
 * ledger says (null — valued at the price now).
 */
export type SpotLedgerMove = Readonly<{ time: number; token: string; size: number; usd: number | null }>;

/** A move of today said under its dollar pair (`liveSpotDay`): the pair's coin, coins in (+) or out (−), dollars then. */
export type SpotDayMove = Readonly<{ coin: string; size: number; usd: number | null }>;

/**
 * How many rows one answer of the ledger gives at most when asked for a span of time: an answer that full may be cut
 * short, and the next page is asked from its last row's time (`ledgerNextPage`).
 */
export const LEDGER_PAGE = 500;

/**
 * Where to ask the ledger's next page from: the last row's time when the page is full (rows of that moment come again,
 * and `ledgerRows` keeps each once); null — the page was the last.
 */
export function ledgerNextPage(page: unknown): number | null {
  if (!Array.isArray(page) || page.length < LEDGER_PAGE) return null;
  const last = ledgerNum(ledgerRecord(page[page.length - 1])?.time);
  return last === null ? null : last;
}

/** The ledger's pages as one list of rows, each row once (a page asked from a moment repeats that moment's rows); null — a page that is not a ledger. */
export function ledgerRows(pages: readonly unknown[]): unknown[] | null {
  const seen = new Set<string>();
  const rows: unknown[] = [];
  for (const page of pages) {
    if (!Array.isArray(page)) return null;
    for (const raw of page) {
      const key = JSON.stringify(raw);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(raw);
    }
  }
  return rows;
}

/**
 * Every kind of row the ledger writes (`userNonFundingLedgerUpdates`), and what each does to a spot token spot's day
 * counts — nothing (dollars, perpetuals' margin, vaults), or a move in or out of spot. A kind not here is not known: the
 * tokens it names leave the day unread, never taken for «nothing moved».
 */
const LEDGER_KINDS = {
  /** Dollars between the account's perpetuals and spot. */
  accountClassTransfer: "dollars",
  deposit: "dollars",
  withdraw: "dollars",
  internalTransfer: "dollars",
  subAccountTransfer: "dollars",
  vaultCreate: "dollars",
  vaultDeposit: "dollars",
  vaultWithdraw: "dollars",
  vaultDistribution: "dollars",
  vaultLeaderCommission: "dollars",
  /** A perpetuals' position closed by the venue: its result is in the fills, not a spot token. */
  liquidation: "dollars",
  /** Spot tokens to or from another account — a sub-account, HyperEVM's bridge address among them. */
  spotTransfer: "move",
  /** A token between accounts, or between the account's spot and a perpetuals' dex (its own or a HIP-3 one). */
  send: "move",
  /** HYPE staked (out of spot) or unstaked (back into it). */
  cStakingTransfer: "move",
  /** A token supplied or repaid (out of spot), withdrawn or borrowed (into it). */
  borrowLend: "move",
  /** A token spent on a deploy's gas auction. */
  deployGasAuction: "move",
  /** A token spent to turn on a dex's abstraction. */
  activateDexAbstraction: "move",
  /** A token given at a token's genesis. */
  spotGenesis: "move",
  /** Rewards claimed into spot. */
  rewardsClaim: "move",
} as const satisfies Record<string, "dollars" | "move">;

const ledgerRecord = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
/** A number the ledger writes as a string or a number; null — none. */
export const ledgerNum = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * Whether a row of the ledger may move a spot token spot's day counts — kept by a reader that keeps the day's rows: not a
 * kind that moves only dollars or perpetuals' margin, nor one that moves a dollar. A row not read keeps (it is told
 * when it is counted). Dollars sent in by anyone — dust of USDC — are neither kept nor counted.
 */
export function ledgerKeeps(raw: unknown): boolean {
  const delta = ledgerRecord(ledgerRecord(raw)?.delta);
  if (!delta) return true;
  const kind = typeof delta.type === "string" ? delta.type : "";
  const what = (LEDGER_KINDS as Record<string, "dollars" | "move" | undefined>)[kind];
  if (what === "dollars") return false;
  const token = typeof delta.token === "string" ? delta.token : null;
  return !(token !== null && DAY_STABLES.has(token.split(":")[0]!.toUpperCase()));
}

/**
 * Today's moves of spot tokens with no trade, from the account's ledger (`userNonFundingLedgerUpdates` since the day's
 * start, every page — `ledgerRows`): `moves` — each token in or out of spot; `unknown` — tokens a kind of row not known
 * here names, whose way cannot be told, and `?<kind>` for such a row that names none (spot's day is then not read:
 * unknown is never «nothing moved»). A row
 * later than `until` (the moment the spot balances were read) is left for the next read: the balances do not hold it
 * yet. Null — not a ledger, or a row of a known kind that cannot be read. A dollar moved is money, not a position: left
 * out.
 */
export function spotLedgerMoves(rows: unknown, me: string, since: number, until: number = Number.POSITIVE_INFINITY): Readonly<{ moves: SpotLedgerMove[]; unknown: string[] }> | null {
  if (!Array.isArray(rows)) return null;
  const self = me.toLowerCase();
  const moves: SpotLedgerMove[] = [];
  const unknown = new Set<string>();
  for (const raw of rows) {
    const row = ledgerRecord(raw);
    const delta = ledgerRecord(row?.delta);
    const time = ledgerNum(row?.time);
    if (!row || !delta || time === null) return null;
    if (time < since || time > until) continue;
    const kind = typeof delta.type === "string" ? delta.type : "";
    const token = typeof delta.token === "string" ? delta.token : null;
    const name = (token ?? "").split(":")[0]!.toUpperCase();
    const what = (LEDGER_KINDS as Record<string, "dollars" | "move" | undefined>)[kind];
    if (what === undefined) {
      /* A kind not known that names no token may still move one: unknown is never «nothing moved» (`?kind`). */
      if (!token) unknown.add(`?${kind}`);
      else if (!DAY_STABLES.has(name)) unknown.add(token);
      continue;
    }
    if (what === "dollars" || !token || DAY_STABLES.has(name)) continue;
    const amount = ledgerNum(delta.amount);
    if (amount === null) return null;
    const usd = ledgerNum(delta.usdcValue);
    const add = (size: number) => {
      if (size !== 0) moves.push({ time, token, size, usd: usd === null ? null : Math.abs(usd) });
    };
    const coins = Math.abs(amount);
    if (kind === "spotTransfer" || kind === "send") {
      const from = typeof delta.user === "string" ? delta.user.toLowerCase() : "";
      const to = typeof delta.destination === "string" ? delta.destination.toLowerCase() : "";
      /* A spot transfer is spot to spot; a send names its dexes — «spot», or a perpetuals' dex («» Hyperliquid's own, a HIP-3 one by name). */
      const fromSpot = kind === "spotTransfer" || delta.sourceDex === "spot";
      const toSpot = kind === "spotTransfer" || delta.destinationDex === "spot";
      const left = from === self && fromSpot;
      const came = to === self && toSpot;
      if (left && !came) add(-coins);
      else if (came && !left) add(coins);
    } else if (kind === "cStakingTransfer") add(delta.isDeposit === true ? -coins : coins);
    else if (kind === "borrowLend") {
      const op = delta.operation;
      if (op === "supply" || op === "repay") add(-coins);
      else if (op === "withdraw" || op === "borrow") add(coins);
      else unknown.add(token);
    } else if (kind === "deployGasAuction" || kind === "activateDexAbstraction") add(-coins);
    else add(coins);
  }
  return { moves, unknown: [...unknown] };
}

/* ------------------------------------------------------------------ spot's day -- */

/** A spot fill of today as spot's day counts it: its pair's coin, side, coins, price and fee — both in dollars. */
export type SpotDayTrade = Readonly<{ coin: string; side: "buy" | "sell"; size: number; price: number; fee: number }>;

/**
 * A spot pair as spot's day counts it: its coin, the coins held now, the best bid now (null — no fresh book shows one),
 * the pair's price now for where none does (null — the venue lists none: the pair has no market now), whether that price
 * is not read yet or too old to tell (`stale`), and its price at the day's start (null — not known).
 */
export type SpotDayCoin = Readonly<{ coin: string; coins: number; bid: number | null; price?: number | null; stale?: boolean; start: number | null }>;

/**
 * Below this, in dollars at the price now, coins are dust left by lots and rounding: neither a holding whose price must be
 * read nor a start whose price at midnight must be known.
 */
export const SPOT_DUST_USD = 1;

/**
 * Spot's result of the day, from the day's start: what is held now valued at the bid (the pair's price where no bid
 * shows), less what was held at the start valued at its price then, less what today's buys cost, plus what today's sales
 * fetched, less every fee — and a move with no trade (`moves`: sent, staked, bridged) counted as a sale or a buy at what
 * the coins were worth then (the price now where the ledger says nothing): coins sent away are no loss, coins sent in no
 * gain. The ledger's worth is at the venue's middle while held coins count at the bid, so it is said at the bid as they
 * are — times the bid over the middle now: a thin book's spread is never a gain for coins sent away a while. What was
 * held at the start is what is held now with today's buys and moves in taken out, sales and moves out put back.
 *
 * A pair whose price now is not read yet or too old (`stale`, no bid) is named in `unread`, as is one held at the start
 * worth more than dust (`SPOT_DUST_USD`) whose price then is not known: the day is then not read. A pair with no market
 * now — no bid, no price listed — is left out unless it traded today: a dead token, or dust or spam sent in, stops
 * nothing. Dust is left out. A pair neither held nor traded nor moved today adds nothing.
 */
export function spotDayResult(coins: readonly SpotDayCoin[], trades: readonly SpotDayTrade[], moves: readonly SpotDayMove[] = []): Readonly<{ result: number; unread: string[] }> {
  type Flow = { bought: number; boughtUsd: number; sold: number; soldUsd: number; fees: number; movedIn: number; movedOut: number; inUsd: number; outUsd: number; unvalued: number[] };
  const blank = (): Flow => ({ bought: 0, boughtUsd: 0, sold: 0, soldUsd: 0, fees: 0, movedIn: 0, movedOut: 0, inUsd: 0, outUsd: 0, unvalued: [] });
  const by = new Map<string, Flow>();
  for (const t of trades) {
    if (!finite(t.size) || t.size <= 0 || !finite(t.price)) continue;
    const at = by.get(t.coin) ?? blank();
    if (t.side === "buy") {
      at.bought += t.size;
      at.boughtUsd += t.size * t.price;
    } else {
      at.sold += t.size;
      at.soldUsd += t.size * t.price;
    }
    if (finite(t.fee)) at.fees += t.fee;
    by.set(t.coin, at);
  }
  for (const m of moves) {
    if (!finite(m.size) || m.size === 0) continue;
    const at = by.get(m.coin) ?? blank();
    if (m.size > 0) at.movedIn += m.size;
    else at.movedOut -= m.size;
    if (m.usd !== null && finite(m.usd)) {
      if (m.size > 0) at.inUsd += Math.abs(m.usd);
      else at.outUsd += Math.abs(m.usd);
    } else at.unvalued.push(m.size);
    by.set(m.coin, at);
  }
  const held = new Map(coins.map((c) => [c.coin, c]));
  let result = 0;
  const unread: string[] = [];
  for (const coin of new Set([...held.keys(), ...by.keys()])) {
    const c = held.get(coin);
    const flow = by.get(coin);
    const f = flow ?? blank();
    const now = c && finite(c.coins) && c.coins > 0 ? c.coins : 0;
    const start = Math.max(0, now - f.bought + f.sold - f.movedIn + f.movedOut);
    const at = c && finite(c.bid) && c.bid > 0 ? c.bid : c && finite(c.price) && c.price > 0 ? c.price : null;
    const traded = f.bought > 0 || f.sold > 0;
    /* Not read yet, or too old: not read is not zero. */
    if (at === null && c?.stale === true) {
      unread.push(coin);
      continue;
    }
    /* No market at all — no bid, no middle — and no trade of it today: a dead token, or dust or spam sent in, tells
       nothing and stops nothing, moved today or not. */
    if (at === null && !traded) continue;
    /* The price now is needed for what is held now and for a move the ledger gave no worth: sold out needs none. */
    if (at === null && (now > 0 || f.unvalued.length > 0)) {
      unread.push(coin);
      continue;
    }
    if (!flow && at !== null && now * at < SPOT_DUST_USD && start * at < SPOT_DUST_USD) continue;
    const startKnown = c && finite(c.start) && c.start > 0 ? c.start : null;
    /* A start of dust needs no price at midnight: taken at the price now, as nothing that moved. */
    const startAt = start <= 0 ? 0 : (startKnown ?? (at !== null && start * at < SPOT_DUST_USD ? at : null));
    if (startAt === null) {
      unread.push(coin);
      continue;
    }
    /* The ledger's worth, at the middle, said at the bid as held coins are. */
    const toBid = c && finite(c.bid) && c.bid > 0 && finite(c.price) && c.price > 0 ? Math.min(1, c.bid / c.price) : 1;
    let inUsd = f.inUsd * toBid;
    let outUsd = f.outUsd * toBid;
    for (const size of f.unvalued) {
      if (size > 0) inUsd += size * (at ?? 0);
      else outUsd -= size * (at ?? 0);
    }
    result += now * (at ?? 0) - start * startAt - f.boughtUsd + f.soldUsd - f.fees - inUsd + outUsd;
  }
  return { result, unread };
}

/** A candle as `candleSnapshot` gives it, read: when it opened, its open and its close. */
export type DayCandle = Readonly<{ t: number; o: number; c: number }>;

/**
 * A pair's price at a moment — the day's start — from its candles: the open of the candle that opens then, else the
 * close of the last candle before it (the last trade before the moment); null — no candle at or before it.
 */
export function priceAtStart(candles: readonly DayCandle[], at: number): number | null {
  let last: DayCandle | null = null;
  for (const k of candles) {
    if (!finite(k.t)) continue;
    if (k.t === at && finite(k.o) && k.o > 0) return k.o;
    if (k.t < at && finite(k.c) && k.c > 0 && (!last || k.t > last.t)) last = k;
  }
  return last ? last.c : null;
}

/* ------------------------------------------------------------------ spot's fills -- */

/** A spot pair's coin as Hyperliquid's fills name it: «@107», or «PURR/USDC», the first pair. */
const SPOT_COIN = /^@\d+$|^[^:/@#\s]+\/[^:/@#\s]+$/;

/**
 * A spot fill as `userFills` gives it: the pair's coin, when, its price (in the quote token) and coins, its side, what it
 * closed (`closedPnl`, in the quote token), the fee with the builder's inside and the token it was taken in, its order
 * and its trade.
 */
export type SpotFill = Readonly<{ coin: string; time: number; price: number; size: number; side: "buy" | "sell"; closedPnl: number; fee: number; feeToken: string; orderId: number; tradeId: number }>;

const fin = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** The spot fills of a `userFills` or `userFillsByTime` answer, a perpetual's or an outcome's left out; null — not a list. */
export function parseSpotFills(body: unknown): readonly SpotFill[] | null {
  if (!Array.isArray(body)) return null;
  const out: SpotFill[] = [];
  for (const raw of body) {
    const f = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
    const coin = typeof f?.coin === "string" ? f.coin : null;
    const time = fin(f?.time);
    const price = fin(f?.px);
    const size = fin(f?.sz);
    if (!f || !coin || !SPOT_COIN.test(coin) || time === null || price === null || size === null) continue;
    out.push({
      coin,
      time,
      price,
      size,
      side: f.side === "B" ? "buy" : "sell",
      closedPnl: fin(f.closedPnl) ?? 0,
      /* Hyperliquid's `fee` holds the builder's: the whole of it is what the fill cost. */
      fee: fin(f.fee) ?? 0,
      feeToken: typeof f.feeToken === "string" ? f.feeToken : "USDC",
      orderId: fin(f.oid) ?? 0,
      tradeId: fin(f.tid) ?? 0,
    });
  }
  return out;
}

/** What tells one spot fill from another: its order, its trade, its time and its pair. */
export const spotFillId = (fill: SpotFill): string => `${fill.orderId}:${fill.tradeId}:${fill.time}:${fill.coin}`;

/** Spot fills kept and new ones together: each once (`spotFillId`), newest first, at most `limit`. */
export function mergeSpotFills(kept: readonly SpotFill[], incoming: readonly SpotFill[], limit = 2_000): readonly SpotFill[] {
  const seen = new Set<string>();
  const out: SpotFill[] = [];
  for (const fill of [...incoming, ...kept]) {
    const id = spotFillId(fill);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(fill);
  }
  return out.sort((a, b) => b.time - a.time).slice(0, limit);
}

/** A spot pair's tokens, by name: what a fill's price and result are said in, and what a buy's fee is taken in. */
export type SpotTokens = Readonly<{ base: string; quote: string }>;

/**
 * The live account's spot fills of the day as the desk counts them: each a trade of its order with no result of its
 * own, and each a trade spot's day counts (`spotDayResult`) — its coins, its price and its fee in dollars. A pair quoted
 * in a stablecoin (`DAY_STABLES`) is counted at $1 a token; a fee taken in a stablecoin is as it is, one taken in the
 * pair's base (a buy's) at the fill's price. A fill of the day the desk cannot say in dollars — its pair not known, quoted
 * in another token, its fee in a third — is named in `foreign`, and the day is then not read: not read is not zero.
 */
export function spotDayFills(fills: readonly SpotFill[], pairOf: (coin: string) => SpotTokens | null, since: number): Readonly<{ fills: DayFill[]; trades: SpotDayTrade[]; foreign: string[] }> {
  const out: DayFill[] = [];
  const trades: SpotDayTrade[] = [];
  const foreign = new Set<string>();
  for (const f of fills) {
    if (!finite(f.time) || f.time < since) continue;
    const pair = pairOf(f.coin);
    const quote = pair?.quote.toUpperCase() ?? null;
    const token = f.feeToken.toUpperCase();
    if (!pair || !quote || !DAY_STABLES.has(quote)) {
      foreign.add(f.coin);
      continue;
    }
    const fee = DAY_STABLES.has(token) ? f.fee : token === pair.base.toUpperCase() ? f.fee * f.price : null;
    if (fee === null || !finite(fee)) {
      foreign.add(f.coin);
      continue;
    }
    /* A trade of the day with no result of its own: its result is in spot's day (`spotDayResult`), once. */
    out.push({ time: f.time, order: deskOrderId(`spot:${f.coin}`, f.orderId), result: 0, trade: true });
    trades.push({ coin: f.coin, side: f.side, size: f.size, price: f.price, fee });
  }
  return { fills: out, trades, foreign: [...foreign] };
}
