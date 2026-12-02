/**
 * Trading on the chart: what the chart draws over the
 * candles and what a move of the mouse there turns into — independent of the
 * chart library, so KLineChart now and TradingView's Advanced Charts later
 * draw the same lines and send the same intents.
 *
 * - **Lines** — the position (size, average, PnL), every open order of the
 *   market (limits, entry stops, TP and SL, a trailing stop), the position's
 *   liquidation (never dragged, Hyperliquid's own price, live), its breakeven
 *   with both fees and the funding paid so far, and the ticket's draft — the
 *   order being typed, with its own liquidation — before anything is sent.
 * - **A drag** moves an order to a new price in one `modify` (`movedOrder` of
 *   the ticket) — never across the price now: a limit dragged through the
 *   book would fill at once and a trigger would fire, so both are refused with
 *   a word, as is a stop-loss past the liquidation. A draft line only changes
 *   the ticket.
 * - **The mouse** (only with «Quick trading» on — the page's rule, not this
 *   module's): «Auto» — a left click above the price sells with a limit,
 *   below it buys; a right click places the stop the other way. «Left buys /
 *   right sells» — the side by the button, the order type by where the click
 *   is. Alt + click — a take-profit on the position at that price, Shift +
 *   click — a stop-loss; Ctrl + drag — a ladder of limits over the range.
 * - **Fills** — arrows on the candles they happened in, one per candle and
 *   side, with the average price, the size and both fees.
 *
 * Pure: the page, the proof on Hyperliquid's testnet and `node --test` run the
 * same arithmetic. Relative imports only.
 */

import type { PerpFill, PerpOrder } from "./info.ts";
import type { IntentOrder } from "./intent.ts";
import { MIN_ORDER_USD, wirePrice, wireSize, type PerpSide } from "./market.ts";
import { movedOrder, triggerLimit, type OrderType, type TicketMarket } from "./ticket.ts";
import { priceStep } from "./price-step.ts";

export { priceStep };

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/* -------------------------------------------------------------- prices -- */


/** A price as Hyperliquid would take it, as a number. */
export function snapPrice(price: number, szDecimals: number): number | null {
  if (!positive(price)) return null;
  return Number(wirePrice(price, szDecimals));
}

/** How many steps of the price lie between two prices — the PnL «in ticks» a trader reads. */
export function ticksBetween(from: number, to: number, szDecimals: number): number | null {
  const step = priceStep(Math.max(from, to), szDecimals);
  if (!step || !positive(from) || !positive(to)) return null;
  return Math.round((to - from) / step);
}

/* -------------------------------------------------------------- lines -- */

export type LineKind = "position" | "limit" | "stop" | "tp" | "sl" | "trailing" | "liquidation" | "breakeven";

export type ChartLine = Readonly<{
  /** Stable while the thing it draws lives: «position», «liquidation», «breakeven», «oid:123», «draft:entry»… */
  id: string;
  kind: LineKind;
  price: number;
  /** An order's side; for the position, its liquidation and breakeven — the side that closes it is the other. */
  side: "buy" | "sell";
  /** Coins: the order's size, or the position's. */
  size: number;
  /** Dollars made (above zero) or lost if the price reaches the line, after the closing fee; on the position — its PnL now. */
  pnl: number | null;
  draggable: boolean;
  cancellable: boolean;
  /** The open order it draws. */
  oid: number | null;
  /** The ticket's order being typed: a drag changes the ticket, nothing is sent. */
  draft: boolean;
}>;

export type ChartPosition = Readonly<{
  /** Signed: above zero long, below zero short. */
  size: number;
  entry: number | null;
  pnl: number | null;
  liquidation: number | null;
  /** Funding since the position opened: above zero — paid by it. */
  fundingPaid: number | null;
}>;

/** The order being typed in the ticket — drawn dashed on its market, with where it would liquidate. */
export type ChartDraft = Readonly<{
  type: OrderType;
  side: PerpSide;
  /** The limit, the stop's trigger, or for a market order the price now — what its TP and SL are counted from. */
  price: number | null;
  tp: number | null;
  sl: number | null;
  liquidation: number | null;
  size: number;
}>;

