'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { betShares, hedgeFundingHour, hedgeLeastStake, hedgeOf } from '@/engine/hedge';
import { keptMe, useMe } from '@/lib/points/me';
import { readAgg } from '@/lib/portfolio/read';
import type { BetRow } from '@/lib/portfolio/view';
import { usePractice } from '@/lib/practice/store';
import { isAggEvent } from '@/lib/predictions/agg-event';
import { useAggStatus } from '@/lib/predictions/agg-feed';
import { aggModeOf, hedgeBasis, heldOnAgg, heldOnHip, perpHeld, type HedgeBasis, type PerpHeld } from '@/lib/predictions/event/hedge-basis';
import { useHeld } from '@/lib/predictions/held-feed';
import type { PredictionEvent, PredictionMarket } from '@/lib/predictions/hip4';
import { hedgeLink, hedgeSubjectOf, PERP_HELD_EVERY_MS, readPerpAccount, type HedgeSubject } from '@/lib/predictions/perp';
import { readVol, useRadar } from '@/lib/predictions/radar-feed';
import { mergedTop, usePredictions } from '@/lib/predictions/store';
import { useMarket } from '@/lib/market/store';
import { PREDICTIONS, TRADING } from '@/lib/network';
import { Info } from '../../Info';
import { useNow } from '../parts';
import { useSideName } from '../sideName';
import e from './event.module.css';

/**
 * The stake a hedge is sized for, before the person types one, where buying is open and nothing is held yet: $25 on
 * Hyperliquid, $10 through AGG — or the least stake whose perp is an order Hyperliquid takes, where that is more
 * (`hedgeLeastStake`). The ticket keeps what is typed in it to itself.
 */
const STAKE = { hip: '25', agg: '10' } as const;

/**
 * «Hedge with a perp», where the event follows a perp of Hyperliquid (`hedgeSubjectOf`) — and only against a
 * real bet (`hedgeBasis`): the shares the person holds on this outcome, or, while buying is open here, the stake they type
 * on the ticket's side. Never in Demo, never for an AGG event unless AGG is live, never in a build whose ticket cannot open
 * the perp — and never while the person already holds that perp, or before their account is read: an order there would
 * join the position in its own margin mode. For that bet, the perp against it from the engine (`engine/hedge.ts`) — side,
 * size, margin, the most it can lose, what part of the bet's move it offsets and up to what move — before anything opens;
 * then the terminal's ticket, filled from its link with the market, the side, the margin, the leverage and isolated
 * margin, where the person reviews it with its fees, funding and liquidation. The card stands only where its perp is an
 * order Hyperliquid takes (at least its least order): a bet too small for one has no card, never a «too small» in its
 * place; a stake typed under it offers the least that works in one tap.
 */
export function Hedge({ event, market, phone }: { event: PredictionEvent; market: PredictionMarket; phone: boolean }) {
  const subject = useMemo(() => hedgeSubjectOf(event, market), [event, market]);
  /* A build whose terminal cannot open a perp reads nothing for a hedge. */
  return subject && TRADING ? <HedgeGate subject={subject} event={event} market={market} phone={phone} /> : null;
}

/** The AGG account's rows for the address known here, read while `address` is set; empty until read, and for none. */
function useAggHeld(address: string | null): readonly BetRow[] {
  const [rows, setRows] = useState<readonly BetRow[]>([]);
  useEffect(() => {
    setRows([]);
    if (!address) return;
    let gone = false;
    void readAgg(address).then((a) => !gone && a && setRows(a.positions));
    return () => {
      gone = true;
    };
  }, [address]);
  return rows;
}

/**
 * Whether the person holds the hedge's perp, read from their account while `address` is set and again every
 * `PERP_HELD_EVERY_MS` while the page is in sight — a position opened meanwhile, in this tab or another, hides the card.
 * `unknown` until read, without an address, and after a failed read.
 */
function usePerpHeld(address: string | null, coin: string): PerpHeld {
  const [held, setHeld] = useState<PerpHeld>('unknown');
  useEffect(() => {
    setHeld('unknown');
    if (!address) return;
    let gone = false;
    const read = () => {
      if (document.visibilityState === 'hidden') return;
      void readPerpAccount(address, coin).then((body) => !gone && setHeld(perpHeld(body, coin)));
    };
    read();
    const again = setInterval(read, PERP_HELD_EVERY_MS);
    const back = () => document.visibilityState === 'visible' && read();
    document.addEventListener('visibilitychange', back);
    return () => {
      gone = true;
      clearInterval(again);
      document.removeEventListener('visibilitychange', back);
    };
  }, [address, coin]);
  return held;
}

