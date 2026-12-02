import type { PlanEntry } from '../../engine/plan.ts';
import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';
import { useMarket } from '@/lib/market/store';
import { guardExitsOfFills } from '@/lib/plan/ticket-plan';
import { readsWanted, weekOf } from '@/lib/plan/week-read';
import { guardWanted } from '@/lib/trading/guards';
import { accountFor, builderStanding, liveMarket, useTrading } from '@/lib/trading/store';
import { atHeldTerms, quoteOrder } from '@/lib/trading/tools/quote';
import type { OrderRequest } from '@/lib/trading/tools/types';
import { builderRides } from '@/lib/trading/tools/tools';
import { takerRateOn } from '../trading/hooks';
import { orderMayOpen, type PlanKeeper, type PlanOrder } from '../trading/ticket/plan-gate';
import { SAFETY } from '@/lib/network';
import { dropSent, fillsAtOnce } from '@/lib/plan/safety-read';
import { positionsNow } from '@/lib/plan/safety-warm';
import { pressOf, sideStates } from './plan-state';
import { safetyNoteWords } from './safety-words';
import { heldRules, useRules } from './useRules';
import { deviceOffset, usePlanTicket } from './usePlanTicket';

/**
 * The rules for every order sent from outside the ticket — a pick on the book, the chart's «+», the Scalp
 * desk's keys, the terminal's keys, a flip: asked of the order as it goes, by the same count as the ticket's button
 * (`plan-state.ts`). The order's own quote says whether it opens — a way out, a close or a reduce, always goes — its
 * size, its worth, its leverage, and the Guard's place for it; the plan is the plan of this moment for the order's market
 * and side, whatever the ticket on screen shows. Everything is read from the page as it stands at the press. Whether
 * the order can open at all is told first, from the position and the order alone (`orderMayOpen`): a way out goes even
 * where the page has not listed its market. With the safety catch the same count asks it: «Strict» holds the
 * order with its one sentence; off it, what was found is said once the order has gone, after the trade's own line, as a
 * warning — never as a refusal. An order let go that opens a trade at once counts toward the day until its fills are read.
 */
export function planKeeper(words: () => Readonly<{ t: T<'plan'>; ts?: T<'safety'>; f: Format }>): PlanKeeper {
  /*
   * What an order opens with, and the wallet that pressed: the journal keeps it by that wallet once the order is sent.
   * Kept by the order itself — the same request comes back from the trade tools — so two orders on one market and side
   * at once each keep their own entry.
   */
  const pending = new WeakMap<OrderRequest, Readonly<{ entry: PlanEntry | null; owner: string; note: string | null; sent: number | null }>>();
  return {
    ask(request, book) {
      pending.delete(request);
      /* A way out first: it goes before anything else is read. */
      if (!orderMayOpen(request)) return { ok: true };
      const trading = useTrading.getState();
      const owner = trading.owner;
      /* No wallet, no rules of its own: nothing to ask. */
      if (!owner) return { ok: true };
      const coin = request.coin;
      const side = request.side;
      const listed = trading.markets?.find((m) => m.coin === coin) ?? null;
      if (!listed) return { ok: false, why: null };
      const market = liveMarket(listed, useMarket.getState().ctx[coin]);
      const account = accountFor(trading.accounts, coin);
      const rates = { taker: trading.profile?.takerRate ?? null, maker: trading.profile?.makerRate ?? null, builderRides: builderRides(builderStanding(trading.config, trading.profile)) };
      const quote = quoteOrder({ request: atHeldTerms(request, account), market, account, rates, book });
      const t = quote.ticket;
      const order: PlanOrder = { opens: request.reduceOnly !== true && t.opening > 0, size: t.sizeNumber, valueUsd: t.sizeNumber * t.entry, leverage: quote.leverage, risk: quote.atRisk };
      if (!order.opens) return { ok: true };
      const rules = heldRules(useRules.getState(), owner);
      const plans = usePlanTicket.getState();
      const mine = plans.rows && plans.rows.owner.toLowerCase() === owner.toLowerCase() ? plans.rows : null;
      const wants = rules ? readsWanted(rules) : { week: false, deposits: false };
      const now = Date.now();
      const week = rules ? weekOf(rules, wants.week ? (mine?.rows ?? null) : null, now, deviceOffset) : null;
      const trend = plans.trend[coin] ?? null;
      const board = trend?.board ?? { '1h': null, '4h': null, '1d': null };
      const funding = useMarket.getState().ctx[coin]?.funding ?? null;
      const [state] = sideStates(
        { coin, at: 'pro', side, orders: { [side]: order }, market, account, book, rates, leverage: quote.leverage, margin: request.margin, quote },
        { rules, drafts: plans.drafts, now, guardOn: guardWanted(trading.guards, coin), takerRate: takerRateOn(market, trading.profile, trading.config), week, exits: guardExitsOfFills(trading.fills), board, hours: trend?.hours ?? [], rows: wants.deposits ? (mine?.rows ?? null) : null, funding, ...(SAFETY ? { fills: trading.fills, owner, positions: positionsNow } : {}) },
      );
      const { t: tp, ts, f } = words();
      const safety = SAFETY ? { ts: ts ?? null, owner, fills: trading.fills, atOnce: fillsAtOnce(quote.orders, request.type, { book, mid: market.mid ?? market.mark }) } : null;
      const pressed = pressOf(state, { coin, side, order, at: now, price: market.mid, funding, board, t: tp, f, ctx: { uncounted: mine?.uncountable != null, weekUntil: week?.until ?? null }, safety });
      const note = pressed.answer.ok && ts ? safetyNoteWords(ts, state?.safety ?? null, f) : null;
      if (pressed.entry || note || pressed.sent !== null) pending.set(request, { entry: pressed.entry, owner, note, sent: pressed.sent });
      return pressed.answer;
    },
    sent(request, ok) {
      const kept = pending.get(request);
      pending.delete(request);
      if (!ok) dropSent(kept?.sent);
      if (ok && kept?.entry) usePlanTicket.getState().entered(kept.entry, kept.owner);
      /* What the safety catch found, said after the trade's own line as a warning — never in place of a refusal. */
      if (ok && kept?.note) {
        const line = useTrading.getState().note;
        useTrading.getState().caution(line?.ok ? `${line.text} · ${kept.note}` : kept.note, line?.coin ?? request.coin);
      }
    },
  };
}
