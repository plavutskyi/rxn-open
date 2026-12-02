'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { dexOf, formatFunding, formatPct, formatPrice, formatUsdCompact, oracleOf } from '@/lib/market/hyperliquid';
import { useFavourites } from '@/lib/market/favourites';
import { venueOf } from '@/lib/market/names';
import { opensSearch } from '@/lib/market/picker';
import { useDay, useDelisted, useLastPrice, useMarket } from '@/lib/market/store';
import { useVolatility1h } from '@/lib/market/vol1h';
import { PREDICTIONS, SPOT_PAGE } from '@/lib/network';
import { useT } from '@/i18n/client';
import { useSection } from '@/lib/section';
import { formatBasisPct, formatBps } from '@/lib/spot/basis';
import { useSpotPageOpen } from '@/lib/spot/page-open';
import { useHasSpot, useSpotPair, useSpotShown } from '@/lib/spot/store';
import { NextFunding } from '../Brief';
import { Info } from '../Info';
import { AssistantButtonDoor } from '../ai/door';
import { KindTabs } from '../kind/KindTabs';
import { AlertBell } from '../pwa/AlertBell';
import { StreamDoor } from '../trading/door';
import { BasisNote, basisTone, spotPrice, useSpotQuote } from '../spot/Spot';
import { MarketSearch } from './MarketSearch';
import { DayPlanPill } from './DayPlanPill';
import { CapFigure, MeasureSwitch, useMeasure } from './Measure';
import { ThemePicker } from './ThemePicker';
import { MarketTitle, useTitle, VenuePicker } from './Venues';
import s from './desk.module.css';

/** Shown only while the line to the venue is down: the prices on screen are not moving. */
export function Offline() {
  const status = useMarket((st) => st.status);
  if (status === 'live' || status === 'connecting') return null;
  return <span className={s.offline} role="status" aria-label="Reconnecting" title="Reconnecting" />;
}

/**
 * The perp's spot in the header: its price and day, and the basis in bps and percent with its «i» — amber while
 * the basis runs away from its usual. Nothing for a perp with no spot on Hyperliquid, and nothing until the person turns
 * «Spot & basis» on in the layout menu: a trader's figures, not the first screen's.
 */
function SpotStats() {
  const t = useT('chrome');
  const quote = useSpotQuote();
  const shown = useSpotShown((st) => st.on);
  if (!quote || !shown) return null;
  const live = quote.live;
  const tone = basisTone(live);
  return (
    <>
      <div className={s.statSpot}>
        <dt>{t('row.spot')}</dt>
        <dd>
          {spotPrice(quote)}
          {quote.change !== null && <span className={`${s.statChange} ${quote.change < 0 ? s.down : s.up}`}>{formatPct(quote.change)}</span>}
        </dd>
      </div>
      <div className={s.statBasis}>
        <dt>
          {t('row.basis')}{' '}
          <Info label={t('row.aboutBasis')} side="under" wide>
            <BasisNote pair={quote.pair} />
            {live && (
              <>
                <br />
                {t('row.basisNow', { bps: formatBps(live.basis.bps) })}
              </>
            )}
          </Info>
        </dt>
        <dd className={tone === 'alert' ? s.basisAlert : tone === 'down' ? s.down : tone === 'up' ? s.up : ''}>
          {live ? formatBasisPct(live.basis.pct) : '—'}
        </dd>
      </div>
    </>
  );
}

/** The day's move in the market's own price: «+1,240.5», «−0.0123» — the same steps the price is written in. */
function moveOf(price: number, change: number, szDecimals: number): string {
  const prev = price / (1 + change / 100);
  const move = price - prev;
  return `${move < 0 ? '−' : '+'}${formatPrice(Math.abs(move), szDecimals)}`;
}

/**
 * The oracle's price of the chosen market, as the venue gives it: the price its funding and mark follow — none where the
 * venue gives none (never the mark under the oracle's name).
 */
function useOracle(coin: string): number | null {
  return useMarket((st) => oracleOf(st.ctx[coin]));
}

/** A companion window goes to the perp the other window stands on — one the venue lists, or it stays where it is. */
const followPerp = (perp: string) => {
  if (useMarket.getState().known[perp]) useMarket.getState().select(perp);
};

