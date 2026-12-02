'use client';

import { useRef, useState, type ReactNode } from 'react';
import type { PerpAccount } from '../../engine/info.ts';
import { SIMPLE, simpleCounted } from '../../engine/simple.ts';
import { dexOfCoin } from '../../engine/dexes.ts';
import { useFormat, useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { settingsNow } from '@/lib/bar/use-settings';
import { DAY_LIMIT } from '@/lib/network';
import { symbolOf } from '@/lib/market/classes';
import { useMarket } from '@/lib/market/store';
import { guardWanted } from '@/lib/trading/guards';
import { simpleCount, type SimpleSide } from '@/lib/trading/simple';
import { useTrading } from '@/lib/trading/store';
import type { DepthBook, QuoteMarket, QuoteRates } from '@/lib/trading/tools/quote';
import type { OrderRequest } from '@/lib/trading/tools/types';
import { problemWords } from '@/lib/trading/words';
import { buysOf, SimpleTicket, useMarketClass, type SimpleAct } from '../simple/SimpleTicket';
import { useTicketView } from '../simple/view';
import { Confirm } from './Confirm';
import { GoLive, useConnectWindow } from './ConnectWindow';
import { LightsDoor, PlanDoor, RulesDoor } from './door';
import { planExitsOn, planHeld, planLets, planSent, usePlanGate, type PlanOrder } from './ticket/plan-gate';
import { NO_PLAN_ORDER, simplePlanOrders } from './ticket/plan-order.ts';
import { DayLimitLine, dayStopOf, useDayLimitState } from './ticket/day';
import { DexMoney } from './ticket/money';
import { TicketExits } from './ticket/exits';
import { useTradeT } from './hooks';
import { usePhone } from '@/lib/window/store';
import { NoWalletStart } from './ticket/no-wallet';

/**
 * The simple ticket on a build that trades: the amount typed, as the professional ticket would send it at 1×,
 * isolated (`lib/trading/simple.ts`), both sides counted and the dearer said; a press sends that side's request through
 * the same store as the professional ticket's button, and only once the lines are counted: all of it is seen before a
 * signature. Where a side has a liquidation price the Guard stands as on every position: on unless turned off
 * on this market, and one tap turns it back on; where it has none the engine says so (`simpleStands`). A position held
 * here at other terms is the professional ticket's: the buttons wait and say so.
 */
export function SimpleView({
  coin,
  market,
  account,
  book,
  rates,
  builderCounted,
  send,
  note,
}: {
  coin: string;
  market: QuoteMarket;
  account: PerpAccount | null;
  book: (DepthBook & { time?: number }) | null;
  rates: QuoteRates;
  builderCounted: boolean;
  send?: ReactNode;
  note?: ReactNode;
}) {
  const t = useT('simple');
  const say = useTradeT();
  const f = useFormat();
  const amount = useTicketView((st) => st.amount);
  const busy = useTrading((st) => st.busy);
  const guards = useTrading((st) => st.guards);
  const dexName = useMarket((st) => st.dexList.find((d) => d.name === dexOfCoin(coin))?.fullName ?? dexOfCoin(coin));
  const cls = useMarketClass(coin);
  /* A phone with no wallet: Long and Short would only open the wallets' window — Demo first, the wallet second. */
  const phone = usePhone();
  /* The account's day limit: the same check as the professional ticket's button. */
  const day = useDayLimitState();
  const stopOf = (side: SimpleSide | null) => (side ? dayStopOf(day, { opens: side.quote.ticket.opening > 0, valueUsd: side.quote.ticket.sizeNumber * side.quote.ticket.entry, leverage: side.quote.leverage }) : null);
  // The gear's «Confirm before an order»: the order waits, named, for one more press.
  const [review, setReview] = useState<string | null>(null);
  const reviewed = useRef<(() => void) | null>(null);
  /* «Plan first»: whether the person's own rules hold a side's button, and a plan's stop and take put in the ticket. */
  const planGate = usePlanGate((st) => st.gate);
  const planExits = usePlanGate((st) => st.exits);

  /* Before a wallet (`send` stands for the trading code's own button): both buttons stand, and a press opens the wallets' window. */
  const connect = send !== undefined;
  const count = simpleCount({ amount, coin, market, account, rates, builderCounted, book, now: Date.now(), exits: planExitsOn(planExits, coin) });
  /* Each side's order as the person's own rules ask it: the side that closes a position held is its close — a
     way out: it never waits on the rules and the plan card offers no plan for it. */
  const planOrders = simplePlanOrders(count);
  const symbol = symbolOf(coin);
  const typed = Number(amount) > 0;
  const buys = buysOf(cls);
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const problem = typed ? ([count.long, count.short].find((s) => s?.quote.problem)?.quote.problem ?? null) : null;
  /* A limit reached is said in its own box; what else of the limit stops an order is said where the quote's words are. */
  const dayWhy = typed ? ([count.long, count.short].map(stopOf).find((c) => c !== null && c !== 'DAY_LOSS' && c !== 'DAY_VOLUME') ?? null) : null;
  const heldWords = count.heldElse ? t('held', { coin: symbol, leverage: String(count.heldElse.leverage), mode: count.heldElse.margin }) : null;

  const send1 = (words: string, request: OrderRequest, order: PlanOrder) => {
    const go = () => {
      /* The person's own rules, asked again as the order goes: the plan of this moment, or none. */
      if (!planLets(coin, request.side, order)) return;
      void useTrading
        .getState()
        .place(request, { book })
        .then((outcome) => {
          planSent(coin, request.side, outcome?.ok === true);
          if (outcome?.ok && !request.reduceOnly) useTicketView.getState().setAmount(String(SIMPLE.start));
        });
    };
    if (!settingsNow().openConfirm) return go();
    reviewed.current = go;
    setReview(words);
  };
  const act = (way: 'long' | 'short', side: SimpleSide | null): SimpleAct => {
    /* The position held on the other side: this button closes it whole, its value said. */
    if (count.close && count.close.request.side === way) {
      const words = t('close', { coin: symbol, usd: usd(count.close.usd) });
      const request = count.close.request;
      return { side: way, words, head: t('act', { way: 'close', coin: symbol }), usd: usd(count.close.usd), press: () => (connect ? useConnectWindow.getState().show() : send1(words, request, NO_PLAN_ORDER)), disabled: busy !== null || heldWords !== null };
    }
    const mode = buys ? (way === 'long' ? 'buy' : 'sell') : way;
    const words = typed ? t('actFor', { way: mode, coin: symbol, usd: usd(Number(amount)) }) : t('act', { way: mode, coin: symbol });
    const ready = simpleCounted(count.lines) && side !== null && side.quote.problem === null && side.quote.ticket.sizeNumber > 0;
    const head = busy === 'order' ? say('ticket.sending') : t('act', { way: mode, coin: symbol });
    const waits = !connect && planOrders[way].opens && planHeld(planGate, coin, way);
    return { side: way, words, head, usd: typed && busy !== 'order' ? usd(Number(amount)) : null, press: () => (connect ? useConnectWindow.getState().show() : side && send1(words, side.request, planOrders[way])), disabled: busy !== null || !ready || heldWords !== null || stopOf(side) !== null || waits };
  };

  return (
    <>
      <SimpleTicket
        coin={coin}
        deployer={dexOfCoin(coin) ? dexName : null}
        growth={market.growth === true}
        free={account?.withdrawable ?? null}
        acts={[act('long', count.long), act('short', count.short)]}
        why={problem ? problemWords(problem, say) : dayWhy ? problemWords(dayWhy, say) : null}
        held={heldWords}
        exits={<TicketExits coin={coin} px={(v) => (v === null || !Number.isFinite(v) ? '—' : formatPrice(v, market.szDecimals))} />}
        note={
          <>
            <DexMoney coin={coin} account={account} short={problem === 'NOT_ENOUGH'} />
            {/* The account's day limit: the same line as the professional ticket's. */}
            {DAY_LIMIT && <DayLimitLine />}
            {/* «My rules»: the same line as the professional ticket's. */}
            {RulesDoor && <RulesDoor at="ticket" />}
            {/* «Plan first»: the plan and its checks, then the trend's three lights right above Long and Short. */}
            {PlanDoor && !connect && <PlanDoor coin={coin} at="simple" side={null} orders={planOrders} market={market} account={account} book={book} rates={rates} leverage={SIMPLE.leverage} margin={SIMPLE.margin} quote={null} />}
            {LightsDoor && <LightsDoor coin={coin} />}
            {note}
          </>
        }
        lose={count.lines.lose}
        pay={count.lines.pay}
        stands={count.stands}
        guard={{ on: guardWanted(guards, coin), turnOn: connect ? null : () => void useTrading.getState().setGuard(coin, true) }}
        start={connect && phone ? <NoWalletStart /> : undefined}
      />
      {connect && <GoLive />}
      <Confirm
        open={review !== null}
        title={review ?? ''}
        act={say('review.send')}
        onAct={() => {
          const go = reviewed.current;
          reviewed.current = null;
          setReview(null);
          go?.();
        }}
        onClose={() => setReview(null)}
      >
        {count.lines.lose !== null && count.lines.pay !== null ? (
          <p>
            {t('lines.lose', { usd: f.usd(count.lines.lose) })} · {t('lines.pay', { usd: f.usd(count.lines.pay) })}
          </p>
        ) : null}
      </Confirm>
    </>
  );
}
