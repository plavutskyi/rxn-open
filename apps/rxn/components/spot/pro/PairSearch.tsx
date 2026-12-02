'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import { watchClose } from '@/lib/close-watcher';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import { LIST_TABS, pairsIn, type ListTab } from '@/lib/spot/categories';
import { useSpotDesk } from '@/lib/spot/desk';
import { labelOf, searchPairs, sortPairs, type ListedPair, type SortKey } from '@/lib/spot/list';
import { StarGlyph } from '../../markets/MarketList';
import ms from '../../markets/markets.module.css';
import s from '../../desk/search.module.css';
import { useListFigures } from './hooks';

/** Whether a hand at a desk holds a mouse: there the search keeps the keys after a press on a tab or a head. */
const fineHand = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Two small triangles: both quiet while the column orders nothing, the one of the order lit. */
function SortMark({ dir }: { dir: 'asc' | 'desc' | null }) {
  return (
    <svg className={s.sortMark} data-dir={dir ?? undefined} viewBox="0 0 8 12" aria-hidden="true">
      <path className={s.sortUp} d="M4 1.5 7 5H1z" />
      <path className={s.sortDown} d="M4 10.5 1 7h6z" />
    </svg>
  );
}

/**
 * The spot pairs' picker: the perps terminal's market window (`components/desk/MarketSearch.tsx`), the same frame, field,
 * tabs, heads and rows, over the spot list — All, Favourites, Crypto, Memes, Stocks, New (`lib/spot/categories.ts`), a
 * search that looks through every pair, the order by name, price, the day's move or volume, a star on every row. Type
 * to find a pair; ↑ ↓ and Enter to choose, ← → for the tabs while the search is empty, Escape to leave. A phone gets the
 * whole screen: the name, the price and the day's move.
 */
