import { wirePrice } from '../../engine/market.ts';
import { settingsNow } from '@/lib/bar/use-settings';
import { useMarket } from '@/lib/market/store';
import { useTicket } from '@/lib/ticket';
import { TICKET2 } from '@/lib/network';
import { marginOf, pickedSide, requestOf, tradeLeverage } from '@/lib/trading/form';
import { useForm } from '@/lib/trading/form-store';
import { oneClickSends } from '@/lib/trading/form-switches';
import { useSwitches } from '@/lib/trading/form-switches-store';
import { sendsAtOnce } from '@/lib/trading/link';
import { accessOf, accountFor, useTrading } from '@/lib/trading/store';
import { heldTerms } from '@/lib/trading/tools/quote';
import { say } from '@/lib/trading/words';
import { planLetsOrder, planSentOrder } from './ticket/plan-gate';

/**
 * A price picked on the book: the ticket's limit there, on the side of the book it was picked from (a bid buys, an ask
 * sells — it rests where it was clicked) — and with one-click on, that limit goes at once, of the ticket's size, as the
 * ticket's time in force (post-only stays post-only). Not while the ticket stands filled from a link: its first order
 * goes from the ticket's button, reviewed (`sendsAtOnce`). An order that opens asks the person's own rules first, as the
 * ticket's button does (`planLetsOrder`): held, it says why and nothing goes. With the new ticket
 * carrying what only its own button sends — several targets, the stop to breakeven, a trailing stop, DCA orders — one
 * click puts the price in the ticket and says so: the order would go without them.
 */
export function takePick(price: number, row: 'bid' | 'ask', size?: number): void {
  const market = useMarket.getState();
  const coin = market.coin;
  const asset = market.known[coin];
  if (!asset) return;
  const side = pickedSide(row);
  useTicket.getState().setSide(side);
  const { form, set } = useForm.getState();
  // The gear's «Book click sets the size»: the level's size too, in coins.
  const sized = settingsNow().bookSize && size !== undefined && size > 0;
  set({ kind: 'limit', price: wirePrice(price, asset.szDecimals), tif: form.tif === 'Ioc' ? 'Gtc' : form.tif, ...(sized ? { unit: 'coins' as const, amount: String(Number(size.toFixed(asset.szDecimals))) } : {}) });
  const trading = useTrading.getState();
  if (trading.armed && !sendsAtOnce(trading.armed, useForm.getState().fromLink)) return trading.tell(say('ticket.fromLinkFirst'));
  if (!trading.armed || accessOf(trading) !== 'ready') return;
  if (TICKET2 && !oneClickSends(useSwitches.getState().switches)) return trading.tell(say('ticket2.oneClick'));
  const listed = trading.markets?.find((m) => m.coin === coin);
  if (!listed) return trading.tell(say('ticket.readingMarket'));
  const now = useForm.getState().form;
  const held = heldTerms(accountFor(trading.accounts, coin), coin);
  const request = requestOf(now, coin, side, tradeLeverage(now, listed, held), marginOf(now, listed, held));
  if (!request) return trading.tell(say('chartAction.noSize'));
  if (!planLetsOrder(request)) return;
  void trading.place(request).then((outcome) => planSentOrder(request, outcome?.ok === true));
}
