'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MIN_ORDER_USD } from '../../../engine/market.ts';
import { spotLimitCrosses, spotLimitThrough, spotRestingPrice, type SpotTop } from '../../../engine/spot-limit.ts';
import { quoteSpot, type SpotOrderType, type SpotProblem, type SpotQuote, type SpotRequest, type SpotSide } from '../../../engine/spot-order.ts';
import { spotShare } from '../../../engine/ticket-switches.ts';
import { useFormat, useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useSpotDesk } from '@/lib/spot/desk';
import { coinDigits } from '@/lib/spot/digits';
import { spotMinimumLine } from './minimum-line';
import type { BookHeld } from '@/lib/spot/fresh';
import type { ListedPair } from '@/lib/spot/list';
import { Info } from '../../Info';
import s from '../../spot/pro/pro.module.css';

/**
 * The spot ticket's form, the same for a live account and for practice: Buy | Sell, Limit | Market, the amount in the
 * quote's dollars or in coins with 25 · 50 · 75 · 100 % of what the side spends, and before the button what the order
 * gets, both fees — Hyperliquid's and RXN's — and the full price. Every figure is the engine's quote
 * (`engine/spot-order.ts`); what the button does is the caller's (`onSend`), or the caller's own step in its place
 * (`action`: connect a wallet, turn trading on). A price from the book and a side from a balance come in through the
 * page's hand-off (`useSpotDesk` `draft`).
 *
 * A limit the ticket fills in itself — the middle when Limit is picked, a level picked in the book, «Mid» — is a price
 * that rests (`engine/spot-limit.ts` `spotRestingPrice`); one the person types that would fill at once is said so before
 * the button, walked through the book as the venue fills it (`spotLimitThrough`): how many levels it takes, how deep, the
 * true average, and what rests. Without a live book (`held`) the ticket counts nothing and sends nothing, and says why.
 */

/** The shares of what the side spends, as an exchange's spot ticket offers them. */
export const SHARES = [25, 50, 75, 100] as const;

/** Typing into an amount or a price: digits and one point, a comma read as one. */
const typing = (text: string) => {
  const clean = text.replace(',', '.').replace(/[^\d.]/g, '');
  const [whole, ...rest] = clean.split('.');
  return rest.length ? `${whole}.${rest.join('')}` : (whole ?? '');
};

export type TicketFormProps = Readonly<{
  pair: ListedPair;
  mid: number | null;
  /** The pair's live book; null when there is none to count from (`held` says why). */
  book: Readonly<{ bids: readonly { price: number; size: number }[]; asks: readonly { price: number; size: number }[] }> | null;
  /** Why no order may go now: no live book, or one not updated for seconds. */
  held?: BookHeld | null;
  /** What is free to trade: the coin and the quote; null before the account answers (or with no account). */
  balances: Readonly<{ base: number | null; quote: number | null }>;
  rates?: Readonly<{ taker: number | null; maker: number | null }> | null;
  builderRides: boolean;
  /** Sends what the quote showed; none — `action` stands in the button's place. */
  onSend?: (request: SpotRequest, quote: SpotQuote) => void;
  action?: ReactNode;
  busy?: boolean;
  /** Buying is held (the venue paused for new risk): a sale still goes. */
  buyHeld?: boolean;
  /** A line under the button: what the last order did, a move to make first. */
  note?: ReactNode;
  /** In place of the problem line when the caller has a way out (a move from perps). */
  fix?: (quote: SpotQuote) => ReactNode | null;
}>;

