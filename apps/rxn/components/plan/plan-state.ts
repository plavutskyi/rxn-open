import type { Bar } from '../../engine/backtest.ts';
import type { PerpAccount, PerpFill } from '../../engine/info.ts';
import { planEntry, type GuardExit, type Plan, type PlanCheck, type PlanEntry, type PlanResult, type Rules, type RulesVerdict, type Side, type WeekStanding } from '../../engine/plan.ts';
import type { SafetyOrder, SafetyVerdict } from '../../engine/safety.ts';
import type { TrendBoard } from '../../engine/trend.ts';
import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';
import { SAFETY } from '@/lib/network';
import { currentDraft, draftKey, gateOf, guardTrigger, planNow, ticketChecks, type PlanDraft } from '@/lib/plan/ticket-plan';
import { heldOf, noteSent, openingOf, orderRiskOf, safetyNow, type HeldEverywhere } from '@/lib/plan/safety-read';
import { warmSafety } from '@/lib/plan/safety-warm';
import type { AccountRows } from '@/lib/plan/week-read';
import type { DepthBook, OrderQuote, QuoteMarket, QuoteRates } from '@/lib/trading/tools/quote';
import type { MarginMode } from '@/lib/trading/tools/types';
import type { PlanAnswer } from '../trading/ticket/plan-gate';
import { NO_PLAN_ORDER, plannedSides, type PlanOrder } from '../trading/ticket/plan-order.ts';
import { safetyHeldWords } from './safety-words';
import { deviceOffset } from './usePlanTicket';

/**
 * «Plan first»'s one count: the plan of each side as it stands now, the person's rules on the order and the
 * yellow checks — behind the ticket's card, its buttons, and every order sent from outside the ticket. Every figure is the
 * engine's (`lib/plan/ticket-plan.ts`); here only what the page holds is handed to it, and a refusal is said in a sentence.
 * With the safety catch (`RXN_SAFETY`) the same count asks it too (`lib/plan/safety-read.ts`): at once, from what
 * the page has read — «Strict» holds the button as a rule does, and off it the findings are lines beside it. A build
 * without it counts nothing of it here.
 */

/* The safety catch counts the account's trades as its fills change, when idle — never at a press. */
warmSafety();

export const SIDES: readonly Side[] = ['long', 'short'];
export const NO_ORDER: PlanOrder = NO_PLAN_ORDER;

/**
 * The sides the card plans (`plannedSides`): the professional ticket's side, the simple ticket's both — never «Plan this
 * short» for an order that only works the position held down (Reduce-only, a trailing stop, a size within the position,
 * the simple ticket's close): a way out has no plan, and the rules never hold it. A flip past the position is an entry
 * and is planned. None — no card at all.
 */
export const cardSides = (props: Pick<PlanCardProps, 'at' | 'side' | 'orders'>): readonly Side[] => plannedSides(props.at, props.side, props.orders);

export type PlanCardProps = Readonly<{
  coin: string;
  /** The professional ticket — its side picked above it — or the simple one, both buttons at once. */
  at: 'pro' | 'simple';
  /** The professional ticket's side; the simple ticket's card picks its own. */
  side: Side | null;
  /** What each side's button would send now. */
  orders: Readonly<Partial<Record<Side, PlanOrder>>>;
  market: QuoteMarket;
  account: PerpAccount | null;
  book: DepthBook | null;
  rates: QuoteRates;
  leverage: number;
  margin: MarginMode;
  /** The professional ticket's own quote: the Guard's place for its order. */
  quote: OrderQuote | null;
}>;

export type SideState = Readonly<{ side: Side; draft: PlanDraft | null; result: PlanResult | null; verdict: RulesVerdict | null; checks: readonly PlanCheck[]; guard: number | null; safety: SafetyVerdict | null; safetyOrder?: SafetyOrder | null }>;

