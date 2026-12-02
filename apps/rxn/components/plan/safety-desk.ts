import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';
import { useMarket } from '@/lib/market/store';
import { SAFETY } from '@/lib/network';
import { fillsAtOnce, heldOf, noteSent, orderRiskOf, safetyNow } from '@/lib/plan/safety-read';
import { positionsNow, warmSafety } from '@/lib/plan/safety-warm';
import { guardTrigger } from '@/lib/plan/ticket-plan';
import { guardWanted } from '@/lib/trading/guards';
import { accountFor, builderStanding, liveMarket, useTrading } from '@/lib/trading/store';
import { atHeldTerms, holdingOf, quoteOrder, type DepthBook } from '@/lib/trading/tools/quote';
import { builderRides } from '@/lib/trading/tools/tools';
import type { OrderRequest } from '@/lib/trading/tools/types';
import { takerRateOn } from '../trading/hooks';
import { orderMayOpen } from '../trading/ticket/plan-gate';
import { safetyHeldWords, safetyNoteWords } from './safety-words';
import { heldRules, rulesNow, useRules } from './useRules';
import { deviceOffset } from './usePlanTicket';

/**
 * What the safety catch says of an order from the desk: it goes or not, why not, the warning to say once it has gone, and
 * the id it is counted under among the orders sent (`dropSent` once it comes back refused).
 */
export type DeskSafety = Readonly<{ ok: boolean; why: string | null; note: string | null; sent: number | null }>;

const GO: DeskSafety = { ok: true, why: null, note: null, sent: null };

/* The account's trades counted as its fills change, when idle — never at a press. */
warmSafety();

/**
 * A flip asked as the order it is (as `planFlip` asks it): the position closed and as much opened the other way — twice
 * the position, the other side, at the market, at its own terms. Null — nothing held on the market.
 */
export function flipRequest(coin: string): OrderRequest | null {
  const position = holdingOf(accountFor(useTrading.getState().accounts, coin), coin);
  if (!position || position.size === 0) return null;
  return { coin, side: position.size > 0 ? 'short' : 'long', type: 'market', size: { coins: Math.abs(position.size) * 2 }, leverage: position.leverage ?? 1, margin: position.marginMode, reduceOnly: false };
}

/**
 * The safety catch for an order of the desk's books, asked at the press itself: every input is what the page
 * already holds — the rules this device keeps for the wallet, the account's fills and positions as last read, the order's
 * own quote — so the order waits on nothing: no read, no request, no timer. A way out goes before anything is asked. A
 * build without the safety catch asks nothing.
 */
export function deskSafety(request: OrderRequest, book: DepthBook | null, words: Readonly<{ ts: T<'safety'>; f: Format }>): DeskSafety {
  if (!SAFETY || !orderMayOpen(request)) return GO;
  const trading = useTrading.getState();
  const owner = trading.owner;
  if (!owner) return GO;
  const coin = request.coin;
  const listed = trading.markets?.find((m) => m.coin === coin) ?? null;
  if (!listed) return GO;
  const market = liveMarket(listed, useMarket.getState().ctx[coin]);
  const account = accountFor(trading.accounts, coin);
  const rates = { taker: trading.profile?.takerRate ?? null, maker: trading.profile?.makerRate ?? null, builderRides: builderRides(builderStanding(trading.config, trading.profile)) };
  const quote = quoteOrder({ request: atHeldTerms(request, account), market, account, rates, book });
  const t = quote.ticket;
  const opens = request.reduceOnly !== true && t.opening > 0;
  if (!opens) return GO;
  const rules = heldRules(useRules.getState(), owner) ?? rulesNow(owner);
  const takerRate = takerRateOn(market, trading.profile, trading.config);
  const guard = guardTrigger({ on: guardWanted(trading.guards, coin), side: request.side, margin: request.margin, leverage: quote.leverage, quote, market, account, rates, book });
  /* The Guard's loss on what the order opens: a flip's part past the position, never the part that closes it. */
  const guardAt = guard !== null && t.opening > 0 ? { entry: t.entry, trigger: guard, size: t.opening, takerRate } : null;
  const now = Date.now();
  const order = { coin, side: request.side, opens, size: t.sizeNumber, valueUsd: t.sizeNumber * t.entry, held: heldOf(account, coin), risk: orderRiskOf(quote.atRisk, guardAt) };
  const verdict = safetyNow({ rules, order, fills: trading.fills, now, offset: deviceOffset, owner, takerRate, positions: positionsNow() });
  if (!verdict.ok) return { ok: false, why: safetyHeldWords(words.ts, verdict, words.f), note: null, sent: null };
  const sent = fillsAtOnce(quote.orders, request.type, { book, mid: market.mid ?? market.mark }) ? noteSent(owner, order, now, trading.fills) : null;
  return { ok: true, why: null, note: safetyNoteWords(words.ts, verdict, words.f), sent };
}
