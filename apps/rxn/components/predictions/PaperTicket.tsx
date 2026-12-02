'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { useT } from '@/i18n/client';
import type { Book } from '@/lib/book/book';
import { askCents, cents } from '@/lib/predictions/chance';
import { holdBook } from '@/lib/predictions/feed';
import { namedSides, type PredictionEvent, type PredictionMarket } from '@/lib/predictions/hip4';
import { paperBuy, paperRxnRate, paperSell, settleRate } from '@/lib/predictions/paper';
import { OUTCOME_BUY_FEE } from '@/lib/network';
import { usePaper } from '@/lib/predictions/practice';
import { usePredictions } from '@/lib/predictions/store';
import { Info } from '../Info';
import { useSideName } from './sideName';
import s from './predictions.module.css';

/** What a typed figure keeps: digits and one point. */
const typing = (value: string) => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
/* $10 never reaches Hyperliquid's 10 USDC minimum in whole shares and the fee, so the quick amounts start above it. */
const QUICK = [25, 50, 100, 250] as const;
const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A fee as the live ticket says one: a cent's fraction where it is under a cent («$0.005»), «$0.00» only where none. */
const fee = (v: number) => (v > 0 && v < 0.01 ? `$${v.toFixed(3)}` : usd(v));
/** A rate as a per cent, no trailing zeros: 0.0005 → «0.05», 0 → «0». */
const percent = (rate: number) => String(Number((rate * 100).toFixed(3)));

/** One side's book while the ticket is open. */
function useSideBook(coin: string): Book | null {
  const [book, setBook] = useState<Book | null>(null);
  useEffect(() => {
    setBook(null);
    return holdBook(coin, setBook);
  }, [coin]);
  return book;
}

/**
 * Practice on an outcome: no wallet, nothing sent — a sum, the shares it buys at the live book, what they pay if
 * their side wins, and one button that holds them as practice shares in this browser. Shares held sell back at the live
 * bids. The live ticket's fees (`lib/predictions/paper.ts`), RXN's by the deployment's switch, its own line in dollars.
 */
