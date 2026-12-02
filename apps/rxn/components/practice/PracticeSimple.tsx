'use client';

import { useState } from 'react';
import { simpleCloseUsd, simpleCounted, simpleLines, simpleOpenCost, simpleStands, SIMPLE, type SimpleQuote, type SimpleWay } from '../../engine/simple.ts';
import { useFormat, useT } from '@/i18n/client';
import { settingsNow } from '@/lib/bar/use-settings';
import { symbolOf } from '@/lib/market/classes';
import { marketLimit } from '@/lib/practice/drafts';
import { placeOrder, tell } from '@/lib/practice/engine';
import { EMPTY_FORM, quotePractice, type PracticeQuote } from '@/lib/practice/form';
import { marketSlippageBps, MIN_ORDER_USD, practiceFees } from '@/lib/practice/rules';
import { setPracticeGuard, usePaperState, usePractice } from '@/lib/practice/store';
import { practicePromise } from '../../engine/receipt.ts';
import { useReceipts } from '@/lib/portfolio/receipts';
import { closeWindow, useWindows } from '@/lib/window/store';
import { buysOf, SimpleTicket, useMarketClass, type SimpleAct } from '../simple/SimpleTicket';
import { useTicketView } from '../simple/view';
import { usePracticeBook, usePracticeInstrument, usePracticeMarket, usePriceNow } from './hooks';
import { PracticeExits } from './PracticeExits';

/**
 * The simple ticket in practice: the same drawing as live — one amount, two buttons, three lines — on practice's
 * own count of a market order at 1×, isolated (`quotePractice`, the book's depth as the practice ticket reads it) and
 * the engine's lines and figures (`engine/simple.ts`). A press, once the lines are counted, places that order on paper;
 * on a phone the sheet closes and says what went, as the practice ticket's does. Hyperliquid's own perps only — what
 * practice opens.
 */