export type ChartLinesInput = Readonly<{
  coin: string;
  position: ChartPosition | null;
  orders: readonly PerpOrder[];
  /** One side's rate to close at the market: Hyperliquid's taker rate and Ryntra's, as fractions. */
  exitRate: number;
  draft?: ChartDraft | null;
}>;

/**
 * The price at which closing the position at the market leaves nothing made
 * and nothing lost: the entry moved by a fee on the way in and on the way out
 * (at `rate` each) and by the funding paid so far — received funding moves it
 * the other way.
 */
export function breakevenPrice(position: Pick<ChartPosition, "size" | "entry" | "fundingPaid">, rate: number): number | null {
  const size = Math.abs(position.size);
  if (!positive(position.entry) || !(size > 0) || !(rate >= 0) || rate >= 1) return null;
  const funding = (position.fundingPaid ?? 0) / size;
  const price = position.size > 0 ? (position.entry * (1 + rate) + funding) / (1 - rate) : (position.entry * (1 - rate) - funding) / (1 + rate);
  return positive(price) ? price : null;
}

/** What closing `size` coins of the position at `price` makes (above zero) or loses after the closing fee (the entry's is paid already). */
export function pnlAt(position: Pick<ChartPosition, "size" | "entry">, price: number, size: number, exitRate: number): number | null {
  if (!positive(position.entry) || !positive(price) || !(size > 0)) return null;
  const long = position.size > 0;
  const moved = long ? price - position.entry : position.entry - price;
  return moved * size - size * price * exitRate;
}

const TRIGGER_KIND: Readonly<Partial<Record<PerpOrder["type"], LineKind>>> = {
  takeProfitMarket: "tp",
  takeProfitLimit: "tp",
  stopMarket: "sl",
  stopLimit: "sl",
  trailing: "trailing",
};

/** Every line the chart of one market draws, from the account as Hyperliquid last said it and the ticket's draft. */
export function chartLines(input: ChartLinesInput): readonly ChartLine[] {
  const lines: ChartLine[] = [];
  const position = input.position && input.position.size !== 0 ? input.position : null;
  const positionSide = position ? (position.size > 0 ? "buy" : "sell") : null;
  const held = position ? Math.abs(position.size) : 0;
  if (position && positive(position.entry) && positionSide) {
    lines.push({ id: "position", kind: "position", price: position.entry, side: positionSide, size: held, pnl: position.pnl, draggable: false, cancellable: false, oid: null, draft: false });
    if (positive(position.liquidation)) lines.push({ id: "liquidation", kind: "liquidation", price: position.liquidation, side: positionSide, size: held, pnl: null, draggable: false, cancellable: false, oid: null, draft: false });
    const even = breakevenPrice(position, input.exitRate);
    if (even !== null) lines.push({ id: "breakeven", kind: "breakeven", price: even, side: positionSide, size: held, pnl: null, draggable: false, cancellable: false, oid: null, draft: false });
  }
  for (const order of input.orders) {
    if (order.coin !== input.coin) continue;
    const trigger = TRIGGER_KIND[order.type];
    /* A stop that only reduces protects the position: a stop-loss. One that opens is an entry stop. */
    const kind: LineKind | null = order.type === "limit" ? "limit" : trigger === "sl" && !order.reduceOnly ? "stop" : (trigger ?? null);
    if (!kind) continue;
    const price = kind === "limit" ? order.limitPrice : order.triggerPrice;
    if (!positive(price)) continue;
    /* A TP or SL on the whole position may say size 0: it is the position's size. */
    const size = order.size > 0 ? order.size : held;
    const closes = position !== null && order.reduceOnly && order.side !== positionSide;
    const pnl = closes && position ? pnlAt(position, price, Math.min(size, held), input.exitRate) : null;
    lines.push({ id: `oid:${order.oid}`, kind, price, side: order.side, size, pnl, draggable: kind !== "trailing" && (order.triggerPrice === null || order.reduceOnly), cancellable: true, oid: order.oid, draft: false });
  }
  const draft = input.draft;
  if (draft && draft.size > 0) {
    const side = draft.side === "long" ? "buy" : "sell";
    const closing = side === "buy" ? "sell" : "buy";
    const entry = draft.price;
    if ((draft.type === "limit" || draft.type === "stop") && positive(entry)) lines.push({ id: "draft:entry", kind: draft.type === "stop" ? "stop" : "limit", price: entry, side, size: draft.size, pnl: null, draggable: true, cancellable: false, oid: null, draft: true });
    const from = positive(entry) ? entry : null;
    for (const [at, kind] of [
      [draft.tp, "tp"],
      [draft.sl, "sl"],
    ] as const) {
      if (!positive(at)) continue;
      const pnl = from ? pnlAt({ size: draft.side === "long" ? 1 : -1, entry: from }, at, draft.size, input.exitRate) : null;
      lines.push({ id: `draft:${kind}`, kind, price: at, side: closing, size: draft.size, pnl, draggable: true, cancellable: false, oid: null, draft: true });
    }
    if (positive(draft.liquidation)) lines.push({ id: "draft:liquidation", kind: "liquidation", price: draft.liquidation, side, size: draft.size, pnl: null, draggable: false, cancellable: false, oid: null, draft: true });
  }
  return lines;
}