function HedgeGate({ subject, event, market, phone }: { subject: HedgeSubject; event: PredictionEvent; market: PredictionMarket; phone: boolean }) {
  const practice = usePractice((st) => st.on);
  const side = usePredictions((st) => st.side);
  const status = useAggStatus((st) => st.status);
  const me = useMe((st) => st.address);
  const [kept, setKept] = useState<string | null>(null);
  useEffect(() => setKept(keptMe()), []);
  const agg = isAggEvent(event);
  const aggMode = aggModeOf(status);
  /* Read the person's shares only where a hedge could stand: not in Demo, and on AGG only while it is live. */
  const address = practice || (agg && aggMode !== 'live') ? null : (me ?? kept);
  const { rows } = useHeld(agg ? null : address);
  const aggRows = useAggHeld(agg ? address : null);
  const held = agg ? heldOnAgg(aggRows, event, market) : heldOnHip(rows, market);
  const perp = usePerpHeld(address, subject.coin);
  const basis = hedgeBasis({ agg, aggMode, aggTrading: status?.trading === true, practice, perpsTrade: TRADING, hipBuys: PREDICTIONS === 'trade', held, side, perp });
  return basis ? <HedgeCard subject={subject} market={market} basis={basis} start={agg ? STAKE.agg : STAKE.hip} phone={phone} /> : null;
}

const percent = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;

