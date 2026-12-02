'use client';

import { useMemo, useState } from 'react';
import { useT } from '@/i18n/client';
import type { Book } from '@/lib/book/book';
import { cents, tenthsOf } from '@/lib/predictions/chance';
import { formatAskPrice, usePredictPrefs } from '@/lib/predictions/prefs';
import s from './predictions.module.css';

/**
 * Dual-mode Orderbook & 0–100¢ Cumulative Depth Histogram (inspired by best-in-class prediction terminals):
 * - Beginner view (`depth`): visual 0–100¢ cumulative depth curves (green bids vs coral/cyan asks) with spread pill.
 * - Pro view (`ladder`): vertical Price / Shares / Total orderbook ladder.
 */
export function DepthHistogram({ book, label }: { book: Book | null; label: string }) {
  const t = useT('predictions');
  const bids = useMemo(() => tenthsOf(book?.bids ?? [], 'bid').slice(0, 24), [book]);
  const asks = useMemo(() => tenthsOf(book?.asks ?? [], 'ask').slice(0, 24), [book]);
  const bestBid = bids[0]?.price ?? null;
  const bestAsk = asks[0]?.price ?? null;
  const spread = bestBid !== null && bestAsk !== null ? Math.max(0, bestAsk - bestBid) : null;

  const { bidPath, bidArea, askPath, askArea, maxCum, loPx, hiPx } = useMemo(() => {
    const bidPts: { px: number; cum: number }[] = [];
    let c = 0;
    for (const l of bids) {
      c += l.size * l.price;
      bidPts.push({ px: l.price, cum: c });
    }
    const askPts: { px: number; cum: number }[] = [];
    c = 0;
    for (const l of asks) {
      c += l.size * l.price;
      askPts.push({ px: l.price, cum: c });
    }
    const allPx = [...bidPts.map((p) => p.px), ...askPts.map((p) => p.px)];
    const rawLo = allPx.length ? Math.min(...allPx) : 0;
    const rawHi = allPx.length ? Math.max(...allPx) : 1;
    const pad = Math.max(0.05, (rawHi - rawLo) * 0.15);
    const lo = Math.max(0, rawLo - pad);
    const hi = Math.min(1, rawHi + pad);
    const span = Math.max(0.02, hi - lo);
    const maxC = Math.max(10, bidPts.at(-1)?.cum ?? 0, askPts.at(-1)?.cum ?? 0);
    const W = 400;
    const H = 112;
    const xOf = (px: number) => ((px - lo) / span) * W;
    const yOf = (cum: number) => H - 8 - (cum / maxC) * (H - 18);

    const makeStep = (pts: { px: number; cum: number }[], reverse: boolean) => {
      if (pts.length === 0) return { line: '', area: '' };
      const ordered = reverse ? [...pts].reverse() : pts;
      const cmds: string[] = [];
      ordered.forEach((pt, i) => {
        const x = xOf(pt.px).toFixed(1);
        const y = yOf(pt.cum).toFixed(1);
        if (i === 0) cmds.push(`M${x},${y}`);
        else {
          const prevY = yOf(ordered[i - 1]!.cum).toFixed(1);
          cmds.push(`L${x},${prevY} L${x},${y}`);
        }
      });
      const firstX = xOf(ordered[0]!.px).toFixed(1);
      const lastX = xOf(ordered.at(-1)!.px).toFixed(1);
      return { line: cmds.join(' '), area: `${cmds.join(' ')} L${lastX},${H} L${firstX},${H} Z` };
    };

    const b = makeStep(bidPts, true);
    const a = makeStep(askPts, false);
    return { bidPath: b.line, bidArea: b.area, askPath: a.line, askArea: a.area, maxCum: maxC, loPx: lo, hiPx: hi };
  }, [bids, asks]);

  if (!book) return <p className={s.dim} style={{ padding: '14px 0', margin: 0 }}>{t('book.noQuotes')}</p>;
  if (bids.length === 0 && asks.length === 0) return <p className={s.dim} style={{ padding: '14px 0', margin: 0 }}>{t('book.noQuotes')}</p>;

  return (
    <div className={s.depthBox} aria-label={label}>
      <div className={s.depthHead}>
        <span>
          <b className={s.up}>Bid {bestBid !== null ? cents(bestBid) : '—'}</b>
          <span className={s.dim}> · </span>
          <b className={s.down}>Ask {bestAsk !== null ? cents(bestAsk) : '—'}</b>
        </span>
        <span className={`${s.dim} ${s.num}`}>
          {t('book.spread')}: {spread !== null ? cents(spread) : '—'} · Max ${Math.round(maxCum).toLocaleString('en-US')}
        </span>
      </div>
      <svg className={s.depthSvg} viewBox="0 0 400 112" preserveAspectRatio="none" role="img" aria-label={label}>
        {bidArea && <path d={bidArea} fill="rgba(85, 230, 165, 0.16)" />}
        {bidPath && <path d={bidPath} fill="none" stroke="var(--long)" strokeWidth="2" />}
        {askArea && <path d={askArea} fill="rgba(255, 107, 138, 0.16)" />}
        {askPath && <path d={askPath} fill="none" stroke="var(--short)" strokeWidth="2" />}
      </svg>
      <div className={`${s.depthAxis} ${s.num}`}>
        <span>{cents(loPx)}</span>
        <span>{cents((loPx + hiPx) / 2)}</span>
        <span>{cents(hiPx)}</span>
      </div>
    </div>
  );
}