/* --------------------------------------------------------------- drag -- */

export type DragProblem =
  /** A limit past the price now would fill at once — taking, not resting. */
  | "CROSSES"
  /** A trigger past the price now would fire at once. */
  | "FIRES"
  /** A stop-loss beyond the liquidation never gets its turn. */
  | "PAST_LIQUIDATION"
  | "NO_PRICE";

/**
 * Whether a trigger of this kind and side fires at once with the price at `now` (Hyperliquid's rule for «tp» and «sl»).
 * Hyperliquid fires on the mark, the page sees the book's middle: a caller asks for both.
 */
export function firesAt(kind: "tp" | "sl" | "stop", side: "buy" | "sell", trigger: number, now: number): boolean {
  /* A stop buys when the price rises to it and sells when it falls to it; a take-profit buys on a fall and sells on a rise. */
  const firesOnRise = (kind !== "tp") === (side === "buy");
  return firesOnRise ? now >= trigger : now <= trigger;
}

/**
 * Where a line may go: the price snapped to Hyperliquid's step, and what is
 * wrong with it — a limit through the book, a trigger that would fire at
 * once, a stop-loss past the liquidation. `now` — the price now (the middle of
 * the book, or the mark).
 */
export function dropAt(
  line: Pick<ChartLine, "kind" | "side" | "draft">,
  price: number,
  context: Readonly<{ now: number | null; mark?: number | null; szDecimals: number; liquidation: number | null; positionSide: "buy" | "sell" | null }>,
): Readonly<{ price: number | null; problem: DragProblem | null }> {
  const snapped = snapPrice(price, context.szDecimals);
  const now = context.now;
  if (snapped === null || !positive(now)) return { price: snapped, problem: "NO_PRICE" };
  if (line.kind === "limit") return { price: snapped, problem: (line.side === "buy" ? snapped >= now : snapped <= now) ? "CROSSES" : null };
  if (line.kind === "tp" || line.kind === "sl" || line.kind === "stop") {
    const mark = context.mark;
    if (firesAt(line.kind, line.side, snapped, now) || (positive(mark) && firesAt(line.kind, line.side, snapped, mark))) return { price: snapped, problem: "FIRES" };
    const liq = context.liquidation;
    if (line.kind === "sl" && positive(liq) && context.positionSide && (context.positionSide === "buy" ? snapped <= liq : snapped >= liq)) return { price: snapped, problem: "PAST_LIQUIDATION" };
    return { price: snapped, problem: null };
  }
  return { price: snapped, problem: "NO_PRICE" };
}

/** An open order moved on the chart, as one `modify` takes it — the ticket's own rule (`movedOrder`). */
export function draggedOrder(order: PerpOrder, market: TicketMarket, price: number): IntentOrder | null {
  return movedOrder(order, market, price);
}

