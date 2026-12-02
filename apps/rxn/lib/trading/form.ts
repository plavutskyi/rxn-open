/**
 * The ticket as the person fills it in — what is typed, as typed — and what it becomes: the request the trade tools take
 * (`tools/types.ts`) and, from their quote, the one line said before the button: the fee, how far the liquidation is,
 * and what is at risk. Everything else waits behind the «i».
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { defaultLeverage, leverageCeiling } from '../../engine/market.ts';
import { LEVERAGE } from '../docs.ts';
import type { OrderQuote } from './tools/quote.ts';
import type { MarginMode, OrderRequest, ScaleRequest, Side, Tif, TrailingRequest, TwapRequest } from './tools/types.ts';
import { say, type TradeT } from './words.ts';

export type TicketKind = 'market' | 'limit' | 'stop' | 'twap' | 'chase' | 'scale' | 'trailing';
/** The algorithms of the ticket's «Algo» tab, Hyperliquid's TWAP among them. */
export type AlgoKind = Extract<TicketKind, 'chase' | 'scale' | 'trailing' | 'twap'>;
export const ALGO_KINDS: readonly AlgoKind[] = ['chase', 'scale', 'trailing', 'twap'];

export function isAlgo(kind: TicketKind): kind is AlgoKind {
  return (ALGO_KINDS as readonly string[]).includes(kind);
}
/** What the amount is in: dollars put up, coins, or dollars lost at the stop-loss. */
export type AmountUnit = 'margin' | 'coins' | 'risk';

export type TicketForm = Readonly<{
  kind: TicketKind;
  tif: Tif;
  /** A stop fills at the market once it fires; else at `price`. */
  stopMarket: boolean;
  unit: AmountUnit;
  amount: string;
  price: string;
  trigger: string;
  tpsl: boolean;
  tp: string;
  sl: string;
  reduceOnly: boolean;
  /** Null — the market's default (2×, the careful start). */
  leverage: number | null;
  margin: MarginMode;
  twapUsd: string;
  twapMinutes: number;
  twapRandom: boolean;
  /** A chase's worst price; empty — 1 % from the price at its start. */
  chaseCap: string;
  /** Seconds after which a chase takes what is left at the market; null — never. */
  chaseTake: number | null;
  scaleFrom: string;
  scaleTo: string;
  scaleCount: number;
  scaleShape: 'even' | 'rising';
  /** A trailing stop's distance, in percent, and the price it starts following from (empty — now). */
  trailPct: string;
  trailFrom: string;
}>;

export const FORM_DEFAULT: TicketForm = {
  kind: 'market',
  tif: 'Gtc',
  stopMarket: true,
  unit: 'margin',
  amount: '',
  price: '',
  trigger: '',
  tpsl: false,
  tp: '',
  sl: '',
  reduceOnly: false,
  leverage: null,
  margin: 'isolated',
  twapUsd: '',
  twapMinutes: 15,
  twapRandom: false,
  chaseCap: '',
  chaseTake: null,
  scaleFrom: '',
  scaleTo: '',
  scaleCount: 5,
  scaleShape: 'even',
  trailPct: '1',
  trailFrom: '',
};

export const TWAP_MINUTE_CHOICES = [5, 15, 30, 60, 240] as const;