export function PairSearch({ list, chosen, left, onChoose, onClose }: { list: readonly ListedPair[]; chosen: string | null; left?: number; onChoose: (pair: ListedPair) => void; onClose: () => void }) {
  const t = useT('spot');
  const td = useT('desk');
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const favs = useSpotDesk((st) => st.favs);
  const sort = useSpotDesk((st) => st.sort);
  const tab = useSpotDesk((st) => st.tab);
  const figures = useListFigures();
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const tabsBox = useRef<HTMLDivElement>(null);
  const searching = query.trim() !== '';

  /* The order is set when the words, the tab, the order or the stars change, or pairs arrive: the prices tick under the
     hand, the rows do not move — Enter picks the row that is lit. */
  const latest = useRef(figures);
  latest.current = figures;
  const shown = useMemo(
    () => (searching ? searchPairs(list, query) : sortPairs(pairsIn(list, tab, favs), sort.key, sort.dir, latest.current, favs)),
    [list, query, searching, tab, sort, favs],
  );

  useEffect(() => {
    if (fineHand()) input.current?.focus();
    else panel.current?.focus({ preventScroll: true });
  }, []);
  const closeNow = useRef(onClose);
  closeNow.current = onClose;
  useEffect(() => watchClose(() => closeNow.current()), []);
  useEffect(() => setAt(0), [query, tab, sort.key, sort.dir]);
  useEffect(() => {
    rows.current?.querySelector<HTMLElement>(`[data-at="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  useEffect(() => {
    tabsBox.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab]);

  const back = () => {
    if (fineHand()) input.current?.focus({ preventScroll: true });
  };
  const pick = (pair: ListedPair) => {
    onChoose(pair);
    onClose();
  };
  const setTab = (next: ListTab) => {
    useSpotDesk.getState().setTab(next);
    setQuery('');
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setAt((i) => Math.min(i + 1, shown.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setAt((i) => Math.max(i - 1, 0));
    } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && query === '' && event.target === input.current) {
      event.preventDefault();
      const i = LIST_TABS.indexOf(tab);
      setTab(LIST_TABS[(i + (event.key === 'ArrowRight' ? 1 : -1) + LIST_TABS.length) % LIST_TABS.length]!);
    } else if (event.key === 'Enter' && shown[at] && event.target === input.current) {
      event.preventDefault();
      pick(shown[at]);
    }
  };

  const head = (key: SortKey, word: string, end = true): ReactNode => {
    const on = sort.key === key;
    return (
      <button
        type="button"
        className={`${s.head} ${on ? s.headOn : ''} ${end ? s.headEnd : ''}`}
        aria-label={t('list.sortBy', { what: word })}
        onClick={() => {
          useSpotDesk.getState().sortBy(key);
          back();
        }}
        data-testid={`spot-sort-${key}`}
      >
        {word}
        <SortMark dir={on ? (sort.dir === 'down' ? 'desc' : 'asc') : null} />
      </button>
    );
  };

  const grid = { ['--cols' as string]: '24px minmax(0, 1fr) minmax(92px, 0.3fr) minmax(64px, 0.3fr) minmax(76px, 0.3fr)' } as CSSProperties;
  const frame = (left === undefined ? {} : { left, ['--left' as string]: `${left}px` }) as CSSProperties;

  return createPortal(
    <>
      <div className={s.scrim} onPointerDown={onClose} aria-hidden="true" />
      <div ref={panel} className={s.panel} style={frame} role="dialog" aria-modal="true" aria-label={t('list.label')} tabIndex={-1} onKeyDown={onKey} data-testid="spot-picker">
        <div className={s.field}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
          <input
            ref={input}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('list.search')}
            aria-label={t('list.searchLabel')}
            aria-controls="rxn-spot-pairs"
            aria-activedescendant={shown[at] ? `rxn-p-${at}` : undefined}
            spellCheck={false}
            autoComplete="off"
            data-testid="spot-search"
          />
          <kbd className={s.esc}>Esc</kbd>
          <button type="button" className={s.cancel} onClick={onClose}>
            {td('search.cancel')}
          </button>
        </div>
        <div ref={tabsBox} className={s.tabs} role="tablist" aria-label={t('list.tabsLabel')}>
          {LIST_TABS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={!searching && tab === key}
              className={s.tab}
              onClick={() => {
                setTab(key);
                back();
              }}
              data-testid={`spot-cat-${key}`}
            >
              {key === 'favs' ? (
                <>
                  <StarGlyph on /> <span className={s.tabWord}>{t('list.tabs.favs')}</span>
                </>
              ) : (
                t(`list.tabs.${key}`)
              )}
            </button>
          ))}
        </div>
        <div className={s.heads} style={grid}>
          <span aria-hidden="true" />
          {head('name', t('list.pair'), false)}
          {head('price', t('list.price'))}
          {head('change', t('list.change'))}
          {head('volume', t('list.volume'))}
        </div>
        <div ref={rows} id="rxn-spot-pairs" className={s.list} role="listbox" aria-label={t('list.label')} data-testid="spot-pairs">
          {shown.map((pair, i) => {
            const price = figures.price(pair);
            const change = figures.change(pair);
            const starred = favs.has(pair.coin);
            const label = labelOf(pair);
            return (
              <div key={pair.coin} className={`${s.line} ${i === at ? s.at : ''}`} style={grid} data-at={i} onPointerEnter={() => setAt(i)}>
                <button
                  type="button"
                  className={`${ms.star} ${starred ? ms.starOn : ''}`}
                  aria-pressed={starred}
                  aria-label={t(starred ? 'list.unfav' : 'list.fav', { pair: label })}
                  onClick={() => useSpotDesk.getState().star(pair.coin)}
                  data-testid={`spot-star-${pair.name}`}
                >
                  <StarGlyph on={starred} />
                </button>
                <button id={`rxn-p-${i}`} type="button" role="option" aria-selected={pair.coin === chosen} className={s.row} onClick={() => pick(pair)} data-testid={`spot-pair-${pair.name}`}>
                  <span>
                    <b>{pair.name}</b>
                    <span className={s.dim}>/{pair.quote}</span>
                  </span>
                  <span>{price !== null ? formatPrice(price, pair.pxSz) : '—'}</span>
                  <span className={change === null ? s.dim : change < 0 ? ms.down : ms.up} data-testid="spot-move-cell">
                    {change !== null ? formatPct(change) : '—'}
                  </span>
                  <span className={s.dim}>{pair.volume24h !== null ? formatUsdCompact(pair.volume24h) : '—'}</span>
                </button>
              </div>
            );
          })}
          {shown.length === 0 && <p className={s.none}>{searching ? t('list.none', { q: query.trim() }) : t(tab === 'favs' ? 'list.noFavs' : 'list.noneHere')}</p>}
        </div>
      </div>
    </>,
    document.body,
  );
}