/** A TP or SL resized to a share of the position, in place: the same order, its size changed by one `modify`. */
export function resizedOrder(order: PerpOrder, market: TicketMarket, positionSize: number, share: number): IntentOrder | null {
  if (!(share > 0 && share <= 1) || order.triggerPrice === null) return null;
  const moved = movedOrder(order, market, order.triggerPrice);
  if (!moved) return null;
  const size = wireSize(Math.abs(positionSize) * share, market.szDecimals);
  return Number(size) > 0 ? { ...moved, size } : null;
}

/* -------------------------------------------------------------- mouse -- */

export const MOUSE_MODES = ["auto", "buySell"] as const;
export type MouseMode = (typeof MOUSE_MODES)[number];

export type ClickPlan =
  | Readonly<{ kind: "limit" | "stop"; side: "buy" | "sell"; price: number }>
  | Readonly<{ kind: "tp" | "sl"; side: "buy" | "sell"; price: number }>
  | Readonly<{ kind: "refuse"; problem: "NO_POSITION" | "TP_SIDE" | "SL_SIDE" | "PAST_LIQUIDATION" | "NO_PRICE" | "AT_PRICE" }>;

export type ClickInput = Readonly<{
  mode: MouseMode;
  button: "left" | "right";
  alt: boolean;
  shift: boolean;
  price: number;
  now: number | null;
  /** The mark: a trigger already past it would fire at once. */
  mark?: number | null;
  szDecimals: number;
  position: Readonly<{ size: number; liquidation: number | null }> | null;
}>;

/**
 * Whether a click's plan still holds at the prices now: a limit on its side of the book, a trigger not yet past
 * the book's middle nor the mark (Hyperliquid fires on the mark). The page asks again with the freshest prices just
 * before it signs — the price may have moved since the cursor said what the click would do.
 */
export function planHolds(plan: Exclude<ClickPlan, { kind: "refuse" }>, now: number | null, mark: number | null = null): boolean {
  if (!positive(now)) return false;
  if (plan.kind === "limit") return plan.side === "buy" ? plan.price < now : plan.price > now;
  const kind = plan.kind === "tp" ? "tp" : "sl";
  return !firesAt(kind, plan.side, plan.price, now) && !(positive(mark) && firesAt(kind, plan.side, plan.price, mark));
}

/** What a click on the chart places (the cursor says it before the click): the card's two modes and the two modifiers. */
export function clickPlan(input: ClickInput): ClickPlan {
  const price = snapPrice(input.price, input.szDecimals);
  const now = input.now;
  if (price === null || !positive(now)) return { kind: "refuse", problem: "NO_PRICE" };
  if (input.alt || input.shift) {
    const position = input.position;
    if (!position || position.size === 0) return { kind: "refuse", problem: "NO_POSITION" };
    const long = position.size > 0;
    const side = long ? "sell" : "buy";
    if (input.alt) return (long ? price > now : price < now) && planHolds({ kind: "tp", side, price }, now, input.mark ?? null) ? { kind: "tp", side, price } : { kind: "refuse", problem: "TP_SIDE" };
    if ((long ? price >= now : price <= now) || !planHolds({ kind: "sl", side, price }, now, input.mark ?? null)) return { kind: "refuse", problem: "SL_SIDE" };
    const liq = position.liquidation;
    if (positive(liq) && (long ? price <= liq : price >= liq)) return { kind: "refuse", problem: "PAST_LIQUIDATION" };
    return { kind: "sl", side, price };
  }
  const above = price > now;
  let plan: Exclude<ClickPlan, { kind: "refuse" }>;
  if (input.mode === "auto") plan = input.button === "left" ? { kind: "limit", side: above ? "sell" : "buy", price } : { kind: "stop", side: above ? "buy" : "sell", price };
  else {
    const side = input.button === "left" ? "buy" : "sell";
    /* Buying below the price rests as a limit, above it waits as a stop; selling the other way round. */
    plan = { kind: side === "buy" ? (above ? "stop" : "limit") : above ? "limit" : "stop", side, price };
  }
  /* On the price itself a limit would take and a stop would fire: nothing is placed there. */
  return planHolds(plan, now, input.mark ?? null) ? plan : { kind: "refuse", problem: "AT_PRICE" };
}

