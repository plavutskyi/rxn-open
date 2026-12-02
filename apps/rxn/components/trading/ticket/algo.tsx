'use client';

import type { ReactNode } from 'react';
import { distance, dollars, typed, TWAP_MINUTE_CHOICES, type AlgoKind, type HonestLine, type TicketForm, type TicketKind } from '@/lib/trading/form';
import { SCALE_COUNTS } from '@/lib/trading/algo/scale';
import { useTrading } from '@/lib/trading/store';
import { TWAP_MIN_USD } from '@/lib/trading/tools/tools';
import type { holdingOf, OrderQuote } from '@/lib/trading/tools/quote';
import type { TrailingRequest, TwapRequest } from '@/lib/trading/tools/types';
import { coinWord, problemWords, type TradeT } from '@/lib/trading/words';
import { useT } from '@/i18n/client';
import { useGridForm } from '../../grid/form';
import { Info } from '../../Info';
import { useTradeT } from '../hooks';
import { Check, Field, Seg } from './fields';
import { planLets, planSent, type PlanOrder } from './plan-gate';
import { ChaseAbout } from './lines';
import s from '../trading.module.css';

/**
 * «Algo»'s forms: the choice among RXN's algorithms and Hyperliquid's TWAP, a chase's and a scale's own fields,
 * and the TWAP's and the trailing stop's whole forms with their buttons. The ticket counts; these draw what it counted.
 */

export const ALGOS = ['chase', 'scale', 'trailing', 'twap'] as const satisfies readonly AlgoKind[];

/** When a chase takes what is left at the market: never, or after so many seconds. */
const TAKES: readonly number[] = [0, 30, 120, 600];

const RUNGS: readonly (readonly [number, string])[] = SCALE_COUNTS.map((n) => [n, String(n)] as const);

/** A short duration as a chip says it: «30s», «2m», «1h». */
export const short = (t: TradeT, seconds: number) => (seconds >= 3_600 ? t('ticket.hours', { n: String(seconds / 3_600) }) : seconds >= 60 ? t('ticket.minutes', { n: String(seconds / 60) }) : t('ticket.seconds', { n: String(seconds) }));

type Patch = (p: Partial<TicketForm>) => void;
type Px = (v: number | null) => string;
type Position = ReturnType<typeof holdingOf>;
type Busy = ReturnType<typeof useTrading.getState>['busy'];

/** «Algo»'s choice: RXN's algorithms, Hyperliquid's TWAP — and, behind its flag, the grid, whose panel stands in the ticket's place. */
export function AlgoChoice({ kind, grid, withGrid, pick }: { kind: TicketKind; grid: boolean; withGrid: boolean; pick: (kind: AlgoKind) => void }) {
  const t = useTradeT();
  const tg = useT('grid');
  return (
    <Seg<AlgoKind | 'grid'>
      label={t('ticket.algorithm')}
      testId="ticket-algos"
      items={[...ALGOS.map((id) => [id, t(`ticket.algo.${id}`)] as const), ...(withGrid ? ([['grid', tg('tab')]] as const) : [])]}
      value={grid ? 'grid' : (kind as AlgoKind)}
      onChange={(kind) => {
        useGridForm.getState().show('live', kind === 'grid');
        if (kind !== 'grid') pick(kind);
      }}
    />
  );
}

/** A chase's own fields: its worst price, and whether it takes what is left after a while. */
export function ChaseFields({ form, patch, cap, own, px }: { form: TicketForm; patch: Patch; cap: number | null; own: number | null; px: Px }) {
  const t = useTradeT();
  return (
    <>
      <Field label={t('ticket.chaseField.upTo')} value={form.chaseCap} onChange={(chaseCap) => patch({ chaseCap })} placeholder={cap !== null ? px(cap) : t('ticket.chaseField.worstPrice')} hint={distance(typed(form.chaseCap) ?? cap, own)} />
      <div className={s.choice}>
        <span>{t('ticket.chaseField.then')}</span>
        <Seg label={t('ticket.chaseField.afterAWhile')} items={TAKES.map((n) => [n, n === 0 ? t('ticket.chaseField.rest') : short(t, n)] as const)} value={form.chaseTake ?? 0} onChange={(n) => patch({ chaseTake: n === 0 ? null : n })} />
      </div>
      {/* A chase moves while this page is open: said in one quiet line, how it works behind its «i». */}
      <p className={s.runsNote} data-testid="chase-runs-open">
        <span>{t('ticket.chase.runsOpen')}</span>
        <ChaseAbout />
      </p>
    </>
  );
}