/** Whether a side's order waits: the rules not read yet, a rule that holds it, or «Strict» on a finding. */
export const sideHeld = (s: SideState): boolean => !(s.verdict?.ok ?? false) || (s.safety !== null && !s.safety.ok);

/**
 * What the count is made from, besides the ticket's own: the rules, the drafts, the week and the market as read — and,
 * for the safety catch, the account's fills, its wallet and what it holds on every market (read when counted).
 */
export type PlanInputs = Readonly<{ rules: Rules | null; drafts: Readonly<Record<string, PlanDraft>>; now: number; guardOn: boolean; takerRate: number; week: WeekStanding | null; exits: readonly GuardExit[]; board: TrendBoard; hours: readonly Bar[]; rows: AccountRows | null; funding: number | null; fills?: readonly PerpFill[] | null; owner?: string | null; positions?: (() => HeldEverywhere) | null }>;

/** The plan's figures for each side, as they stand now — the one count behind the card, the gate and the press. */
export function sideStates(props: PlanCardProps, input: PlanInputs): readonly SideState[] {
  const { rules, now } = input;
  const { coin, market } = props;
  const sides = props.at === 'pro' && props.side ? [props.side] : SIDES;
  return sides.map((side) => {
    const guard = guardTrigger({ on: input.guardOn, side, margin: props.margin, leverage: props.leverage, quote: props.at === 'pro' ? props.quote : null, market, account: props.account, rates: props.rates, book: props.book });
    const draft = currentDraft(input.drafts[draftKey(coin, side)], coin, side, now);
    if (!rules || !input.week) return { side, draft, result: null, verdict: null, checks: [], guard, safety: null };
    const free = props.account?.withdrawable ?? null;
    const result = planNow(draft, { coin, side, szDecimals: market.szDecimals, price: market.mid, guard, takerRate: input.takerRate, rules, week: input.week, maxNotionalUsd: free !== null ? free * props.leverage : null, now });
    const order = props.orders[side] ?? NO_ORDER;
    const verdict = gateOf({ rules, coin, side, order, plan: result?.plan ?? null, week: input.week, exits: input.exits, now });
    const stop = result?.plan?.stopFrom === 'own' ? result.plan.stop : null;
    /* The night says the largest move of the last nights: with the hourly candles not read yet, it waits for them. */
    const night = order.opens && order.size !== null && market.mid !== null && input.hours.length > 0 ? { price: market.mid, size: order.size, guard, stop, fundingHourly: input.funding, hours: input.hours } : null;
    const checks = order.opens ? ticketChecks({ rules, coin, side, board: input.board, exits: input.exits, rows: input.rows, night, now, offset: deviceOffset }) : [];
    if (!SAFETY) return { side, draft, result, verdict, checks, guard, safety: null };
    const safe = sideSafety(props, input, rules, side, order, guard);
    return { side, draft, result, verdict, checks, guard, safety: safe.verdict, safetyOrder: safe.order };
  });
}

/**
 * The safety catch on one side's order as it would go: its worst case at its own stop, else at the Guard's trigger on what
 * it opens (a flip's part past the position, never the part that closes), else its margin or the account.
 */
function sideSafety(props: PlanCardProps, input: PlanInputs, rules: Rules, side: Side, order: PlanOrder, guard: number | null): Readonly<{ verdict: SafetyVerdict; order: SafetyOrder }> {
  const held = heldOf(props.account, props.coin);
  const entry = order.size && order.valueUsd ? order.valueUsd / order.size : props.market.mid;
  const opening = order.size ? openingOf(order.size, side, held) : 0;
  const guardAt = guard !== null && opening > 0 && entry ? { entry, trigger: guard, size: opening, takerRate: input.takerRate } : null;
  const risk = orderRiskOf(order.risk ?? (props.at === 'pro' ? (props.quote?.atRisk ?? null) : null), guardAt);
  const asked: SafetyOrder = { coin: props.coin, side, opens: order.opens, size: order.size, valueUsd: order.valueUsd, held, risk };
  return { verdict: safetyNow({ rules, order: asked, fills: input.fills, now: input.now, offset: deviceOffset, owner: input.owner ?? null, takerRate: input.takerRate, positions: input.positions?.() ?? null }), order: asked };
}

