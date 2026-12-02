'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useHref, useT } from '@/i18n/client';
import { useFavourites } from '@/lib/market/favourites';
import { formatFunding, formatPct, formatPrice, formatUsdCompact, fundingYear } from '@/lib/market/hyperliquid';
import { classCounts, lineCount, listLines, otherCount, venuesByLine, type MarketRow, type Pick as ListPick } from '@/lib/market/markets';
import { logoOf, monogramOf, plateOf, venueOf } from '@/lib/market/names';
import { useMarket } from '@/lib/market/store';
import { SCREENER } from '@/lib/network';
import { SCREENER_PATH } from '@/lib/places';
import { useScreener } from '@/lib/screener/feed';
import { floorsOn, marketPulseOf, nextSort, NO_FLOORS, type ScreenRow, type Sort, type SortKey } from '@/lib/screener/screen';
import { cellClass, COLUMNS, FiltersButton, FiltersPanel, headOrder, pickColumns, Reading, ScreenerInfo, useCounted, useOpen, useScreened, useScreenState, useSize, useTopOnChange, ViewChips, type ScreenState } from './Screener';
import { useScreenerReads, useScreenRows } from './useRows';
import s from './markets.module.css';

/**
 * The screener as a list: the Markets block on a desk and the Markets sheet on a phone. A search and the floors, the
 * quick views (Movers, Funding, OI up, New, Stocks 24/7), the classes as the venue files them, and the columns the
 * width has room for — the price and the view's own figure always. A row picks the market every block follows.
 */

/** The favourites load from this device once the page runs in the browser. */
export function useFavouritesLoaded() {
  useEffect(() => {
    useFavourites.getState().load();
  }, []);
}

export function SearchField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label?: string }) {
  const t = useT('desk');
  return (
    <label className={s.search}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" />
      </svg>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('markets.search')} aria-label={label ?? t('markets.searchLabel')} spellCheck={false} autoComplete="off" />
    </label>
  );
}

const STAR = 'M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z';

export function StarGlyph({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 16 16" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
      <path d={STAR} />
    </svg>
  );
}

/**
 * The star of a row: a favourite kept on this device. A line of several venues is starred when any of them is, and its
 * star takes that venue (`coins`, the shown one first). Its press stays its own, never the row's.
 */
export function Star({ coin, symbol, coins }: { coin: string; symbol: string; coins?: readonly string[] }) {
  const t = useT('desk');
  const starred = useFavourites((st) => (coins ?? [coin]).find((c) => st.coins.has(c)) ?? null);
  const on = starred !== null;
  const toggle = (event: MouseEvent) => {
    event.stopPropagation();
    const favourites = useFavourites.getState();
    // On: every venue of the line starred comes off (a list from before lines held them apart); off: the shown one.
    if (starred === null) favourites.toggle(coin);
    else for (const c of new Set(coins ?? [coin])) if (favourites.coins.has(c)) favourites.toggle(c);
  };
  return (
    <button type="button" className={`${s.star} ${on ? s.starOn : ''}`} aria-pressed={on} aria-label={t(on ? 'markets.favouriteRemove' : 'markets.favouriteAdd', { symbol })} onClick={toggle}>
      <StarGlyph on={on} />
    </button>
  );
}

/**
 * All, the favourites, each class that has a market and «Other» where the venue files a market under none, so
 * the chips add up to All; `counted` — the rows the open view, floors and search keep — gives each chip the lines it
 * opens (a market on several venues is one), shown where `counts`.
 */
export function ClassChips({ rows, counted, pick, onPick, counts = false }: { rows: readonly MarketRow[]; counted: readonly MarketRow[]; pick: ListPick; onPick: (p: ListPick) => void; counts?: boolean }) {
  const t = useT('desk');
  const classes = classCounts(rows);
  const inView = new Map(classCounts(counted));
  const hasFavourites = useFavourites((st) => st.coins.size > 0);
  const chip = (id: ListPick, label: ReactNode, count: number | null, aria?: string) => (
    <button key={id} type="button" aria-pressed={pick === id} aria-label={aria} className={`${s.chip} ${counts && count === 0 ? s.chipEmpty : ''}`} onClick={() => onPick(id)}>
      {label}
      {counts && count !== null && <span className={s.count}>{count}</span>}
    </button>
  );
  return (
    <div className={`${s.chips} ${s.classes}`} role="group" aria-label={t('markets.classesLabel')}>
      {chip('all', t('markets.all'), lineCount(counted))}
      {(hasFavourites || pick === 'favourites') && chip('favourites', <StarGlyph on />, null, t('markets.favourites'))}
      {classes.map(([cls]) => chip(cls, t(`markets.classes.${cls}`), inView.get(cls) ?? 0))}
      {(otherCount(rows) > 0 || pick === 'other') && chip('other', t('markets.other'), otherCount(counted))}
    </div>
  );
}

