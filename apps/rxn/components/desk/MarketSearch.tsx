'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import { watchClose } from '@/lib/close-watcher';
import { capAt, supplyFor, type Supply } from '@/lib/market/cap';
import { useFavourites } from '@/lib/market/favourites';
import { formatUsdCompact } from '@/lib/market/hyperliquid';
import { listLines, type MarketRow } from '@/lib/market/markets';
import {
  clampSize,
  COLUMN_PX,
  FIXED_PX,
  fitColumns,
  nextPickerSort,
  orderOfPicker,
  PICKER_COLUMNS,
  PICKER_KEY,
  PICKER_KEY_V1,
  PICKER_SIZE,
  pickerRows,
  pickerTabs,
  QUICK,
  readPicker,
  shownColumns,
  type PickerColumn,
  type PickerKept,
  type PickerSize,
  type PickerSort,
  type PickerSortKey,
  type PickerTab,
  type Quick,
} from '@/lib/market/picker';
import { useMarket } from '@/lib/market/store';
import { useSupply } from '@/lib/market/supply';
import type { ScreenRow } from '@/lib/screener/screen';
import { cells, MarketName, Star, StarGlyph, useFavouritesLoaded } from '../markets/MarketList';
import { useScreenerReads, useScreenRows } from '../markets/useRows';
import s from './search.module.css';

/** What the device kept of the picker: the tab, the order, the columns put away, the size — read once, written on each change. */
function useKept(): [PickerKept, (change: Partial<PickerKept>) => void] {
  const [kept, setKept] = useState<PickerKept>(() => {
    try {
      return readPicker(localStorage.getItem(PICKER_KEY), localStorage.getItem(PICKER_KEY_V1));
    } catch {
      return readPicker(null);
    }
  });
  const change = useCallback((next: Partial<PickerKept>) => {
    setKept((before) => {
      const after = { ...before, ...next };
      try {
        localStorage.setItem(PICKER_KEY, JSON.stringify(after));
        localStorage.removeItem(PICKER_KEY_V1);
      } catch {
        /* A private window keeps the choice for this visit. */
      }
      return after;
    });
  }, []);
  return [kept, change];
}

/** New asks the venue for the listings' dates: only while New is on, never for a plain look at the list. */
function NewReads({ rows }: { rows: readonly ScreenRow[] }) {
  useScreenerReads(rows, true);
  return null;
}

/** Two small triangles: both quiet while the column orders nothing, the one of the order lit. */
function SortMark({ dir }: { dir: 'asc' | 'desc' | null }) {
  return (
    <svg className={s.sortMark} data-dir={dir ?? undefined} viewBox="0 0 8 12" aria-hidden="true">
      <path className={s.sortUp} d="M4 1.5 7 5H1z" />
      <path className={s.sortDown} d="M4 10.5 1 7h6z" />
    </svg>
  );
}

/** A column's head that orders the list by it: largest first, then the other way, then the list's own order again. */
function Head({ id, sort, onSort, children, end = true }: { id: PickerSortKey; sort: PickerSort | null; onSort: (s: PickerSort | null) => void; children: ReactNode; end?: boolean }) {
  const t = useT('desk');
  const on = sort?.key === id;
  return (
    <button type="button" className={`${s.head} ${on ? s.headOn : ''} ${end ? s.headEnd : ''}`} onClick={() => onSort(nextPickerSort(sort, id))}>
      {children}
      <SortMark dir={on ? sort.dir : null} />
      {on && <span className="sr-only">{t(sort.dir === 'asc' ? 'markets.sortAsc' : 'markets.sortDesc')}</span>}
    </button>
  );
}

/** Whether a hand at a desk holds a mouse: there the search keeps the keys after a press on a tab, a filter or a head. */
const fineHand = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

type Edge = 'e' | 's' | 'se';
const STEP_PX = 24;

