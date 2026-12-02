'use client';

import { useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { DESK, labelOf, SCREEN, TABS, TICKER_LABEL, type Tab } from '@/lib/landing';
import type { MiniState } from '@/lib/landing-predictions';
import { TERMINAL_PATH } from '@/lib/route';
import h from './home.module.css';

/**
 * The front page's live parts as the server draws them (the landing 3): every frame takes its figures or null, and with
 * null keeps its place and its words, with the figures' room empty — so nothing moves when the live code (`live.tsx`)
 * brings them in once the browser is idle. Figures are written as the terminal writes them (`lib/market/hyperliquid.ts`),
 * by the live code; here only where they stand.
 */

const dim = 'rgba(238,241,255,.55)';
const line = '1px solid rgba(238,241,255,.07)';

/** An empty figure's room: the width of a figure, unseen. */
function Blank({ w = '6ch' }: { w?: string }) {
  return <span aria-hidden="true" style={{ display: 'inline-block', width: w, height: '1em', borderRadius: '4px', background: 'rgba(238,241,255,.06)', verticalAlign: 'middle' }} />;
}

/** Dollars as the terminal writes them in every language (`$25`), beside its prices (`78,096.5`). */
const USD0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/* ----------------------------------------------------------------- the ticker -- */

export type TickerItem = Readonly<{ coin: string; label: string; price: string; change: string | null; up: boolean }>;

/**
 * The strip of markets under the hero; twice, so it runs without a seam. Before its prices come it is never an empty band
 *: each market's label and its name in the page's language, the names dim where the prices will stand.
 */
export function TickerFrame({ items }: { items: readonly TickerItem[] | null }) {
  const t = useT('landing');
  const list: readonly TickerItem[] = items ?? SCREEN.map(([coin, , key]) => ({ coin, label: labelOf(coin, TICKER_LABEL[coin]), price: t(`screener.names.${key}`), change: null, up: true }));
  const half = (copy: number) => (
    <div style={{ display: 'flex', gap: '48px', paddingRight: '48px', minHeight: '21px' }} aria-hidden={copy === 1 ? true : undefined}>
      {list.map((m) => (
        <span key={m.coin} style={{ display: 'flex', gap: '10px', whiteSpace: 'nowrap' }}>
          <b>{m.label}</b>
          <span style={items ? undefined : { color: dim, fontFamily: 'var(--font-ui), system-ui, sans-serif' }}>{m.price}</span>
          {m.change && <span className={m.up ? h.up : h.dn}>{m.change}</span>}
        </span>
      ))}
    </div>
  );
  return (
    <div className={h.marq} role="region" aria-label={t('ticker.label')} style={{ borderBlock: '1px solid rgba(238,241,255,.08)', background: '#0b0a14', padding: '16px 0' }}>
      <div className={`${h['marq-track']} ${h.mono}`} style={{ fontSize: '14px' }}>
        {half(0)}
        {half(1)}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- the screener -- */

export type BoardRow = Readonly<{ coin: string; name: string; symbol: string; kind: string; tab: Tab | null; price: string; change: string | null; up: boolean; volume: string; funding: string }>;

/** The four counts: all markets, then stocks, crypto and the rest — the three add up to the first. */
export type BoardCounts = readonly [all: number, stocks: number, crypto: number, other: number];

/** The live counts beside the screener's words. */
export function CountsFrame({ counts }: { counts: BoardCounts | null }) {
  const t = useT('landing');
  const f = useFormat();
  const keys = ['all', 'stocks', 'crypto', 'other'] as const;
  return (
    <div className={h.stats}>
      {keys.map((key, i) => (
        <div key={key} className={h.stat}>
          <div className={`${h.dsp} ${h.num} ${h.fig}`}>{counts ? f.number(counts[i]!) : <Blank w="2.2ch" />}</div>
          <div className={h.small}>{t(`screener.counts.${key}`, { n: counts ? counts[i]! : 0 })}</div>
        </div>
      ))}
    </div>
  );
}

/** The screener's table with its tabs: a tab picks the kind, the rows are the live ones of that kind. */
export function BoardFrame({ rows, byTab }: { rows: readonly BoardRow[] | null; byTab?: Readonly<Record<Tab, readonly BoardRow[]>> | null }) {
  const t = useT('landing');
  // The list in the page's language.
  const to = useHref();
  const [tab, setTab] = useState<Tab>('all');
  const shown = (tab === 'all' ? rows : byTab?.[tab]) ?? null;
  const arrow = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17L17 7M8 7h9v9" />
    </svg>
  );
  return (
    <div className={`${h.card} ${h.rv2}`} style={{ overflow: 'hidden' }}>
      <div role="group" aria-label={t('screener.kinds')} className={h.chips} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', padding: '18px 20px' }}>
        {TABS.map((key) => (
          <button key={key} type="button" className={key === tab ? `${h.tab} ${h.on}` : h.tab} aria-pressed={key === tab} onClick={() => setTab(key)}>
            {t(`screener.tabs.${key}`)}
          </button>
        ))}
      </div>
      <div role="table" aria-label={t('screener.label')}>
        <div role="row" className={`${h.mrow} ${h.small}`} style={{ paddingBlock: '10px', color: dim }}>
          <span role="columnheader">{t('screener.market')}</span>
          <span role="columnheader" style={{ textAlign: 'right' }}>
            {t('screener.price')}
          </span>
          <span role="columnheader" style={{ textAlign: 'right' }}>
            {t('screener.change')}
          </span>
          <span role="columnheader" className={h['hide-s']} style={{ textAlign: 'right' }}>
            {t('screener.volume')}
          </span>
          <span role="columnheader" className={h['hide-m']} style={{ textAlign: 'right' }}>
            {t('screener.funding')}
          </span>
        </div>
        {Array.from({ length: 8 }, (_, i) => {
          const r = shown?.[i] ?? null;
          if (shown && !r) return null;
          return r ? (
            <a key={r.coin} role="row" className={h.mrow} href={`/trade?market=${encodeURIComponent(r.coin)}`}>
              <span role="cell" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <b style={{ fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</b>
                <span className={`${h.small} ${h.mono}`}>
                  {r.symbol} · {r.kind}
                </span>
              </span>
              <span role="cell" className={h.mono} style={{ textAlign: 'right' }}>
                {r.price}
              </span>
              <span role="cell" className={`${h.mono} ${r.up ? h.up : h.dn}`} style={{ textAlign: 'right' }}>
                {r.change ?? '—'}
              </span>
              <span role="cell" className={`${h.mono} ${h['hide-s']}`} style={{ textAlign: 'right' }}>
                {r.volume}
              </span>
              <span role="cell" className={`${h.mono} ${h['hide-m']}`} style={{ textAlign: 'right', color: 'rgba(238,241,255,.72)' }}>
                {r.funding}
              </span>
            </a>
          ) : (
            <div key={i} role="row" className={h.mrow} aria-hidden="true" style={{ minHeight: '65px' }}>
              <span>
                <Blank w="9ch" />
              </span>
              <span style={{ textAlign: 'right' }}>
                <Blank />
              </span>
              <span style={{ textAlign: 'right' }}>
                <Blank w="5ch" />
              </span>
              <span className={h['hide-s']} style={{ textAlign: 'right' }}>
                <Blank w="5ch" />
              </span>
              <span className={h['hide-m']} style={{ textAlign: 'right' }}>
                <Blank w="7ch" />
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '16px 20px', borderTop: line }}>
        <span className={h.small} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className={rows ? h.dot : `${h.dot} ${h.off}`} />
          {rows ? t('markets.live') : t('screener.loading')}
        </span>
        <a className={h.lnk} href={to('/markets')}>
          {t('markets.seeAll')} {arrow}
        </a>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- size from risk -- */

export type RiskQuote = Readonly<{ size: string; stop: string }>;

/** The tools' card «Size from risk»: pick a risk, the ticket's size for it at the Guard on the live price. */
export function RiskFrame({ quote }: { quote: ((risk: number) => RiskQuote | null) | null }) {
  const t = useT('landing');
  const [risk, setRisk] = useState<number>(DESK.risk);
  const q = quote?.(risk) ?? null;
  return (
    <>
      <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
        {DESK.risks.map((r) => {
          const on = r === risk;
          return (
            <button
              key={r}
              type="button"
              aria-pressed={on}
              onClick={() => setRisk(r)}
              className={h.mono}
              style={{ flex: 1, textAlign: 'center', padding: '10px 0', borderRadius: '10px', fontSize: '13px', cursor: 'pointer', color: on ? '#ffb23f' : '#eef1ff', fontWeight: on ? 600 : 400, border: on ? '1px solid #ff8a47' : '1px solid rgba(238,241,255,.12)', background: on ? 'rgba(255,104,28,.12)' : 'transparent' }}
            >
              {USD0.format(r)}
            </button>
          );
        })}
      </div>
      <div className={`${h.mono} ${h.small}`} style={{ display: 'flex', justifyContent: 'space-between' }} aria-live="polite">
        <span>{q ? t('tools.risk.result', { size: `${q.size} ${DESK.coin}` }) : <Blank w="10ch" />}</span>
        <span>{q ? t('tools.risk.stop', { stop: q.stop }) : <Blank w="9ch" />}</span>
      </div>
    </>
  );
}

/* ----------------------------------------------------------------- predictions -- */

/**
 * The Predictions card's live event: the event's title and its two likeliest lines with their chance, each a
 * bar — from the tab's own read (`live-predictions.tsx`); never «100%» for a side that can still lose, nor «0%». While the read is under way it says so; with nothing to show
 * (the venue down, no event with a price) it says that, in a line — never an empty card. The card's link stays under it.
 */
export function PredictionsFrame({ state }: { state: MiniState }) {
  const t = useT('landing');
  const f = useFormat();
  const to = useHref();
  if (state.kind !== 'event') {
    return (
      <p className={h.small} style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0, color: dim }} aria-live="polite">
        <span className={`${h.dot} ${h.off}`} />
        {state.kind === 'loading' ? t('predictions.loading') : t('predictions.none')}
      </p>
    );
  }
  const { event } = state;
  return (
    <a href={to(`${TERMINAL_PATH}?tab=predictions&event=${encodeURIComponent(event.id)}`)} style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', borderRadius: '12px', color: '#eef1ff', textDecoration: 'none', background: 'rgba(134,225,255,.05)', boxShadow: 'inset 0 0 0 1px rgba(134,225,255,.14)' }}>
      <span className={h.small} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span className={h.dot} />
        {t('predictions.live')}
      </span>
      <b style={{ fontSize: '15px', lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{event.title}</b>
      {event.outcomes.map((o, i) => (
        <span key={o.label} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '14px' }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label}</span>
            <b className={h.mono}>{o.p > 0.99 ? `>${f.percent(0.99)}` : o.p < 0.01 ? `<${f.percent(0.01)}` : f.percent(o.p, { maximumFractionDigits: 0 })}</b>
          </span>
          <span aria-hidden="true" style={{ height: '4px', borderRadius: '4px', background: 'rgba(238,241,255,.08)', overflow: 'hidden' }}>
            <span style={{ display: 'block', width: `${Math.round(o.p * 100)}%`, height: '100%', borderRadius: '4px', background: i === 0 ? '#86e1ff' : 'rgba(134,225,255,.4)' }} />
          </span>
        </span>
      ))}
    </a>
  );
}