/** How a column's head says the order it holds (`aria-sort`); none — the column does not order the list. */
export const ariaSort = (order: Sort | null, id: SortKey) => (order?.key === id ? (order.abs ? 'other' : order.dir === 'asc' ? 'ascending' : 'descending') : undefined);

/**
 * A column's head that sorts by it: pressed again, the order turns round. A view's order by size either way (the
 * movers, the funding) shows as ↕.
 */
export function SortHead({ id, order, onSort, children, className }: { id: SortKey; order: Sort | null; onSort: (s: Sort) => void; children: ReactNode; className?: string }) {
  const t = useT('desk');
  const on = order?.key === id;
  const glyph = order?.abs ? '↕' : order?.dir === 'asc' ? '↑' : '↓';
  const said = t(order?.abs ? 'markets.sortAbs' : order?.dir === 'asc' ? 'markets.sortAsc' : 'markets.sortDesc');
  return (
    <button type="button" className={`${s.head} ${on ? s.headOn : ''} ${className ?? ''}`} onClick={() => onSort(nextSort(order, id))}>
      {children}
      {on && (
        <span className={s.arrow} aria-hidden="true">
          {glyph}
        </span>
      )}
      {on && <span className="sr-only">{said}</span>}
    </button>
  );
}

/** A price, the day's move, the volume, the open interest and the funding of a row, as the search writes them. */
export const cells = {
  price: (r: MarketRow) => (r.price === null ? '—' : formatPrice(r.price, r.szDecimals)),
  change: (r: MarketRow) => (r.change === null ? '—' : formatPct(r.change)),
  changeTone: (r: MarketRow) => (r.change === null ? '' : r.change < 0 ? s.down : s.up),
  volume: (r: MarketRow) => formatUsdCompact(r.volume),
  openInterest: (r: MarketRow) => formatUsdCompact(r.openInterest),
  funding: (r: MarketRow) => (r.funding === null ? '—' : formatFunding(r.funding)),
  fundingTone: (r: MarketRow) => (r.funding === null ? '' : r.funding < 0 ? s.down : s.up),
};

/**
 * A market's logo, the venue's own (`logoOf`); where no venue shows one, its ticker's letters in a quiet circle of the
 * same size (`monogramOf`), so every name stands in one column with a mark of its own. The letters also stand while the
 * picture comes and wherever it does not: never an empty circle. A dark mark with no ground of its own stands on
 * a light plate (`plateOf`). `eager` — a logo on the first screen (the market's name over the chart): fetched at once,
 * ahead of the page's other pictures.
 */
export function CoinLogo({ coin, size = 20, eager = false }: { coin: string; size?: number; eager?: boolean }) {
  const src = logoOf(coin);
  const letters = (
    <span className={s.logoLetters} style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }} aria-hidden="true">
      {monogramOf(coin)}
    </span>
  );
  return src ? <LogoPicture key={src} src={src} plate={plateOf(coin)} size={size} eager={eager} letters={letters} /> : letters;
}

/** The picture over its letters: the letters until it has come, and for good where it cannot. */
function LogoPicture({ src, plate, size, eager, letters }: { src: string; plate: boolean; size: number; eager: boolean; letters: ReactNode }) {
  const [state, setState] = useState<'wait' | 'shown' | 'gone'>('wait');
  // A picture the browser already had is whole before React listens for its load: read once it stands.
  const seen = (img: HTMLImageElement | null) => {
    if (img?.complete) setState(img.naturalWidth > 0 ? 'shown' : 'gone');
  };
  if (state === 'gone') return letters;
  return (
    <span className={s.logoBox} style={{ width: size, height: size }}>
      {state === 'wait' && letters}
      <img
        ref={seen}
        className={s.logo}
        data-plate={plate ? '' : undefined}
        data-wait={state === 'wait' ? '' : undefined}
        src={src}
        alt=""
        width={size}
        height={size}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
        onLoad={() => setState('shown')}
        onError={() => setState('gone')}
      />
    </span>
  );
}

