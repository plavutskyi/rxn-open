/**
 * The new ticket's form (`RXN_TICKET2`): what is typed beside the professional ticket's own form (`form.ts`) —
 * the amount as the person's own money (or the position's size, or coins), and the switches under it: take profit (one price or several
 * targets), stop loss, the stop to breakeven at a threshold, a trailing stop, DCA orders and reduce-only. Every switch
 * starts off. What the form becomes is the ticket's own: one `TicketForm` for the order the trade tools already quote
 * and send (`requestOf`, `scaleRequestOf`, `twapRequestOf`), a Scale for the DCA orders, and what stands on the position
 * once the order fills — the targets as a ladder of exits, the trailing stop, the breakeven threshold. The arithmetic is
 * the engine's (`engine/ticket-money.ts` for the amount, `engine/ticket-switches.ts` for the switches).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { dcaLadder, exitPercent, exitPrice, targetShares, targetsProblem, TARGETS_MAX, type DcaLadder, type ExitKind } from '../../engine/ticket-switches.ts';
import { moneyIn, moneyOfShare, MONEY_UNITS, orderOfCoins, orderOfMoney, orderOfShare, type MoneyMarket, type MoneyOrder, type MoneyUnit } from '../../engine/ticket-money.ts';
import { coinsForRisk, dcaStopProblem, shareOfPosition, targetParts, type TargetPart } from '../../engine/trade-exits.ts';
import { wirePrice } from '../../engine/market.ts';
import { typed, type TicketForm, type TicketKind } from './form.ts';
import type { MarginMode, OrderRequest, ScaleRequest, Side } from './tools/types.ts';

/** What the amount is typed in: the person's own money (the default), the position's value, or coins. */
export type AmountUnit = MoneyUnit;

/** The switches in their order on the ticket, each off until the person turns it on. */
export const SWITCH_KEYS = ['tp', 'sl', 'breakeven', 'trailing', 'dca', 'reduceOnly'] as const;
export type SwitchKey = (typeof SWITCH_KEYS)[number];

/**
 * Order types beside Market and Limit, under «More»: a stop to enter, and Hyperliquid's trailing stop on the position
 * held — as the professional ticket has them, so nothing it sends is lost here.
 */
export const MORE_KINDS = ['scale', 'twap', 'chase', 'stop', 'trailing'] as const satisfies readonly TicketKind[];
export type MoreKind = (typeof MORE_KINDS)[number];

/** What the new ticket sends: Market, Limit, or one of «More». */
export type Ticket2Kind = 'market' | 'limit' | MoreKind;

export const isMore = (kind: TicketKind): kind is MoreKind => (MORE_KINDS as readonly string[]).includes(kind);

/** The kind the new ticket shows for the shared form's: every kind of the professional ticket is one of its own. */
export const ticket2Kind = (kind: TicketKind): Ticket2Kind => kind;

/**
 * What waits for the fill — several targets, the stop to breakeven, the trailing stop, DCA orders — goes with an order
 * this page sees fill: Market or Limit. With any other kind its rows are not shown and nothing of them goes; the take
 * profit and the stop ride with a stop entry as one price each.
 */
export const afterGoes = (kind: Ticket2Kind): boolean => kind === 'market' || kind === 'limit';

/** The amount's units, in the order its menu lists them: the person's own money first. */
export const AMOUNT_UNITS: readonly AmountUnit[] = MONEY_UNITS;

/** The units of an order that only reduces: a part of the position, its size in dollars or in coins — never money put in. */
export const REDUCE_UNITS: readonly AmountUnit[] = ['usd', 'coin'];

/** The units the amount's menu offers: an order that only reduces has no money of its own to put in. */
export const unitsFor = (reduceOnly: boolean): readonly AmountUnit[] => (reduceOnly ? REDUCE_UNITS : AMOUNT_UNITS);