/** Mode switcher pills (`Book` | `Depth`) for switching between vertical ladder and cumulative depth curve. */
export function BookModeToggle({ mode, onChange }: { mode: 'ladder' | 'depth'; onChange: (m: 'ladder' | 'depth') => void }) {
  const tp = useT('predictPro');
  return (
    <div className={s.dualToggle} role="group" aria-label={tp('inspector.dualDepth')}>
      <button type="button" className={`${s.dualBtn} ${mode === 'ladder' ? s.dualBtnOn : ''}`} aria-pressed={mode === 'ladder'} onClick={() => onChange('ladder')}>
        {tp('inspector.dualLadder')}
      </button>
      <button type="button" className={`${s.dualBtn} ${mode === 'depth' ? s.dualBtnOn : ''}`} aria-pressed={mode === 'depth'} onClick={() => onChange('depth')}>
        {tp('inspector.dualDepth')}
      </button>
    </div>
  );
}

/** Compact single-outcome ladder + depth switcher used in the Screener Side Inspector. */
export function CompactDualBook({ book, title }: { book: Book | null; title: string }) {
  const [mode, setMode] = useState<'ladder' | 'depth'>('depth');
  const oddsFmt = usePredictPrefs((st) => st.oddsFormat);
  const t = useT('predictions');
  const asks = useMemo(() => tenthsOf(book?.asks ?? [], 'ask').slice(0, 5), [book]);
  const bids = useMemo(() => tenthsOf(book?.bids ?? [], 'bid').slice(0, 5), [book]);
  const most = Math.max(1, ...asks.map((l) => l.size), ...bids.map((l) => l.size));
  const askRows = useMemo(() => {
    let total = 0;
    return asks.map((l) => ({ ...l, total: (total += l.size) })).reverse();
  }, [asks]);
  const bidRows = useMemo(() => {
    let total = 0;
    return bids.map((l) => ({ ...l, total: (total += l.size) }));
  }, [bids]);
  const spread = asks[0] && bids[0] ? asks[0].price - bids[0].price : null;

  return (
    <div className={s.compactBook}>
      <div className={s.compactBookHead}>
        <span className={s.dim}>{title}</span>
        <BookModeToggle mode={mode} onChange={setMode} />
      </div>
      {mode === 'depth' ? (
        <DepthHistogram book={book} label={title} />
      ) : (
        <div className={s.book}>
          <div className={s.bookHead}>
            <span>{t('book.price')}</span>
            <span>{t('book.shares')}</span>
            <span>{t('book.total')}</span>
          </div>
          {askRows.map((l) => (
            <div key={`a${l.price}`} className={`${s.bookRow} ${s.bookAsk}`}>
              <i style={{ width: `${(l.size / most) * 100}%` }} />
              <span className={s.num}>{formatAskPrice(l.price, oddsFmt)}</span>
              <span className={s.num}>{l.size.toLocaleString('en-US')}</span>
              <span className={`${s.num} ${s.dim}`}>{l.total.toLocaleString('en-US')}</span>
            </div>
          ))}
          <div className={s.spread}>
            <span>{t('book.spread')}</span>
            <span className={s.num}>{spread !== null ? cents(spread) : book ? t('book.noQuotes') : '—'}</span>
          </div>
          {bidRows.map((l) => (
            <div key={`b${l.price}`} className={`${s.bookRow} ${s.bookBid}`}>
              <i style={{ width: `${(l.size / most) * 100}%` }} />
              <span className={s.num}>{formatAskPrice(l.price, oddsFmt)}</span>
              <span className={s.num}>{l.size.toLocaleString('en-US')}</span>
              <span className={`${s.num} ${s.dim}`}>{l.total.toLocaleString('en-US')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
