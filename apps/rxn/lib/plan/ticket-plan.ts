/**
 * «Plan first» in the ticket: what the ticket's plan card holds and what the engine makes of it — the plan, the
 * person's own rules before the button, the four yellow checks — in codes and numbers, never in words (the words are
 * `i18n/messages/*\/plan.ts`). Every figure is the engine's (`engine/plan.ts`: `makePlan`, `rulesCheck`, `planChecks`;
 * `engine/trend.ts`); here only what the card typed is read and handed to it.
 *
 * - **Only the plan of now goes on.** The engine does not ask how old a plan is, so nothing old ever reaches it: the plan
 *   the ticket hands to the rules is made at that moment (`planNow`) — this market, this side, the book's middle now, the
 *   rules and the week as they stand now. What the card typed is kept for this market and side only, and only
 *   `PLAN_KEEP_MS` after it was last touched (`currentDraft`): an old «why» is not this trade's.
 * - **Nothing set, nothing changes.** With «Plan only» off, no weekly budget and no pause, the rules let every order go
 *   (`gateOf`); the card is one quiet line a tap away. The day limit is the ticket's own check (`dayStopOf`), so the rules
 *   are asked here without it — never twice.
 * - **Checks are words, never a stop.** Against the trend, again after the Guard, money added after the day's limit, and
 *   a position through the night: yellow lines beside the button; the button stands as it did.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { DAY_LIMIT_NONE, type DayOffset } from '../../engine/day-limit.ts';
import type { Bar } from '../../engine/backtest.ts';
import { wirePrice } from '../../engine/market.ts';
import { guardExitsOf, makePlan, planChecks, PLAN_WHYS, rulesCheck, type GuardExit, type Plan, type PlanCheck, type PlanResult, type PlanWhy, type Rules, type RulesVerdict, type Side, type WeekStanding } from '../../engine/plan.ts';
import type { ReceiptFill } from '../../engine/receipt.ts';
import type { TrendBoard } from '../../engine/trend.ts';
import { typed, type TicketForm } from '../trading/form.ts';
import { guardPlace } from '../trading/tools/guard.ts';
import { quoteOrder, type DepthBook, type OrderQuote, type QuoteMarket, type QuoteRates } from '../trading/tools/quote.ts';
import type { PerpAccount } from '../../engine/info.ts';
import type { MarginMode } from '../trading/tools/types.ts';
import type { AccountRows } from './week-read.ts';

/** What the card typed stands this long after it was last touched; then the card starts blank. */
export const PLAN_KEEP_MS = 30 * 60_000;

/** The card's three lines as typed — why, where I'm wrong, where I take — and the risk, when the rules give none. */
export type PlanDraft = Readonly<{
  coin: string;
  side: Side;
  why: PlanWhy | null;
  /** The person's own words, at most a line. */
  note: string;
  /** Where I'm wrong: a price, or empty — the Guard's. */
  stop: string;
  /** Where I take: a price, or empty — none. */
  target: string;
  /** Dollars to risk on this trade, or empty — the rules'. */
  risk: string;
  /** When the card was last touched. */
  at: number;
}>;

export const draftKey = (coin: string, side: Side): string => `${coin}|${side}`;

export function blankDraft(coin: string, side: Side, now: number): PlanDraft {
  return { coin, side, why: null, note: '', stop: '', target: '', risk: '', at: now };
}

/** The draft of this market and side while it stands; null — none, another market's or side's, or older than `PLAN_KEEP_MS`. */
export function currentDraft(draft: PlanDraft | null | undefined, coin: string, side: Side, now: number): PlanDraft | null {
  if (!draft || draft.coin !== coin || draft.side !== side) return null;
  return now - draft.at <= PLAN_KEEP_MS && draft.at <= now + 60_000 ? draft : null;
}

/** Whether a draft says anything yet: a why, a stop, a target or a risk. */
export const draftStarted = (draft: PlanDraft | null): boolean => draft !== null && (draft.why !== null || draft.stop.trim() !== '' || draft.target.trim() !== '' || draft.risk.trim() !== '');

export const isWhy = (value: unknown): value is PlanWhy => PLAN_WHYS.includes(value as PlanWhy);

