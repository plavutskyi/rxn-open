'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { askConnect } from '@/lib/connect';
import { keptMe, useMe } from '@/lib/points/me';
import { cents } from '@/lib/predictions/chance';
import { aggPaper } from '@/lib/predictions/held-agg';
import { keepNames, useAggHeld, useHeld, useSettled } from '@/lib/predictions/held-feed';
import { mineRows, type MineRow, type MineSums, type MineTotals } from '@/lib/predictions/held-mine';
import { usePredictions } from '@/lib/predictions/store';
import { useWindows } from '@/lib/window/store';
import { OUTCOME_BUY_FEE } from '@/lib/network';
import { Info } from '../Info';
import { PolyWalletDoor } from '../trading/door';
import { CashOut } from './mine/CashOut';
import { openRowEvent, useHoldWords, venuesOf } from './mine/rows';
import { shares as sharesText, signedPct, signedUsd, tone, usd } from './mine/format';
import { Paper } from './mine/Paper';
import { Settled } from './mine/Settled';
import { useSideName } from './sideName';
import m from './mine/mine.module.css';
import money from './money/money.module.css';

/** A desk's row: the event and side, shares, average, now, worth, result in dollars and per cent, and its one action. «Paper» on AGG's made-up money. */
export function DeskRow({ row, onCash }: { row: MineRow; onCash: () => void }) {
  const t = useT('predictMine');
  const why = useHoldWords();
  /* «Yes», «No», «Draw» in the page's language; a team's or a person's name as the venue gives it. */
  const named = useSideName(row.title);
  return (
    <div role="listitem" className={m.row} data-testid="mine-row">
      <button type="button" className={m.what} disabled={!row.eventId} onClick={() => openRowEvent(row)}>
        <b>{row.title}</b>
        <small>
          <span className={m.side}>{named(row.side)}</span> · {venuesOf(row)}
          {row.paper && <Paper />}
        </small>
      </button>
      <span className={m.num}>{sharesText(row.shares)}</span>
      <span className={`${m.num} ${m.dim}`}>{row.average !== null ? cents(row.average) : '—'}</span>
      <span className={m.num}>{row.price !== null ? cents(row.price) : '—'}</span>
      <span className={m.num}>{row.value !== null ? usd(row.value) : '—'}</span>
      <span className={`${m.result} ${m.num} ${tone(row.pnl, m.up, m.down)}`}>
        {row.pnl !== null ? signedUsd(row.pnl) : '—'}
        {row.pnlPct !== null && <small>{signedPct(row.pnlPct)}</small>}
      </span>
      <span className={m.act}>
        {row.hold === null ? (
          <button type="button" className={m.cash} onClick={onCash}>
            {t('cashOut')}
          </button>
        ) : (
          <span className={m.hold} data-testid="mine-hold">
            {t('hold')}
            <Info label={t('holdAbout')} align="end">
              {why(row)}
            </Info>
          </span>
        )}
      </span>
    </div>
  );
}

/** A phone's row: the title and its worth, then the side with its shares and prices, and the result; the row opens the sheet. */
export function PhoneRow({ row, onOpen }: { row: MineRow; onOpen: () => void }) {
  const t = useT('predictMine');
  const named = useSideName(row.title);
  return (
    <button type="button" className={m.phoneRow} onClick={onOpen} data-testid="mine-row">
      <b>{row.title}</b>
      <b className={`${m.end} ${m.num}`}>
        {row.paper && <Paper />}
        {row.value !== null ? usd(row.value) : '—'}
      </b>
      <small>
        {t('line', { side: named(row.side), shares: sharesText(row.shares), average: row.average !== null ? cents(row.average) : '—', now: row.price !== null ? cents(row.price) : '—' })}
      </small>
      <small className={`${m.end} ${m.num} ${tone(row.pnl, m.up, m.down)}`}>
        {row.pnl !== null ? signedUsd(row.pnl) : '—'}
        {row.pnlPct !== null ? ` · ${signedPct(row.pnlPct)}` : ''}
      </small>
      {row.hold !== null && <small className={m.holdLine}>{t('hold')}</small>}
    </button>
  );
}

/** Nothing held: an example row, marked «Example», and one way on — to an event, or to a wallet first. */
function Empty({ desk, connect }: { desk: boolean; connect: boolean }) {
  const t = useT('predictMine');
  const example: MineRow = {
    key: 'example',
    source: 'hl',
    title: t('empty.exampleTitle'),
    side: t('empty.exampleSide'),
    venues: ['hyperliquid'],
    eventId: null,
    shares: 20,
    average: 0.45,
    price: 0.52,
    value: 10.4,
    pnl: 1.4,
    pnlPct: 1.4 / 9,
    hold: null,
    paper: false,
    hl: null,
    agg: null,
  };
  return (
    <div className={m.empty} data-testid="mine-empty">
      <div className={m.example} aria-hidden="true" inert>
        <span className={m.tag}>{t('empty.example')}</span>
        <div className={m.table}>{desk ? <DeskRow row={example} onCash={() => undefined} /> : <PhoneRow row={example} onOpen={() => undefined} />}</div>
      </div>
      <p>{t('empty.line')}</p>
      {connect ? (
        <button type="button" className={m.go} onClick={() => askConnect()}>
          {t('empty.connect')}
        </button>
      ) : (
        <button type="button" className={m.go} onClick={() => usePredictions.getState().setView('trending')}>
          {t('empty.find')}
        </button>
      )}
    </div>
  );
}

