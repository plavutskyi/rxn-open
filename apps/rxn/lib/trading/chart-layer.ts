/**
 * Trading on the core chart (`@ryntra/core/chart`, contract 2.6): the account and the ticket as the chart's trading
 * layer — the open orders as lines, the position with its PnL, liquidation and breakeven (through the perps seam,
 * `lib/chart/perps-layers.ts`), the ticket's draft — and what the chart drafts back, turned into one of the trade
 * tools' actions. The chart signs nothing and sends nothing; the page asks the person (Review) unless one-click is on.
 *
 * - **A click on the price** (the chart's «+») drafts a limit, a stop, a stop-limit or a bracket of the ticket's size —
 *   and, with a position, its TP, SL, both, or a close of part of it.
 * - **A drag** of an order's line moves it (`modifyOrder` — a limit stays maker-only, a TP or SL moves its trigger);
 *   a drag of a draft line moves the ticket's own price.
 * - **×** cancels at once, always — no review, no lock.
 * - **The scalper's keys** (Scalp, 2.6) draft through the chart's own hand: Shift B / Shift S an order at the market of
 *   the ticket's size, Shift C a close, Shift X a cancel of each order — the same actions, the same Review.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { breakevenPrice, priceStep, snapPrice } from '../../engine/chart-trading.ts';
import type { PerpOrder, PerpPosition } from '../../engine/info.ts';
import { decimal, layerPrices, positionLinesOf } from '../chart/perps-layers.ts';
import type { ChartIntentDraft, ChartLevel, Instrument, NewOrderTerms, OrderLine, TradingLayerState } from '../chart/contract.ts';
import { isAlgo, typed, type TicketForm } from './form.ts';
import type { Pending } from './store.ts';
import { isGuardCloid } from './tools/guard.ts';
import { problemWords, say } from './words.ts';
import type { OrderRequest, Side } from './tools/types.ts';

const ROLE: Readonly<Partial<Record<PerpOrder['type'], OrderLine['role']>>> = {
  limit: 'limit',
  takeProfitMarket: 'take_profit',
  takeProfitLimit: 'take_profit',
};

/** A line's id for an order: its venue id — an order changed in place keeps its line by its RXN id instead. */
export const lineIdOf = (order: Pick<PerpOrder, 'oid'>) => `oid:${order.oid}`;

/** The leg of an RXN operation an order is, from its id's last byte (`engine/intent.ts`); 0 for an order placed elsewhere. */
function legOf(cloid: string | null): number {
  if (!cloid || !/^0x[0-9a-f]{32}$/.test(cloid)) return 0;
  return Number.parseInt(cloid.slice(-2), 16);
}

/**
 * The market's open orders as lines: a stop that only reduces is a stop-loss, one that opens an entry stop; a trailing
 * stop stays off the chart (it moves itself), and so does the Guard — drawn as its own level (`guardLevelsOf`), never as
 * a stop-loss to drag.
 */
export function orderLinesOf(orders: readonly PerpOrder[], coin: string, held: number, pending: Readonly<Record<number, Pending>> = {}): OrderLine[] {
  const lines: OrderLine[] = [];
  for (const order of orders) {
    if (order.coin !== coin || isGuardCloid(order.cloid)) continue;
    const stop = order.type === 'stopMarket' || order.type === 'stopLimit';
    const role = stop ? (order.reduceOnly ? 'stop_loss' : 'stop') : ROLE[order.type];
    if (!role) continue;
    /* A TP or SL on the whole position may say size 0: it is the position's size. */
    const size = order.originalSize > 0 ? order.originalSize : Math.abs(held);
    const remaining = order.size > 0 ? order.size : size;
    const said = pending[order.oid];
    lines.push({
      id: lineIdOf(order),
      role,
      state: said === 'cancelling' ? 'cancelling' : said === 'sent' ? 'sent' : remaining < size ? 'partial' : 'resting',
      side: order.side,
      price: decimal(order.limitPrice),
      trigger: order.triggerPrice !== null ? decimal(order.triggerPrice) : null,
      trigger_kind: order.triggerPrice !== null ? 'mark' : null,
      size: decimal(size, 8),
      remaining: decimal(remaining, 8),
      reduce_only: order.reduceOnly,
      tif: order.tif === 'Alo' ? 'post_only' : order.tif === 'Ioc' ? 'ioc' : order.tif === 'Gtc' ? 'gtc' : null,
      intent_id: order.cloid,
      leg: legOf(order.cloid),
      refusal: null,
    });
  }
  return lines;
}