/** What the plan is made against, as it stands now. */
export type PlanContext = Readonly<{
  coin: string;
  side: Side;
  szDecimals: number;
  /** The book's middle now; null — not read (no plan). */
  price: number | null;
  /** The Guard's trigger for this side as the order would stand (`guardTrigger`); null — none. */
  guard: number | null;
  /** A taker's fee of one fill: Hyperliquid's and RXN's while its fee rides. */
  takerRate: number;
  rules: Rules;
  week: WeekStanding;
  /** The most the order may be worth: the free margin times the leverage; null — not read. */
  maxNotionalUsd: number | null;
  now: number;
}>;

/**
 * The plan of the card as it stands now — the only plan the ticket hands on: made at `now` from this market's middle,
 * for this market and side; null while the card has no draft for them or no «why».
 */
export function planNow(draft: PlanDraft | null | undefined, ctx: PlanContext): PlanResult | null {
  const d = currentDraft(draft, ctx.coin, ctx.side, ctx.now);
  if (!d || d.why === null) return null;
  return makePlan({
    coin: ctx.coin,
    szDecimals: ctx.szDecimals,
    side: ctx.side,
    why: d.why,
    note: d.note,
    price: ctx.price ?? Number.NaN,
    stop: typed(d.stop),
    guard: ctx.guard,
    target: typed(d.target),
    takerRate: ctx.takerRate,
    rules: ctx.rules,
    week: ctx.week,
    riskUsd: typed(d.risk),
    maxNotionalUsd: ctx.maxNotionalUsd,
    now: ctx.now,
  });
}

/** The order the button would send, as the rules ask it. */
export type GateOrder = Readonly<{ opens: boolean; size: number | null; valueUsd: number | null; leverage: number | null }>;

/**
 * The person's rules before the button, the day limit aside (the ticket's own check): the week's budget, the pause after
 * the Guard and «Plan only» — the plan of now or none. A way out always goes; no rule set — everything goes.
 */
export function gateOf(input: Readonly<{ rules: Rules; coin: string; side: Side; order: GateOrder; plan: Plan | null; week: WeekStanding; exits: readonly GuardExit[]; now: number }>): RulesVerdict {
  const { order } = input;
  return rulesCheck({
    rules: { ...input.rules, dayLimit: DAY_LIMIT_NONE },
    action: { opens: order.opens, valueUsd: order.valueUsd, leverage: order.leverage, coin: input.coin, side: input.side, size: order.size },
    plan: input.plan && input.plan.coin === input.coin && input.plan.side === input.side ? input.plan : null,
    day: null,
    week: input.week,
    exits: input.exits,
    now: input.now,
  });
}

/** A fill as the page keeps it: enough of it to say which order it was and whether the Guard placed it. */
export type PageFill = Readonly<{ coin: string; time: number; price: number; size: number; side: 'buy' | 'sell'; fee: number; builderFee: number; closedPnl: number; orderId: number; guard: boolean; cloid?: string | null }>;

/** The Guard's closes among the page's fills (the engine's `guardExitsOf`), oldest first. */
export function guardExitsOfFills(fills: readonly PageFill[] | null | undefined): readonly GuardExit[] {
  const receipts: ReceiptFill[] = (fills ?? [])
    .filter((f) => f.guard)
    .map((f) => ({ key: f.cloid ?? `oid:${f.coin}:${f.orderId}`, coin: f.coin, time: f.time, price: f.price, size: f.size, side: f.side, fee: f.fee, builderFee: f.builderFee, closedPnl: f.closedPnl, crossed: null, by: 'guard' }));
  return guardExitsOf(receipts);
}

/**
 * Where the Guard would stand for an order of this side (`guardPlace`): from the ticket's own quote while it has one, else
 * from one of `PROBE_MARGIN_USD` at the same terms. Isolated margin only: on cross the liquidation price moves with the
 * account and the size, so the plan asks for the person's own stop. Null with the Guard off on this market.
 */
export const PROBE_MARGIN_USD = 100;

