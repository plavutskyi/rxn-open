'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { groupingsAt, groupStep, ladderInUsd, priceStep, stepDecimals, usdSize, type GroupingId, type Ladder, type LadderRow } from '@/lib/book/book';
import { drawnLadder, type BookView } from '@/lib/book/feed';
import { clockOf, tapeRows } from '@/lib/book/tape';
import { formatPrice, formatSize } from '@/lib/market/hyperliquid';
import { bigTradeUsd } from '@/lib/perps-chart/market';
import { useSpotDesk } from '@/lib/spot/desk';
import type { ListedPair } from '@/lib/spot/list';
import { usePairBook, usePairPrice, usePairTrades } from './hooks';
import s from './pro.module.css';

/**
 * The pair's book and trades: fifteen levels a side — Price · Size · Total — the asks over the spread, the bids
 * under it, at the venue's step or a coarser one, sizes in the coin or in dollars; a price clicked goes into the ticket
 * as a limit. The trades beside it, a buy in mint and a sell in flare, a big one lit.
 */

/** Levels a side: Hyperliquid gives twenty, an exchange's spot shows about fifteen. */
export const BOOK_ROWS = 15;

/** A price written with the decimals of a step. */
const withStep = (price: number, step: number) => {
  const d = stepDecimals(step);
  return price.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
};

/** A step as the grouping menu names it: `1`, `10`, `0.5`, `0.001`. */
const stepText = (step: number) => (step >= 1 ? step.toLocaleString('en-US', { maximumFractionDigits: 0 }) : step.toFixed(stepDecimals(step)));

function Row({ row, ladder, price, size, onPick, pickWord }: { row: LadderRow; ladder: Ladder; price: string; size: (v: number) => string; onPick: () => void; pickWord: string }) {
  const width = ladder.maxCum > 0 ? Math.min(100, (row.cum / ladder.maxCum) * 100) : 0;
  return (
    <button type="button" className={`${s.bookRow} ${row.kind === 'ask' ? s.ask : s.bid} ${row.old ? s.old : ''}`} aria-label={pickWord} onClick={onPick}>
      <i className={s.depth} style={{ width: `${width}%` }} />
      <span className={s.bookPx}>{price}</span>
      <span>{size(row.size)}</span>
      <span className={s.bookTotal}>{size(row.cum)}</span>
    </button>
  );
}