/**
 * The unit the field turns to when reduce-only is switched (`was` — it was on before): an order that only reduces is said
 * as the position's size where it was the person's money; off again, the size turns back to the money unless this device
 * keeps the size as the person's own pick (`kept`). Coins stay coins either way.
 */
export function unitOnReduce(unit: AmountUnit, reduceOnly: boolean, was: boolean, kept: AmountUnit | null): AmountUnit {
  if (reduceOnly) return unit === 'money' ? 'usd' : unit;
  return was && unit === 'usd' && (kept ?? SWITCHES_DEFAULT.unit) === 'money' ? 'money' : unit;
}

/**
 * The figure a quick share writes in the field, in its unit — the engine's: a share of the free dollars as the person's
 * money (25 % of $1,000 is $250 of it, 100 % keeps the fee to open inside), the same order said in the size or in coins;
 * for an order that only reduces, that share of the position against it (`reduce`: the position held, signed; null when
 * nothing is held against the side). Counted again at a new leverage, so the share lit stays the share it says. An empty
 * string where nothing can be said.
 */
export function shareAmountText(pct: number, unit: AmountUnit, free: number | null, at: MoneyMarket, reduce?: Readonly<{ position: number | null }>): string {
  if (reduce) {
    const part = orderOfCoins(shareOfPosition(reduce.position, pct, at.szDecimals), at);
    return part ? amountText(moneyIn(unit, part, at), unit) : '';
  }
  const sized = orderOfShare(pct, free, at);
  if (!sized) return '';
  return unit === 'money' ? amountText(moneyOfShare(pct, free, at), 'money') : amountText(moneyIn(unit, sized, at), unit);
}

export type Switches = Readonly<{
  unit: AmountUnit;
  /** As typed, in its unit. */
  amount: string;
  /** The quick share pressed last, in percent — lit until a figure is typed by hand. */
  share: number | null;
  tp: boolean;
  sl: boolean;
  breakeven: boolean;
  trailing: boolean;
  dca: boolean;
  /** Take-profit targets past the first (which is the ticket's own `tp`), nearest first, as typed prices. */
  targets: readonly string[];
  breakevenPct: string;
  trailingPct: string;
  dcaCount: string;
  dcaStep: string;
  dcaMultiplier: string;
}>;

export const SWITCHES_DEFAULT: Switches = {
  unit: 'money',
  amount: '',
  share: null,
  tp: false,
  sl: false,
  breakeven: false,
  trailing: false,
  dca: false,
  targets: [],
  breakevenPct: '1',
  trailingPct: '1.5',
  dcaCount: '3',
  dcaStep: '2',
  dcaMultiplier: '1.5',
};

/** Where a take profit and a stop loss start when switched on, in percent from the entry: a figure to change, never a promise. */
export const EXIT_START: Readonly<Record<ExitKind, number>> = { tp: 4, sl: 2 };

/** The amount as the order it stands for: coins down to the lot, their value, margin and fee — the engine's `orderOfMoney`. */
export function amountNow(switches: Pick<Switches, 'unit' | 'amount'>, at: MoneyMarket): MoneyOrder | null {
  return orderOfMoney(switches.unit, typed(switches.amount), at);
}

/**
 * The figure written into the field for the order: what a unit, a share or a price says — dollars to the cent, «250» or
 * «17.40». A figure the engine could not say in cents (a market whose lot is worth less than a cent of the money, at a
 * high leverage) keeps its own decimals, so the unit changed never changes the trade.
 */