export function PracticeSimple({ coin }: { coin: string }) {
  const t = useT('simple');
  const tp = useT('practice');
  const f = useFormat();
  const amount = useTicketView((st) => st.amount);
  const account = usePractice((st) => st.account);
  const modes = usePractice((st) => st.modes);
  const guardOn = usePractice((st) => st.guardOff[coin] !== true);
  const catching = usePractice((st) => st.catching[coin] === true);
  const paper = usePaperState(coin);
  const market = usePracticeMarket(coin);
  const instrument = usePracticeInstrument(coin);
  const now = usePriceNow(coin);
  const book = usePracticeBook(coin, true);
  const cls = useMarketClass(coin);
  // The gear's «Confirm before an order»: the first press asks, a second sends — as the practice ticket's.
  const [asked, setAsked] = useState<string | null>(null);
  if (!market) return <p>{tp('ticket.reading')}</p>;

  const symbol = symbolOf(coin);
  const typed = Number(amount) > 0;
  const position = paper?.position ?? null;
  const heldLeverage = position?.leverage != null ? Math.max(1, Math.round(position.leverage)) : null;
  const heldMode = position ? (modes[coin] ?? 'isolated') : null;
  const heldElse = position && heldLeverage !== null && (heldLeverage !== SIMPLE.leverage || heldMode !== SIMPLE.margin) ? { leverage: heldLeverage, margin: heldMode ?? 'isolated' } : null;
  const levels = book ? { bids: book.bids.map((l) => [l.price, l.size] as const), asks: book.asks.map((l) => [l.price, l.size] as const) } : null;
  const form = { ...EMPTY_FORM, kind: 'market' as const, amount, leverage: SIMPLE.leverage, margin: SIMPLE.margin };
  const quoteOf = (side: 'long' | 'short') => quotePractice({ form, side, market, instrument, now, leverage: SIMPLE.leverage, margin: SIMPLE.margin, available: account.free, cash: account.cash });
  const sides = { long: quoteOf('long'), short: quoteOf('short') };
  /* What opening costs: the fee and what the book's depth adds for the size — the practice ticket's «All-in». */
  const costOf = (q: PracticeQuote): number => simpleOpenCost(q.fee, q.notional, marketSlippageBps(q.side, Number(q.size), levels));
  const quotes: SimpleQuote[] = (['long', 'short'] as const).flatMap((side) => {
    const q = sides[side];
    return q.problem === null && Number(q.size) > 0 ? [{ margin: q.margin, cost: levels ? costOf(q) : null, risk: q.risk.kind }] : [];
  });
  const lines = simpleLines(quotes);
  const held = position ? Number(position.size) : 0;
  /* The position held on the other side: that button closes it whole. */
  const closes: SimpleWay | null = held !== 0 && !heldElse ? (held > 0 ? 'short' : 'long') : null;
  const problem = typed ? (sides.long.problem ?? sides.short.problem) : null;
  const why = problem && problem !== 'NO_AMOUNT' ? tp(`ticket.problems.${problem}`, { min: `$${MIN_ORDER_USD}` }) : null;
  const buys = buysOf(cls);
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const busy = catching || paper === null || paper.account.at === null || now === null;

  const place = (words: string, side: 'long' | 'short', size: string) => {
    if (settingsNow().openConfirm && asked !== words) return setAsked(words);
    setAsked(null);
    if (!now) return;
    const answer = placeOrder(coin, { kind: 'market', side: side === 'long' ? 'buy' : 'sell', size, limit: marketLimit(now, side === 'long' ? 'buy' : 'sell', market.szDecimals), tp: null, sl: null }, { leverage: SIMPLE.leverage, margin: SIMPLE.margin, slippageBps: marketSlippageBps(side === 'long' ? 'buy' : 'sell', Number(size), levels) });
    if (!answer.ok) return;
    /* The receipt's promise: the line above the buttons — the fee and what the book's depth adds — under the order's key. */
    if (answer.order) {
      const fees = practiceFees();
      const promise = practicePromise({ key: answer.order, coin, side, kind: 'market', coins: Number(size), ref: now, limit: null, slippageBps: marketSlippageBps(side === 'long' ? 'buy' : 'sell', Number(size), levels), hyperliquidRate: fees.hyperliquidTaker, rxnRate: fees.rxn, liquidation: side === closes ? null : sides[side].liquidation, at: Date.now() });
      if (promise) useReceipts.getState().keep(promise);
    }
    useTicketView.getState().setAmount(String(SIMPLE.start));
    /* On a phone the ticket is a sheet over the chart: it closes and says what went. */
    if (!useWindows.getState().desk) {
      closeWindow('trade');
      tell('placed', { side, size, coin: symbol, kind: 'market' }, 'good');
    }
  };
  const act = (way: 'long' | 'short'): SimpleAct => {
    if (way === closes) {
      const size = String(Math.abs(held));
      const worth = usd(simpleCloseUsd(held, now));
      const words = t('close', { coin: symbol, usd: worth });
      return { side: way, words, head: asked === words ? tp('ticket.confirm', { act: t('act', { way: 'close', coin: symbol }) }) : t('act', { way: 'close', coin: symbol }), usd: worth, press: () => place(words, way, size), disabled: busy };
    }
    const mode = buys ? (way === 'long' ? 'buy' : 'sell') : way;
    const words = typed ? t('actFor', { way: mode, coin: symbol, usd: usd(Number(amount)) }) : t('act', { way: mode, coin: symbol });
    const q = sides[way];
    const ready = simpleCounted(lines) && q.problem === null && Number(q.size) > 0;
    const head = t('act', { way: mode, coin: symbol });
    return { side: way, words, head: asked === words ? tp('ticket.confirm', { act: head }) : head, usd: typed ? usd(Number(amount)) : null, press: () => place(words, way, q.size), disabled: busy || !ready || heldElse !== null };
  };

  return (
    <SimpleTicket
      coin={coin}
      deployer={null}
      free={account.free}
      acts={[act('long'), act('short')]}
      why={why}
      held={heldElse ? t('held', { coin: symbol, leverage: String(heldElse.leverage), mode: heldElse.margin }) : null}
      exits={<PracticeExits coin={coin} szDecimals={market.szDecimals} />}
      lose={lines.lose}
      pay={lines.pay}
      stands={simpleStands(closes)}
      guard={{ on: guardOn, turnOn: () => setPracticeGuard(coin, true) }}
    />
  );
}
