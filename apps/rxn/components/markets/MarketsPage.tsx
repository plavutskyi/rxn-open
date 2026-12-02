'use client';

import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { useHref, useT } from '@/i18n/client';
import { listLines, venuesByLine } from '@/lib/market/markets';
import { formatFunding, formatPct, formatUsdCompact, fundingYear } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { SCREENER } from '@/lib/network';
import { SCREENER_PATH } from '@/lib/places';
import { marketPulseOf, summaryOf, type MarketPulse, type Summary } from '@/lib/screener/screen';
import { useSection } from '@/lib/section';
import { Info } from '../Info';
import { ariaSort, ClassChips, EmptyLine, MarketName, SearchField, SortHead, Star, useFavouritesLoaded } from './MarketList';
import { cellClass, COLUMNS, FiltersButton, FiltersPanel, headOrder, pickColumns, Reading, useCounted, useOpen, useScreened, useScreenState, useSize, ViewTabs, type ColumnId } from './Screener';
import { useScreenerReads, useScreenRows } from './useRows';
import s from './markets.module.css';

/** Each column's width on the page; the market's name takes what is left. */
const WIDTHS: Readonly<Record<ColumnId, number>> = {
  cls: 100,
  price: 104,
  listed: 80,
  change1h: 76,
  change: 80,
  volume: 104,
  openInterest: 112,
  oiChange: 84,
  funding: 100,
  fundingYear: 104,
  maxLeverage: 52,
};
const STAR_W = 40;
const NAME_W = 200;
const TRADE_W = 84;
const GAP = 12;
const SIDES = 24;

/** The page's four figures enriched with live breadth, top mover, top funding APR, and 24/7 stocks jump. */
function Tiles({
  summary,
  pulse,
  onTrade,
  onEquities,
}: {
  summary: Summary;
  pulse: MarketPulse;
  onTrade: (coin: string) => void;
  onEquities: () => void;
}) {
  const t = useT('desk');
  const known = summary.markets > 0;
  return (
    <dl className={s.tiles}>
      <div className={s.tile}>
        <dt>{t('markets.tiles.markets')}</dt>
        <dd>{known ? summary.markets : '—'}</dd>
        {known && (
          <div className={s.tileSub}>
            <span className={s.tileBreadth}>
              <span className={s.up}>↑{pulse.up}</span>
              <span className={s.pulseSep}>·</span>
              <span className={s.down}>↓{pulse.down}</span>
            </span>
            <svg className={s.tileBar} viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true">
              <rect x="0" y="0" width="100" height="3" rx="1.5" fill="var(--short)" />
              <rect x="0" y="0" width={pulse.pctUp} height="3" rx="1.5" fill="var(--long)" />
            </svg>
          </div>
        )}
      </div>
      <div className={s.tile}>
        <dt>{t('markets.tiles.volume')}</dt>
        <dd>{known ? formatUsdCompact(summary.volume) : '—'}</dd>
        {known && pulse.topMover && pulse.topMover.change !== null && (
          <button type="button" className={s.tileAct} onClick={() => onTrade(pulse.topMover!.coin)}>
            <span className={s.pulseTag}>{t('markets.views.movers')}</span>
            <b>{pulse.topMover.symbol}</b>
            <span className={pulse.topMover.change < 0 ? s.down : s.up}>{formatPct(pulse.topMover.change)}</span>
          </button>
        )}
      </div>
      <div className={s.tile}>
        <dt>{t('markets.tiles.openInterest')}</dt>
        <dd>{known ? formatUsdCompact(summary.openInterest) : '—'}</dd>
        {known && pulse.topFunding && pulse.topFunding.funding !== null && (
          <button type="button" className={s.tileAct} onClick={() => onTrade(pulse.topFunding!.coin)}>
            <span className={s.pulseTag}>{t('markets.views.funding')}</span>
            <b>{pulse.topFunding.symbol}</b>
            <span className={pulse.topFunding.funding < 0 ? s.down : s.up}>
              {formatFunding(fundingYear(pulse.topFunding.funding), 0)}
              {t('markets.columns.fundingYearShort')}
            </span>
          </button>
        )}
      </div>
      <div className={s.tile}>
        <dt>
          {t('markets.tiles.beyond')}{' '}
          <Info label={t('markets.tiles.beyondAbout')} align="end">
            {t('markets.tiles.beyondNote')}
          </Info>
        </dt>
        <dd>
          {known ? summary.beyondCrypto : '—'} <small>{t('markets.tiles.always')}</small>
        </dd>
        {known && summary.beyondCrypto > 0 && (
          <button type="button" className={s.tileAct} onClick={onEquities}>
            <span>{t('markets.views.equities')} →</span>
          </button>
        )}
      </div>
    </dl>
  );
}

/**
 * The Markets section on a desk — the screener, «Every market. One terminal.»: every market of every dex on one page
 * with its move over the hour and the day, volume, open interest and its change, funding by the hour and the year,
 * leverage and class. Quick views, floors, classes, a search, the star; a column sorts. One press on a row opens the
 * market on the desk.
 */