export function amountText(value: number | null, unit: AmountUnit): string {
  if (value === null || !Number.isFinite(value) || !(value > 0)) return '';
  if (unit === 'coin') return String(Number(value.toPrecision(12)));
  const cents = Math.round(value * 100);
  if (Math.abs(value * 100 - cents) > 1e-6) return String(Number(value.toFixed(8)));
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** A take profit or stop typed as a percent, as the price that goes: the engine's, written as Hyperliquid writes it. */
export function exitPriceText(side: Side, kind: ExitKind, entry: number | null, percentText: string, szDecimals: number): string {
  const price = exitPrice(side, kind, entry, typed(percentText), szDecimals);
  return price === null ? '' : wirePrice(price, szDecimals);
}

/** The percent beside a typed price, to two decimals; empty when the price stands on the wrong side or is missing. */
export function exitPercentText(side: Side, kind: ExitKind, entry: number | null, priceText: string): string {
  const pct = exitPercent(side, kind, entry, typed(priceText));
  return pct === null ? '' : String(Number(pct.toFixed(2)));
}

/** Every take-profit target as typed: the ticket's own first, then those added. */
export function targetPrices(form: Pick<TicketForm, 'tp'>, switches: Pick<Switches, 'targets'>): readonly (number | null)[] {
  return [typed(form.tp), ...switches.targets.map(typed)];
}

/** Whether another target may be added: under five, and not on an order that only reduces. */
export const canAddTarget = (switches: Pick<Switches, 'targets'>, reduceOnly: boolean): boolean => !reduceOnly && 1 + switches.targets.length < TARGETS_MAX;

/**
 * The one form the order is quoted and sent from: the ticket's own, sized in coins from the amount, with its take profit
 * and stop riding along only when switched on — several targets go on the position once it fills, not with the order.
 * A TWAP is sized by its dollars; an order that only reduces carries no exits.
 */
export function orderForm(form: TicketForm, switches: Switches, kind: Ticket2Kind, amount: Pick<MoneyOrder, 'coins' | 'valueUsd'> | null): TicketForm {
  const coins = amount ? String(amount.coins) : '';
  const opens = !form.reduceOnly;
  /* Several targets wait for the fill of a market or limit order; with a stop entry the first is its one take profit. */
  const several = switches.targets.length > 0 && afterGoes(kind);
  const tp = opens && switches.tp && !several ? form.tp : '';
  const sl = opens && switches.sl ? form.sl : '';
  return {
    ...form,
    kind,
    unit: 'coins',
    amount: coins,
    tpsl: tp !== '' || sl !== '',
    tp,
    sl,
    twapUsd: kind === 'twap' && amount ? amount.valueUsd.toFixed(2) : form.twapUsd,
  };
}

/**
 * A size another part of the page wrote in the shared form — a plan's «Use», the assistant's card, a link, the book's
 * size — as the new ticket's amount in the person's unit (`at.unit`): a margin is their own money, coins and a loss at
 * the stop (coins over the stop's distance, the engine's) are said as the order they make. Null while it cannot be said yet.
 */
export function switchesFromForm(form: Pick<TicketForm, 'unit' | 'amount' | 'sl'>, at: MoneyMarket & Readonly<{ unit: AmountUnit; riskCoins?: number | null }>): Pick<Switches, 'unit' | 'amount'> | null {
  const value = typed(form.amount);
  if (form.amount.trim() === '') return { unit: at.unit, amount: '' };
  if (value === null) return null;
  if (form.unit === 'margin') {
    if (at.unit === 'money') return { unit: 'money', amount: amountText(value, 'money') };
    const order = orderOfMoney('money', value, at);
    return order ? { unit: at.unit, amount: amountText(moneyIn(at.unit, order, at), at.unit) } : null;
  }
  /* A loss at the stop: the ticket's own size for it, both fees inside the loss (`sizeForRisk`), when the caller has it. */
  const coins = form.unit === 'coins' ? value : at.riskCoins !== undefined ? at.riskCoins : coinsForRisk(value, at.price, typed(form.sl), at.szDecimals);
  if (coins === null || !(coins > 0)) return null;
  if (at.unit === 'coin') return { unit: 'coin', amount: form.unit === 'coins' ? form.amount : String(coins) };
  const order = orderOfCoins(coins, at);
  return order ? { unit: at.unit, amount: amountText(moneyIn(at.unit, order, at), at.unit) } : null;
}

/**
 * The take profit's targets as the ticket shows them and the watch places them: each its price, its share and the coins
 * it closes of this order — the engine's cut (`targetParts`). Null with one target or none, or while a price is missing.
 */
export function targetLines(form: Pick<TicketForm, 'tp'>, switches: Pick<Switches, 'tp' | 'targets'>, side: Side, entry: number | null, coins: number | null, szDecimals: number, kind: Ticket2Kind = 'market', rates: Readonly<{ open: number; exit: number }> | null = null): readonly TargetPart[] | null {
  if (!switches.tp || switches.targets.length === 0 || !afterGoes(kind)) return null;
  const prices = targetPrices(form, switches);
  if (prices.some((p) => p === null)) return null;
  const shares = targetShares(prices.length);
  return targetParts(side, entry, prices.map((price, at) => ({ price: price!, share: shares[at]! })), coins, szDecimals, rates);
}

/** The DCA orders' ladder for the entry and its coins, from the switch's fields; null while the switch is off. */
export function dcaOf(switches: Switches, at: Readonly<{ side: Side; entry: number | null; coins: number | null; szDecimals: number }>): DcaLadder | null {
  if (!switches.dca) return null;
  return dcaLadder({ ...at, count: Number(typed(switches.dcaCount) ?? NaN), stepPct: typed(switches.dcaStep) ?? NaN, multiplier: typed(switches.dcaMultiplier) ?? NaN });
}

/**
 * The Scale that lays the DCA orders: post-only limits from the nearest price to the furthest, each the one before times
 * the multiplier — every one with the trade's take profit and stop of its own size when they are switched on, so that
 * each guards what it fills on Hyperliquid, whatever becomes of the entry.
 */
export function dcaRequest(ladder: DcaLadder, switches: Switches, form: Pick<TicketForm, 'tp' | 'sl'>, at: Readonly<{ coin: string; side: Side; leverage: number; margin: MarginMode }>): ScaleRequest | null {
  if (ladder.problem || ladder.from === null || ladder.to === null || !(ladder.added > 0)) return null;
  const tp = switches.tp && switches.targets.length === 0 ? typed(form.tp) : null;
  const sl = switches.sl ? typed(form.sl) : null;
  return { coin: at.coin, side: at.side, size: { coins: ladder.added }, from: ladder.from, to: ladder.to, count: ladder.rungs.length, shape: 'even', growth: typed(switches.dcaMultiplier), exits: tp !== null || sl !== null ? { tp, sl } : null, reduceOnly: false, leverage: at.leverage, margin: at.margin };
}

/**
 * The whole trade with its DCA orders, as one order the ticket's own arithmetic weighs (`quoteOrder`): every DCA order
 * filled — the entry's coins and theirs together, at their average — with the trade's stop and take profit. Its loss at
 * the stop, its liquidation and the most it can lose are the trade's whole, which the stop past the last DCA order is
 * there to close; null without a ladder that stands.
 */
export function dcaWholeRequest(ladder: DcaLadder | null, request: OrderRequest | null): OrderRequest | null {
  if (!ladder || ladder.problem || ladder.average === null || !(ladder.total > 0) || !request) return null;
  const { trigger: _trigger, stopMarket: _stopMarket, ...rest } = request;
  return { ...rest, type: 'limit', tif: 'Gtc', price: ladder.average, size: { coins: ladder.total } };
}

/**
 * Whether one click elsewhere — a price on the book, the chart's menu, a key — may send the shared form as it stands: not
 * while the new ticket carries what only its own button sends (several targets, the stop to breakeven, a trailing stop,
 * DCA orders); the order would go without them.
 */
export function oneClickSends(switches: Pick<Switches, 'tp' | 'targets' | 'breakeven' | 'trailing' | 'dca'>): boolean {
  return !((switches.tp && switches.targets.length > 0) || switches.breakeven || switches.trailing || switches.dca);
}

/** What stands on the position once the order fills: the targets in parts, the trailing stop, the breakeven threshold. */
export type AfterFill = Readonly<{
  coin: string;
  side: Side;
  /** Several targets: each closes its share at its price. */
  targets: readonly Readonly<{ price: number; share: number }>[] | null;
  /** The trailing stop's distance, percent. */
  trailing: number | null;
  /** The profit, percent of the entry, at which the stop moves to breakeven. */
  breakeven: number | null;
}>;

/** The part of the switches that waits for the fill; null when none does. */
export function afterFillOf(form: Pick<TicketForm, 'tp' | 'reduceOnly'>, switches: Switches, coin: string, side: Side, kind: Ticket2Kind = 'market'): AfterFill | null {
  if (form.reduceOnly || !afterGoes(kind)) return null;
  const prices = targetPrices(form, switches);
  const several = switches.tp && switches.targets.length > 0 && prices.every((p) => p !== null);
  const shares = several ? targetShares(prices.length) : [];
  const targets = several ? prices.map((price, at) => ({ price: price!, share: shares[at]! })) : null;
  const trailing = switches.trailing ? typed(switches.trailingPct) : null;
  const breakeven = switches.breakeven ? typed(switches.breakevenPct) : null;
  if (!targets && trailing === null && breakeven === null) return null;
  return { coin, side, targets, trailing, breakeven };
}

/** Why the switches cannot go as typed, before the quote's own words; null when they can. */
export type SwitchProblem = 'TP_EMPTY' | 'SL_EMPTY' | 'TP_SIDE' | 'TP_ORDER' | 'TRAIL' | 'BREAKEVEN' | 'BREAKEVEN_SL' | 'DCA_RANGE' | 'DCA_MINIMUM' | 'DCA_STOP' | 'DCA_ALONE';

/**
 * A switch on goes as typed or the order does not: a take profit or a stop switched on with no price never goes as an
 * order without it. The breakeven moves the trade's own stop: it needs one. With DCA orders the stop stands past the
 * furthest of them, and the take profit is one price — several targets, a breakeven and a trailing stop are set on what
 * the entry filled, and would leave what the DCA orders fill without them.
 */
export function switchProblem(form: Pick<TicketForm, 'tp' | 'sl' | 'reduceOnly'>, switches: Switches, side: Side, entry: number | null, dca: DcaLadder | null, trailingMax: number, kind: Ticket2Kind = 'market'): SwitchProblem | null {
  if (form.reduceOnly) return null;
  /* With a stop entry only the take profit and the stop go — what else is switched on is not shown, and not sent. */
  const after = afterGoes(kind);
  const several = after && switches.targets.length > 0;
  if (switches.tp && (typed(form.tp) === null || (several && switches.targets.some((p) => typed(p) === null)))) return 'TP_EMPTY';
  if (switches.sl && typed(form.sl) === null) return 'SL_EMPTY';
  if (switches.tp && several) {
    const problem = targetsProblem(side, entry, targetPrices(form, switches));
    if (problem) return problem;
  }
  if (!after) return null;
  if (switches.trailing) {
    const pct = typed(switches.trailingPct);
    if (pct === null || !(pct > 0) || pct > trailingMax) return 'TRAIL';
  }
  if (switches.breakeven) {
    const pct = typed(switches.breakevenPct);
    if (pct === null || !(pct > 0)) return 'BREAKEVEN';
    if (!switches.sl) return 'BREAKEVEN_SL';
  }
  if (dca && dca.problem === 'BELOW_MINIMUM') return 'DCA_MINIMUM';
  if (dca && dca.problem === 'RANGE') return 'DCA_RANGE';
  if (dca && !dca.problem) {
    if (switches.trailing || switches.breakeven || (switches.tp && switches.targets.length > 0)) return 'DCA_ALONE';
    if (switches.sl && dcaStopProblem(side, typed(form.sl), dca.to)) return 'DCA_STOP';
  }
  return null;
}
