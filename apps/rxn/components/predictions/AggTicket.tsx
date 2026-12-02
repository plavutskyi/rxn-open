'use client';

import { useEffect, useId, useState } from 'react';
import { useT } from '@/i18n/client';
import { canBuyOn, viewOnlyVenues } from '@/lib/predictions/agg-custody';
import { aggOutcome, detailLabel, feeSplit, venueName, type AggQuote } from '@/lib/predictions/agg-event';
import { useAggBalance, useAggStatus, usePredictions2 } from '@/lib/predictions/agg-feed';
import { appModeOf, buyVenuesOf, moneyOn, quoteWalletOf, type AppMode } from '@/lib/predictions/agg-money';
import { aggOrderHeld, aggOrderSettled, refusalWhy, useAggOrder } from '@/lib/predictions/agg-order';
import { useAggOrderLine } from '@/lib/predictions/agg-order-line';
import { askCents, cents } from '@/lib/predictions/chance';
import { namedSides, type PredictionEvent, type PredictionMarket } from '@/lib/predictions/hip4';
import { usePredictions } from '@/lib/predictions/store';
import { quickSums, sumText } from '@/lib/predictions/sums';
import { Info } from '../Info';
import { AggTradeDoor } from '../trading/door';
import { AggMoney } from './money/AggMoney';
import { ModeTag } from './money/ModeTag';
import m from './money/money.module.css';
import { useSideName } from './sideName';
import { toPosition } from './event/Position';
import { leaveEvent } from './link';
import s from './predictions.module.css';

/** What a typed figure keeps: digits and one point. */
const typing = (value: string) => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
const QUICK = [5, 10, 25, 50] as const;
/** AGG's least buy: a dollar. */
const LEAST = 1;
/** A quick sum on its button: whole dollars bare («$25»), else to the cent. */
const chip = (v: number) => (Number.isInteger(v) ? `$${v}` : `$${v.toFixed(2)}`);
const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A fee under a cent as a cent's fraction («$0.005»), never «$0.00». */
const fee = (v: number) => (v > 0 && v < 0.01 ? `$${v.toFixed(3)}` : usd(v));


/**
 * No quote: the server's own words (its error), else RXN's — by key, said in the page's language; a refusal the server
 * marks as one the page words itself (`mode` — AGG's mode not read, or switched) in the page's language too.
 */
type Asked = Readonly<{ state: 'idle' } | { state: 'reading' } | { state: 'ready'; quote: AggQuote } | { state: 'none'; words: string | null; why: 'noPrice' | 'noFill'; mode?: 'mode-unknown' | 'mode-changed' | null }>;

/**
 * The figures of a buy, from the server's quote: before sign-in a paper route over the same venues — it fills nothing.
 * `appMode` — the money a signed-in quote was priced in, when the server says (the money switch on).
 */