export function MarketsPage() {
  const t = useT('desk');
  const tc = useT('chrome');
  const href = useHref();
  useFavouritesLoaded();
  const { rows, oiWindow } = useScreenRows();
  const st = useScreenState();
  const shown = useScreened(rows, st);
  const coin = useMarket((m) => m.coin);
  const lines = useMemo(() => listLines(shown, coin), [shown, coin]);
  const everyVenue = useMemo(() => venuesByLine(rows), [rows]);
  const counted = useCounted(rows, st);
  const order = headOrder(st);
  useScreenerReads(shown, st.view === 'new' || order?.key === 'listed');
  const [filtering, toggleFilters] = useOpen();
  const page = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const { width } = useSize(table);
  const { height: barHeight } = useSize(bar);
  const columns = pickColumns(width - STAR_W - NAME_W - TRADE_W - SIDES - 2 * GAP, st.view, (id) => WIDTHS[id], GAP, true);
  const grid = { gridTemplateColumns: `${STAR_W}px minmax(${NAME_W}px, 1fr) ${columns.map((id) => `${WIDTHS[id]}px`).join(' ')} ${TRADE_W}px` };
  const summary = useMemo(() => summaryOf(rows), [rows]);
  const pulse = useMemo(() => marketPulseOf(rows), [rows]);
  // Another view, class, search or floor starts the table from its first row, under the bar — the tiles stay as scrolled.
  // (`scrollTo` answers a promise in newer browsers: not a cleanup.)
  useEffect(() => {
    const box = page.current;
    const top = table.current && bar.current ? table.current.offsetTop - bar.current.offsetHeight - 8 : 0;
    if (box && box.scrollTop > top) box.scrollTo({ top });
  }, [st.view, st.pick, st.query, st.floors]);

  const trade = (c: string) => {
    useMarket.getState().select(c);
    useSection.getState().go('trade');
  };

  return (
    <section ref={page} className={s.page} aria-label={t('markets.label')}>
      <Tiles summary={summary} pulse={pulse} onTrade={trade} onEquities={() => st.setView('equities')} />
      <div ref={bar} className={s.pageBar}>
        <div className={s.barRow}>
          <ViewTabs view={st.view} onView={st.setView} />
          <div className={s.barEnd}>
            {SCREENER && (
              <a className={s.screenerBridge} href={href(SCREENER_PATH)} data-testid="markets-screener-bridge">
                {tc('nav.screener')} →
              </a>
            )}
            <FiltersButton floors={st.floors} open={filtering} onToggle={toggleFilters} />
            <SearchField value={st.query} onChange={st.setQuery} />
          </div>
        </div>
        <ClassChips rows={rows} counted={counted} pick={st.pick} onPick={st.setPick} counts />
        {filtering && <FiltersPanel floors={st.floors} onChange={st.setFloors} />}
        <Reading view={st.view} order={order} />
      </div>
      <div ref={table} className={s.table} role="table" aria-label={t('markets.label')} aria-rowcount={lines.length + 1} style={{ '--bar': `${barHeight}px` } as CSSProperties}>
        <div className={`${s.tline} ${s.theads}`} role="row" style={grid}>
          <span role="columnheader" />
          <span role="columnheader" className={s.tleft} aria-sort={ariaSort(order, 'symbol')}>
            <SortHead id="symbol" order={order} onSort={st.setSort} className={s.left}>
              {t('markets.market')}
            </SortHead>
          </span>
          {columns.map((id) => {
            const c = COLUMNS[id];
            return (
              <span key={id} role="columnheader" className={c.left ? s.tleft : undefined} aria-sort={c.sort ? ariaSort(order, c.sort) : undefined}>
                {c.sort ? (
                  <SortHead id={c.sort} order={order} onSort={st.setSort}>
                    {c.head(t, oiWindow)}
                  </SortHead>
                ) : (
                  c.head(t, oiWindow)
                )}
              </span>
            );
          })}
          <span role="columnheader" />
        </div>
        {lines.map((g) => {
          // A market on several venues is one line: the venue open on the desk, else its busiest — the one it opens.
          const r = g.shown;
          const venues = g.venues;
          return (
          <div key={g.key} role="row" className={`${s.tline} ${s.trow} ${r.coin === coin ? s.itemOn : ''}`} style={grid} onClick={() => trade(r.coin)}>
            <span role="cell">
              <Star coin={r.coin} symbol={r.name} coins={[r.coin, ...(everyVenue.get(g.key) ?? venues.map((v) => v.coin))]} />
            </span>
            <span role="cell" className={s.tleft}>
              <MarketName row={r} lev={!columns.includes('maxLeverage')} fresh={st.view !== 'new'} venues={venues.length} />
            </span>
            {columns.map((id) => (
              <span key={id} role="cell" className={cellClass(id, r)}>
                {COLUMNS[id].cell(r)}
              </span>
            ))}
            <span role="cell">
              <button
                type="button"
                className={s.trade}
                onClick={(event) => {
                  event.stopPropagation();
                  trade(r.coin);
                }}
                aria-label={t('markets.tradeLabel', { symbol: r.name })}
              >
                {t('markets.trade')}
              </button>
            </span>
          </div>
          );
        })}
        {rows.length > 0 && !shown.length && (
          <div role="row" className={s.none}>
            <span role="cell">
              <EmptyLine st={st} oiWindow={oiWindow} />
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
