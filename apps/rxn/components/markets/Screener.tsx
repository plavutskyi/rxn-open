'use client';

import { useEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { LOCALE_INFO } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import type { T } from '@/i18n/t';
import type { MarketClass } from '@/lib/market/classes';
import { useFavourites } from '@/lib/market/favourites';
import { formatFunding, formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import type { Pick as ListPick } from '@/lib/market/markets';
import { useMarket } from '@/lib/market/store';
import { useScreener } from '@/lib/screener/feed';
import { HOUR_MS } from '@/lib/screener/history';
import { countedRows, FLOOR_STEPS, floorsOn, LIQUID_USD, NO_FLOORS, screen, VIEW_FIGURE, VIEW_SORT, VIEWS, type Floors, type ScreenRow, type Sort, type SortKey, type View } from '@/lib/screener/screen';
import { Info } from '../Info';
import s from './markets.module.css';

/**
 * The screener's own parts, shared by the Markets page, the Markets block and the phone's sheet: the quick views, the
 * floors, the columns a width has room for, and how each figure is written.
 */

/** A screener's view, class, floors, search and the column pressed, while it stands on screen. */
export function useScreenState() {
  const [view, setViewNow] = useState<View>('volume');
  const [pick, setPick] = useState<ListPick>('all');
  const [floors, setFloors] = useState<Floors>(NO_FLOORS);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort | null>(null);
  // Another view brings its own order back.
  const setView = (next: View) => {
    setViewNow(next);
    setSort(null);
  };
  return { view, setView, pick, setPick, floors, setFloors, query, setQuery, sort, setSort };
}

export type ScreenState = ReturnType<typeof useScreenState>;

/** The rows a screener shows, in its order. */
export function useScreened(rows: readonly ScreenRow[], st: ScreenState): ScreenRow[] {
  const favourites = useFavourites((f) => f.coins);
  const notes = useMarket((m) => m.notes);
  const { view, pick, floors, query, sort } = st;
  return useMemo(() => screen(rows, { view, pick, floors, query, sort, favourites, notes }), [rows, view, pick, floors, query, sort, favourites, notes]);
}

/** The rows the class chips count: the open view, floors and search, every class. */
export function useCounted(rows: readonly ScreenRow[], st: ScreenState): ScreenRow[] {
  const notes = useMarket((m) => m.notes);
  const { view, floors, query } = st;
  return useMemo(() => countedRows(rows, { view, floors, query, favourites: new Set(), notes }), [rows, view, floors, query, notes]);
}

/** The order the heads show: the column pressed, else the view's; none while a search orders by how well each matches. */
export const headOrder = (st: Pick<ScreenState, 'sort' | 'query' | 'view'>): Sort | null => st.sort ?? (st.query.trim() ? null : VIEW_SORT[st.view]);

/** Another view or class starts a list from its top. (`scrollTo` answers a promise in newer browsers: not a cleanup.) */
export function useTopOnChange(box: RefObject<HTMLElement | null>, ...keys: unknown[]) {
  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
    // The keys are what moves the list to its top.
  }, keys);
}

// ---------- Views ----------

/** What each view and figure means: the screener's one «i». */
// No list shows the move over the hour or its change of open interest by itself: their lines are gone. The
// columns' trader words — funding by the hour, open interest — are said in plain ones after the views.
const TERMS = ['movers', 'funding', 'oi', 'venues', 'new', 'equities', 'fundingRate', 'openInterest'] as const;

const bold = { b: (words: string) => <b>{words}</b> };

export function ScreenerInfo({ align = 'start' }: { align?: 'start' | 'end' }) {
  const t = useT('desk');
  const liquid = roundUsd(LIQUID_USD);
  return (
    <Info label={t('markets.info.label')} align={align} wide>
      <span className={s.terms}>
        {TERMS.map((term) => (
          <span key={term}>{rich(t(`markets.info.${term}`, { liquid }), bold)}</span>
        ))}
      </span>
    </Info>
  );
}