export function TicketForm({ pair, mid, book, held = null, balances, rates = null, builderRides, onSend, action, busy = false, buyHeld = false, note, fix }: TicketFormProps) {
  const t = useT('spot');
  const f = useFormat();
  const id = useId();
  const draft = useSpotDesk((st) => st.draft);
  const [side, setSide] = useState<SpotSide>('buy');
  const type: SpotOrderType = useSpotDesk((st) => st.type);
  const setType = (next: SpotOrderType) => useSpotDesk.getState().setType(next);
  const [unit, setUnit] = useState<'usd' | 'coins'>('usd');
  const [amount, setAmount] = useState('');
  const [share, setShare] = useState<number | null>(null);
  const [limit, setLimit] = useState('');
  /* Who wrote the limit: the ticket (from the middle or a picked level) moves it with the side; the person's stays. */
  const typedLimit = useRef(false);
  const top: SpotTop = { bid: book?.bids[0]?.price ?? null, ask: book?.asks[0]?.price ?? null };
  const topRef = useRef(top);
  topRef.current = top;
  const resting = (price: number, on: SpotSide) => spotRestingPrice(price, on, topRef.current, pair.szDecimals) ?? '';

  /* Another pair: the amount and the price were the other pair's. Not on the first draw: a price handed over stays. */
  const shownCoin = useRef(pair.coin);
  useEffect(() => {
    if (shownCoin.current === pair.coin) return;
    shownCoin.current = pair.coin;
    setAmount('');
    setShare(null);
    setLimit('');
    typedLimit.current = false;
  }, [pair.coin]);
  /* What the page hands the ticket: a side, a type, a price — the price as one that rests on that side. */
  useEffect(() => {
    if (draft.side) setSide(draft.side);
    if (draft.type) setType(draft.type);
    if (draft.price) {
      setLimit(resting(draft.price, draft.side ?? side));
      typedLimit.current = false;
    }
    if (draft.side) setShare(null);
  }, [draft]);
  /* A limit opens beside the middle, so the field is never empty when the person switches to it — at a price that rests. */
  useEffect(() => {
    /* As an update of what the field holds by then: a price handed over in the same moment stays. */
    if (type === 'limit' && limit === '' && mid !== null) setLimit((now) => (now === '' ? resting(mid, side) : now));
  }, [type, limit, mid, pair.szDecimals]);
  /* The side turned round: a limit the ticket wrote is written again for the new side, so it still rests. */
  const turn = (next: SpotSide) => {
    setSide(next);
    setShare(null);
    if (!typedLimit.current && Number(limit) > 0) setLimit(resting(Number(limit), next));
  };

  const buying = side === 'buy';
  const typed = Number(amount) || 0;
  const request: SpotRequest = { side, type, tif: type === 'limit' ? 'Gtc' : 'Ioc', amount: unit === 'usd' ? { usd: typed } : { coins: typed }, price: type === 'limit' ? Number(limit) || null : null };
  const ticketPair = { asset: pair.asset, coin: pair.coin, base: pair.base, quote: pair.quote, szDecimals: pair.szDecimals, stable: pair.stable };
  const quoteInput = { request, pair: ticketPair, mid, book, balances, rates, builderRides };
  const quote = quoteSpot(quoteInput);
  /* A limit typed through the other side's best fills at once, as a taker: said, never silent — and walked through the
     book, level by level within its price, as the venue fills it. */
  const crosses = type === 'limit' && quote.price !== null && spotLimitCrosses(side, Number(quote.price), top);
  const through = crosses ? spotLimitThrough(side, Number(quote.price), quote.sizeNumber, book) : null;

  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: v !== 0 && Math.abs(v) < 0.01 ? 4 : 2 });
  /* Cut, never rounded up: a balance of 999.6 on a lot of one reads 999, what 100 % sells. */
  const coins = (v: number) => f.number(v, coinDigits(v, pair.szDecimals));
  const fine = (v: number) => f.number(v, { maximumFractionDigits: Math.min(8, Math.max(0, pair.szDecimals) + 3) });
  const pct = (rate: number) => f.percent(rate, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const px = (v: number) => formatPrice(v, pair.pxSz);
  /* An average between two steps of the grid: finer than a price, so it never reads as the best level itself. */
  const avgPx = (v: number) => f.number(v, { maximumSignificantDigits: 7 });
  const shows = typed > 0 && quote.sizeNumber > 0;
  const problem: SpotProblem | null = typed > 0 && quote.problem && quote.problem !== 'NO_AMOUNT' ? quote.problem : null;
  const available = buying ? balances.quote : balances.base;
  const availableText = available === null ? null : buying ? `${f.number(available, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${pair.quote}` : `${coins(available)} ${pair.name}`;
  const sharesOff = !(available !== null && available > 0);
  const pickShare = (part: number) => {
    const spend = spotShare(side, balances, part, pair.szDecimals);
    if (!spend) return;
    if ('usd' in spend) {
      setUnit('usd');
      setAmount(String(spend.usd));
    } else {
      setUnit('coins');
      setAmount(String(spend.coins));
    }
    setShare(part);
  };
  const fixed = problem && fix ? fix(quote) : null;
  /* Dollars typed at or over the minimum that still fall under it: what cut them and the least that goes through
     (`./minimum-line.ts`); otherwise the plain problem. */
  const words = (p: SpotProblem) => {
    const line = spotMinimumLine(quoteInput, quote, { name: pair.name, usd, coins });
    return line ? t(`ticket.${line.key}`, line.slots) : t(`problem.${p}`, { name: pair.name, quote: pair.quote, usd: usd(MIN_ORDER_USD) });
  };

  return (
    <div className={s.form} data-testid="spot-ticket-form">
      <div className={s.sides} role="radiogroup" aria-label={t('ticket.sideLabel')}>
        {(['buy', 'sell'] as const).map((key) => (
          <button key={key} type="button" role="radio" aria-checked={side === key} className={`${s.side} ${key === 'buy' ? s.sideBuy : s.sideSell}`} onClick={() => turn(key)} data-testid={`spot-side-${key}`}>
            {t(`ticket.${key}`)}
          </button>
        ))}
      </div>
      <div className={s.kinds} role="radiogroup" aria-label={t('ticket.typeLabel')}>
        {(['limit', 'market'] as const).map((key) => (
          <button key={key} type="button" role="radio" aria-checked={type === key} className={s.kind} onClick={() => setType(key)} data-testid={`spot-type-${key}`}>
            {t(`ticket.${key}`)}
          </button>
        ))}
      </div>
      {type === 'limit' && (
        <label className={s.field}>
          <span className={s.fieldLabel}>{t('ticket.price')}</span>
          <input inputMode="decimal" autoComplete="off" spellCheck={false} value={limit} onChange={(e) => ((typedLimit.current = true), setLimit(typing(e.target.value)))} data-testid="spot-price-field" />
          <button type="button" className={s.fieldEnd} onClick={() => mid !== null && ((typedLimit.current = false), setLimit(resting(mid, side)))}>
            {t('ticket.mid')}
          </button>
          <span className={s.fieldUnit}>{pair.quote}</span>
        </label>
      )}
      <p className={s.formLine}>
        <label htmlFor={id}>{t('ticket.amount')}</label>
        <span data-testid="spot-available">{availableText !== null ? t('ticket.available', { amount: availableText }) : t('ticket.min', { usd: usd(MIN_ORDER_USD) })}</span>
      </p>
      <div className={s.field}>
        <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0" value={amount} onChange={(e) => (setAmount(typing(e.target.value)), setShare(null))} data-testid="spot-amount" />
        <button
          type="button"
          className={s.unitToggle}
          aria-label={t('ticket.unitLabel', { unit: unit === 'usd' ? pair.name : pair.quote })}
          onClick={() => {
            setUnit(unit === 'usd' ? 'coins' : 'usd');
            setAmount('');
            setShare(null);
          }}
          data-testid="spot-unit"
        >
          {unit === 'usd' ? pair.quote : pair.name}
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M5 2.5L2 5.5l3 3M2 5.5h11M11 7.5l3 3-3 3M14 10.5H3" />
          </svg>
        </button>
      </div>
      <div className={s.shares} role="group" aria-label={t('ticket.shares')}>
        {SHARES.map((part) => (
          <button key={part} type="button" className={s.share} aria-pressed={share === part} disabled={sharesOff} onClick={() => pickShare(part)} data-testid={`spot-share-${part}`}>
            {part}%
          </button>
        ))}
      </div>
      {availableText !== null && <p className={s.minLine}>{t('ticket.min', { usd: usd(MIN_ORDER_USD) })}</p>}
      <dl className={s.figures} data-testid="spot-figures">
        <div>
          <dt>{t('ticket.get')}</dt>
          <dd data-testid="spot-get">{shows ? (buying ? `${fine(quote.receive)} ${pair.name}` : `${usd(quote.receive)} ${pair.quote}`) : '—'}</dd>
        </div>
        <div>
          <dt>{t('ticket.fees')}</dt>
          <dd data-testid="spot-fees">{shows ? usd(quote.hyperliquidFee + quote.ryntraFee) : '—'}</dd>
        </div>
        <p className={s.feeNote} data-testid="spot-fee-line">
          {t(quote.feeUpTo ? 'ticket.feeLineUpTo' : 'ticket.feeLine', { hl: pct(quote.hyperliquidRate), rxn: buying ? t('ticket.rxnNone') : pct(quote.ryntraRate) })}
        </p>
        <div className={s.full}>
          <dt>
            {t('ticket.full')}{' '}
            <Info label={t('ticket.fullLabel')} align="start" side="above">
              {t('ticket.fullText', { name: pair.name, quote: pair.quote })}
            </Info>
          </dt>
          <dd data-testid="spot-full">{shows ? usd(quote.cost) : '—'}</dd>
        </div>
      </dl>
      {shows && type === 'market' && quote.price && !problem && <p className={s.minLine}>{t('ticket.worst', { price: px(Number(quote.price)) })}</p>}
      {held ? (
        <p className={s.bad} role="alert" data-testid="spot-held">
          {t(`problem.${held}`, { name: pair.name })}
        </p>
      ) : (
        (fixed ?? (problem && <p className={s.bad} role="alert" data-testid="spot-problem">{words(problem)}</p>))
      )}
      {!held && !problem && shows && crosses && (
        <p className={s.warn} role="status" data-testid="spot-crosses">
          {t(buying ? 'ticket.crossesBuy' : 'ticket.crossesSell', { price: px(buying ? (top.ask ?? 0) : (top.bid ?? 0)) })}
          {/* One line in sight; how deep it goes and what rests, behind its «i». */}
          {through && (
            <>
              {' '}
              <Info label={t('ticket.crossesLabel')} align="end" side="above">
                <span data-testid="spot-crosses-depth">{t('ticket.crossesDepth', { levels: through.levels, deepest: px(through.deepest), coins: coins(through.coins), name: pair.name, average: avgPx(through.average) })}</span>
                {through.rests > 0 && (
                  <>
                    {' '}
                    <span data-testid="spot-crosses-rest">{t('ticket.crossesRest', { rest: coins(through.rests), name: pair.name, price: px(Number(quote.price)) })}</span>
                  </>
                )}
              </Info>
            </>
          )}
        </p>
      )}
      {buyHeld && buying && <p className={s.quiet}>{t('ticket.buyHeld')}</p>}
      {action ?? (
        <button
          type="button"
          className={`${s.go} ${buying ? s.goBuy : s.goSell}`}
          disabled={!shows || quote.problem !== null || held !== null || busy || !onSend || (buyHeld && buying)}
          onClick={() => onSend?.(request, quote)}
          data-testid="spot-send"
        >
          {busy ? t('ticket.sending') : t(buying ? 'ticket.goBuy' : 'ticket.goSell', { name: pair.name })}
        </button>
      )}
      {note}
    </div>
  );
}