/** The Guard of the market as a level of the chart, «Guard» — a line across time that never drafts an order. */
export function guardLevelsOf(orders: readonly PerpOrder[], coin: string, basis: Instrument['trading_basis']): ChartLevel[] {
  return orders.filter((o) => o.coin === coin && isGuardCloid(o.cloid) && o.triggerPrice !== null).map((o) => ({ id: `guard:${o.oid}`, kind: 'level', price: decimal(o.triggerPrice!), basis, label: 'Guard' }));
}

/** The ticket's draft on the chart — its limit or trigger, its TP and SL — dashed, moved by a drag into the ticket. */
export function draftLinesOf(form: TicketForm, side: Side, size: string): OrderLine[] {
  /* An algorithm has no line of its own to drag: its prices follow the book or stand in its ladder. */
  if (isAlgo(form.kind)) return [];
  if (form.kind === 'market' || form.reduceOnly) return exitDrafts(form, side, size);
  const lines: OrderLine[] = [];
  const buy = side === 'long';
  const base = { state: 'draft' as const, side: buy ? ('buy' as const) : ('sell' as const), size, remaining: size, reduce_only: false, intent_id: null, leg: 0, refusal: null };
  const price = typed(form.price);
  const trigger = typed(form.trigger);
  if (form.kind === 'limit' && price) lines.push({ ...base, id: 'draft:entry', role: 'limit', price: decimal(price), trigger: null, trigger_kind: null, tif: form.tif === 'Alo' ? 'post_only' : form.tif === 'Ioc' ? 'ioc' : 'gtc' });
  if (form.kind === 'stop' && trigger) lines.push({ ...base, id: 'draft:entry', role: 'stop', price: decimal(!form.stopMarket && price ? price : trigger), trigger: decimal(trigger), trigger_kind: 'mark', tif: null });
  return [...lines, ...exitDrafts(form, side, size)];
}

function exitDrafts(form: TicketForm, side: Side, size: string): OrderLine[] {
  if (form.reduceOnly || !(form.tpsl || form.unit === 'risk') || form.kind === 'twap') return [];
  const closing = side === 'long' ? ('sell' as const) : ('buy' as const);
  const lines: OrderLine[] = [];
  for (const [id, role, value] of [
    ['draft:tp', 'take_profit', typed(form.tp)],
    ['draft:sl', 'stop_loss', typed(form.sl)],
  ] as const) {
    if (!value) continue;
    lines.push({ id, role, state: 'draft', side: closing, price: decimal(value), trigger: decimal(value), trigger_kind: 'mark', size, remaining: size, reduce_only: true, tif: null, intent_id: null, leg: 0, refusal: null });
  }
  return lines;
}

/** The ticket's field a draft line stands for. */
export function draftField(line: string, form: Pick<TicketForm, 'kind' | 'stopMarket'>): keyof Pick<TicketForm, 'price' | 'trigger' | 'tp' | 'sl'> | null {
  if (line === 'draft:tp') return 'tp';
  if (line === 'draft:sl') return 'sl';
  if (line === 'draft:entry') return form.kind === 'stop' ? 'trigger' : 'price';
  return null;
}

export type LayerInput = Readonly<{
  instrument: Instrument;
  coin: string;
  szDecimals: number;
  orders: readonly PerpOrder[];
  position: PerpPosition | null;
  prices: Readonly<{ mid: number | null; mark: number | null; oracle: number | null }>;
  pending: Readonly<Record<number, Pending>>;
  form: TicketForm;
  side: Side;
  /** The ticket's size now, base asset, rounded down to the lot; «0» while it has none. */
  ticketSize: string;
  tradable: boolean;
  reason: string | null;
  armed: boolean;
  /** One side's fee as a fraction: Hyperliquid's taker and RXN's builder when it rides. */
  feeRate: number;
}>;

/**
 * What the chart may place now: entries of the ticket's size — on a price, and at the market from the scalper's keys
 * (never from a price on the chart: the core offers it only to a key or a button); with a position, its exits and a close.
 */