/** The quick views as chips: a row of their own on a block and a phone, the «i» beside the search, never among them. */
export function ViewChips({ view, onView }: { view: View; onView: (v: View) => void }) {
  const t = useT('desk');
  return (
    <div className={`${s.chips} ${s.views}`} role="group" aria-label={t('markets.viewsLabel')}>
      {VIEWS.map((id) => (
        <button key={id} type="button" aria-pressed={view === id} className={s.chip} onClick={() => onView(id)}>
          {t(`markets.views.${id}`)}
        </button>
      ))}
    </div>
  );
}

/** The quick views as tabs with a line under the open one: the Markets page. */
export function ViewTabs({ view, onView }: { view: View; onView: (v: View) => void }) {
  const t = useT('desk');
  return (
    <div className={s.tabsRow}>
      <div className={s.viewTabs} role="group" aria-label={t('markets.viewsLabel')}>
        {VIEWS.map((id) => (
          <button key={id} type="button" aria-pressed={view === id} className={s.viewTab} onClick={() => onView(id)}>
            {t(`markets.views.${id}`)}
          </button>
        ))}
      </div>
      <ScreenerInfo />
    </div>
  );
}

// ---------- Floors ----------

/** A round sum as a step names it: `$100K`, `$1M`, `$10M`. */
const roundUsd = (usd: number) => (usd >= 1e6 ? `$${usd / 1e6}M` : `$${usd / 1e3}K`);

const floorLabel = (t: T<'desk'>, key: keyof Floors, value: number) => (value === 0 ? t('markets.floors.any') : key === 'leverage' ? `${value}×+` : `${roundUsd(value)}+`);

const SLIDERS = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7" />
    <circle cx="10.5" cy="4.5" r="1.5" />
    <circle cx="5.5" cy="11.5" r="1.5" />
  </svg>
);

/** The floors' button: how many are raised beside it; `compact` — the glyph alone. */
export function FiltersButton({ floors, open, onToggle, compact = false }: { floors: Floors; open: boolean; onToggle: () => void; compact?: boolean }) {
  const t = useT('desk');
  const on = floorsOn(floors);
  return (
    <button type="button" className={`${s.filters} ${compact ? s.filtersCompact : ''} ${on ? s.filtersOn : ''}`} aria-expanded={open} aria-label={compact ? (on ? t('markets.filtersOn', { count: String(on) }) : t('markets.filters')) : undefined} onClick={onToggle}>
      {SLIDERS}
      {!compact && t('markets.filters')}
      {on > 0 && (
        <span className={s.filtersCount} aria-hidden={compact}>
          {on}
        </span>
      )}
    </button>
  );
}

/** The floors: the least volume, open interest and leverage a market needs to stand in the list. */
export function FiltersPanel({ floors, onChange }: { floors: Floors; onChange: (f: Floors) => void }) {
  const t = useT('desk');
  return (
    <div className={s.floors} role="group" aria-label={t('markets.filters')}>
      {(Object.keys(FLOOR_STEPS) as (keyof Floors)[]).map((key) => (
        <div key={key} className={s.floor}>
          <span className={s.floorName}>{t(`markets.floors.${key}`)}</span>
          <div className={s.floorSteps} role="group" aria-label={t(`markets.floors.${key}`)}>
            {FLOOR_STEPS[key].map((value) => (
              <button key={value} type="button" aria-pressed={floors[key] === value} className={s.floorStep} onClick={() => onChange({ ...floors, [key]: value })}>
                {floorLabel(t, key, value)}
              </button>
            ))}
          </div>
        </div>
      ))}
      {floorsOn(floors) > 0 && (
        <button type="button" className={s.floorsReset} onClick={() => onChange(NO_FLOORS)}>
          {t('markets.floors.reset')}
        </button>
      )}
    </div>
  );
}

// ---------- Columns ----------

export type ColumnId = 'cls' | 'price' | 'listed' | 'change1h' | 'change' | 'volume' | 'openInterest' | 'oiChange' | 'funding' | 'fundingYear' | 'maxLeverage';