/** A scale's own fields: the ladder's ends, how many orders, and how their sizes go. */
export function ScaleFields({ form, patch, mid }: { form: TicketForm; patch: Patch; mid: number | null }) {
  const t = useTradeT();
  return (
    <>
      <div className={s.pair}>
        <Field label={t('ticket.scale.from')} testId="ticket-scale-from" value={form.scaleFrom} onChange={(scaleFrom) => patch({ scaleFrom })} hint={distance(typed(form.scaleFrom), mid)} />
        <Field label={t('ticket.scale.to')} testId="ticket-scale-to" value={form.scaleTo} onChange={(scaleTo) => patch({ scaleTo })} hint={distance(typed(form.scaleTo), mid)} />
      </div>
      <div className={s.choice}>
        <span>{t('ticket.scale.orders')}</span>
        <Seg label={t('ticket.scale.ordersInLadder')} items={RUNGS} value={form.scaleCount} onChange={(scaleCount) => patch({ scaleCount })} />
        <Seg label={t('ticket.scale.sizes')} items={[['even', t('ticket.scale.even')], ['rising', t('ticket.scale.rising')]] as const} value={form.scaleShape} onChange={(scaleShape) => patch({ scaleShape })} />
      </div>
    </>
  );
}

/** What the TWAP's and the trailing stop's buttons share with the ticket's: the page's note, the button in its place, why it waits. */
type Bar = { note?: ReactNode; send?: ReactNode; busy: Busy; notYet: string | null };

/** Hyperliquid's TWAP: its total, its duration, its line — counted by the ticket as a market order done whole now. */
export function TwapForm({
  form,
  patch,
  setReduceOnly,
  coin,
  side,
  way,
  px,
  read,
  quote,
  line,
  twap,
  position,
  flips,
  flipLine,
  nothingToReduce,
  asking,
  consentBox,
  note,
  send,
  busy,
  notYet,
  planWaits = false,
  planOrder,
}: Bar & {
  form: TicketForm;
  patch: Patch;
  setReduceOnly: (reduceOnly: boolean) => void;
  /** The person's own rules hold the button, and the order as they ask it. */
  planWaits?: boolean;
  /** The order as the person's own rules ask it: a TWAP is asked as any other order. */
  planOrder: PlanOrder;
  coin: string;
  side: 'long' | 'short';
  way: 'long' | 'short' | 'reduce';
  px: Px;
  read: boolean;
  quote: OrderQuote | null;
  line: HonestLine | null;
  twap: TwapRequest | null;
  position: Position;
  flips: boolean;
  flipLine: string | null;
  nothingToReduce: boolean;
  asking: boolean;
  consentBox: ReactNode;
}) {
  const t = useTradeT();
  const base = coin.includes(':') ? coin.split(':')[1]! : coin;
  const twapSlices = form.twapMinutes * 2;
  const twapUsd = typed(form.twapUsd);
  return (
    <>
      <Field label={t('ticket.twap.total')} value={form.twapUsd} onChange={(twapUsd) => patch({ twapUsd })} unit="USDC" placeholder={t('ticket.twap.min', { min: String(TWAP_MIN_USD) })} />
      <div className={s.choice}>
        <span>{t('ticket.twap.over')}</span>
        <Seg label={t('ticket.twap.duration')} items={TWAP_MINUTE_CHOICES.map((m) => [m, short(t, m * 60)] as const)} value={form.twapMinutes as (typeof TWAP_MINUTE_CHOICES)[number]} onChange={(twapMinutes) => patch({ twapMinutes })} />
      </div>
      <div className={s.options}>
        <Check checked={form.twapRandom} onChange={(twapRandom) => patch({ twapRandom })}>
          {t('ticket.twap.randomize')}
        </Check>
        <Check checked={form.reduceOnly} onChange={setReduceOnly}>
          {t('ticket.reduceOnly')}
        </Check>
      </div>
      {quote && line && (
        <div className={s.honest} data-testid="twap-line">
          <span className={s.honestOne}>
            {`${quote.ticket.size} ${base} (${dollars(quote.ticket.notional)})`} <i aria-hidden="true">·</i>{' '}
            {t('ticket.honest.liq', { price: quote.ticket.liquidationPrice !== null ? px(quote.ticket.liquidationPrice) : line.riskKind === 'account' && read ? t('ticket.honest.liqNone') : '—' })} <i aria-hidden="true">·</i> {t('ticket.honest.cost', { fee: line.fee })}
          </span>
        </div>
      )}
      {quote?.ticket.problem === 'NOT_ENOUGH' && <p className={s.quiet}>{t('ticket.twap.short')}</p>}
      {quote?.roundTrip && !quote.roundTrip.ok && <p className={s.quiet}>{problemWords(quote.roundTrip.code, t)}</p>}
      <div className={s.honest}>
        <span>
          {twapUsd ? t('ticket.twap.every', { usd: dollars(twapUsd / twapSlices) }) : t('ticket.twap.slice')} <i aria-hidden="true">·</i> {t('ticket.rate.zero')}
        </span>
        <Info label={t('ticket.twap.about')} side="above" wide>
          {t('ticket.twap.aboutText', { min: String(TWAP_MIN_USD) })}
        </Info>
      </div>
      <div className={s.sendBar}>
        {twapUsd !== null && twapUsd < TWAP_MIN_USD && <p className={s.why}>{problemWords('TWAP_MINIMUM', t)}</p>}
        {nothingToReduce && <p className={s.why}>{problemWords(position ? 'SAME_SIDE' : 'NO_POSITION', t)}</p>}
        {flips && !nothingToReduce && (
          <p className={s.flip} role="note" data-testid="ticket-flip">
            {flipLine}
          </p>
        )}
        {note}
        {consentBox}
        {send ?? (
          <button
            type="button"
            className={`${s.act} ${side === 'long' ? s.actLong : s.actShort}`}
            disabled={busy !== null || !twap || twapUsd === null || twapUsd < TWAP_MIN_USD || asking || nothingToReduce || planWaits}
            onClick={() => twap && planLets(coin, side, planOrder) && void useTrading.getState().twap(twap).then((outcome) => planSent(coin, side, outcome?.ok === true))}
          >
            {busy === 'twap' ? t('ticket.starting') : (notYet ?? t('ticket.button.twap', { way, coin: coinWord(coin) }))}
          </button>
        )}
      </div>
    </>
  );
}