export function newOrdersOf(ticketSize: string, position: PerpPosition | null): NewOrderTerms | null {
  const entries = Number(ticketSize) > 0;
  const exits = position !== null && position.size !== 0;
  if (!entries && !exits) return null;
  const kinds: NewOrderTerms['kinds'][number][] = [];
  if (entries) kinds.push('limit', 'stop', 'stop_limit', 'bracket', 'market');
  if (exits) kinds.push('take_profit', 'stop_loss', 'oco', 'close');
  return { size: entries ? ticketSize : decimal(Math.abs(position!.size), 8), trigger_kind: 'mark', kinds };
}

export function layerStateOf(input: LayerInput): TradingLayerState {
  const p = input.position && input.position.size !== 0 ? input.position : null;
  const step = input.prices.mark ? priceStep(input.prices.mark, input.szDecimals) : null;
  const position = p
    ? positionLinesOf({
        size: p.size,
        entry: p.entry ?? 0,
        countFrom: p.exactEntry ?? null,
        liquidation: p.liquidation,
        breakEven: snapPrice(breakevenPrice({ size: p.size, entry: p.entry, fundingPaid: p.fundingPaid }, input.feeRate) ?? 0, input.szDecimals),
        leverage: p.leverage?.value ?? null,
        pnl: p.pnl,
        roe: p.roe,
        step,
        mark: input.prices.mark,
      })
    : null;
  return {
    instrument: input.instrument,
    view: input.instrument.trading_basis,
    lines: [...orderLinesOf(input.orders, input.coin, p?.size ?? 0, input.pending), ...draftLinesOf(input.form, input.side, input.ticketSize)],
    position,
    tradable: input.tradable,
    not_tradable_reason: input.tradable ? null : input.reason,
    armed: input.armed && input.tradable,
    prices: layerPrices(input.prices),
    fee_rate: decimal(input.feeRate, 8),
    new_orders: input.tradable ? newOrdersOf(input.ticketSize, p) : null,
  };
}

/* ------------------------------------------------------------ intents -- */

export type ChartAction =
  | Readonly<{ kind: 'cancel'; coin: string; oid: number }>
  | Readonly<{ kind: 'modify'; coin: string; oid: number; price: number; what: string }>
  | Readonly<{ kind: 'place'; request: OrderRequest; what: string }>
  | Readonly<{ kind: 'close'; coin: string; share: number; what: string }>
  | Readonly<{ kind: 'tpsl'; coin: string; tp: number | null; sl: number | null; what: string }>
  | Readonly<{ kind: 'refuse'; reason: string }>;

const num = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** An amount of a chart draft in coins: `units / 10^decimals`. */
export function coinsOf(amount: ChartIntentDraft['size'] | undefined): number | null {
  if (!amount) return null;
  const units = Number(amount.units);
  return Number.isFinite(units) && units > 0 ? units / 10 ** amount.decimals : null;
}

/** The order a draft names: its RXN id, else the line's id. */
function targetOf(draft: ChartIntentDraft, orders: readonly PerpOrder[]): PerpOrder | null {
  const target = String(draft.params.target ?? '');
  if (target.startsWith('oid:')) return orders.find((o) => lineIdOf(o) === target) ?? null;
  const lower = target.toLowerCase();
  return orders.find((o) => o.cloid === lower) ?? null;
}

/**
 * What the chart drafted, as one of the tools' actions — or why not: a practice draft never reaches the venue; a draft
 * whose order is gone, or whose kind RXN does not take, is refused in words.
 */