/** The columns in the order they stand. */
const ORDER: readonly ColumnId[] = ['cls', 'price', 'listed', 'change1h', 'change', 'volume', 'openInterest', 'oiChange', 'funding', 'fundingYear', 'maxLeverage'];
/**
 * Which columns a width takes first, after the price and the view's own figure. The move over the hour, the change of
 * open interest and funding by the year stand in no list: the hour came in row by row from the venue's
 * candles and stood as dashes; the change of open interest is OI up's own figure.
 */
const PRIORITY: readonly ColumnId[] = ['change', 'volume', 'openInterest', 'funding', 'maxLeverage', 'cls'];

const FIGURE_COLUMN: Readonly<Record<SortKey, ColumnId | null>> = {
  symbol: null,
  price: 'price',
  change1h: 'change1h',
  change: 'change',
  volume: 'volume',
  openInterest: 'openInterest',
  oiChange: 'oiChange',
  funding: 'funding',
  maxLeverage: 'maxLeverage',
  listed: 'listed',
};

/** The view's own figure, as a column. */
export const figureOf = (view: View): ColumnId => FIGURE_COLUMN[VIEW_FIGURE[view]] ?? 'change';

/**
 * The columns a width has room for: the price and the view's figure always, then the rest by how much they tell, each
 * in its place. The listing stands only in New; the class only where `widthOf` gives it room (the page).
 */
export function pickColumns(room: number, view: View, widthOf: (id: ColumnId) => number, gap: number, withClass: boolean): ColumnId[] {
  const figure = figureOf(view);
  const chosen = new Set<ColumnId>(['price', figure]);
  let used = [...chosen].reduce((sum, id) => sum + widthOf(id) + gap, 0);
  for (const id of PRIORITY) {
    if (chosen.has(id) || (id === 'cls' && !withClass)) continue;
    const width = widthOf(id) + gap;
    if (used + width > room) continue;
    chosen.add(id);
    used += width;
  }
  return ORDER.filter((id) => chosen.has(id));
}

/** A box's size, kept as it changes. */
export function useSize(box: RefObject<HTMLElement | null>): Readonly<{ width: number; height: number }> {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const take = () => {
      const r = el.getBoundingClientRect();
      setSize((was) => (was.width === Math.round(r.width) && was.height === Math.round(r.height) ? was : { width: Math.round(r.width), height: Math.round(r.height) }));
    };
    const observer = new ResizeObserver(take);
    observer.observe(el);
    take();
    return () => observer.disconnect();
  }, [box]);
  return size;
}

const tone = (v: number | null) => (v === null ? '' : v < 0 ? s.down : s.up);
const pct = (v: number | null) => (v === null ? '—' : formatPct(v));

/** The span the change of open interest covers, as its head says it: `1h`, or the whole minutes read so far. */
export const oiSpan = (t: T<'desk'>, window: number) => (window === 0 || window >= HOUR_MS ? t('markets.spanHour') : t('markets.spanMinutes', { n: String(Math.max(1, Math.floor(window / 60_000))) }));

/**
 * A listing's day, by the venue's clock (UTC): `Today`, or the day and the month in the page's language — in English
 * `29 Oct`, the day first as British English writes it.
 */
function useListedDay(): (at: number, now?: number) => string {
  const t = useT('desk');
  const locale = useLocale();
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : LOCALE_INFO[locale].intl, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const day = (ms: number) => Math.floor(ms / 86_400_000);
    return (at: number, now = Date.now()) => (day(at) === day(now) ? t('markets.today') : format.format(at));
  }, [t, locale]);
}

function ListedCell({ row }: { row: ScreenRow }) {
  const t = useT('desk');
  const listedDay = useListedDay();
  if (!row.listed) return <>—</>;
  const sight = row.listed.source === 'sight';
  return (
    <span className={sight ? s.dim : undefined}>
      {listedDay(row.listed.t)}
      {sight && <span className="sr-only">{t('markets.firstSeen')}</span>}
    </span>
  );
}

/** A market's class, as a row names it. */
function ClassPill({ cls }: { cls: MarketClass }) {
  const t = useT('desk');
  return <span className={s.pill}>{t(`markets.classOne.${cls}`)}</span>;
}