/** Coins for a value in dollars at a price, cut to the market's lot; null below Hyperliquid's $10 minimum. */
export function sizeForValue(usd: number, price: number, szDecimals: number): string | null {
  if (!positive(usd) || !positive(price)) return null;
  const size = wireSize(usd / price, szDecimals);
  return Number(size) > 0 && Number(size) * price >= MIN_ORDER_USD ? size : null;
}

/**
 * The orders a click places: a resting limit (good till cancelled), a stop
 * that fills at the market when it fires, or a TP / SL that only reduces the
 * position — a share of it (1 — all of it, `positionTpsl`; less — a reduce-only
 * trigger of that size).
 */
export function clickOrders(plan: Exclude<ClickPlan, { kind: "refuse" }>, market: TicketMarket, size: string, position: Readonly<{ size: number }> | null = null, share = 1): Readonly<{ orders: readonly IntentOrder[]; grouping: "na" | "positionTpsl" }> {
  const base = { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy: plan.side === "buy" };
  const price = wirePrice(plan.price, market.szDecimals);
  if (plan.kind === "limit") return { orders: [{ ...base, price, size, reduceOnly: false, kind: { limit: { tif: "Gtc" } } }], grouping: "na" };
  if (plan.kind === "stop") return { orders: [{ ...base, price: triggerLimit(plan.price, base.isBuy, market.szDecimals), size, reduceOnly: false, kind: { trigger: { isMarket: true, triggerPx: price, tpsl: "sl" } } }], grouping: "na" };
  const whole = Math.abs(position?.size ?? 0);
  const part = share > 0 && share < 1 ? wireSize(whole * share, market.szDecimals) : wireSize(whole, market.szDecimals);
  /* A share smaller than one lot of the market is no order at all. */
  if (!(Number(part) > 0)) return { orders: [], grouping: "na" };
  const order: IntentOrder = { ...base, price: triggerLimit(plan.price, base.isBuy, market.szDecimals), size: part, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: price, tpsl: plan.kind } } };
  return { orders: [order], grouping: share > 0 && share < 1 ? "na" : "positionTpsl" };
}

/* ------------------------------------------------------------- ladder -- */

export const LADDER_SHAPES = ["equal", "growing", "shrinking"] as const;
export type LadderShape = (typeof LADDER_SHAPES)[number];
/** Each rung is one request of the address's budget (a batch of n orders — n requests): kept small. */
export const LADDER_MAX = 10;

export type LadderProblem = "CROSSES" | "MINIMUM" | "COUNT" | "NO_PRICE";

/**
 * A ladder of resting limits over a dragged range (Ctrl + drag): `count`
 * prices evenly from the near end to the far one, the dollars split equally,
 * growing away from the price (more where it is cheaper to fill) or shrinking.
 * Below the price it buys, above it sells; a range across the price is
 * refused — half of it would fill at once — as is a rung under $10.
 */