/** Hyperliquid's trailing stop on the position held: how far it trails, and from where. */
export function TrailingForm({ form, patch, coin, mid, position, trail, note, send, busy, notYet, honest }: Bar & { form: TicketForm; patch: Patch; coin: string; mid: number | null; position: Position; trail: TrailingRequest | null; honest?: ReactNode }) {
  const t = useTradeT();
  const base = coin.includes(':') ? coin.split(':')[1]! : coin;
  return (
    <>
      <p className={s.heldTerms} data-testid="trail-on">
        {position ? (
          <>
            <b>{t('ticket.trail.position', { side: position.size > 0 ? 'long' : 'short', size: String(Math.abs(position.size)), coin: base })}</b>{' '}
            <i aria-hidden="true">·</i> {t('ticket.trail.follows')}
          </>
        ) : (
          problemWords('NO_POSITION', t)
        )}
      </p>
      <Field label={t('ticket.trail.distance')} value={form.trailPct} onChange={(trailPct) => patch({ trailPct })} unit="%" />
      <div className={s.quick}>
        {[0.5, 1, 2, 5].map((p) => (
          <button key={p} type="button" className={s.mini} onClick={() => patch({ trailPct: String(p) })}>
            {p}%
          </button>
        ))}
      </div>
      <Field label={t('ticket.trail.from')} value={form.trailFrom} onChange={(trailFrom) => patch({ trailFrom })} placeholder={t('ticket.trail.now')} hint={distance(typed(form.trailFrom), mid)} />
      <div className={s.sendBar}>
        <div className={s.honest}>
          {honest ?? (
            <>
              <span>
                {t('ticket.trail.onHyperliquid')} <i aria-hidden="true">·</i> {t('ticket.rate.zero')}
              </span>
              <Info label={t('ticket.trail.about')} side="above">
                {t('ticket.trail.aboutText')}
              </Info>
            </>
          )}
        </div>
        {note}
        {send ?? (
          <button
            type="button"
            className={`${s.act} ${position && position.size < 0 ? s.actLong : s.actShort}`}
            disabled={busy !== null || !position || !trail}
            onClick={() => trail && void useTrading.getState().trailing(trail)}
          >
            {notYet ?? (position ? t('ticket.button.trail', { coin: coinWord(coin), side: position.size > 0 ? 'long' : 'short' }) : t('ticket.button.noPosition'))}
          </button>
        )}
      </div>
    </>
  );
}