/**
 * A market's name in a list: its logo, the name a person knows (`NVIDIA`, `Crude oil (WTI)`) — whole,
 * never cut short — and under it, quietly, the ticker («pre-IPO» for a company not yet public; the class of a HIP-3
 * market RXN has no name for), how far it levers and, for a market listed on several venues, how many; New when it came
 * in the last 30 days (not in New itself, where every market is). The venue is in the hint, never a dex's code as a badge.
 */
export function MarketName({ row, lev = true, fresh = true, venues = 1 }: { row: MarketRow & Partial<Pick<ScreenRow, 'fresh'>>; lev?: boolean; fresh?: boolean; venues?: number }) {
  const t = useT('desk');
  const dexList = useMarket((st) => st.dexList);
  // A pre-IPO contract says so wherever it stands: EntropyIO's Anthropic among the stocks too.
  const kind = row.cls === 'preipo' || row.preipo ? t('markets.classOne.preipo') : !row.named && row.dex && row.cls ? t(`markets.classOne.${row.cls}`) : null;
  const sub = [row.named ? row.symbol : null, kind, lev ? `${row.maxLeverage}×` : null, venues > 1 ? t('markets.venues', { n: venues }) : null].filter(Boolean).join(' · ');
  const where = venueOf(row.dex, dexList);
  // The venue in words, never its code: «NVIDIA — NVDA on XYZ», «DRAM — DRAM-USD on XYZ».
  const hint = venues > 1 ? t('markets.venuesHint', { name: row.name, n: venues, venue: where }) : t('markets.marketHint', { name: row.name, coin: row.named ? row.symbol : `${row.symbol}-USD`, venue: where });
  return (
    <span className={s.name} title={hint}>
      <CoinLogo coin={row.coin} />
      <span className={s.nameText}>
        <b>{row.name}</b>
        {sub && <small>{sub}</small>}
      </span>
      {fresh && row.fresh && <span className={s.fresh}>{t('markets.fresh')}</span>}
    </span>
  );
}

/** Everything back as a screener opens: Volume, All, no floors, no search. */
const resetAll = (st: ScreenState) => {
  st.setView('volume');
  st.setPick('all');
  st.setFloors(NO_FLOORS);
  st.setQuery('');
};

/** What an empty list says: why nothing stands in it, and «Reset filters», which brings every market back. */
export function EmptyLine({ st, oiWindow }: { st: ScreenState; oiWindow: number }) {
  const t = useT('desk');
  const checking = useScreener((x) => x.left.listed > 0);
  if (st.pick === 'favourites' && !st.query.trim() && !floorsOn(st.floors)) return <>{t('markets.empty.favourites')}</>;
  if (st.view === 'new' && checking) return <>{t('markets.empty.checking')}</>;
  if (st.view === 'oi' && oiWindow === 0) return <>{t('markets.empty.readingOi')}</>;
  const why = st.query.trim() ? t('markets.empty.query') : floorsOn(st.floors) > 0 ? t('markets.empty.floors') : st.view === 'new' ? t('markets.empty.noNew') : t('markets.empty.nothing');
  return (
    <>
      {why}
      <button type="button" className={s.inlineReset} onClick={() => resetAll(st)}>
        {t('markets.empty.resetFilters')}
      </button>
    </>
  );
}

/** The star, the market's name and each figure: the widths of the compact list. */
const STAR_W = 28;
const NAME_W = 132;
const FIGURE_W = 68;
const GAP = 8;
const SIDES = 18;