/** A column: its full head on the page, its short one in the compact list — both in the page's words (`t`). */
type Column = Readonly<{ sort: SortKey | null; head: (t: T<'desk'>, oiWindow: number) => string; short: (t: T<'desk'>, oiWindow: number) => string; cell: (r: ScreenRow) => ReactNode; tone?: (r: ScreenRow) => string; left?: boolean; dim?: boolean }>;

export const COLUMNS: Readonly<Record<ColumnId, Column>> = {
  cls: { sort: null, head: (t) => t('markets.columns.cls'), short: (t) => t('markets.columns.cls'), cell: (r) => (r.cls ? <ClassPill cls={r.cls} /> : null), left: true },
  price: { sort: 'price', head: (t) => t('markets.columns.price'), short: (t) => t('markets.columns.price'), cell: (r) => (r.price === null ? '—' : formatPrice(r.price, r.szDecimals)) },
  listed: { sort: 'listed', head: (t) => t('markets.columns.listed'), short: (t) => t('markets.columns.listed'), cell: (r) => <ListedCell row={r} /> },
  change1h: { sort: 'change1h', head: (t) => t('markets.columns.change1h'), short: (t) => t('markets.columns.change1h'), cell: (r) => pct(r.change1h), tone: (r) => tone(r.change1h) },
  change: { sort: 'change', head: (t) => t('markets.columns.change'), short: (t) => t('markets.columns.change'), cell: (r) => pct(r.change), tone: (r) => tone(r.change) },
  volume: { sort: 'volume', head: (t) => t('markets.columns.volume'), short: (t) => t('markets.columns.volumeShort'), cell: (r) => formatUsdCompact(r.volume), dim: true },
  openInterest: { sort: 'openInterest', head: (t) => t('markets.columns.openInterest'), short: (t) => t('markets.columns.openInterestShort'), cell: (r) => formatUsdCompact(r.openInterest), dim: true },
  oiChange: { sort: 'oiChange', head: (t, w) => t('markets.columns.oiChangeFull', { span: oiSpan(t, w) }), short: (t) => t('markets.columns.oiChangeShort'), cell: (r) => pct(r.oiChange), tone: (r) => tone(r.oiChange) },
  funding: { sort: 'funding', head: (t) => t('markets.columns.funding'), short: (t) => t('markets.columns.fundingShort'), cell: (r) => (r.funding === null ? '—' : formatFunding(r.funding)), tone: (r) => tone(r.funding) },
  fundingYear: { sort: 'funding', head: (t) => t('markets.columns.fundingYear'), short: (t) => t('markets.columns.fundingYearShort'), cell: (r) => (r.fundingYear === null ? '—' : formatFunding(r.fundingYear, 2)), tone: (r) => tone(r.fundingYear) },
  maxLeverage: { sort: 'maxLeverage', head: (t) => t('markets.columns.maxLeverage'), short: (t) => t('markets.columns.maxLeverage'), cell: (r) => `${r.maxLeverage}×`, dim: true },
};

/** A cell's class: its tone (up, down) or quiet, and left-aligned where the column is. */
export const cellClass = (id: ColumnId, r: ScreenRow) => {
  const c = COLUMNS[id];
  return [c.tone?.(r), c.dim ? s.dim : '', c.left ? s.tleft : ''].filter(Boolean).join(' ');
};

/** A thin line while the venue's candles are still being read for what the open view or order needs. */
export function Reading({ view, order }: { view: View; order: Sort | null }) {
  const t = useT('desk');
  const left = useScreener((st) => st.left);
  const reader = useScreener((st) => st.reader);
  const busy = reader && (view === 'new' || order?.key === 'listed') && left.listed > 0;
  return busy ? <div className={s.reading} role="progressbar" aria-label={t('markets.reading')} /> : null;
}

export function useOpen(): [boolean, () => void] {
  const [open, setOpen] = useState(false);
  return [open, () => setOpen((v) => !v)];
}

