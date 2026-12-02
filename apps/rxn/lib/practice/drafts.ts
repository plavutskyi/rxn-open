import { MARKET_CLOSE_SLIPPAGE, MARKET_SLIPPAGE, wirePrice } from '../../engine/market.ts';
import type { ChartIntentDraft } from '../chart/contract.ts';

/**
 * The practice ticket's orders as the paper account takes them: drafts of the chart's own form (`ChartIntentDraft`,
 * contract 2.5), stamped `practice: true` — a draft a path to a venue refuses whatever else it says. The core's paper
 * executor takes a limit, a stop, a stop-limit, a limit with a take profit and a stop loss, the position's exits, a
 * close at the market, a modify and a cancel.
 *
 * A market order is what Hyperliquid itself makes of one: a limit at the middle of the book moved by the ticket's bound
 * (2 %), immediate-or-cancel. On paper it takes at the market as a taker — the executor fills a limit that is already
 * marketable at the price there, never past its own — and the book cancels what did not fill on the first price after it
 * (`book.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type Side = 'buy' | 'sell';
export type TriggerKind = 'mark' | 'last';

/** A size in coins as a draft carries it: whole units of the lot and their decimals. */
export function amountOf(size: string): { units: string; asset: string; decimals: number } | null {
  if (!/^\d+(\.\d+)?$/.test(size)) return null;
  const [whole, fraction = ''] = size.split('.');
  const units = `${whole}${fraction}`.replace(/^0+(?=\d)/, '');
  if (!/[1-9]/.test(units)) return null;
  return { units, asset: '', decimals: fraction.length };
}

/** A size in coins cut to the lot, as text: never rounded up. */
export function lotSize(coins: number, szDecimals: number): string {
  if (!Number.isFinite(coins) || coins <= 0) return '0';
  const factor = 10 ** szDecimals;
  const cut = Math.floor(coins * factor + 1e-9) / factor;
  return cut.toFixed(szDecimals);
}

/** A price as Hyperliquid takes it: five significant figures, `6 − szDecimals` decimals at most. */
export const venuePrice = (price: number, szDecimals: number): string => wirePrice(price, szDecimals);

/** A market order's own limit: the middle (else the last price) moved against the person by the bound. */
export function marketLimit(ref: number, side: Side, szDecimals: number, bound = MARKET_SLIPPAGE): string {
  return venuePrice(ref * (side === 'buy' ? 1 + bound : 1 - bound), szDecimals);
}

/** A market close's own bound, as the live close has it. */
export const CLOSE_BOUND = MARKET_CLOSE_SLIPPAGE;

const closing = (side: Side): Side => (side === 'buy' ? 'sell' : 'buy');

function legs(side: Side, tp: string | null | undefined, sl: string | null | undefined): ChartIntentDraft['legs'] {
  const out: ChartIntentDraft['legs'][number][] = [];
  const close = closing(side);
  if (tp) out.push({ leg: out.length + 1, role: 'take_profit', params: { side: close, trigger: tp, type: 'market', reduce_only: true } });
  if (sl) out.push({ leg: out.length + 1, role: 'stop_loss', params: { side: close, trigger: sl, type: 'market', reduce_only: true } });
  return out;
}

export type EntryOrder =
  | Readonly<{ kind: 'market'; side: Side; size: string; limit: string; tp?: string | null; sl?: string | null }>
  | Readonly<{ kind: 'limit'; side: Side; size: string; price: string; tp?: string | null; sl?: string | null }>
  | Readonly<{ kind: 'stop'; side: Side; size: string; trigger: string; limit?: string | null }>;

/** A new order from the ticket: a market order, a limit (with its TP and SL), a stop at the market or at a limit. */
export function entryDraft(coin: string, order: EntryOrder, triggerKind: TriggerKind): ChartIntentDraft | null {
  const size = amountOf(order.size);
  if (!size) return null;
  const base = { action: 'perp_order' as const, source: 'ui' as const, instrument: coin, size, ghost: null, purpose: 'entry' as const, practice: true as const };
  if (order.kind === 'stop') {
    if (order.limit) return { ...base, params: { side: order.side, type: 'limit', price: order.limit, trigger: order.trigger }, legs: [], kind: 'stop_limit', trigger_kind: triggerKind };
    return { ...base, params: { side: order.side, type: 'market', trigger: order.trigger }, legs: [], kind: 'stop', trigger_kind: triggerKind };
  }
  const price = order.kind === 'market' ? order.limit : order.price;
  const exits = legs(order.side, order.tp, order.sl);
  return {
    ...base,
    params: { side: order.side, type: 'limit', price },
    legs: exits,
    kind: exits.length ? 'bracket' : 'limit',
    ...(exits.length ? { trigger_kind: triggerKind } : {}),
  };
}

/** A close of `size` of the position at the market: `side` is the side that closes. */
export function closeDraft(coin: string, side: Side, size: string): ChartIntentDraft | null {
  const amount = amountOf(size);
  if (!amount) return null;
  return {
    action: 'perp_order',
    source: 'ui',
    instrument: coin,
    params: { side, type: 'market', reduce_only: true },
    size: amount,
    legs: [],
    ghost: null,
    purpose: 'close',
    kind: 'close',
    practice: true,
  };
}

/** A take profit and/or a stop loss on the open position, one cancelling the other: `side` is the side that closes. */
export function exitsDraft(coin: string, side: Side, tp: string | null, sl: string | null, triggerKind: TriggerKind): ChartIntentDraft | null {
  const close = closing(side);
  const exits = legs(close, tp, sl);
  if (!exits.length) return null;
  return {
    action: 'perp_order',
    source: 'ui',
    instrument: coin,
    params: { side, reduce_only: true },
    size: null,
    legs: exits,
    ghost: null,
    purpose: 'position_tpsl',
    kind: tp && sl ? 'oco' : tp ? 'take_profit' : 'stop_loss',
    trigger_kind: triggerKind,
    practice: true,
  };
}

/** A cancel of an order (its intent id, or one line's id — «paper-3:1» is a leg). */
export function cancelDraft(coin: string, target: string): ChartIntentDraft {
  return { action: 'perp_cancel', source: 'ui', instrument: coin, params: { target }, size: null, legs: [], ghost: null, practice: true };
}

/** A move of an order's price (a limit) or trigger (a stop, a take profit, a stop loss). */
export function modifyDraft(coin: string, target: string, change: Readonly<{ price?: string; trigger?: string }>): ChartIntentDraft {
  return { action: 'perp_modify', source: 'ui', instrument: coin, params: { target, ...change }, size: null, legs: [], ghost: null, practice: true };
}