export function actionOf(draft: ChartIntentDraft, ctx: Readonly<{ coin: string; orders: readonly PerpOrder[]; position: PerpPosition | null; leverage: number; margin?: TicketForm['margin']; form: TicketForm; px: (value: number) => string }>): ChartAction {
  if (draft.practice) return { kind: 'refuse', reason: say('chartAction.practice') };
  if (draft.instrument !== ctx.coin) return { kind: 'refuse', reason: say('chartAction.otherMarket') };
  if (draft.action === 'perp_cancel' || draft.action === 'cancel') {
    const order = targetOf(draft, ctx.orders);
    return order ? { kind: 'cancel', coin: ctx.coin, oid: order.oid } : { kind: 'refuse', reason: problemWords('NO_ORDER') };
  }
  if (draft.action === 'perp_modify') {
    const order = targetOf(draft, ctx.orders);
    if (!order) return { kind: 'refuse', reason: problemWords('NO_ORDER') };
    if (isGuardCloid(order.cloid)) return { kind: 'refuse', reason: problemWords('GUARD_ORDER') };
    const price = num(order.triggerPrice !== null ? (draft.params.trigger ?? draft.params.price) : draft.params.price);
    if (!price) return { kind: 'refuse', reason: say('chartAction.noMovePrice') };
    const role = orderLinesOf([order], ctx.coin, ctx.position?.size ?? 0)[0]?.role ?? 'limit';
    return { kind: 'modify', coin: ctx.coin, oid: order.oid, price, what: say('chartAction.move', { role, price: ctx.px(price) }) };
  }
  if (draft.action !== 'perp_order') return { kind: 'refuse', reason: say('chartAction.perpOnly') };
  const side: Side = draft.params.side === 'sell' ? 'short' : 'long';
  const legs = draft.legs ?? [];
  const legAt = (role: 'take_profit' | 'stop_loss') => num(legs.find((leg) => leg.role === role)?.params.trigger);
  if (draft.purpose === 'close') {
    const held = Math.abs(ctx.position?.size ?? 0);
    const coins = coinsOf(draft.size);
    if (!held || !coins) return { kind: 'refuse', reason: say('chartAction.noPosition') };
    const share = Math.min(1, coins / held);
    return { kind: 'close', coin: ctx.coin, share, what: share >= 0.999 ? say('chartAction.closeAll', { coin: ctx.coin }) : say('chartAction.closePart', { percent: String(Math.round(share * 100)), coin: ctx.coin }) };
  }
  if (draft.purpose === 'position_tpsl') {
    const tp = legAt('take_profit');
    const sl = legAt('stop_loss');
    if (!tp && !sl) return { kind: 'refuse', reason: say('chartAction.noExit') };
    return { kind: 'tpsl', coin: ctx.coin, tp, sl, what: say('chartAction.tpsl', { which: tp && sl ? 'both' : tp ? 'tp' : 'sl', tp: tp ? ctx.px(tp) : '', sl: sl ? ctx.px(sl) : '' }) };
  }
  const coins = coinsOf(draft.size);
  if (!coins) return { kind: 'refuse', reason: say('chartAction.noSize') };
  const price = num(draft.params.price);
  const trigger = num(draft.params.trigger);
  const base = { coin: ctx.coin, side, size: { coins }, leverage: ctx.leverage, margin: ctx.margin ?? ctx.form.margin, tp: legAt('take_profit'), sl: legAt('stop_loss'), reduceOnly: false } as const;
  const said = { side, coins: String(coins), coin: ctx.coin };
  /* At the market from a key: the ticket's market order — immediate-or-cancel within the tools' bound on slippage. */
  if (draft.kind === 'market') return { kind: 'place', request: { ...base, type: 'market' }, what: say('chartAction.market', said) };
  if (draft.kind === 'stop' && trigger) return { kind: 'place', request: { ...base, type: 'stop', trigger, stopMarket: true }, what: say('chartAction.stop', { ...said, trigger: ctx.px(trigger) }) };
  if (draft.kind === 'stop_limit' && trigger && price) return { kind: 'place', request: { ...base, type: 'stop', trigger, price, stopMarket: false }, what: say('chartAction.stopLimit', { ...said, trigger: ctx.px(trigger), price: ctx.px(price) }) };
  /* A limit from the chart rests as the ticket says: good-till-cancelled, or post-only (no RXN fee) when chosen there. */
  const tif = ctx.form.tif === 'Alo' ? 'Alo' : 'Gtc';
  if ((draft.kind === 'limit' || draft.kind === 'bracket') && price) return { kind: 'place', request: { ...base, type: 'limit', tif, price }, what: say('chartAction.limit', { ...said, postOnly: tif === 'Alo' ? 'yes' : 'no', price: ctx.px(price), exits: base.tp || base.sl ? 'yes' : 'no' }) };
  return { kind: 'refuse', reason: say('chartAction.notTaken') };
}
