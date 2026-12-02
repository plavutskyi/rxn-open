'use client';

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useT } from '@/i18n/client';
import {
  DEFAULT_QUOTE_SORT,
  MARKET_TYPES,
  NO_FILTER,
  QUOTE_TABS,
  VOLUME_STEPS,
  boundOf,
  changeOf,
  filtersOn,
  nextQuoteSort,
  quotesOf,
  type ChangeWindow,
  type MarketType,
  type Quote,
  type QuoteFilter,
  type QuoteSort,
  type QuoteSortKey,
  type QuoteTab,
} from '@/engine/screen';
import { deskBus } from '@/lib/desklink/bus';
import { fitColumns } from '@/lib/desklink/fit';
import { instrumentOfQuote, quoteOf } from '@/lib/desklink/link';
import type { WindowProps } from '@/lib/workspace/contract';
import { FilterGlyph, GearGlyph, StarGlyph } from './glyphs';
import { MarketCell, linkStyle, moveClass, useDismiss, useFigures, useVisible } from './parts';
import { useLiveSpot, useQuotes, useStars } from './useQuotes';
import s from './desk.module.css';

/**
 * The quotes window: every market of Hyperliquid in one list — its own perps, the spot pairs (BTC, not UBTC)
 * and the HIP-3 dexes' — under four tabs (Perps · Spot · HIP-3 · Favorites), with a search, a filter (the least volume,
 * the market types, the change from and to over the hour or the day) and the columns the person turns on and widens by
 * their edge. A header pressed sorts. A row clicked goes to every window of the window's link group (the window
 * contract's `onInstrument`: the desk moves the group); double-clicked, a book and a chart of that market open, linked
 * together. The row the group shows now is lit in its colour. Arrows move along the list, Enter picks, Shift+Enter opens
 * the pair.
 */

export const COLUMNS = ['star', 'coin', 'price', 'change', 'volume', 'funding', 'openInterest', 'maxLeverage'] as const;
export type Column = (typeof COLUMNS)[number];

/** The columns a person may turn off: the market itself stays. */
const OPTIONAL: readonly Column[] = ['star', 'price', 'change', 'volume', 'funding', 'openInterest', 'maxLeverage'];

const WIDTH: Readonly<Record<Column, number>> = { star: 26, coin: 100, price: 80, change: 64, volume: 66, funding: 78, openInterest: 66, maxLeverage: 40 };
const MIN_WIDTH = 34;
const MAX_WIDTH = 320;
const SORT_OF: Partial<Record<Column, QuoteSortKey>> = {
  coin: 'base',
  price: 'price',
  change: 'change',
  volume: 'volume',
  funding: 'funding',
  openInterest: 'openInterest',
  maxLeverage: 'maxLeverage',
};
const ROW = 24;
const HEAD = 26;

export type QuotesSettings = Readonly<{
  tab?: QuoteTab;
  window?: ChangeWindow;
  sort?: QuoteSort | null;
  filter?: QuoteFilter;
  widths?: Readonly<Partial<Record<Column, number>>>;
  hidden?: readonly Column[];
}>;

const DEFAULT_HIDDEN: readonly Column[] = ['openInterest', 'maxLeverage'];

/** The least needed first: a window too narrow for its columns gives these up, in this order, rather than scroll sideways. */
const GIVE_UP: readonly Column[] = ['maxLeverage', 'openInterest', 'funding', 'volume', 'change', 'star'];
/** The row's right padding and the list's own scrollbar beside the columns. */
const ROW_EDGE = 22;

/** What only a perp has: the Spot tab leaves these columns out, whatever the settings say. */
const PERP_ONLY: readonly Column[] = ['funding', 'openInterest', 'maxLeverage'];

/** A window's settings as kept, checked: anything off falls back to the default. */
export function quotesSettingsOf(raw: unknown): Required<QuotesSettings> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const tab = QUOTE_TABS.includes(r.tab as QuoteTab) ? (r.tab as QuoteTab) : 'perps';
  const window = r.window === '1h' ? '1h' : '24h';
  const sortRaw = r.sort as QuoteSort | null | undefined;
  const sort = sortRaw && typeof sortRaw === 'object' && Object.values(SORT_OF).includes(sortRaw.key) && (sortRaw.dir === 'asc' || sortRaw.dir === 'desc') ? sortRaw : null;
  const f = (r.filter && typeof r.filter === 'object' ? r.filter : {}) as Record<string, unknown>;
  const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const filter: QuoteFilter = {
    minVolume: Math.max(0, finite(f.minVolume) ?? 0),
    types: Array.isArray(f.types) ? MARKET_TYPES.filter((m) => (f.types as unknown[]).includes(m)) : [],
    changeFrom: finite(f.changeFrom),
    changeTo: finite(f.changeTo),
  };
  const w = (r.widths && typeof r.widths === 'object' ? r.widths : {}) as Record<string, unknown>;
  const widths: Partial<Record<Column, number>> = {};
  for (const c of COLUMNS) {
    const n = finite(w[c]);
    if (n !== null && c !== 'star') widths[c] = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(n)));
  }
  const hidden = Array.isArray(r.hidden) ? OPTIONAL.filter((c) => (r.hidden as unknown[]).includes(c)) : DEFAULT_HIDDEN;
  return { tab, window, sort, filter, widths, hidden };
}