export function PaperTicket({ event, market, side, onSide }: { event: PredictionEvent; market: PredictionMarket; side: 0 | 1; onSide: (side: 0 | 1) => void }) {
  const id = useId();
  const t = useT('predictions');
  const yes = useSideBook(market.yes.coin);
  const no = useSideBook(market.no.coin);
  const book = side === 0 ? yes : no;
  const chosen = side === 0 ? market.yes : market.no;
  const multi = event.kind === 'multi';
  /* A question's side says its outcome: «No change — Yes»; a lone outcome's side is its own name. */
  /* Sides and outcomes in the page's language; the practice record keeps the venue's own label. */
  const say = useSideName(event.title);
  const outcome = say(market.label);
  const name = multi ? `${outcome} — ${say(chosen.label)}` : say(chosen.label);
  const winsIf = multi ? (side === 0 ? outcome : t('side.not', { outcome })) : say(chosen.label);
  const named = namedSides(market);
  useEffect(() => usePaper.getState().load(), []);
  const holding = usePaper((st) => st.book.holdings.find((h) => h.coin === chosen.coin) ?? null);
  const held = holding?.shares ?? 0;
  const [action, setAction] = useState<'buy' | 'sell'>('buy');
  const act = held > 0 ? action : 'buy';
  useEffect(() => {
    usePredictions.getState().setSelling(act === 'sell');
    return () => usePredictions.getState().setSelling(false);
  }, [act]);
  const [amount, setAmount] = useState('25');
  useEffect(() => {
    usePredictions.getState().setTicketUsd(act === 'buy' ? Number(amount) || null : null);
    return () => usePredictions.getState().setTicketUsd(null);
  }, [act, amount]);
  const [done, setDone] = useState<string | null>(null);
  /* Another outcome or side: its own figure and no word left from the last. A fill or another tab never overwrites a typed one. */
  useEffect(() => {
    setAction('buy');
    setAmount('25');
    setDone(null);
  }, [chosen.coin]);
  /* The shares gone while on Sell (sold in another tab): back on buying at its usual sum — a share count never reads as dollars. */
  useEffect(() => {
    if (held > 0 || action !== 'sell') return;
    setAction('buy');
    setAmount('25');
  }, [held, action]);
  /* Buy or Sell pressed by the person: dollars for a buy, every share held for a sale. */
  const choose = (a: 'buy' | 'sell') => {
    setAction(a);
    setAmount(a === 'buy' ? '25' : String(held));
    setDone(null);
    usePredictions.getState().hold();
  };
  const type = (value: string) => {
    setAmount(typing(value));
    setDone(null);
    usePredictions.getState().hold();
  };
  const quote = useMemo(() => (act === 'buy' ? paperBuy(book?.asks ?? null, Number(amount) || 0, market.feeScale, OUTCOME_BUY_FEE) : paperSell(book?.bids ?? null, Number(amount) || 0, held, market.feeScale, OUTCOME_BUY_FEE)), [act, book, amount, market.feeScale, held]);
  const value = holding && book?.bids[0] ? paperSell(book.bids, holding.shares, holding.shares, market.feeScale, OUTCOME_BUY_FEE) : null;

  const place = () => {
    if (quote.problem !== null) return;
    usePredictions.getState().hold();
    usePaper.getState().fill({ coin: chosen.coin, event: event.id, title: multi ? `${event.title} — ${market.label}` : event.title, side: chosen.label, quote });
    /* A sale leaves the rest to sell, or — every share sold — the ticket back on buying, at its usual sum. */
    if (act === 'sell') {
      const left = held - quote.shares;
      if (left > 0) setAmount(String(left));
      else {
        setAction('buy');
        setAmount('25');
      }
    }
    setDone(act === 'buy' ? t('paper.bought', { shares: String(quote.shares), side: name, price: cents(quote.average ?? 0) }) : t('paper.sold', { shares: String(quote.shares), side: name, total: usd(quote.total) }));
  };

  return (
    <div className={s.paper}>
      <div className={s.sides} role="group" aria-label={t('ticket.side')}>
        {([0, 1] as const).map((n) => {
          const m = n === 0 ? market.yes : market.no;
          const top = (n === 0 ? yes : no)?.asks[0]?.price;
          return (
            <button key={n} type="button" aria-pressed={side === n} aria-label={multi ? `${outcome} — ${say(m.label)}` : say(m.label)} className={`${s.price} ${named ? s.priceNamed : n === 0 ? s.priceYes : s.priceNo} ${side === n ? s.priceOn : ''}`} onClick={() => onSide(n)}>
              <small>{say(m.label)}</small>
              <span className={s.num}>{top !== undefined ? askCents(top) : '—'}</span>
            </button>
          );
        })}
      </div>
      {held > 0 && (
        <div className={s.paperSeg} role="group" aria-label={t('ticket.buyOrSell')}>
          {(['buy', 'sell'] as const).map((a) => (
            <button key={a} type="button" aria-pressed={act === a} onClick={() => choose(a)}>
              {a === 'buy' ? t('ticket.buyWord') : t('ticket.sellWord')}
            </button>
          ))}
        </div>
      )}
      <div className={s.paperField}>
        <label htmlFor={id}>{act === 'buy' ? t('ticket.amount') : t('ticket.shares')}</label>
        <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} value={amount} placeholder="0" onChange={(e) => type(e.target.value)} />
        <span>{act === 'buy' ? market.quote : t('ticket.sharesUnit')}</span>
      </div>
      {act === 'buy' && (
        <div className={s.paperQuick}>
          {QUICK.map((v) => (
            <button key={v} type="button" onClick={() => type(String(v))}>
              ${v}
            </button>
          ))}
        </div>
      )}
      <dl className={s.paperLine} data-testid="paper-line">
        <div>
          <dt>{t('ticket.shares')}</dt>
          <dd className={s.num}>{quote.shares > 0 ? t('ticket.sharesAt', { shares: quote.shares.toLocaleString('en-US'), price: cents(quote.average ?? 0) }) : '—'}</dd>
        </div>
        {act === 'buy' ? (
          <div>
            <dt>{t('ticket.winIf', { outcome: winsIf })}</dt>
            <dd className={`${s.num} ${s.up}`}>{quote.shares > 0 ? `${usd(quote.payout)} (${quote.gainIfWins >= 0 ? '+' : '−'}${usd(Math.abs(quote.gainIfWins))})` : '—'}</dd>
          </div>
        ) : (
          <div>
            <dt>{t('ticket.youGet')}</dt>
            <dd className={s.num}>{quote.shares > 0 ? usd(quote.total) : '—'}</dd>
          </div>
        )}
        <div>
          <dt>
            {`${t('fee.rxn')} · ${percent(paperRxnRate(act, OUTCOME_BUY_FEE))}%`}{' '}
            <Info label={t('paper.aboutFees')} align="end">
              {t('paper.feesLine', { rate: (settleRate(market.feeScale) * 100).toFixed(2), quote: market.quote, rxnBuy: percent(paperRxnRate('buy', OUTCOME_BUY_FEE)), rxnSale: percent(paperRxnRate('sell', OUTCOME_BUY_FEE)) })}
            </Info>
          </dt>
          <dd className={s.num}>{quote.shares > 0 ? fee(quote.rxnFee) : '—'}</dd>
        </div>
        {act === 'sell' && (
          <div>
            <dt>{t('fee.hyperliquid')}</dt>
            <dd className={s.num}>{quote.shares > 0 ? fee(quote.fee - quote.rxnFee) : '—'}</dd>
          </div>
        )}
      </dl>
      {quote.problem && Number(amount) > 0 && <p className={s.paperBad}>{t(`paper.problems.${quote.problem}`)}</p>}
      <button type="button" className={s.paperAct} disabled={quote.problem !== null} onClick={place}>
        {/* What it wins, not only what it costs: the fee stays on its own line above. */}
        {act === 'buy' ? (quote.shares > 0 ? t('paper.buyWin', { side: say(chosen.label), payout: usd(quote.payout) }) : t('paper.buy', { side: name })) : t('paper.sell', { shares: quote.shares > 0 ? String(quote.shares) : '', side: name })}
      </button>
      {done && (
        <p className={s.paperDone} role="status">
          {done}
        </p>
      )}
      {holding && (
        <p className={s.paperHeld}>
          <span>
            {t('paper.held', { shares: holding.shares.toLocaleString('en-US'), side: name, cost: usd(holding.cost) })}
          </span>
          {value && value.shares > 0 && <span className={value.total >= holding.cost ? s.up : s.down}>{t('paper.now', { value: usd(value.total) })}</span>}
        </p>
      )}
    </div>
  );
}