/** A number as typed — a comma or a point — or null when it is not one. */
export function typed(text: string): number | null {
  const clean = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

/** Only what a number may hold, as the person types it. */
export function typing(text: string): string {
  return text.replace(/[^0-9.,]/g, '').replace(/([.,].*)[.,]/g, '$1');
}

/** The leverage the ticket goes with on a market: the person's choice, never above the market's own maximum; 2× until chosen. */
export function leverageOf(form: Pick<TicketForm, 'leverage'>, market: Readonly<{ coin: string; maxLeverage: number }>): number {
  const ceiling = leverageCeiling(market.coin, market.maxLeverage);
  return Math.min(form.leverage ?? defaultLeverage(ceiling), ceiling);
}

/**
 * Above this the person says once, in one line with the liquidation price, that they understand liquidation (the leverage is the market's own maximum on Hyperliquid, and the word is asked above 20×).
 */
export const CONSENT_ABOVE_LEVERAGE = LEVERAGE.consentAbove;

/* Not the engine's `needsLiquidationConsent` (above 5×): RXN asks above 20×. */
export const needsConsent = (leverage: number): boolean => leverage > CONSENT_ABOVE_LEVERAGE;

/** The margin mode an order goes with: a held position's own; isolated where Hyperliquid allows only isolated; else the ticket's. */
export function marginOf(form: Pick<TicketForm, 'margin'>, market: Readonly<{ isolatedOnly: boolean }>, held: Readonly<{ margin: MarginMode }> | null): MarginMode {
  return held?.margin ?? (market.isolatedOnly ? 'isolated' : form.margin);
}

/**
 * Whether an order may go without the person's word on liquidation: one that opens above 20× needs it, wherever it is
 * placed from — the ticket, the chart, the book. What only reduces never does.
 */
export function consentMissing(request: Pick<OrderRequest, 'leverage' | 'reduceOnly'>, consent: boolean): boolean {
  return !consent && request.reduceOnly !== true && needsConsent(request.leverage);
}

/** The leverage an order goes with: a held position's own, else the ticket's (`leverageOf`). */
export function tradeLeverage(form: Pick<TicketForm, 'leverage'>, market: Readonly<{ coin: string; maxLeverage: number }>, held: Readonly<{ leverage: number }> | null): number {
  return held ? held.leverage : leverageOf(form, market);
}

/**
 * The request the tools take for what is typed; null while something it needs is missing. A chase's is its first order —
 * post-only at `chaseAt`, the best price of its side now: without that price, none. A scale, a trailing stop and
 * a TWAP have requests of their own.
 */
export function requestOf(form: TicketForm, coin: string, side: Side, leverage: number, margin: MarginMode = form.margin, chaseAt: number | null = null): OrderRequest | null {
  if (form.kind === 'twap' || form.kind === 'scale' || form.kind === 'trailing') return null;
  if (form.kind === 'chase' && chaseAt === null) return null;
  const amount = typed(form.amount);
  if (amount === null || !(amount > 0)) return null;
  if (form.kind === 'chase') {
    /* A chase carries no TP or SL and no size by risk: what it fills is a position the person works from its row. */
    const size = form.unit === 'coins' ? { coins: amount } : { margin: amount };
    return { coin, side, type: 'limit', tif: 'Alo', size, price: chaseAt, trigger: null, tp: null, sl: null, reduceOnly: form.reduceOnly, leverage, margin, algo: true };
  }
  const size = form.unit === 'coins' ? { coins: amount } : form.unit === 'risk' ? { risk: amount } : { margin: amount };
  const withExits = form.tpsl || form.unit === 'risk';
  return {
    coin,
    side,
    type: form.kind,
    tif: form.kind === 'limit' ? form.tif : undefined,
    size,
    price: form.kind === 'limit' || (form.kind === 'stop' && !form.stopMarket) ? typed(form.price) : null,
    trigger: form.kind === 'stop' ? typed(form.trigger) : null,
    stopMarket: form.stopMarket,
    tp: withExits && !form.reduceOnly ? typed(form.tp) : null,
    sl: withExits && !form.reduceOnly ? typed(form.sl) : null,
    reduceOnly: form.reduceOnly,
    leverage,
    margin,
  };
}

/** A scale's request for what is typed: the ticket's amount as coins or margin, both prices and the rungs. */
export function scaleRequestOf(form: TicketForm, coin: string, side: Side, leverage: number, margin: MarginMode = form.margin): ScaleRequest | null {
  if (form.kind !== 'scale') return null;
  const amount = typed(form.amount);
  const from = typed(form.scaleFrom);
  const to = typed(form.scaleTo);
  if (amount === null || !(amount > 0) || from === null || to === null) return null;
  return { coin, side, size: form.unit === 'coins' ? { coins: amount } : { margin: amount }, from, to, count: form.scaleCount, shape: form.scaleShape, reduceOnly: form.reduceOnly, leverage, margin };
}

/** A trailing stop's request: the distance and, when typed, the price it starts following from. */
export function trailingRequestOf(form: TicketForm, coin: string): TrailingRequest | null {
  if (form.kind !== 'trailing') return null;
  const percent = typed(form.trailPct);
  if (percent === null || !(percent > 0)) return null;
  return { coin, percent, activation: typed(form.trailFrom) };
}

/** The next field the ticket waits for, in the words on its button; null with every field it needs filled. */
export function missingWord(form: TicketForm, t: TradeT = say): string | null {
  if (form.kind === 'twap') return typed(form.twapUsd) === null ? t('missing.total') : null;
  if (form.kind === 'trailing') return typed(form.trailPct) === null ? t('missing.distance') : null;
  if (form.kind === 'scale' && (typed(form.scaleFrom) === null || typed(form.scaleTo) === null)) return t('missing.bothPrices');
  if (form.kind === 'limit' && typed(form.price) === null) return t('missing.price');
  if (form.kind === 'stop' && typed(form.trigger) === null) return t('missing.trigger');
  if (form.kind === 'stop' && !form.stopMarket && typed(form.price) === null) return t('missing.limit');
  const amount = typed(form.amount);
  if (amount === null || !(amount > 0)) return form.unit === 'risk' ? t('missing.risk') : form.unit === 'coins' ? t('missing.size') : t('missing.amount');
  if (form.unit === 'risk' && !form.reduceOnly && typed(form.sl) === null) return t('missing.stopLoss');
  return null;
}

/** A note of the page, on the market it speaks of: a note about another market stays off this one's ticket. */
export function noteOn<T extends Readonly<{ coin?: string }>>(note: T | null, coin: string): T | null {
  return note && (!note.coin || note.coin === coin) ? note : null;
}

export function twapRequestOf(form: TicketForm, coin: string, side: Side, leverage: number, margin: MarginMode = form.margin): TwapRequest | null {
  if (form.kind !== 'twap') return null;
  const usd = typed(form.twapUsd);
  if (usd === null || !(usd > 0)) return null;
  return { coin, side, size: { usd }, minutes: form.twapMinutes, randomize: form.twapRandom, reduceOnly: form.reduceOnly, leverage, margin };
}

/** Dollars in the line: `$0.08`, `$1,204.50`; small fees keep a third place. */
export function dollars(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const digits = Math.abs(value) < 1 && value !== 0 ? 3 : 2;
  return `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** A share as a percent: `19.2%`. */
export function percent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(digits)}%`;
}

export type HonestLine = Readonly<{
  /** Both fees of the order. */
  fee: string;
  /** How far the mark may move against it before liquidation; «—» for what opens nothing. */
  liquidation: string;
  /** What is lost at the stop, the margin put up, or the whole account on cross. */
  risk: string;
  riskKind: OrderQuote['atRisk']['kind'];
}>;

/** The one line before the button: «Fee $0.08 · Liq 19.2% · At risk $24.10». */
export function honestLine(quote: OrderQuote): HonestLine {
  const t = quote.ticket;
  return {
    fee: dollars(t.hyperliquidFee + t.ryntraFee),
    liquidation: quote.liquidationDistance === null ? '—' : percent(quote.liquidationDistance),
    risk: dollars(quote.atRisk.usd),
    riskKind: quote.atRisk.kind,
  };
}

/** A price typed for the side it guards, as a distance from the price now: `+2.1%`, `−0.8%`. */
export function distance(price: number | null, from: number | null): string | null {
  if (price === null || from === null || !(from > 0) || !(price > 0)) return null;
  const share = (price - from) / from;
  return `${share >= 0 ? '+' : '−'}${Math.abs(share * 100).toFixed(2)}%`;
}

/**
 * A price picked on the book for the ticket: a limit there, on the side of the book it was picked from — a bid buys and
 * an ask sells, so it rests where it was clicked.
 */
export function pickedSide(row: 'bid' | 'ask'): Side {
  return row === 'bid' ? 'long' : 'short';
}