export function MarketList({ onPicked }: { onPicked?: () => void }) {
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
  const pulse = useMemo(() => marketPulseOf(rows), [rows]);
  const counted = useCounted(rows, st);
  const order = headOrder(st);
  useScreenerReads(shown, st.view === 'new' || order?.key === 'listed');
  const [filtering, toggleFilters] = useOpen();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const { width } = useSize(box);
  const columns = pickColumns(width - STAR_W - NAME_W - SIDES - GAP, st.view, () => FIGURE_W, GAP, false);
  const grid = { gridTemplateColumns: `${STAR_W}px minmax(0, 1fr) repeat(${columns.length}, ${FIGURE_W}px)` };
  useTopOnChange(list, st.view, st.pick, st.query, st.floors);

  const choose = (c: string) => {
    useMarket.getState().select(c);
    onPicked?.();
  };

  return (
    <div ref={box} className={s.list}>
      <div className={s.top}>
        <SearchField value={st.query} onChange={st.setQuery} />
        <FiltersButton floors={st.floors} open={filtering} onToggle={toggleFilters} compact />
        <ScreenerInfo align="end" />
      </div>
      {rows.length > 0 && (
        <div className={s.pulseBox} data-testid="market-list-pulse">
          <div className={s.pulseMeta}>
            <span className={s.pulseVol}>
              {t('phone.volume')} <b>{formatUsdCompact(pulse.volume)}</b>
            </span>
            <span className={s.pulseBreadth}>
              <span className={s.up}>↑{pulse.up}</span>
              <span className={s.pulseSep}>/</span>
              <span className={s.down}>↓{pulse.down}</span>
            </span>
            {SCREENER && (
              <a className={s.pulseLink} href={href(SCREENER_PATH)}>
                {tc('nav.screener')} →
              </a>
            )}
          </div>
          <svg className={s.pulseBar} viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="0" width="100" height="3" rx="1.5" fill="var(--short)" />
            <rect x="0" y="0" width={pulse.pctUp} height="3" rx="1.5" fill="var(--long)" />
          </svg>
          {(pulse.topMover || pulse.topFunding) && (
            <div className={s.pulseSignals}>
              {pulse.topMover && pulse.topMover.change !== null && (
                <button
                  type="button"
                  className={s.pulseBtn}
                  onClick={() => choose(pulse.topMover!.coin)}
                  title={`${t('markets.views.movers')}: ${pulse.topMover.name}`}
                  aria-label={`${t('markets.views.movers')}: ${pulse.topMover.symbol} ${formatPct(pulse.topMover.change)}`}
                >
                  <span className={s.pulseTag}>{t('markets.views.movers')}</span>
                  <b>{pulse.topMover.symbol}</b>
                  <span className={pulse.topMover.change < 0 ? s.down : s.up}>{formatPct(pulse.topMover.change)}</span>
                </button>
              )}
              {pulse.topFunding && pulse.topFunding.funding !== null && (
                <button
                  type="button"
                  className={s.pulseBtn}
                  onClick={() => choose(pulse.topFunding!.coin)}
                  title={`${t('markets.views.funding')}: ${pulse.topFunding.name}`}
                  aria-label={`${t('markets.views.funding')}: ${pulse.topFunding.symbol} ${formatFunding(fundingYear(pulse.topFunding.funding), 0)}`}
                >
                  <span className={s.pulseTag}>{t('markets.views.funding')}</span>
                  <b>{pulse.topFunding.symbol}</b>
                  <span className={pulse.topFunding.funding < 0 ? s.down : s.up}>
                    {formatFunding(fundingYear(pulse.topFunding.funding), 0)}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {filtering && <FiltersPanel floors={st.floors} onChange={st.setFloors} />}
      <ViewChips view={st.view} onView={st.setView} />
      <ClassChips rows={rows} counted={counted} pick={st.pick} onPick={st.setPick} />
      <div className={`${s.line} ${s.heads}`} style={grid}>
        <span />
        <SortHead id="symbol" order={order} onSort={st.setSort} className={s.left}>
          {t('markets.market')}
        </SortHead>
        {columns.map((id) => {
          const c = COLUMNS[id];
          return c.sort ? (
            <SortHead key={id} id={c.sort} order={order} onSort={st.setSort}>
              {c.short(t, oiWindow)}
            </SortHead>
          ) : (
            <span key={id}>{c.short(t, oiWindow)}</span>
          );
        })}
      </div>
      <Reading view={st.view} order={order} />
      <ul ref={list} className={s.rows} aria-label={t('markets.label')}>
        {lines.map((g) => {
          // A market on several venues is one line: the venue open on the desk, else its busiest — the one it opens.
          const r = g.shown;
          const on = r.coin === coin;
          const venues = g.venues;
          return (
            <li key={g.key} className={`${s.line} ${s.item} ${on ? s.itemOn : ''}`} style={grid}>
              <Star coin={r.coin} symbol={r.name} coins={[r.coin, ...(everyVenue.get(g.key) ?? venues.map((v) => v.coin))]} />
              <button type="button" className={s.pickRow} aria-current={on ? 'true' : undefined} onClick={() => choose(r.coin)}>
                <MarketName row={r} lev={!columns.includes('maxLeverage')} fresh={st.view !== 'new'} venues={venues.length} />
                {columns.map((id) => (
                  <span key={id} className={cellClass(id, r)}>
                    {COLUMNS[id].cell(r)}
                  </span>
                ))}
              </button>
            </li>
          );
        })}
        {rows.length > 0 && !shown.length && (
          <li className={s.none}>
            <EmptyLine st={st} oiWindow={oiWindow} />
          </li>
        )}
      </ul>
    </div>
  );
}