export function ladderOrders(
  input: Readonly<{ from: number; to: number; count: number; usd: number; shape: LadderShape; now: number | null }>,
  market: TicketMarket,
): Readonly<{ orders: readonly IntentOrder[]; side: "buy" | "sell" | null; problem: LadderProblem | null }> {
  const now = input.now;
  if (!positive(input.from) || !positive(input.to) || !positive(now) || !positive(input.usd)) return { orders: [], side: null, problem: "NO_PRICE" };
  if (!Number.isInteger(input.count) || input.count < 2 || input.count > LADDER_MAX) return { orders: [], side: null, problem: "COUNT" };
  const low = Math.min(input.from, input.to);
  const high = Math.max(input.from, input.to);
  const side = high < now ? "buy" : low > now ? "sell" : null;
  if (!side) return { orders: [], side: null, problem: "CROSSES" };
  /* From the rung nearest the price to the farthest. */
  const near = side === "buy" ? high : low;
  const far = side === "buy" ? low : high;
  const weights = Array.from({ length: input.count }, (_, i) => (input.shape === "growing" ? i + 1 : input.shape === "shrinking" ? input.count - i : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const orders: IntentOrder[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < input.count; i += 1) {
    const at = near + ((far - near) * i) / (input.count - 1);
    const price = wirePrice(at, market.szDecimals);
    /* Two rungs on one step of the price would be one order twice: the range is too narrow for this many. */
    if (seen.has(price)) return { orders: [], side, problem: "COUNT" };
    seen.add(price);
    const size = sizeForValue((input.usd * weights[i]) / total, Number(price), market.szDecimals);
    if (!size) return { orders: [], side, problem: "MINIMUM" };
    orders.push({ asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy: side === "buy", price, size, reduceOnly: false, kind: { limit: { tif: "Gtc" } } });
  }
  return { orders, side, problem: null };
}

/* -------------------------------------------------------------- fills -- */

export type FillMark = Readonly<{
  /** The candle it falls in: its start, in seconds. */
  time: number;
  side: "buy" | "sell";
  /** The average price of the side's fills in that candle. */
  price: number;
  size: number;
  /** Hyperliquid's fee and Ryntra's, in dollars. */
  fee: number;
  count: number;
}>;

/** The account's fills on a market as arrows: one per candle and side, newest last; at most `limit`. */
export function fillMarks(fills: readonly PerpFill[], coin: string, spanSeconds: number, limit = 300): readonly FillMark[] {
  if (!(spanSeconds > 0)) return [];
  const groups = new Map<string, { time: number; side: "buy" | "sell"; value: number; size: number; fee: number; count: number }>();
  for (const fill of fills) {
    if (fill.coin !== coin || !(fill.size > 0) || !positive(fill.price)) continue;
    const second = Math.floor(fill.time / 1000);
    const time = second - (((second % spanSeconds) + spanSeconds) % spanSeconds);
    const key = `${time}:${fill.side}`;
    const group = groups.get(key) ?? { time, side: fill.side, value: 0, size: 0, fee: 0, count: 0 };
    group.value += fill.price * fill.size;
    group.size += fill.size;
    group.fee += fill.fee + fill.builderFee;
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort((a, b) => a.time - b.time || (a.side === b.side ? 0 : a.side === "buy" ? -1 : 1))
    .slice(-limit)
    .map((group) => ({ time: group.time, side: group.side, price: group.value / group.size, size: group.size, fee: group.fee, count: group.count }));
}

/* ------------------------------------------------------ quick trading -- */

/** How «Quick trading» trades on a chart — kept in the browser, except whether it is on: every page opens with it off. */
export type QuickSettings = Readonly<{
  on: boolean;
  mode: MouseMode;
  /** Dollars of position value a click places — a ladder's whole. */
  usd: number;
  ladderCount: number;
  ladderShape: LadderShape;
  /** The share of the position an Alt / Shift click protects. */
  share: number;
}>;

export const QUICK_DEFAULT: QuickSettings = { on: false, mode: "auto", usd: 100, ladderCount: 5, ladderShape: "equal", share: 1 };
const QUICK_SHARES = [0.25, 0.5, 0.75, 1];

/** Settings read back from the browser: only known values survive, and «on» never does. */
export function sanitizeQuick(raw: unknown): QuickSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const usd = typeof value.usd === "number" && Number.isFinite(value.usd) && value.usd >= MIN_ORDER_USD && value.usd <= 1_000_000 ? value.usd : QUICK_DEFAULT.usd;
  const count = typeof value.ladderCount === "number" && Number.isInteger(value.ladderCount) && value.ladderCount >= 2 && value.ladderCount <= LADDER_MAX ? value.ladderCount : QUICK_DEFAULT.ladderCount;
  return {
    on: false,
    mode: (MOUSE_MODES as readonly unknown[]).includes(value.mode) ? (value.mode as MouseMode) : QUICK_DEFAULT.mode,
    usd,
    ladderCount: count,
    ladderShape: (LADDER_SHAPES as readonly unknown[]).includes(value.ladderShape) ? (value.ladderShape as LadderShape) : QUICK_DEFAULT.ladderShape,
    share: typeof value.share === "number" && QUICK_SHARES.includes(value.share) ? value.share : QUICK_DEFAULT.share,
  };
}