/**
 * The desk's market row, under RXN's one bar: the market — its logo and the name a person knows, the venue
 * switch where several venues list it — its price, move, volume and funding, the layout, the alerts and the
 * search. Every block follows the market picked here. The figures as the leading terminals keep them in one line: the
 * day's move in price and percent, the oracle, the volume, the open interest and the funding with the time to its next
 * payment — words only in the heads, the rest behind «i». As the screen narrows, the day's figures give way one by one.
 * Ctrl+K (⌘K on a Mac) or «/» opens the search from anywhere on the desk, as on Hyperliquid and CoinGlass.
 * With «Spot & basis» on, a perp with a spot shows both after its funding; the row then gives way sooner
 * (`data-spot`). On Predictions the row is not drawn: the tab trades no perp, and its own list picks what it shows.
 * Where the deployment serves rxn.gg/spot, the row ends with Perpetuals · Spot (`components/kind`): the same two tabs the
 * spot page carries at the same place — the way to this market's spot, and to a window of its own for it.
 */
export function Header({ layout }: { layout: ReactNode }) {
  const t = useT('chrome');
  const predictions = useSection((st) => st.section === 'predictions') && PREDICTIONS !== 'off';
  const coin = useMarket((st) => st.coin);
  const day = useDay();
  // A market its venue delisted while the page is open: its last price grey with «Delisted — last price», no figure of its last day.
  const gone = useDelisted(coin);
  const last = useLastPrice(coin);
  const spot = useHasSpot();
  const { name, title } = useTitle(coin);
  const dexList = useMarket((st) => st.dexList);
  const tDesk = useT('desk');
  const oracle = useOracle(coin);
  const vol1h = useVolatility1h(coin);
  const starred = useFavourites((st) => st.coins.has(coin));
  // The market's hint names its venue in words, never its code: «Crude oil (WTI) — CL on XYZ», «BTC-USD — BTC on Hyperliquid».
  const hint = tDesk('markets.marketHint', { name, coin: title.ticker, venue: venueOf(dexOf(coin), dexList) });
  const [searching, setSearching] = useState(false);
  const { cap } = useMeasure(coin);
  /* The spot's own page, where this deployment serves it: asked once a visit, shown unless the page says it is off. */
  const spotPage = useSpotPageOpen(SPOT_PAGE);
  const pair = useSpotPair(coin);
  // The market search belongs to the perp: it closes as Predictions opens, and does not come back with Trade.
  useEffect(() => {
    if (predictions) setSearching(false);
  }, [predictions]);
  const [left, setLeft] = useState<number | undefined>(undefined);
  const marketButton = useRef<HTMLButtonElement>(null);

  const openSearch = () => {
    setLeft(marketButton.current?.getBoundingClientRect().left);
    setSearching(true);
  };
  // The search from the keyboard: Ctrl+K / ⌘K anywhere, «/» outside a field — never over a dialog already open.
  const open = useRef(openSearch);
  open.current = openSearch;
  useEffect(() => {
    if (predictions) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing = Boolean(target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)));
      const overDialog = Boolean(document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]'));
      const press = { key: event.key, code: event.code, ctrl: event.ctrlKey, meta: event.metaKey, alt: event.altKey, shift: event.shiftKey, repeat: event.repeat, typing, overDialog };
      if (!opensSearch(press)) return;
      event.preventDefault();
      open.current();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [predictions]);

  if (predictions) return null;
  return (
    /* `data-desk-header`: where the X cards read the market and its figures (`apps/rxn-cards/src/screen.mjs`) — the page's
       only `<header>` is the site's bar. */
    <div className={s.header} data-desk-header="" data-spot={spot || undefined} data-kind={spotPage !== false || undefined}>
      <div className={s.marketWrap}>
        <button
          type="button"
          className={`${s.starBtn} ${starred ? s.starBtnOn : ''}`}
          aria-pressed={starred}
          aria-label={tDesk(starred ? 'favBar.unstar' : 'favBar.star', { coin: title.ticker })}
          title={tDesk(starred ? 'favBar.unstar' : 'favBar.star', { coin: title.ticker })}
          onClick={() => useFavourites.getState().toggle(coin)}
        >
          {starred ? '★' : '☆'}
        </button>
        <button ref={marketButton} type="button" className={s.market} onClick={openSearch} aria-haspopup="dialog" aria-label={t('row.market', { name })} title={hint} data-coin={coin}>
          <MarketTitle coin={coin} />
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
        <VenuePicker coin={coin} />
      </div>
      <div className={s.quote} data-measure={cap ? 'cap' : 'price'}>
        {gone ? (
          <span className={`${s.price} ${s.gone}`} title={tDesk('delisted.note')} data-testid="market-delisted">
            {last ? formatPrice(last.price, last.szDecimals) : tDesk('delisted.mark')}
            {last && <small className={s.goneWord}>{tDesk('delisted.last')}</small>}
          </span>
        ) : cap ? (
          <CapFigure coin={coin} price={day?.price ?? null} />
        ) : (
          <span className={s.price}>{day ? formatPrice(day.price, day.asset.szDecimals) : '—'}</span>
        )}
        {cap && day && <span className={s.capPrice}>{formatPrice(day.price, day.asset.szDecimals)}</span>}
        {day?.change != null && (
          <span className={`${s.change} ${day.change < 0 ? s.down : s.up}`}>
            <span className={s.move}>{moveOf(day.price, day.change, day.asset.szDecimals)}</span>
            {formatPct(day.change)}
          </span>
        )}
        <Offline />
        <MeasureSwitch />
      </div>
      <dl className={s.stats}>
        <div className={s.statOracle} title={tDesk(dexOf(coin) ? 'head.oracleDeployer' : 'head.oracleHyperliquid')}>
          <dt>{tDesk('head.oracle')}</dt>
          <dd>{oracle !== null && day && !gone ? formatPrice(oracle, day.asset.szDecimals) : '—'}</dd>
        </div>
        <div className={s.statVolume}>
          <dt>{t('row.volume')}</dt>
          <dd>{day ? formatUsdCompact(day.volume) : '—'}</dd>
        </div>
        <div className={s.statOi}>
          <dt>{t('row.openInterest')}</dt>
          <dd>{day ? formatUsdCompact(day.openInterest) : '—'}</dd>
        </div>
        <div
          className={s.statVol1h}
          title={vol1h ? tDesk('head.vol1hHint', { range: `${vol1h.rangePct.toFixed(2)}%` }) : tDesk('head.vol1h')}
          data-testid="header-vol-1h"
        >
          <dt>{tDesk('head.vol1h')}</dt>
          <dd className={vol1h && vol1h.pct >= 1.5 ? s.basisAlert : ''}>{vol1h ? `±${vol1h.pct.toFixed(2)}%` : '—'}</dd>
        </div>
        <div className={s.statFunding}>
          <dt>
            {t('row.funding')} {t('row.perHour')}{' '}
            <Info label={t('row.aboutFunding')} side="under" align="end">
              {t('row.fundingNote')}
              <br />
              {t('row.nextPayment')} <NextFunding />
            </Info>
          </dt>
          <dd>
            <span className={day ? (day.funding < 0 ? s.down : s.up) : ''}>{day ? formatFunding(day.funding) : '—'}</span>
            <span className={s.countdown} title={t('row.nextPayment')}>
              <NextFunding />
            </span>
          </dd>
        </div>
        <SpotStats />
      </dl>
      <div className={s.right}>
        {AssistantButtonDoor && <AssistantButtonDoor place="desk" />}
        <DayPlanPill />
        <ThemePicker />
        {layout}
        {StreamDoor && <StreamDoor />}
        <AlertBell />
        <button type="button" className={s.iconButton} aria-label={t('row.search')} aria-keyshortcuts="Control+K Meta+K /" title={`${t('row.search')} · Ctrl K`} onClick={openSearch}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
        </button>
        {spotPage !== false && <KindTabs here="perps" market={pair ? coin : null} perp={coin} onFollow={followPerp} />}
      </div>
      {searching && <MarketSearch left={left} onClose={() => setSearching(false)} />}
    </div>
  );
}