/** The step menu: the venue's own step, or a coarser one for a wider view. */
function StepMenu({ view, price, grouping, onGroup }: { view: BookView | null; price: number | null; grouping: GroupingId; onGroup: (id: GroupingId) => void }) {
  const t = useT('spot');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const sz = view?.szDecimals ?? null;
  if (price === null || sz === null) return null;
  const choices = groupingsAt(price, sz);
  const stored = groupStep(price, grouping, sz);
  const now = choices.find((c) => c.id === grouping) ?? choices.find((c) => Math.abs(c.step - stored) <= stored * 1e-9) ?? choices[0];
  if (!now) return null;
  return (
    <div ref={box} className={s.stepBox}>
      <button type="button" className={s.stepButton} aria-haspopup="listbox" aria-expanded={open} aria-label={t('book.stepLabel', { step: stepText(now.step) })} onClick={() => setOpen((v) => !v)} data-testid="spot-step">
        {stepText(now.step)}
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div className={s.stepMenu} role="listbox" aria-label={t('book.step')}>
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={c.id === now.id}
              className={s.stepItem}
              onClick={() => {
                onGroup(c.id);
                setOpen(false);
              }}
            >
              {stepText(c.step)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** One level's height in the ladder (`.bookRow`), in CSS pixels. */
const ROW_PX = 18;
/** The fewest levels a side a desk's book shows, however short the screen. */
const FEWEST_ROWS = 4;

/**
 * As many levels a side as the book's panel holds, up to `most`: on a short screen the chart's row gives way so the
 * balances stand above the fold, and the book shows fewer levels — the same count on both sides — never a side cut off.
 */
function useFitRows(most: number, on: boolean): [RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement | null>(null);
  const [rows, setRows] = useState(most);
  useEffect(() => {
    const el = box.current;
    if (!on || !el || typeof ResizeObserver === 'undefined') return;
    const fit = () => {
      /* Everything in the book but its levels — the tools, the heads, the spread — then levels in what is left. */
      const rest = [...el.children].filter((kid) => !kid.classList.contains(s.asks) && !kid.classList.contains(s.bids)).reduce((n, kid) => n + kid.getBoundingClientRect().height, 0);
      const fits = Math.floor((el.clientHeight - rest) / (2 * ROW_PX));
      setRows(Math.max(FEWEST_ROWS, Math.min(most, fits)));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [most, on]);
  return [box, on ? rows : most];
}

/** The book of a pair, `rows` levels a side at most (as many as its panel holds on a desk), with its step and its sizes' unit. */
export function SpotBook({ pair, rows: most = BOOK_ROWS, phone = false }: { pair: ListedPair; rows?: number; phone?: boolean }) {
  const [box, rows] = useFitRows(most, !phone);
  const t = useT('spot');
  const f = useFormat();
  const [grouping, setGrouping] = useState<GroupingId>('full');
  const [usd, setUsd] = useState(false);
  useEffect(() => setGrouping('full'), [pair.coin]);
  const view = usePairBook(pair.coin, grouping);
  const price = usePairPrice(pair);
  const drawn = view ? drawnLadder(view, rows) : null;
  const coinLadder = drawn?.ladder ?? null;
  const ladder = coinLadder && usd ? ladderInUsd(coinLadder) : coinLadder;
  const sz = view?.szDecimals ?? pair.pxSz;
  const priceText = (p: number) => (!view || view.grouping === 'full' ? withStep(p, priceStep(p, sz)) : withStep(p, groupStep(p, view.grouping, sz)));
  const size = (v: number) => (usd ? usdSize(v) : formatSize(v, pair.szDecimals));
  const pick = (row: LadderRow, side: 'buy' | 'sell') => {
    /* The level's price as a limit on the side that rests there — an ask a sale, a bid a buy — so a picked level never
       fills at once. On a phone the ticket opens over the book with it, on that side. */
    useSpotDesk.getState().hand({ type: 'limit', price: row.price, side }, phone);
  };
  const unitName = usd ? pair.quote : pair.name;
  const asks = ladder?.asks ?? [];
  const bids = ladder?.bids ?? [];
  const mid = ladder?.mid ?? price;
  const share = ladder?.spreadShare ?? null;
  return (
    <div ref={box} className={`${s.book} ${phone ? s.bookPhone : ''}`} role="group" aria-label={t('book.label')} aria-busy={!drawn || drawn.busy} data-testid="spot-book">
      <div className={s.bookTools}>
        <StepMenu view={view} price={price} grouping={grouping} onGroup={setGrouping} />
        <button type="button" className={s.unitButton} aria-label={t('book.unitLabel', { unit: usd ? pair.name : pair.quote })} onClick={() => setUsd((v) => !v)} data-testid="spot-book-unit">
          {unitName}
        </button>
      </div>
      <div className={`${s.bookRow} ${s.bookHeads}`} aria-hidden="true">
        <span>{t('book.price')}</span>
        <span>
          {t('book.size')} <small>{unitName}</small>
        </span>
        <span className={s.bookTotal}>
          {t('book.total')} <small>{unitName}</small>
        </span>
      </div>
      <div className={s.asks}>
        {Array.from({ length: Math.max(0, rows - asks.length) }, (_, i) => (
          <div key={`wa${i}`} className={`${s.bookRow} ${s.wait}`} aria-hidden="true" />
        ))}
        {ladder && asks.map((row) => <Row key={`a${row.price}`} row={row} ladder={ladder} price={priceText(row.price)} size={size} onPick={() => pick(row, 'sell')} pickWord={t('book.pick', { price: priceText(row.price) })} />)}
      </div>
      <div className={s.spread} data-testid="spot-spread">
        <b>{mid !== null ? formatPrice(mid, pair.pxSz) : '—'}</b>
        {ladder?.spread != null && share !== null && mid !== null && (
          <span>
            {t('book.spread')} {withStep(ladder.spread, priceStep(mid, sz))} · {f.number(share * 100, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%
          </span>
        )}
      </div>
      <div className={s.bids}>
        {ladder && bids.map((row) => <Row key={`b${row.price}`} row={row} ladder={ladder} price={priceText(row.price)} size={size} onPick={() => pick(row, 'buy')} pickWord={t('book.pick', { price: priceText(row.price) })} />)}
        {Array.from({ length: Math.max(0, rows - bids.length) }, (_, i) => (
          <div key={`wb${i}`} className={`${s.bookRow} ${s.wait}`} aria-hidden="true" />
        ))}
      </div>
    </div>
  );
}

/** The pair's newest trades: price, size, time. */
export function SpotTrades({ pair, rows = 32 }: { pair: ListedPair; rows?: number }) {
  const t = useT('spot');
  const fills = usePairTrades(pair.coin);
  const list = tapeRows(fills, pair.volume24h !== null ? bigTradeUsd(pair.volume24h) : null, rows);
  return (
    <div className={s.trades} role="group" aria-label={t('book.trades')} data-testid="spot-trades">
      {/* Beside the book on a wide desk: the tape's name stands where the book's step menu stands, so both heads line up. */}
      <p className={s.tradesTitle}>{t('book.trades')}</p>
      <div className={`${s.bookRow} ${s.bookHeads}`} aria-hidden="true">
        <span>{t('book.price')}</span>
        <span>
          {t('book.size')} <small>{pair.name}</small>
        </span>
        <span className={s.bookTotal}>{t('book.time')}</span>
      </div>
      <ol className={s.tradeRows}>
        {list.map((fill) => (
          <li key={fill.id} className={`${s.bookRow} ${fill.side === 'buy' ? s.bid : s.ask} ${fill.big ? s.big : ''}`}>
            <span className={s.bookPx}>{withStep(fill.price, priceStep(fill.price, pair.pxSz))}</span>
            <span>{formatSize(fill.size, pair.szDecimals)}</span>
            <span className={s.bookTotal}>{clockOf(fill.t)}</span>
          </li>
        ))}
      </ol>
      {list.length === 0 && <p className={s.quiet}>{t('book.noTrades')}</p>}
    </div>
  );
}