/** The words a refusal needs beyond its code: the week that cannot be counted whole, until when. */
export type GateContext = Readonly<{ uncounted: boolean; weekUntil: number | null }>;

const when = (f: Format, at: number): string => f.date(at, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });

/** What holds an order by the rules, in one sentence; null — nothing the rules say. */
export function gateWords(t: T<'plan'>, verdict: RulesVerdict, side: Side, f: Format, plan: Plan | null, coin: string, ctx: GateContext): string | null {
  switch (verdict.problem) {
    case 'PLAN_REQUIRED':
      return t('gate.PLAN_REQUIRED', { side });
    case 'PLAN_SIZE':
      return t('gate.PLAN_SIZE', { size: plan ? `${plan.size} ${coin}` : '—' });
    case 'WEEK_BUDGET':
      return t('gate.WEEK_BUDGET', { when: verdict.resetsAt !== null ? when(f, verdict.resetsAt) : '—' });
    case 'WEEK_UNREAD':
      return ctx.uncounted ? t('gate.WEEK_UNCOUNTED', { when: ctx.weekUntil !== null ? when(f, ctx.weekUntil) : '—' }) : t('gate.WEEK_UNREAD');
    case 'GUARD_PAUSE':
      return t('gate.GUARD_PAUSE', { when: verdict.resetsAt !== null ? when(f, verdict.resetsAt) : '—' });
    default:
      return null;
  }
}

/** The market's symbol as the card says it: «BTC», a HIP-3 market's own name. */
export const symbolOf = (coin: string): string => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/** What the safety catch needs at a press beyond the count: the wallet, its fills, and whether the order fills at once. */
export type PressSafety = Readonly<{ ts: T<'safety'> | null; owner: string | null; fills: readonly PerpFill[] | null | undefined; atOnce: boolean }>;

/**
 * The rules on one order at its press, asked of the plan of this very moment: whether it goes — and why not, in one
 * sentence — and, for an order that opens and goes, the entry the person's journal keeps once it is sent. With the safety
 * catch, an order let go that opens a trade at once is noted among those sent (`sent`, its id — dropped if it comes back
 * refused), so the next press counts it before its fills are read.
 */
export function pressOf(state: SideState | undefined, input: Readonly<{ coin: string; side: Side; order: PlanOrder; at: number; price: number | null; funding: number | null; board: TrendBoard; t: T<'plan'>; f: Format; ctx: GateContext; safety?: PressSafety | null }>): Readonly<{ answer: PlanAnswer; entry: PlanEntry | null; sent: number | null }> {
  const verdict = state?.verdict ?? null;
  /* «Strict» on a finding holds an order the rules let go: said in one sentence, the way out with it. */
  const safety = state?.safety ?? null;
  const ts = input.safety?.ts ?? null;
  if (verdict?.ok === true && safety && !safety.ok) return { answer: { ok: false, why: ts ? safetyHeldWords(ts, safety, input.f) : null }, entry: null, sent: null };
  if (verdict?.ok === true) {
    const entry = input.order.opens ? planEntry({ coin: input.coin, side: input.side, at: input.at, plan: state?.result?.plan ?? null, price: input.price ?? 0, fundingHourly: input.funding, board: input.board, checks: state?.checks ?? [] }) : null;
    const asked = state?.safetyOrder ?? null;
    const sent = SAFETY && asked && input.safety?.atOnce ? noteSent(input.safety.owner, asked, input.at, input.safety.fills) : null;
    return { answer: { ok: true }, entry, sent };
  }
  const why = verdict ? gateWords(input.t, verdict, input.side, input.f, state?.result?.plan ?? null, symbolOf(input.coin), input.ctx) : null;
  return { answer: { ok: false, why }, entry: null, sent: null };
}
