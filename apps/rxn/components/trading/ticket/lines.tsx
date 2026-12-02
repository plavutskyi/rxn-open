'use client';

import type { ReactNode } from 'react';
import { dollars, honestLine, percent } from '@/lib/trading/form';
import { requestsLeft, RESERVE } from '@/lib/trading/algo/budget';
import { useAlgos, type Chase } from '@/lib/trading/algo/store';
import { useTrading } from '@/lib/trading/store';
import { coinWord } from '@/lib/trading/words';
import type { OrderQuote } from '@/lib/trading/tools/quote';
import { bpsWord, usdUp, type FullPrice } from '@/lib/trading/full-price';
import type { WayPrice } from '../../../engine/smart-order.ts';
import { useT } from '@/i18n/client';
import { Info } from '../../Info';
import { useTradeT } from '../hooks';
import { wayAllIn } from './ways';
import s from '../trading.module.css';

/** The cheaper venue for this size, a line of the ticket's own: said here with the lines the ticket draws. */
export { VenueLine } from './venue';
/** The account's day limit: its line, and the stop the ticket's button keeps. */
export { DayLimitLine, dayStopOf, useDayLimitState } from './day';
/** The position held on this market: its own TP and SL from the ticket, and the new order's box named for the order. */
export { OrderExitsWord, TicketExits } from './exits';

/**
 * The lines before the ticket's button (38, 40, 47): what the order is and what it costs, RXN's rate, a chase's
 * state — and, behind the «i», the details. Each line only says the quote it is given: nothing here counts.
 */

/** A rate as a person reads it: «0.02%», «0.005%», «0%». */
export const pct = (rate: number) => `${Number((rate * 100).toFixed(4))}%`;

/**
 * The order's full price: on the live book, what filling it costs all in, and — for an order that takes — the
 * same at $1K, $100K and $1M.
 */
export type Full = Readonly<{ price: FullPrice; stop: boolean; worst: boolean; sizes: readonly Readonly<{ usd: number; price: FullPrice }>[] | null }>;

/** The details behind the line: what the order is, what it costs, where it ends. */
export function Details({ quote, coin, px, full, rateAbout = null }: { quote: OrderQuote; coin: string; px: (v: number | null) => string; full: Full | null; rateAbout?: string | null }) {
  const say = useTradeT();
  const t = quote.ticket;
  const rows: [string, string][] = [
    [say('ticket.details.size'), t.sizeNumber > 0 ? `${t.size} ${coin}` : '—'],
    [say('ticket.details.value'), dollars(t.notional)],
    [say('ticket.details.entry'), px(t.entry)],
    [say('ticket.details.margin'), t.opening > 0 ? say('ticket.details.marginAt', { margin: dollars(t.margin), leverage: String(quote.leverage) }) : '—'],
    [say('ticket.details.liquidation'), t.liquidationPrice !== null ? (t.liquidationEstimate ? say('ticket.details.estimate', { price: px(t.liquidationPrice) }) : px(t.liquidationPrice)) : '—'],
  ];
  const p = full?.price;
  const bps = (n: string) => say('ticket.details.bps', { n });
  if (p?.ok) {
    /* A stop fills where it fires, on a book not seen yet: its average is not said, its cost is today's book's. */
    if (!full?.stop) rows.push([full?.worst ? say('ticket.details.worstPrice') : say('ticket.details.avgFill'), px(p.average)]);
    rows.push([say('ticket.details.slippage'), p.slippageUsd === 0 ? (p.maker ? say('ticket.details.restsOnBook') : '0') : `${bpsWord(p.slippageBps, bps)} · ${usdUp(p.slippageUsd)}`]);
    rows.push([say('ticket.details.hyperliquidFee'), say('ticket.details.feeSide', { usd: usdUp(p.exchangeUsd), bps: bpsWord(p.exchangeBps, bps), side: p.maker ? 'maker' : p.taken < 1 ? 'both' : 'taker' })]);
    rows.push([say('ticket.details.rxnFee'), `${usdUp(p.rxnUsd)} · ${bpsWord(p.rxnBps, bps)}`]);
    rows.push([full?.stop ? say('ticket.details.allInFired') : full?.worst ? say('ticket.details.allInWorst') : say('ticket.details.allIn'), `${bpsWord(p.allInBps, bps)} · ${usdUp(p.allInUsd)}`]);
  } else {
    rows.push([say('ticket.details.hyperliquidFee'), t.feeUpTo ? say('ticket.details.feeUpTo', { usd: dollars(t.hyperliquidFee), rate: pct(t.hyperliquidRate) }) : `${dollars(t.hyperliquidFee)} · ${pct(t.hyperliquidRate)}`]);
    rows.push([say('ticket.details.rxnFee'), `${dollars(t.ryntraFee)} · ${pct(t.ryntraRate)}`]);
    if (p && p.why === 'THIN') rows.push([say('ticket.details.allIn'), say('ticket.details.bookThin')]);
  }
  if (t.gainAtTarget !== null) rows.push([say('ticket.details.atTakeProfit'), dollars(t.gainAtTarget)]);
  if (t.lossAtStop !== null) rows.push([say('ticket.details.atStopLoss'), dollars(-t.lossAtStop)]);
  if (quote.fundingHourlyUsd !== null && t.opening > 0) rows.push([say('ticket.details.fundingNow'), say('ticket.details.funding', { way: quote.fundingHourlyUsd >= 0 ? 'pays' : 'gets', usd: dollars(Math.abs(quote.fundingHourlyUsd)) })]);
  if (quote.roundTrip?.share != null) rows.push([say('ticket.details.roundTrip'), say('ticket.details.roundTripValue', { share: percent(quote.roundTrip.share), limit: percent(quote.roundTrip.maxShare, 0) })]);
  return (
    <>
      <span className={s.noteRows}>
        {rows.map(([k, v]) => (
          <span key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </span>
        ))}
      </span>
      {full?.sizes && (
        <span className={s.noteRows} data-testid="full-price-sizes">
          <span>
            <span>{say('ticket.details.atMarketNow')}</span>
          </span>
          {full.sizes.map(({ usd, price }) => (
            <span key={usd}>
              <span>{usd >= 1_000_000 ? `$${usd / 1_000_000}M` : `$${usd / 1_000}K`}</span>
              <b>{price.ok ? `${bpsWord(price.allInBps, (n) => say('ticket.details.bps', { n }))} · ${usdUp(price.allInUsd)}` : price.why === 'THIN' ? say('ticket.details.bookThin') : '—'}</b>
            </span>
          ))}
        </span>
      )}
      {rateAbout && (
        <details className={`${s.noteFoot} ${s.how}`} data-testid="rate-about">
          <summary>{say('ticket.rate.about')}</summary>
          {rateAbout}
        </details>
      )}
      <details className={`${s.noteFoot} ${s.how}`}>
        <summary>{say('ticket.details.howItFills')}</summary>
        {say('ticket.details.howItFillsText')}
      </details>
    </>
  );
}