export function guardTrigger(input: Readonly<{ on: boolean; side: Side; margin: MarginMode; leverage: number; quote: OrderQuote | null; market: QuoteMarket; account: PerpAccount | null; rates: QuoteRates; book: DepthBook | null }>): number | null {
  if (!input.on || input.margin !== 'isolated') return null;
  const own = input.quote && input.quote.ticket.opening > 0 && input.quote.ticket.liquidationPrice !== null ? input.quote : null;
  const quote = own ?? quoteOrder({ request: { coin: input.market.coin, side: input.side, type: 'market', size: { margin: PROBE_MARGIN_USD }, leverage: input.leverage, margin: 'isolated', reduceOnly: false }, market: input.market, account: null, rates: input.rates, book: input.book });
  const t = quote.ticket;
  return guardPlace({ side: input.side, entry: t.entry, liquidation: t.liquidationPrice, mark: input.market.mark, mid: input.market.mid, szDecimals: input.market.szDecimals }).trigger;
}

/** The yellow lines of an opening on this market and side: the engine's four checks on what the page has read. */
export function ticketChecks(input: Readonly<{
  rules: Rules;
  coin: string;
  side: Side;
  board: TrendBoard;
  exits: readonly GuardExit[];
  /** The account's week as read (`readAccountRows`): its deposits say the money added after the day's limit. */
  rows: AccountRows | null;
  /** The order through the night: its price and size, its exits, this hour's funding, the hourly candles; null — no order. */
  night: Readonly<{ price: number; size: number; guard: number | null; stop: number | null; fundingHourly: number | null; hours: readonly Bar[] }> | null;
  now: number;
  offset: DayOffset;
}>): readonly PlanCheck[] {
  const topUp = input.rows?.ledger ? { fills: input.rows.fills, funding: input.rows.funding, ledger: input.rows.ledger, offset: input.offset } : null;
  const night = input.night && input.night.size > 0 ? { ...input.night, offset: input.offset } : null;
  return planChecks({ rules: input.rules, coin: input.coin, side: input.side, board: input.board, exits: input.exits, topUp, night, now: input.now });
}

/**
 * The professional ticket's fields for a plan: its size in coins, its own stop as the order's stop-loss (the Guard's stop
 * is the Guard), its target as the take-profit; a market or limit order stays one, anything else becomes a market order.
 */
export function proPatch(plan: Plan, form: Pick<TicketForm, 'kind'>, szDecimals: number): Partial<TicketForm> {
  const sl = plan.stopFrom === 'own' ? wirePrice(plan.stop, szDecimals) : '';
  const tp = plan.target !== null ? wirePrice(plan.target, szDecimals) : '';
  return { ...(form.kind === 'market' || form.kind === 'limit' ? {} : { kind: 'market' as const }), unit: 'coins', amount: String(plan.size), reduceOnly: false, tpsl: sl !== '' || tp !== '', sl, tp };
}

/** The fields «Use» put in the professional ticket, as it put them (`proPatch`). */
export type UseFields = Partial<Pick<TicketForm, 'kind' | 'unit' | 'amount' | 'reduceOnly' | 'tpsl' | 'sl' | 'tp'>>;

/** One step of following: the fields «Use» put as they now stand, and the size to set — or the following ends. */
export type FollowStep = Readonly<{ put: UseFields; amount: string | null }> | null;

/**
 * One step of following a plan «Use» put in the professional ticket. While every field «Use» put still holds what it put,
 * only the size moves — to the plan of now, as it resizes with the price; its kind, Reduce-only, TP and SL are never set
 * again. Once the person changed any of them — a size typed, a stop or take of their own, Reduce-only on, another kind —
 * the following ends (null) and nothing of the ticket is touched. No plan this moment: nothing moves, the following stands.
 */
export function followPro(put: UseFields, form: TicketForm, plan: Plan | null, szDecimals: number): FollowStep {
  for (const key of Object.keys(put) as (keyof UseFields)[]) if (put[key] !== form[key]) return null;
  if (!plan) return { put, amount: null };
  const amount = proPatch(plan, form, szDecimals).amount ?? '';
  return amount === '' || amount === put.amount ? { put, amount: null } : { put: { ...put, amount }, amount };
}

/** The simple ticket's amount for a plan: the plan's worth in dollars at 1×, down to the cent — never more than the plan. */
export function simpleAmount(plan: Plan): string {
  return (Math.floor(plan.notionalUsd * 100 + 1e-9) / 100).toFixed(2);
}

/** The simple ticket's exits for a plan: its own stop and its target, on its side only. */
export function simpleExits(plan: Plan): Readonly<{ side: Side; sl: number | null; tp: number | null }> {
  return { side: plan.side, sl: plan.stopFrom === 'own' ? plan.stop : null, tp: plan.target };
}
