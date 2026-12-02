'use client';

import { useEffect } from 'react';
import { PAPER_START_USD, paperBalance, paperFree, type PaperProblem } from '../../../engine/spot-paper.ts';
import { useFormat, useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { practiceLine } from '@/lib/spot/said';
import type { ListedPair } from '@/lib/spot/list';
import { useSpot } from '@/lib/spot/store';
import { topOf, useBookFresh, useListFigures, usePairBook, usePairPrice } from '../../spot/pro/hooks';
import { TransfersView, type MineTab } from '../../spot/pro/Mine';
import { BalancesView, OrdersView, TradesView, type Held } from '../../spot/pro/MineViews';
import s from '../../spot/pro/pro.module.css';
import { useSpotPaper } from './paper-store';
import { TicketForm } from './TicketForm';

/**
 * Practice on the spot market page: the same ticket on a paper account kept on this device
 * (`./paper-store.ts`, the engine's `spot-paper.ts`) — the same quote, the same fees, nothing sent — and under the chart the
 * paper account's balances, resting orders, trades and its start-over.
 */

/** The ticket on paper: the paper balances, the pair's book, the same quote; the order fills on the paper account. */
export function PracticeTicket({ pair }: { pair: ListedPair }) {
  const t = useT('spot');
  const f = useFormat();
  const paper = useSpotPaper((st) => st.paper);
  const said = useSpotPaper((st) => st.said);
  const view = usePairBook(pair.coin, 'full', false);
  const fresh = useBookFresh(view);
  const mid = usePairPrice(pair);
  useEffect(() => useSpotPaper.getState().load(), []);
  const balances = { base: paperFree(paper, pair.base), quote: paperFree(paper, pair.quote) };
  const px = (v: number) => formatPrice(v, pair.pxSz);
  const coins = (v: number) => f.number(v, { maximumFractionDigits: Math.max(0, pair.szDecimals) });
  const kind = practiceLine(said, paper.orders.map((o) => o.id));
  let line: string | null = null;
  if (kind === 'bought' || kind === 'sold') {
    const fill = said!.fill!;
    line = t(kind === 'bought' ? 'done.bought' : 'done.sold', { size: coins(fill.size), name: fill.base === pair.base ? pair.name : fill.base, price: px(fill.price) });
  } else if (kind === 'resting') line = t('done.resting');
  else if (kind === 'cancelled') line = t('done.cancelled');
  else if (kind === 'problem') line = t(`problem.${said!.problem as Exclude<PaperProblem, 'NO_ORDER'>}`, { name: pair.name, quote: pair.quote, usd: f.usd(10) });
  return (
    <TicketForm
      pair={pair}
      mid={mid}
      book={fresh.book}
      held={fresh.held}
      balances={balances}
      builderRides
      onSend={(_request, quote) => useSpotPaper.getState().place({ quote, pair, top: fresh.top, book: fresh.book })}
      note={
        <>
          {line && (
            <p className={said?.ok ? s.good : s.bad} role="status" data-testid="spot-said">
              {line}
            </p>
          )}
          <p className={s.practiceNote}>{t('ticket.practiceNote')}</p>
        </>
      }
    />
  );
}

/** The paper account under the chart: its balances at the market's prices, its resting orders, its trades, its start-over. */
export function PracticeMine({ tab, list, choose, phone }: { tab: MineTab; list: readonly ListedPair[]; choose: (pair: ListedPair) => void; phone: boolean }) {
  const t = useT('spot');
  const f = useFormat();
  const paper = useSpotPaper((st) => st.paper);
  const figures = useListFigures();
  useEffect(() => useSpotPaper.getState().load(), []);
  const byBase = new Map(list.map((p) => [p.base, p]));
  const byCoin = new Map(list.map((p) => [p.coin, p]));
  if (tab === 'balances') {
    const held: Held[] = Object.entries(paper.balances).map(([token, b]) => {
      const pair = byBase.get(token) ?? null;
      const dollar = token === 'USDC';
      return { token, pair, total: b.total, free: Math.max(0, b.total - b.hold), cost: dollar ? null : b.cost, price: pair ? figures.price(pair) : null, dollar };
    });
    return <BalancesView held={held} choose={choose} phone={phone} />;
  }
  if (tab === 'orders')
    return (
      <OrdersView
        rows={paper.orders.map((o) => ({ id: o.id, pair: byCoin.get(o.coin) ?? null, coin: o.coin, side: o.side, price: o.price, size: o.size, filled: 0, time: o.at }))}
        onCancel={(row) => useSpotPaper.getState().cancel(row.id)}
        phone={phone}
      />
    );
  if (tab === 'history')
    return <TradesView rows={paper.fills.map((fill) => ({ id: String(fill.id), pair: byCoin.get(fill.coin) ?? null, coin: fill.coin, side: fill.side, price: fill.price, size: fill.size, value: fill.value, fee: fill.hyperliquidFee + fill.ryntraFee, pnl: fill.pnl, time: fill.at }))} phone={phone} />;
  const cash = paperBalance(paper, 'USDC').total;
  return (
    <TransfersView
      title={t('ticket.practice')}
      move={
        <div className={s.moveBox}>
          <p className={s.moveLine}>{t('practice.money', { usd: f.usd(PAPER_START_USD, { maximumFractionDigits: 0 }), now: f.usd(cash, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</p>
          <button type="button" className={s.act} onClick={() => useSpotPaper.getState().reset()} data-testid="spot-paper-reset">
            {t('practice.reset', { usd: f.usd(PAPER_START_USD, { maximumFractionDigits: 0 }) })}
          </button>
        </div>
      }
      assets={null}
    />
  );
}

/**
 * Practice's resting orders against the market as it moves: the pair on screen against its own book, every other pair
 * against its live middle. Draws nothing.
 */
export function PracticeRunner({ pair }: { pair: ListedPair | null }) {
  const view = usePairBook(pair?.coin ?? null, 'full', false);
  const orders = useSpotPaper((st) => st.paper.orders);
  const listMids = useSpot((st) => st.listMids);
  const top = topOf(view);
  useEffect(() => useSpotPaper.getState().load(), []);
  useEffect(() => {
    if (pair && (top.bid !== null || top.ask !== null)) useSpotPaper.getState().cross(pair.coin, top);
  }, [pair, top.bid, top.ask]);
  useEffect(() => {
    for (const coin of new Set(orders.map((o) => o.coin))) {
      if (coin === pair?.coin) continue;
      const mid = listMids[coin];
      if (mid !== undefined) useSpotPaper.getState().cross(coin, { bid: mid, ask: mid });
    }
  }, [orders, listMids, pair]);
  return null;
}