/**
 * RXN's rate on this order, in a few words at the end of the all-in line: what it is («RXN fee 0.02%», «RXN fee 0 ·
 * post-only», «RXN fee 0.01% · chase»). Why it is that, behind the line's «i» («How it fills»).
 */
export function RateWord({ quote, market, rides, algo }: { quote: OrderQuote; market: { growth?: boolean }; rides: boolean; algo?: 'chase' | 'scale' }) {
  const t = useTradeT();
  const postOnly = quote.ticket.ryntraRate === 0 && rides && quote.ryntraTenths === 0;
  const rate = pct(quote.ticket.ryntraRate);
  const growth = market.growth ? 'yes' : 'no';
  const words = !rides ? t('ticket.rate.zero') : algo ? t('ticket.rate.algo', { rate, algo, growth }) : postOnly ? t('ticket.rate.postOnly') : t('ticket.rate.plain', { rate, growth });
  return (
    <span className={s.rateWord} data-testid="rxn-rate">
      {words}
    </span>
  );
}

/**
 * Two lines before the button, always in sight: what the order is — «0.0065 BTC ($499) · Liq 38,953 · Cost
 * $0.32» — and its full price on the live book, «All-in ≈ 4.7 bps · $0.47», with the order's details behind its «i».
 * While the book is not read (or not fresh), the second line waits for it. «Liq none yet» only for a cross position an
 * account read covers whole (`read`); before a wallet, «—». With `way` (the smart order's Balanced) the second line
 * says that way's range on the book, as its row does — the details keep the order at its worst price. `lean` — the smart
 * order's buttons already say the full price and its line RXN's fee: one line, the size and the liquidation, with the
 * details behind its «i»; the cost and the full price are not said twice.
 */
export function Honest({ quote, coin, px, full, read, way = null, lean = false, rate = null, rateAbout = null }: { quote: OrderQuote; coin: string; px: (v: number | null) => string; full: Full | null; read: boolean; way?: WayPrice | null; lean?: boolean; rate?: ReactNode; rateAbout?: string | null }) {
  const say = useTradeT();
  const ts = useT('smart');
  const line = honestLine(quote);
  const t = quote.ticket;
  const p = full?.price;
  const stop = line.riskKind === 'stop' ? say('ticket.honest.loseAtSl', { risk: line.risk }) : '';
  const details = (
    <Info label={say('ticket.honest.details')} side="above" wide>
      <Details quote={quote} coin={coin} px={px} full={full} rateAbout={rateAbout} />
    </Info>
  );
  return (
    <>
      <div className={s.honest} data-testid="honest-line">
        <span className={s.honestOne}>
          {`${t.size} ${coin} (${dollars(t.notional)})`} <i aria-hidden="true">·</i> {say('ticket.honest.liq', { price: t.liquidationPrice !== null ? px(t.liquidationPrice) : line.riskKind === 'account' && read ? say('ticket.honest.liqNone') : '—' })}
          {!lean && <> <i aria-hidden="true">·</i> {say('ticket.honest.cost', { fee: line.fee })}</>}
          {stop && <> <i aria-hidden="true">·</i> {stop.replace(/ /g, ' ')}</>}
        </span>
        {lean && details}
      </div>
      {!lean && <div className={s.honest} data-testid="all-in-line">
        <span data-testid="all-in">
          {way
            ? way.ok
              ? ts('allIn', { price: wayAllIn((n) => say('ticket.details.bps', { n }), way) ?? '' })
              : way.why === 'THIN'
                ? say('ticket.honest.thin')
                : way.why === 'NO_BOOK'
                  ? say('ticket.honest.allInReading')
                  : say('ticket.honest.allInIncomplete')
            : !p || (!p.ok && p.why === 'NO_BOOK')
            ? say('ticket.honest.allInReading')
            : p.ok
              ? say('ticket.honest.allIn', { sign: full?.worst ? '≤' : '≈', bps: bpsWord(p.allInBps, (n) => say('ticket.details.bps', { n })), usd: usdUp(p.allInUsd) })
              : p.why === 'THIN'
                ? say('ticket.honest.thin')
                : p.why === 'CROSSES'
                  ? say('ticket.honest.allInCrosses')
                  : say('ticket.honest.allInIncomplete')}
          {rate && (
            <>
              {' '}
              <i aria-hidden="true">·</i> {rate}
            </>
          )}
        </span>
        {details}
      </div>}
    </>
  );
}