export function Quotes({ instrument, link, settings, onSettings, onInstrument, size }: WindowProps) {
  const t = useT('quotes');
  const fig = useFigures();
  const st = quotesSettingsOf(settings);
  const set = (patch: Partial<QuotesSettings>) => onSettings({ ...st, ...patch } as Record<string, unknown>);
  const { quotes, catalog } = useQuotes();
  /* The group's market as this list names it: the row lit. */
  const shownCoin = quoteOf(instrument, catalog)?.coin ?? null;
  const { stars, toggle } = useStars();
  useLiveSpot(st.tab === 'spot' || st.tab === 'favorites', quotes);
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<'filter' | 'columns' | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const panelBox = useRef<HTMLDivElement>(null);
  useDismiss(panel !== null, () => setPanel(null), bar, panelBox);

  const rows = useMemo(
    () => quotesOf(quotes, { tab: st.tab, favorites: stars, filter: st.filter, window: st.window, query, sort: st.sort }),
    [quotes, st.tab, stars, st.filter, st.window, query, st.sort],
  );
  const widthOf = (c: Column) => st.widths[c] ?? WIDTH[c];
  const shown = fitColumns(
    COLUMNS.filter((c) => !st.hidden.includes(c) && !(st.tab === 'spot' && PERP_ONLY.includes(c))),
    widthOf,
    size.w,
    GIVE_UP,
    ROW_EDGE,
  );
  const grid = shown.map((c) => (c === 'coin' ? `minmax(${widthOf(c)}px, 1fr)` : `${widthOf(c)}px`)).join(' ');
  const { from, to } = useVisible(box, rows.length, ROW, HEAD);
  const sort = st.sort ?? (query.trim() ? null : DEFAULT_QUOTE_SORT);
  const filters = filtersOn(st.filter);

  const pick = (q: Quote) => {
    setCursor(q.coin);
    onInstrument(instrumentOfQuote(q));
  };
  const pair = (q: Quote) => deskBus.emit({ type: 'pair', instrument: instrumentOfQuote(q) });

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!rows.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter')) return;
    e.preventDefault();
    const at = Math.max(
      0,
      rows.findIndex((r) => r.coin === (cursor ?? shownCoin)),
    );
    if (e.key === 'Enter') {
      const q = rows[at]!;
      if (e.shiftKey) pair(q);
      else pick(q);
      return;
    }
    const next = Math.min(rows.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)));
    setCursor(rows[next]!.coin);
    const el = box.current;
    if (el) {
      const top = HEAD + next * ROW;
      if (top < el.scrollTop + HEAD) el.scrollTop = top - HEAD;
      else if (top + ROW > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW - el.clientHeight;
    }
  };

  const widen = (c: Column) => (e: ReactPointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const start = e.clientX;
    const was = widthOf(c);
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    let now = was;
    const move = (ev: PointerEvent) => {
      now = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(was + ev.clientX - start)));
      const el = box.current;
      if (el)
        el.style.setProperty(
          '--grid',
          shown.map((k) => (k === c ? (k === 'coin' ? `minmax(${now}px, 1fr)` : `${now}px`) : k === 'coin' ? `minmax(${widthOf(k)}px, 1fr)` : `${widthOf(k)}px`)).join(' '),
        );
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      box.current?.style.removeProperty('--grid');
      if (now !== was) set({ widths: { ...st.widths, [c]: now } });
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  const head = (c: Column) => {
    if (c === 'star')
      return (
        <span key={c} className={s.headCell} aria-hidden="true">
          <span className={s.star}>
            <StarGlyph />
          </span>
        </span>
      );
    const key = SORT_OF[c]!;
    const on = sort?.key === key;
    const word = c === 'change' ? t('changeHead', { window: st.window === '1h' ? t('h1') : t('h24') }) : t(`cols.${c}`);
    return (
      <span key={c} className={s.headCell} role="columnheader" aria-sort={on ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          className={`${s.sortable} ${c === 'coin' ? '' : s.num}`}
          aria-sort={on ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
          title={c === 'funding' ? t('fundingAbout') : t('sortBy', { col: word })}
          onClick={() => set({ sort: nextQuoteSort(sort ?? DEFAULT_QUOTE_SORT, key) })}
        >
          <span className={s.cell} style={{ padding: 0 }}>
            {word}
          </span>
          {on && <span className={s.arrow}>{sort!.dir === 'asc' ? '▲' : '▼'}</span>}
        </button>
        <span className={s.resize} role="separator" aria-orientation="vertical" aria-label={t('resize')} title={t('resize')} onPointerDown={widen(c)} />
      </span>
    );
  };

  const cell = (q: Quote, c: Column) => {
    switch (c) {
      case 'star': {
        const on = stars.has(q.coin);
        return (
          <span key={c} className={s.headCell}>
            <button
              type="button"
              className={s.star}
              aria-pressed={on}
              aria-label={on ? t('unstar') : t('star')}
              title={on ? t('unstar') : t('star')}
              onClick={(e) => {
                e.stopPropagation();
                toggle(q);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <StarGlyph on={on} />
            </button>
          </span>
        );
      }
      case 'coin':
        return (
          <span key={c} className={s.cell}>
            <MarketCell quote={q} />
          </span>
        );
      case 'price':
        return (
          <span key={c} className={`${s.cell} ${s.num}`}>
            {fig.price(q)}
          </span>
        );
      case 'change': {
        const n = changeOf(q, st.window);
        return (
          <span key={c} className={`${s.cell} ${s.num} ${moveClass(n)}`}>
            {fig.pct(n)}
          </span>
        );
      }
      case 'volume':
        return (
          <span key={c} className={`${s.cell} ${s.num} ${s.dim}`}>
            {fig.usd(q.volume)}
          </span>
        );
      case 'funding':
        return (
          <span key={c} className={`${s.cell} ${s.num} ${s.dim}`}>
            {fig.funding(q.funding)}
          </span>
        );
      case 'openInterest':
        return (
          <span key={c} className={`${s.cell} ${s.num} ${s.dim}`}>
            {fig.usd(q.openInterest)}
          </span>
        );
      case 'maxLeverage':
        return (
          <span key={c} className={`${s.cell} ${s.num} ${s.faint}`}>
            {q.maxLeverage === null ? '—' : t('leverage', { n: String(q.maxLeverage) })}
          </span>
        );
    }
  };

  const setFilter = (patch: Partial<QuoteFilter>) => set({ filter: { ...st.filter, ...patch } });
  const toggleType = (m: MarketType) => setFilter({ types: st.filter.types.includes(m) ? st.filter.types.filter((x) => x !== m) : [...st.filter.types, m] });
  const current = shownCoin;

  return (
    <div className={s.win} style={linkStyle(link)}>
      <div className={s.bar} ref={bar}>
        <div className={s.tabs} role="tablist" aria-label={t('windows.quotes')}>
          {QUOTE_TABS.map((tab) => (
            <button key={tab} type="button" role="tab" className={s.tab} aria-selected={st.tab === tab} title={t(`tabs.${tab}`)} onClick={() => set({ tab })}>
              {tab === 'favorites' ? <StarGlyph on={st.tab === tab} /> : t(`tabs.${tab}`)}
            </button>
          ))}
        </div>
        <span className={s.search}>
          <input
            className={s.field}
            type="search"
            value={query}
            placeholder={t('search')}
            aria-label={t('searchLabel')}
            onChange={(e) => setQuery(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </span>
        <span className={s.seg} role="group" aria-label={t('window')}>
          {(['1h', '24h'] as const).map((w) => (
            <button key={w} type="button" aria-pressed={st.window === w} onClick={() => set({ window: w })}>
              {w === '1h' ? t('h1') : t('h24')}
            </button>
          ))}
        </span>
        <button
          type="button"
          className={s.icon}
          aria-expanded={panel === 'filter'}
          aria-label={filters ? t('filters', { n: filters }) : t('filter')}
          title={filters ? t('filters', { n: filters }) : t('filter')}
          onClick={() => setPanel(panel === 'filter' ? null : 'filter')}
        >
          <FilterGlyph />
          {filters > 0 && <span className={s.badge}>{filters}</span>}
        </button>
        <button type="button" className={s.icon} aria-expanded={panel === 'columns'} aria-label={t('settings')} title={t('settings')} onClick={() => setPanel(panel === 'columns' ? null : 'columns')}>
          <GearGlyph />
        </button>
      </div>
      {panel === 'filter' && (
        <div className={s.panel} ref={panelBox}>
          <div className={s.line}>
            <span className={s.label}>{t('minVolume')}</span>
            <span className={s.chips}>
              {VOLUME_STEPS.map((v) => (
                <button key={v} type="button" className={s.chip} aria-pressed={st.filter.minVolume === v} onClick={() => setFilter({ minVolume: v })}>
                  {v === 0 ? t('any') : fig.usd(v)}
                </button>
              ))}
            </span>
          </div>
          <div className={s.line}>
            <span className={s.label}>{t('types')}</span>
            <span className={s.chips}>
              {MARKET_TYPES.map((m) => (
                <button key={m} type="button" className={s.chip} aria-pressed={st.filter.types.includes(m)} onClick={() => toggleType(m)}>
                  {t(`kinds.${m}`)}
                </button>
              ))}
            </span>
          </div>
          <div className={s.line}>
            <span className={s.label}>
              {t('changeRange')} · {st.window === '1h' ? t('h1') : t('h24')}
            </span>
            <span className={s.pair}>
              <Bound value={st.filter.changeFrom} label={t('from')} onValue={(changeFrom) => setFilter({ changeFrom })} />
              <span className={s.faint}>…</span>
              <Bound value={st.filter.changeTo} label={t('to')} onValue={(changeTo) => setFilter({ changeTo })} />
              {filters > 0 && (
                <button type="button" className={s.link} onClick={() => set({ filter: NO_FILTER })}>
                  {t('reset')}
                </button>
              )}
            </span>
          </div>
        </div>
      )}
      {panel === 'columns' && (
        <div className={s.panel} ref={panelBox}>
          <div className={s.line}>
            <span className={s.label}>{t('columns')}</span>
            <span className={s.chips}>
              {OPTIONAL.map((c) => (
                <label key={c} className={s.check}>
                  <input type="checkbox" checked={!st.hidden.includes(c)} onChange={() => set({ hidden: st.hidden.includes(c) ? st.hidden.filter((x) => x !== c) : [...st.hidden, c] })} />
                  {t(`cols.${c}`)}
                </label>
              ))}
            </span>
          </div>
        </div>
      )}
      <div ref={box} className={s.list} role="grid" aria-label={t('windows.quotes')} aria-rowcount={rows.length} tabIndex={0} onKeyDown={onKey} style={{ ['--grid' as string]: grid } as CSSProperties}>
        <div className={s.head} role="row" style={{ gridTemplateColumns: 'var(--grid)' }}>
          {shown.map(head)}
        </div>
        {!quotes.length ? (
          <div className={s.empty}>{t('loading')}</div>
        ) : !rows.length ? (
          <div className={s.empty}>{st.tab === 'favorites' && !query && !filters ? t('emptyFavorites') : t('empty')}</div>
        ) : (
          <div style={{ height: rows.length * ROW, position: 'relative' }}>
            {rows.slice(from, to).map((q, i) => (
              <div
                key={q.coin}
                role="row"
                className={s.row}
                aria-current={q.coin === current ? 'true' : undefined}
                data-cursor={q.coin === cursor || undefined}
                style={{
                  position: 'absolute',
                  top: (from + i) * ROW,
                  gridTemplateColumns: 'var(--grid)',
                  outline: q.coin === cursor && q.coin !== current ? '1px solid rgba(238,241,255,0.14)' : undefined,
                  outlineOffset: -1,
                }}
                onClick={() => pick(q)}
                onDoubleClick={() => pair(q)}
              >
                {shown.map((c) => cell(q, c))}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className={s.foot}>
        <span className={s.keep}>{t('count', { n: rows.length })}</span>
        <span className={s.grow} />
        <span>{t('rowHint')}</span>
      </div>
    </div>
  );
}

/** A bound of the change typed by the person: kept as typed while it is being typed, read when it is a number. */
function Bound({ value, label, onValue }: { value: number | null; label: string; onValue: (n: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  return (
    <input
      className={s.field}
      inputMode="decimal"
      value={text}
      placeholder={label}
      aria-label={label}
      onChange={(e) => {
        setText(e.target.value);
        const n = boundOf(e.target.value);
        if (n !== null || !e.target.value.trim()) onValue(n);
      }}
    />
  );
}