/**
 * Pick a market of any dex — a screener in the window itself: tabs of the favourites, all, the classes
 * and the memes; quick filters (gainers, losers, new); any column in order by a press — largest first, the other way,
 * then the list's own order — with the market cap right after the price and the day's move, from the sources its «i»
 * names; a star on every row, the same star as on /markets; the columns the person keeps. The window is drawn wider or
 * narrower by its right edge, its foot or its corner (a double click: back to the size it opens at), kept on this
 * device; on a narrow window the columns furthest right step out. Type to find a market by its ticker or the name a
 * person knows; ↑ ↓ and Enter to choose, ← → for the tabs while the search is empty, Escape to leave. A market on several
 * venues is one line, on its busiest (or the venue open now); every block follows what is picked — unless the caller asks
 * for a market of its own (`onPick`: the desk's «+ Ladder»), and then only that caller takes it. A phone gets the
 * whole screen, the name, the price and the day's move — nothing to draw.
 */
export function MarketSearch({ onClose, left, onPick }: { onClose: () => void; left?: number; onPick?: (coin: string) => void }) {
  const t = useT('desk');
  useFavouritesLoaded();
  const [query, setQuery] = useState('');
  const [quick, setQuick] = useState<Quick | null>(null);
  const [kept, keep] = useKept();
  const [at, setAt] = useState(0);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [capInfo, setCapInfo] = useState(false);
  const { rows } = useScreenRows();
  const notes = useMarket((st) => st.notes);
  const coin = useMarket((st) => st.coin);
  const favourites = useFavourites((st) => st.coins);
  const supplies = useSupply((st) => st.supplies);
  useEffect(() => useSupply.getState().want(), []);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const tabsBox = useRef<HTMLDivElement>(null);
  const infoBox = useRef<HTMLDivElement>(null);
  const supplyOf = useCallback((r: MarketRow): Supply | null => supplyFor(supplies, r.coin, r.price), [supplies]);
  const capOf = useCallback((r: MarketRow) => capAt(supplyOf(r), r.price), [supplyOf]);
  const tabs = useMemo(() => pickerTabs(rows), [rows]);
  const tab: PickerTab = tabs.includes(kept.tab) ? kept.tab : 'all';
  const sort = kept.sort;
  const order = orderOfPicker(sort, quick);
  const shown = shownColumns(kept);

  // The columns a window this wide holds: measured as it is drawn, a render only when the set that fits changes.
  const width = useRef<number>(kept.size?.width ?? PICKER_SIZE.width);
  const [, setFitted] = useState('');
  const columns = fitColumns(shown, width.current);
  const shownKey = shown.join(',');
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      width.current = el.getBoundingClientRect().width;
      setFitted(`${shownKey}|${fitColumns(shownKey ? (shownKey.split(',') as PickerColumn[]) : [], width.current).join(',')}`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [shownKey]);

  // The order is set when the words, the tab, the filter or the column change, or markets arrive: the prices tick under
  // the hand, the rows do not move — Enter picks the row that is lit. A sorted column takes the figures of that moment.
  const latest = useRef(rows);
  latest.current = rows;
  const orderKey = `${query}|${tab}|${quick}|${sort?.key}:${sort?.dir}|${[...favourites].join(',')}`;
  const ordered = useMemo(() => pickerRows(latest.current, { tab, quick, query, sort, favourites, notes, capOf }).map((r) => r.coin), [orderKey, notes, rows.length, capOf]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(() => {
    const byCoin = new Map(rows.map((r) => [r.coin, r]));
    const lines = listLines(ordered.map((c) => byCoin.get(c)).filter((r): r is ScreenRow => r !== undefined), coin);
    return lines.map((g) => ({ key: g.key, row: g.shown, venues: g.venues.map((v) => v.coin) }));
  }, [ordered, rows, coin]);

  // At a desk the keys go straight into the search. Under a finger the list is what the person came for: the search is
  // not focused, or the phone's keyboard would rise over half of it (seen on a Seeker, 14.11.2026) — a tap on it brings
  // the keyboard, and the window itself takes the focus meanwhile.
  useEffect(() => {
    if (fineHand()) input.current?.focus();
    else panel.current?.focus({ preventScroll: true });
  }, []);
  // Android's Back closes the picker rather than leaving the page — in RXN for Android, the app.
  const closeNow = useRef(onClose);
  closeNow.current = onClose;
  useEffect(() => watchClose(() => closeNow.current()), []);
  useEffect(() => setAt(0), [query, tab, quick, sort?.key, sort?.dir]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-at="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  useEffect(() => {
    tabsBox.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab]);
  useEffect(() => {
    if (!capInfo) return;
    const away = (event: PointerEvent) => !infoBox.current?.contains(event.target as Node) && setCapInfo(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [capInfo]);

  /** After a press with the mouse, the keys go back to the search: type, ↑ ↓, Enter, ← → as before. */
  const back = () => {
    if (fineHand()) input.current?.focus({ preventScroll: true });
  };
  /* What a pick does: the market every block follows — or, asked for one market alone (a ladder of its own), that one. */
  const pick = (c: string) => {
    if (onPick) onPick(c);
    else useMarket.getState().select(c);
    onClose();
  };
  const setTab = (next: PickerTab) => keep({ tab: next });
  const onSort = (next: PickerSort | null) => {
    keep({ sort: next });
    back();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (capInfo) setCapInfo(false);
      else if (columnsOpen) setColumnsOpen(false);
      else onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setAt((i) => Math.min(i + 1, found.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setAt((i) => Math.max(i - 1, 0));
    } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && query === '' && event.target === input.current) {
      event.preventDefault();
      const i = tabs.indexOf(tab);
      setTab(tabs[(i + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]!);
    } else if (event.key === 'Enter' && found[at] && event.target === input.current) {
      event.preventDefault();
      pick(found[at].row.coin);
    }
  };

  /* ———— the window drawn wider or narrower ———— */

  const room = () => {
    const box = panel.current?.getBoundingClientRect();
    return { width: window.innerWidth - (box?.left ?? 16) - 16, height: window.innerHeight - (box?.top ?? 60) - 16 };
  };
  const draw = (size: PickerSize) => {
    panel.current?.style.setProperty('--w', `${size.width}px`);
    panel.current?.style.setProperty('--h', `${size.height}px`);
  };
  const onDrag = (edge: Edge) => (event: ReactPointerEvent<HTMLElement>) => {
    const el = panel.current;
    if (!el || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const box = el.getBoundingClientRect();
    const from = { x: event.clientX, y: event.clientY };
    const space = room();
    let size: PickerSize = { width: box.width, height: box.height };
    el.dataset.resizing = 'true';
    const move = (e: PointerEvent) => {
      size = clampSize({ width: edge === 's' ? box.width : box.width + e.clientX - from.x, height: edge === 'e' ? box.height : box.height + e.clientY - from.y }, space);
      draw(size);
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      delete el.dataset.resizing;
      keep({ size });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  };
  const onResizeKey = (edge: Exclude<Edge, 'se'>) => (event: KeyboardEvent<HTMLElement>) => {
    const grow = edge === 'e' ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
    const step = grow[event.key as keyof typeof grow];
    if (!step || !panel.current) return;
    event.preventDefault();
    event.stopPropagation();
    const box = panel.current.getBoundingClientRect();
    const size = clampSize({ width: box.width + (edge === 'e' ? step * STEP_PX : 0), height: box.height + (edge === 's' ? step * STEP_PX : 0) }, room());
    draw(size);
    keep({ size });
  };
  const reset = () => {
    panel.current?.style.removeProperty('--w');
    panel.current?.style.removeProperty('--h');
    keep({ size: null });
  };

  const tabName = (id: PickerTab): ReactNode =>
    id === 'favourites' ? (
      <>
        <StarGlyph on /> <span className={s.tabWord}>{t('markets.favourites')}</span>
      </>
    ) : id === 'all' ? (
      t('markets.all')
    ) : id === 'memes' ? (
      t('search.memes')
    ) : id === 'other' ? (
      t('markets.other')
    ) : (
      t(`markets.classes.${id}`)
    );

  // Each figure at its width, the name taking the rest; a window drawn wider spreads the figures too, not only the name.
  const figure = (px: number) => `minmax(${px}px, 0.3fr)`;
  const grid = { ['--cols' as string]: ['24px', 'minmax(0, 1fr)', figure(FIXED_PX.price), figure(FIXED_PX.change), ...columns.map((c) => figure(COLUMN_PX[c]))].join(' ') } as CSSProperties;
  const sourceOf = (sup: Supply) => (sup.source === 'sec' ? t('search.capSource.sec', { date: sup.asOf ?? '' }) : t(`search.capSource.${sup.source}`));
  const cell = (c: PickerColumn, r: ScreenRow): ReactNode => {
    if (c === 'volume') return <span key={c} className={s.dim}>{cells.volume(r)}</span>;
    if (c === 'openInterest') return <span key={c} className={s.dim}>{cells.openInterest(r)}</span>;
    if (c === 'funding') return <span key={c} className={cells.fundingTone(r)}>{cells.funding(r)}</span>;
    const sup = supplyOf(r);
    const cap = capAt(sup, r.price);
    return cap === null || !sup ? (
      <span key={c} className={s.faint}>
        —
      </span>
    ) : (
      <span key={c} className={s.cap} title={sourceOf(sup)}>
        {formatUsdCompact(cap)}
      </span>
    );
  };
  const head = (c: PickerColumn) => (c === 'volume' ? t('search.heads.volume') : c === 'openInterest' ? t('markets.columns.openInterestShort') : c === 'funding' ? t('search.heads.funding') : t('search.heads.cap'));
  const empty = tab === 'favourites' && favourites.size === 0 && !query ? t('markets.empty.favourites') : quick === 'new' ? t('markets.empty.noNew') : t('search.none');
  const size = kept.size;
  const frame = {
    ...(left === undefined ? {} : { left, ['--left' as string]: `${left}px` }),
    ...(size ? { ['--w' as string]: `${size.width}px`, ['--h' as string]: `${size.height}px` } : {}),
  } as CSSProperties;

  // Over the whole page, out of any block's or column's layer: on a phone it covers the site's bar and its tabs.
  return createPortal(
    <>
      <div className={s.scrim} onPointerDown={onClose} aria-hidden="true" />
      <div ref={panel} className={s.panel} style={frame} role="dialog" aria-modal="true" aria-label={t('search.dialog')} tabIndex={-1} onKeyDown={onKey}>
        <div className={s.field}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.label')}
            aria-controls="rxn-market-list"
            aria-activedescendant={found[at] ? `rxn-m-${at}` : undefined}
            spellCheck={false}
            autoComplete="off"
          />
          <kbd className={s.esc}>Esc</kbd>
          <button type="button" className={s.cancel} onClick={onClose}>
            {t('search.cancel')}
          </button>
        </div>
        <div ref={tabsBox} className={s.tabs} role="tablist" aria-label={t('search.tabsLabel')}>
          {tabs.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-label={id === 'favourites' ? t('markets.favourites') : undefined}
              className={`${s.tab} ${id === 'favourites' ? s.tabStar : ''}`}
              onClick={() => {
                setTab(id);
                back();
              }}
            >
              {tabName(id)}
            </button>
          ))}
        </div>
        <div className={s.tools}>
          <div className={s.quick} role="group" aria-label={t('search.quickLabel')}>
            {QUICK.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={quick === id}
                className={`${s.chip} ${id === 'gainers' ? s.chipUp : id === 'losers' ? s.chipDown : ''}`}
                onClick={() => {
                  setQuick(quick === id ? null : id);
                  back();
                }}
              >
                {t(`search.quick.${id}`)}
              </button>
            ))}
          </div>
          {(sort || quick) && (
            <button
              type="button"
              className={s.reset}
              onClick={() => {
                setQuick(null);
                onSort(null);
              }}
            >
              {t('search.reset')}
            </button>
          )}
          <div className={s.columnsBox}>
            <button type="button" className={s.columnsButton} aria-expanded={columnsOpen} aria-label={t('search.columns')} title={t('search.columns')} onClick={() => setColumnsOpen((v) => !v)}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <rect x="2" y="3" width="12" height="10" rx="1" />
                <path d="M6 3v10M10 3v10" />
              </svg>
            </button>
            {columnsOpen && (
              <div className={s.columnsPop} role="group" aria-label={t('search.columns')}>
                {PICKER_COLUMNS.map((c) => {
                  const on = !kept.hidden.includes(c);
                  return (
                    <button key={c} type="button" role="switch" aria-checked={on} className={s.columnRow} onClick={() => keep({ hidden: on ? [...kept.hidden, c] : kept.hidden.filter((x) => x !== c) })}>
                      <span>{t(`search.columnNames.${c}`)}</span>
                      <span className={s.switch} aria-hidden="true" />
                    </button>
                  );
                })}
                <p className={s.columnsNote}>{t('search.capNote')}</p>
              </div>
            )}
          </div>
        </div>
        <div className={s.heads} style={grid}>
          <span aria-hidden="true" />
          <Head id="symbol" sort={order} onSort={onSort} end={false}>
            {t('search.heads.market')}
          </Head>
          <Head id="price" sort={order} onSort={onSort}>
            {t('search.heads.price')}
          </Head>
          <Head id="change" sort={order} onSort={onSort}>
            {t('search.heads.change')}
          </Head>
          {columns.map((c) =>
            c === 'cap' ? (
              <span key={c} ref={infoBox} className={s.headWith}>
                <Head id={c} sort={order} onSort={onSort}>
                  {head(c)}
                </Head>
                <button type="button" className={s.info} aria-expanded={capInfo} aria-controls="rxn-cap-info" aria-label={t('search.capInfo.label')} title={t('search.capInfo.label')} onClick={() => setCapInfo((v) => !v)}>
                  i
                </button>
                {capInfo && (
                  <div id="rxn-cap-info" role="note" className={s.capInfo}>
                    <p className={s.capWhat}>{t('search.capInfo.what')}</p>
                    <ul>
                      <li>{t('search.capInfo.crypto')}</li>
                      <li>{t('search.capInfo.stocks')}</li>
                      <li>{t('search.capInfo.hyperliquid')}</li>
                      <li>{t('search.capInfo.none')}</li>
                    </ul>
                  </div>
                )}
              </span>
            ) : (
              <Head key={c} id={c} sort={order} onSort={onSort}>
                {head(c)}
              </Head>
            ),
          )}
        </div>
        <div ref={list} id="rxn-market-list" className={s.list} role="listbox" aria-label={t('search.list')}>
          {found.map(({ key, row: r, venues }, i) => (
            <div key={key} className={`${s.line} ${i === at ? s.at : ''}`} style={grid} data-at={i} onPointerEnter={() => setAt(i)}>
              <Star coin={r.coin} symbol={r.symbol} coins={venues} />
              <button id={`rxn-m-${i}`} type="button" role="option" aria-selected={r.coin === coin} className={s.row} onClick={() => pick(r.coin)}>
                <MarketName row={r} lev={false} venues={venues.length} />
                <span>{cells.price(r)}</span>
                <span className={cells.changeTone(r)}>{cells.change(r)}</span>
                {columns.map((c) => cell(c, r))}
              </button>
            </div>
          ))}
          {rows.length > 0 && !found.length && <p className={s.none}>{empty}</p>}
        </div>
        {/* The window's right edge, its foot and its corner: drawn by a hand, or moved by the arrows on a focused edge. */}
        <span
          className={s.edgeE}
          role="separator"
          aria-orientation="vertical"
          aria-label={t('search.resize.width')}
          aria-valuemin={PICKER_SIZE.minWidth}
          aria-valuemax={PICKER_SIZE.maxWidth}
          aria-valuenow={Math.round(width.current)}
          tabIndex={0}
          title={t('search.resize.title')}
          onPointerDown={onDrag('e')}
          onDoubleClick={reset}
          onKeyDown={onResizeKey('e')}
        />
        <span className={s.edgeS} role="separator" aria-orientation="horizontal" aria-label={t('search.resize.height')} tabIndex={0} title={t('search.resize.title')} onPointerDown={onDrag('s')} onDoubleClick={reset} onKeyDown={onResizeKey('s')} />
        <span className={s.corner} aria-hidden="true" title={t('search.resize.title')} onPointerDown={onDrag('se')} onDoubleClick={reset} />
        {quick === 'new' && <NewReads rows={rows.filter((r) => r.fresh || r.listed === null).slice(0, 40)} />}
      </div>
    </>,
    document.body,
  );
}