/** How a chase works, behind the «i» at the end of its quiet line «Runs while this page is open». */
export function ChaseAbout() {
  const t = useTradeT();
  const budget = useAlgos((st) => st.budget);
  const left = budget.limit ? Math.max(0, requestsLeft(budget.limit) - budget.spent) : null;
  return (
    <Info label={t('ticket.chase.about')} side="above" align="end" wide>
      {t('ticket.chase.aboutText', { reserve: String(RESERVE), known: left !== null ? 'yes' : 'no', left: left !== null ? left.toLocaleString('en-US') : '' })}
    </Info>
  );
}

/**
 * The chase of this market, in one line: where it rests and what filled, with Stop — or, paused, Resume and Cancel.
 * With none, nothing: what a chase is waits behind the «i» by its fields (`ChaseAbout`).
 */
export function ChaseLine({ chase, px }: { chase: Chase | null; px: (v: number | null) => string }) {
  const t = useTradeT();
  if (!chase) return null;
  const done = chase.filled + chase.resting;
  const head = chase.away ? t('ticket.chase.elsewhere') : chase.stopping ? t('chase.stopping') : chase.state === 'running' ? (chase.price !== null ? t('ticket.chase.chasingAt', { price: px(chase.price) }) : t('ticket.chase.chasing')) : t('ticket.chase.paused');
  return (
    <div className={s.honest} data-testid="chase-line" title={chase.words ?? undefined}>
      <span>
        {head} <i aria-hidden="true">·</i> {Number(done.toFixed(8))} / {Number(chase.plan.total.toFixed(8))}
        {chase.words && chase.words !== t('chase.runsElsewhere') && chase.words !== t('chase.stopping') ? <span className={s.chaseWords}>{chase.words}</span> : null}
      </span>
      {chase.stopping ? null : chase.away ? (
        <button type="button" className={s.mini} onClick={() => void useAlgos.getState().stop(chase.id)}>
          {t('ticket.chase.stop')}
        </button>
      ) : chase.state === 'running' ? (
        <button type="button" className={s.mini} onClick={() => void useAlgos.getState().stop(chase.id)}>
          {t('ticket.chase.stop')}
        </button>
      ) : (
        <>
          <button type="button" className={s.mini} onClick={() => void useAlgos.getState().resume(chase.id)}>
            {t('ticket.chase.resume')}
          </button>
          <button type="button" className={s.mini} onClick={() => void useAlgos.getState().stop(chase.id)}>
            {t('ticket.chase.cancel')}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Hyperliquid's TWAPs that run on this market, one line each with Stop: on a phone, where «Algo» starts nothing,
 * what runs stays in sight in the ticket as it stands in Positions' TWAP tab — the same words, the same Stop.
 */
export function TwapRunLines({ coin }: { coin: string }) {
  const t = useTradeT();
  const twaps = useTrading((st) => st.twaps);
  const running = (twaps ?? []).filter((x) => x.coin === coin && x.running);
  if (running.length === 0) return null;
  return (
    <>
      {running.map((x) => (
        <div key={x.twapId ?? `${x.coin}:${x.startedAt}`} className={s.honest} data-testid="twap-run-line">
          <span>
            <b className={x.side === 'long' ? s.long : s.short}>{x.side === 'long' ? t('positions.buy') : t('positions.sell')}</b> {t('positions.twap.line', { minutes: String(x.minutes) })} <i aria-hidden="true">·</i> {x.executed} / {x.size}
          </span>
          {x.twapId !== null && (
            <button type="button" className={s.mini} aria-label={t('positions.twap.stopOf', { coin: coinWord(x.coin) })} onClick={() => x.twapId !== null && void useTrading.getState().stopTwap(x.coin, x.twapId)}>
              {t('positions.twap.stop')}
            </button>
          )}
        </div>
      ))}
    </>
  );
}