async function quoteOf(outcomeId: string, spendUsd: number, wallet: string | null): Promise<Readonly<{ asked: Asked; appMode: AppMode | null }>> {
  try {
    const res = await fetch('/api/predictions/agg/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ outcomeId, side: 'buy', spendUsd, ...(wallet ? { wallet } : {}) }), cache: 'no-store' });
    const body = (await res.json().catch(() => null)) as { ticket?: AggQuote; appMode?: unknown; error?: { message?: string } } | null;
    const appMode = body && 'appMode' in body ? appModeOf(body) : null;
    if (!res.ok || !body?.ticket) return { asked: { state: 'none', words: body?.error?.message ?? null, why: 'noPrice', mode: refusalWhy(body) }, appMode };
    if (body.ticket.error || !(body.ticket.shares > 0)) return { asked: { state: 'none', words: null, why: 'noFill' }, appMode };
    return { asked: { state: 'ready', quote: body.ticket }, appMode };
  } catch {
    return { asked: { state: 'none', words: null, why: 'noPrice' }, appMode: null };
  }
}

/**
 * The ticket of an AGG event: Yes or No, a sum, and before anything is signed one line — the shares and their
 * price, what they pay if the side wins, every fee together (RXN's, as AGG charges it, and the venue's) — the rest
 * behind «i». The figures are the server's quote, read again as the sum changes. Signing in and the order itself are
 * trading code, behind the door (`AggTradeDoor`); without it, «Trading opens soon».
 *
 * With the account's money on the page (`RXN_AGG_MONEY`, told by the status): the balance at AGG on top, with
 * «Add» and «Withdraw» (`money/AggMoney.tsx`), each a sheet over the page under its own heading — and the ticket's old
 * balance line with its «Deposit USDC» left out, so the balance shows once; where no venue of the event can be bought on
 * here (Kalshi and the others that need the person's own key there) a quiet «View only», no amount and no button to buy
 * — «does not fill» is said only where a venue could fill and did not. AGG's mode (the status's `appMode`), read again
 * with every quote: on «Paper trading» one quiet word under the sum, «Paper», and the buy named a paper one — it fills
 * from the made-up balance; with the mode not read, «Unknown» and no buy at all, only a tap that reads it again. The buy
 * hands the mode it shows to the order, and the server sends nothing in another.
 *
 * An order already out is never drawn away: while its state is not known (`lib/predictions/agg-order.ts`) the trading
 * code stays in place of «Buying waits», whatever AGG's mode reads meanwhile, and says how it stands — and once it ended,
 * how, beside «Buying waits» too.
 */
export function AggTicket({ event, market, side, onSide }: { event: PredictionEvent; market: PredictionMarket; side: 0 | 1; onSide: (side: 0 | 1) => void }) {
  const id = useId();
  const t = useT('predictions');
  const tm = useT('predictMoney');
  const tops = usePredictions((st) => st.tops);
  const status = useAggStatus((st) => st.status);
  const chosen = side === 0 ? market.yes : market.no;
  const multi = event.kind === 'multi';
  const named = namedSides(market);
  /* Sides and outcomes in the page's language («Yes» — «Так», «Draw» — «Нічия»); a name stays the venue's. */
  const say = useSideName(event.title);
  const outcome = say(market.label);
  const winsIf = multi ? (side === 0 ? outcome : t('side.not', { outcome })) : say(chosen.label);
  const [amount, setAmount] = useState('10');
  const [asked, setAsked] = useState<Asked>({ state: 'idle' });
  const spend = Number(amount) || 0;
  const signed = status?.wallet ?? null;
  /* The money on the page, and where a buy cannot go here. */
  const money = moneyOn(status);
  const eventVenues = event.agg?.venues ?? [];
  /* The one rule the card reads too (`canBuyOn`), with the money switch or without it: the same answer on both. */
  const viewOnly = !canBuyOn(eventVenues, buyVenuesOf(status));
  const mode = appModeOf(status);
  const paper = money && mode === 'paper';
  /* With the money on the page, a mode not read buys nothing: a paper buy would otherwise look like a real one. */
  const unread = money && mode === 'unknown';
  /*
   * The old balance line of the buy (`AggTrade`, not this file's) is the trading code's only `div` with the note class:
   * with the card above it says the balance a second time, so it is left out. Its agent line (paying from the wallet
   * itself) shares the class: with that switch on, the old line stays.
   */
  const oldLineGone = money && status?.selfCustody !== true;
  /* The clean tab: the quick sums cut to the Predictions balance once it is read, the least in one tap. */
  const v2 = usePredictions2();
  const [typed, setTyped] = useState(false);
  /* The managed balance cuts the sums; paid from the person's own wallet, the venue's most alone does. */
  const managed = useAggBalance((st) => (signed !== null && st.wallet === signed ? st.usd : null));
  const balance = status?.selfCustody ? null : managed;
  const sums = v2 ? quickSums({ balance, least: LEAST, most: status?.maxOrderUsd ?? null }) : [];
  const firstSum = sums[0]?.usd ?? null;
  useEffect(() => {
    if (v2 && !typed && firstSum !== null) setAmount(sumText(firstSum));
  }, [v2, typed, firstSum]);
  useEffect(() => void useAggStatus.getState().refresh(), []);
  useEffect(() => setAsked({ state: 'idle' }), [chosen.coin]);
  /* The quote, a moment after the sum stops changing; again every 20 s while it stands, as the venues' books move. */
  useEffect(() => {
    if (!(spend >= 1) || viewOnly) return setAsked({ state: 'idle' });
    let gone = false;
    const ask = () => {
      /* A tab out of sight asks nothing: a signed-in quote is a live one, kept by the server. */
      if (document.visibilityState === 'hidden') return;
      setAsked((a) => (a.state === 'ready' ? a : { state: 'reading' }));
      /* With the mode not read the figures come from the preview: nothing is priced to fill. */
      void quoteOf(aggOutcome(chosen.coin), spend, quoteWalletOf({ signed, trading: status?.trading === true, unread, status, managedUsd: managed, spendUsd: spend })).then((q) => {
        if (gone) return;
        setAsked(q.asked);
        /* The server priced in another mode than the one on screen: the status is read again, and the tag follows. */
        if (q.appMode !== null && q.appMode !== mode) void useAggStatus.getState().refresh();
      });
    };
    const first = setTimeout(ask, 400);
    const again = setInterval(ask, 20_000);
    return () => {
      gone = true;
      clearTimeout(first);
      clearInterval(again);
    };
  }, [chosen.coin, spend, signed, status?.trading, status?.selfCustody, managed, viewOnly, unread, mode]);
  /* AGG's mode is read again while the ticket is open, not once: a switch on AGG's side reaches the tag and the buy. */
  useEffect(() => {
    if (!money) return;
    const again = setInterval(() => {
      if (document.visibilityState !== 'hidden') void useAggStatus.getState().refresh();
    }, 20_000);
    return () => clearInterval(again);
  }, [money]);
  const type = (value: string) => {
    setTyped(true);
    setAmount(typing(value));
    usePredictions.getState().hold();
  };
  /* An order of this wallet's still out, or a fill from the wallet itself under way: the trading code stays drawn. */
  const order = useAggOrder((st) => st.order);
  const ownOut = useAggOrder((st) => st.own > 0);
  const held = ownOut || aggOrderHeld(order, signed);
  const orderLine = useAggOrderLine(order && signed && order.wallet === signed && aggOrderSettled(order) && order.outcomeId === aggOutcome(chosen.coin) ? order : null);
  const quote = asked.state === 'ready' ? asked.quote : null;
  /* Who takes each fee, in one line under the figures; in full behind «i». */
  const split = quote ? feeSplit(quote, { t }) : null;
  const venues = quote?.venues.length ? quote.venues.map(venueName).join(', ') : (event.agg?.venues ?? []).map(venueName).join(', ');
  return (
    <div className={s.paper}>
      {money && signed && status?.account && <AggMoney wallet={signed} trading={status.trading} mode={mode} />}
      <div className={`${m.buy} ${oldLineGone ? m.oldLineGone : ''}`}>
      <div className={s.sides} role="group" aria-label={t('ticket.side')}>
        {([0, 1] as const).map((n) => {
          const m = n === 0 ? market.yes : market.no;
          const ask = tops[m.coin]?.ask;
          return (
            <button key={n} type="button" aria-pressed={side === n} aria-label={multi ? `${outcome} — ${say(m.label)}` : say(m.label)} className={`${s.price} ${named ? s.priceNamed : n === 0 ? s.priceYes : s.priceNo} ${side === n ? s.priceOn : ''}`} onClick={() => onSide(n)}>
              <small>{say(m.label)}</small>
              <span className={s.num}>{ask != null ? askCents(ask) : '—'}</span>
            </button>
          );
        })}
      </div>
      {viewOnly ? (
        <p className={m.viewOnly} data-testid="agg-view-only">
          <span>{tm('view.only')}</span>
          <Info label={tm('view.only')} align="end">
            {tm('view.why', { venues: viewOnlyVenues(eventVenues, buyVenuesOf(status)).map(venueName).join(', ') })}
          </Info>
        </p>
      ) : (
      <>
      <div className={s.paperField}>
        <label htmlFor={id}>{t('ticket.amount')}</label>
        <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} value={amount} placeholder="0" onChange={(e) => type(e.target.value)} />
        <span>USDC</span>
      </div>
      {(paper || unread) && (
        <p className={m.paperNote} data-testid={paper ? 'agg-ticket-paper' : 'agg-ticket-unknown'}>
          <ModeTag mode={paper ? 'paper' : 'unknown'} />
        </p>
      )}
      {v2 ? (
        sums.length > 0 && (
          <div className={s.cleanSums}>
            {sums.map((q) => (
              <button key={q.usd} type="button" aria-pressed={Math.abs(spend - q.usd) < 0.005} onClick={() => type(sumText(q.usd))}>
                {q.part === 'all' ? t('v2.max', { amount: chip(q.usd) }) : chip(q.usd)}
              </button>
            ))}
          </div>
        )
      ) : (
        <div className={s.paperQuick}>
          {QUICK.map((v) => (
            <button key={v} type="button" onClick={() => type(String(v))}>
              ${v}
            </button>
          ))}
        </div>
      )}
      {v2 && spend > 0 && spend < LEAST && (
        <button type="button" className={s.leastOffer} onClick={() => type(sumText(LEAST))}>
          <span>{t('v2.least')}</span>
          <b>{t('v2.useLeast', { amount: chip(LEAST) })}</b>
        </button>
      )}
      {v2 ? (
        quote && (
          <div className={s.cleanLine} aria-busy={asked.state === 'reading' || undefined}>
            <p className={s.cleanFigures} data-testid="agg-line">
              <span>{t('v2.aggShares', { shares: quote.shares.toLocaleString('en-US', { maximumFractionDigits: 2 }) })}</span>
              <i aria-hidden="true">·</i>
              <b className={s.up}>{t('v2.win', { payout: usd(quote.payoutUsd) })}</b>
              <i aria-hidden="true">·</i>
              <span>{quote.feesUsd === null ? t('agg.notStatedCap') : t('v2.feesAll', { amount: fee(quote.feesUsd) })}</span>
            </p>
            <details className={s.cleanMore}>
              <summary>{t('v2.details')}</summary>
              <dl className={s.cleanRows}>
                <div>
                  <dt>{t('v2.average')}</dt>
                  <dd>{quote.price !== null ? cents(quote.price) : '—'}</dd>
                </div>
                <div>
                  <dt>{t('v2.ifWins', { outcome: winsIf })}</dt>
                  <dd className={quote.payoutUsd - quote.totalUsd >= 0 ? s.up : s.down}>{`${quote.payoutUsd - quote.totalUsd >= 0 ? '+' : '−'}${usd(Math.abs(quote.payoutUsd - quote.totalUsd))}`}</dd>
                </div>
                {quote.details
                  .filter((d) => d.id !== 'contracts')
                  .map((d) => (
                    <div key={d.id}>
                      <dt>{detailLabel(d, quote, { t })}</dt>
                      <dd>{d.usd === null ? t('agg.notStated') : fee(d.usd)}</dd>
                    </div>
                  ))}
              </dl>
              <p className={s.dim} style={{ margin: 0, fontSize: 'var(--type-caption)' }}>
                {t('agg.fillsOn', { venues: venues || t('agg.theVenues') })}
                {quote.preview ? ` ${t('agg.preview')}` : ''}
              </p>
            </details>
          </div>
        )
      ) : (
      <dl className={s.paperLine} data-testid="agg-line" aria-busy={asked.state === 'reading' || undefined}>
        <div>
          <dt>{t('ticket.shares')}</dt>
          <dd className={s.num}>{quote ? t('ticket.sharesAt', { shares: quote.shares.toLocaleString('en-US', { maximumFractionDigits: 2 }), price: quote.price !== null ? cents(quote.price) : '—' }) : '—'}</dd>
        </div>
        <div>
          <dt>{t('ticket.winIf', { outcome: winsIf })}</dt>
          <dd className={`${s.num} ${s.up}`}>{quote ? `${usd(quote.payoutUsd)} (${quote.payoutUsd - quote.totalUsd >= 0 ? '+' : '−'}${usd(Math.abs(quote.payoutUsd - quote.totalUsd))})` : '—'}</dd>
        </div>
        <div>
          <dt>
            {t('ticket.fees')}{' '}
            <Info label={t('agg.aboutFees')} align="end">
              {quote ? (
                <>
                  {quote.details
                    .filter((d) => d.id !== 'contracts')
                    .map((d) => (
                      <span key={d.id} style={{ display: 'block' }}>
                        {t('agg.feeLine', { label: detailLabel(d, quote, { t }), amount: d.usd === null ? t('agg.notStated') : fee(d.usd) })}
                      </span>
                    ))}
                  <span style={{ display: 'block', marginTop: 6 }}>
                    {t('agg.fillsOn', { venues: venues || t('agg.theVenues') })}
                    {quote.preview ? ` ${t('agg.preview')}` : ''}
                  </span>
                </>
              ) : (
                t('agg.before', { venues: venues || t('agg.theVenues') })
              )}
            </Info>
          </dt>
          <dd className={s.num}>{quote ? (quote.feesUsd === null ? t('agg.notStatedCap') : fee(quote.feesUsd)) : '—'}</dd>
        </div>
      </dl>
      )}
      {split && (
        <p className={s.dim} style={{ margin: 0, fontSize: 'var(--type-caption)', textAlign: 'end' }} data-testid="agg-fee-split">
          {split}
        </p>
      )}
      {/* A price for the next buy is not said beside an order still out: «nothing was sent» would read as that order's. */}
      {asked.state === 'none' && spend >= 1 && !held && <p className={s.paperBad}>{asked.mode === 'mode-unknown' ? tm('ticket.unread') : asked.mode === 'mode-changed' ? tm('ticket.changed') : (asked.words ?? t(`agg.${asked.why}`))}</p>}
      {!v2 && spend > 0 && spend < 1 && <p className={s.paperBad}>{t('agg.fromOne')}</p>}
      {unread && !held ? (
        <>
          <button type="button" className={s.paperAct} data-testid="agg-buy-waits" onClick={() => void useAggStatus.getState().refresh()}>
            {tm('ticket.wait')}
          </button>
          {orderLine && (
            <p className={s.paperDone} role="status" data-testid="agg-order-line">
              {orderLine}
            </p>
          )}
        </>
      ) : AggTradeDoor ? (
        <AggTradeDoor
          outcomeId={aggOutcome(chosen.coin)}
          eventId={event.id.startsWith('agg:') ? event.id.slice('agg:'.length) : null}
          spendUsd={spend}
          quote={quote}
          classes={{ act: s.paperAct, note: oldLineGone ? `${s.paperHeld} ${m.note}` : s.paperHeld, done: s.paperDone, more: s.more }}
          label={`${quote ? t('ticket.buyWin', { side: say(chosen.label), payout: usd(quote.payoutUsd) }) : t('ticket.buy', { side: multi ? `${outcome} — ${say(chosen.label)}` : say(chosen.label) })}${paper ? ` · ${tm('ticket.paperBuy')}` : ''}`}
          money={money && (mode === 'live' || mode === 'paper') ? { appMode: mode, tag: paper ? tm('ticket.paperBuy') : null, changed: tm('ticket.changed'), cardShowsBalance: oldLineGone } : undefined}
          onSum={(usd: number) => type(sumText(usd))}
          side={multi ? `${outcome} — ${say(chosen.label)}` : say(chosen.label)}
          onPosition={v2 ? () => toPosition(() => (leaveEvent(), usePredictions.getState().setView('mine'))) : undefined}
        />
      ) : (
        <button type="button" className={s.paperAct} disabled>
          {t('tab.tradingSoon')}
        </button>
      )}
      </>
      )}
      </div>
    </div>
  );
}