/** One source's sum: what it is worth now and its result, under the source's name. */
function Sum({ totals, source, paper = false }: { totals: MineTotals; source: string; paper?: boolean }) {
  const t = useT('predictMine');
  return (
    <div className={m.sum} data-testid="mine-sum">
      <div>
        <span>{t('worth')}</span>
        <b className={m.num}>{usd(totals.value)}</b>
      </div>
      {totals.pnl !== null && (
        <div>
          <span>{t('result')}</span>
          <b className={`${m.num} ${tone(totals.pnl, m.up, m.down)}`}>
            {signedUsd(totals.pnl)}
            {totals.pnlPct !== null && <small>{signedPct(totals.pnlPct)}</small>}
          </b>
        </div>
      )}
      <p className={m.source}>
        {source}
        {paper && <Paper long />}
      </p>
    </div>
  );
}

/**
 * The sums, each source's apart and never one: Hyperliquid's after the sale's fees, AGG's at its price before any fee —
 * and AGG's made-up money on paper said so, never added to real dollars.
 */
export function Sums({ sums }: { sums: MineSums }) {
  const t = useT('predictMine');
  return (
    <div className={m.sums}>
      {sums.hl.count > 0 && <Sum totals={sums.hl} source={t('sum.hl')} />}
      {sums.agg.count > 0 && <Sum totals={sums.agg} source={t('sum.agg')} paper={sums.agg.paper} />}
    </div>
  );
}

/**
 * «Mine» (the clean tab): every prediction the person holds in one list — Hyperliquid's own and AGG's where they
 * signed in on Predictions — each with its side, shares, average and price now, worth and result in dollars and per cent,
 * a loss as plainly as a gain; «Cash out» sells 25 · 50 · 75 % or all of it, with what it brings and every fee before
 * anything is signed (`mine/CashOut.tsx`); a position no sale can take now is marked «Hold to result», with why, and no
 * button. What ended is a quiet list under it. Read from the address the person is known by here; no wallet is asked.
 * AGG's positions while AGG trades on paper (or its mode is not known) say «Paper», and their sum is apart.
 *
 * `top` — the place above the list for the predictions balance card, which another part of the tab draws.
 */
export function Mine({ top }: { top?: ReactNode } = {}) {
  const t = useT('predictMine');
  const desk = useWindows((st) => st.desk);
  const me = useMe((st) => st.address);
  const [kept, setKept] = useState<string | null>(null);
  useEffect(() => setKept(keptMe()), []);
  const address = me ?? kept;
  const { rows: held, failed } = useHeld(address);
  const { account: agg, read: aggRead } = useAggHeld(address);
  /* The names on screen are kept on this device: a settled outcome may be gone from the venue's list. */
  useEffect(() => {
    if (held) keepNames(held);
  }, [held]);
  const heldCoins = useMemo(() => (held ? new Set(held.map((h) => h.coin)) : null), [held]);
  const settledHl = useSettled(address, heldCoins);
  const paper = aggPaper(agg?.session ?? null);
  const { rows, settled: settledAgg, sums } = useMemo(() => mineRows(held ?? [], agg?.rows ?? [], paper, OUTCOME_BUY_FEE), [held, agg, paper]);
  /* The row whose cash out is open, as it was when opened: the sheet keeps it after a sale takes the row away. */
  const [cashing, setCashing] = useState<MineRow | null>(null);
  const live = cashing ? (rows.find((r) => r.key === cashing.key) ?? null) : null;

  /* A wallet is asked for only where the build has one to connect; else the one way on is an event. */
  if (!address) return <Empty desk={desk} connect={process.env.NEXT_PUBLIC_RXN_TRADING === 'on'} />;
  const settledCount = (settledHl?.length ?? 0) + settledAgg.length;
  if (held === null && rows.length === 0) {
    if (failed && aggRead) return <p className={m.note}>{t('unread')}</p>;
    return (
      <div className={m.mine} aria-busy="true">
        {top}
        <i className={m.wait} />
        <i className={m.wait} />
      </div>
    );
  }
  /* The person's own Polymarket wallet — where a sale's money lands — with its «Withdraw», where trading from it is on. */
  const wallet = PolyWalletDoor && agg?.session?.selfCustody && agg.session.trading ? <PolyWalletDoor wallet={address} classes={money} /> : null;
  if (rows.length === 0 && settledCount === 0) return <>{top}{wallet}<Empty desk={desk} connect={false} /></>;
  return (
    <section className={m.mine} aria-label={t('label')}>
      {top}
      {wallet}
      {rows.length > 0 && (
        <>
          <Sums sums={sums} />
          {desk ? (
            <div role="list" className={m.table} aria-label={t('count', { count: rows.length })}>
              <div className={m.head} aria-hidden="true">
                <span>{t('head.event')}</span>
                <span>{t('head.shares')}</span>
                <span>{t('head.average')}</span>
                <span>{t('head.now')}</span>
                <span>{t('head.value')}</span>
                <span>{t('head.result')}</span>
                <span />
              </div>
              {rows.map((row) => (
                <DeskRow key={row.key} row={row} onCash={() => setCashing(row)} />
              ))}
            </div>
          ) : (
            <div className={m.table} role="group" aria-label={t('count', { count: rows.length })}>
              {rows.map((row) => (
                <PhoneRow key={row.key} row={row} onOpen={() => setCashing(row)} />
              ))}
            </div>
          )}
        </>
      )}
      {/* Hyperliquid did not answer, again and again: what AGG holds is shown, and the page says the rest is unread. */}
      {held === null && failed && <p className={m.note}>{t('unread')}</p>}
      {rows.length === 0 && <Empty desk={desk} connect={false} />}
      {settledCount > 0 && <Settled hl={settledHl ?? []} agg={settledAgg} />}
      <CashOut row={cashing} live={live} address={address} session={agg?.session ?? null} desk={desk} onClose={() => setCashing(null)} />
    </section>
  );
}