function HedgeCard({ subject, market, basis, start, phone }: { subject: HedgeSubject; market: PredictionMarket; basis: HedgeBasis; start: string; phone: boolean }) {
  const t = useT('predictEvent');
  const f = useFormat();
  const now = useNow(30_000);
  /* «Yes», «No» in the page's language, as the ticket says them. */
  const named = useSideName();
  const tops = usePredictions((st) => st.tops);
  const asset = useMarket((st) => st.known[subject.coin] ?? null);
  const price = useMarket((st) => st.ctx[subject.coin]?.markPx ?? st.mids[subject.coin] ?? null);
  const rate = useMarket((st) => st.ctx[subject.coin]?.funding ?? null);
  const vol = useRadar((st) => st.vols[subject.coin]?.vol ?? null);
  const [stake, setStake] = useState(start);
  /* A stake the person typed: only then is a sum under the least that works kept on screen, with the least offered. */
  const [typed, setTyped] = useState(false);
  useEffect(() => void readVol(subject.coin), [subject.coin]);

  const top = mergedTop(tops, market);
  /*
   * A share of the side at its price to buy now: Yes at its ask; No at one less Yes's bid — the one book's two faces. The
   * higher of a side's two prices, so what the shares can still win, and so the perp's ceiling, is never overstated.
   */
  const buy = basis.side === 0 ? top.ask : top.bid !== null ? Math.round((1 - top.bid) * 100_000) / 100_000 : null;
  if (!asset || !price || vol === null || buy === null || !(buy > 0 && buy < 1)) return null;
  const bet = { kind: subject.kind, side: basis.side === 0 ? ('yes' as const) : ('no' as const), price: buy };
  const perp = { price, vol, szDecimals: asset.szDecimals, maxLeverage: asset.maxLeverage };
  const msLeft = subject.closesAt - now;
  /* The least stake whose perp Hyperliquid takes: the stake starts there where the usual one is too small. */
  const least = basis.kind === 'ticket' ? hedgeLeastStake({ bet, perp, level: subject.level, msLeft }) : null;
  const shown = typed ? stake : String(least !== null ? Math.max(Number(start), least) : start);
  const amount = Number(shown.replace(',', '.'));
  const shares = basis.kind === 'held' ? basis.shares : betShares(amount, buy);
  const result = hedgeOf({ bet: { ...bet, shares }, perp, level: subject.level, msLeft });
  if (!result.ok && result.why === 'level') return null;
  /* No working order, no card: the shares held, or a bet no quick sum makes hedgeable, are too small for a perp. */
  if (!result.ok && result.why === 'small' && (basis.kind === 'held' || least === null || !typed)) return null;
  const coin = subject.coin.replace(/^[a-z0-9]+:/, '');
  const chosen = named(basis.side === 0 ? market.yes.label : market.no.label);
  const hedge = result.ok ? result.hedge : null;
  const usd = (n: number) => f.usd(n, { maximumFractionDigits: n >= 100 ? 0 : 2 });
  const cover = hedge ? (hedge.cover >= 0.995 ? 1 : hedge.cover) : 0;
  /* This hour's funding on the hedge, on sight beside its liquidation: under a cent said as such, never «$0.00». */
  const funding = hedge && rate !== null ? hedgeFundingHour(hedge, rate) : null;
  const fundingUsd = funding === null ? null : Math.abs(funding) < 0.01 ? `<${f.usd(0.01, { maximumFractionDigits: 2 })}` : f.usd(Math.abs(funding), { maximumFractionDigits: 2 });
  return (
    <section className={`${e.hedge} ${phone ? e.hedgePhone : ''}`} aria-label={t('hedge.title')} data-event-hedge="" data-hedge-basis={basis.kind}>
      <span className={e.hedgeHead}>
        {t('hedge.title')}
        <Info label={t('hedge.title')} align={phone ? 'start' : 'end'}>
          {t('hedge.info', { coin })}
        </Info>
      </span>
      {basis.kind === 'held' ? (
        <p className={e.basis}>{t('hedge.held', { shares: f.number(basis.shares, { maximumFractionDigits: 2 }), side: chosen, usd: usd(basis.shares * buy) })}</p>
      ) : (
        <label className={e.stake}>
          <span>{t('hedge.stake')}</span>
          <span className={e.money}>
            $
            <input
              inputMode="decimal"
              value={shown}
              onChange={(ev) => {
                setTyped(true);
                setStake(ev.target.value);
              }}
              aria-invalid={!(amount > 0) || (!result.ok && result.why === 'small')}
              aria-label={t('hedge.stake')}
            />
          </span>
          <span>{t('hedge.on', { side: chosen })}</span>
        </label>
      )}
      {!result.ok && result.why === 'time' ? (
        <p className={e.quiet}>{t('hedge.time')}</p>
      ) : !result.ok && result.why === 'small' && least !== null ? (
        /* A stake typed under the least that works: that least, in one tap — never a «too small» left standing. */
        <button type="button" className={e.go} onClick={() => setStake(String(least))}>
          {t('hedge.from', { usd: usd(least) })}
        </button>
      ) : (
        <>
          <div className={e.figure}>
            <span className={e.figureWords}>
              <b className={`${e.size} ${hedge ? (hedge.side === 'short' ? e.short : e.long) : ''}`}>{hedge ? t('hedge.size', { side: hedge.side, size: f.number(hedge.size, { maximumFractionDigits: asset.szDecimals }), coin }) : '—'}</b>
              <span className={e.worth}>{hedge ? t('hedge.worth', { usd: usd(hedge.notional), margin: usd(hedge.margin), leverage: String(hedge.leverage) }) : '—'}</span>
            </span>
            {hedge ? (
              <a className={e.go} href={hedgeLink({ coin: subject.coin, side: hedge.side, margin: hedge.margin, leverage: hedge.leverage })}>
                {t('hedge.open')}
              </a>
            ) : (
              <span className={e.go} aria-disabled="true">
                {t('hedge.open')}
              </span>
            )}
          </div>
          {hedge && (
            <>
              <dl className={e.hedgeFacts}>
                <div>
                  <dt>{t('hedge.loss')}</dt>
                  <dd className={e.short}>{usd(hedge.maxLoss)}</dd>
                </div>
                <div>
                  <dt>{t('hedge.cover')}</dt>
                  <dd>{t('hedge.coverValue', { pct: percent(cover) })}</dd>
                </div>
                <div>
                  <dt>{t('hedge.range')}</dt>
                  <dd>{t('hedge.rangeValue', { dir: hedge.side === 'short' ? 'up' : 'down', pct: percent(hedge.liqMove, 1), coin })}</dd>
                </div>
                {funding !== null && fundingUsd !== null && (
                  <div>
                    <dt>{t('hedge.funding')}</dt>
                    <dd className={funding > 0 ? e.short : undefined}>{t('hedge.fundingValue', { dir: funding > 0 ? 'pay' : 'get', usd: fundingUsd })}</dd>
                  </div>
                )}
              </dl>
              <p className={e.quiet}>{t('hedge.worst', { coin, margin: usd(hedge.maxLoss), bet: usd(hedge.value), both: usd(hedge.worstBoth) })}</p>
            </>
          )}
        </>
      )}
    </section>
  );
}
