'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { typeOf, type Quote } from '@/engine/screen';
import { useDeskMarks } from '@/lib/desklink/marks';
import { LINK_HEX } from '@/lib/workspace/colors';
import type { LinkColor } from '@/lib/workspace/contract';
import { formatPrice } from '@/lib/market/hyperliquid';
import s from './desk.module.css';

/**
 * What every window of the desk's navigation shares: a market as one cell (its ticker, its type, the dot of the
 * person's own position in the desk's colour of a position), figures as the desk writes them, and the list that draws
 * only the rows in view. The windows themselves take the desk's window contract (`lib/workspace/contract.ts`).
 */

/** The window root's style: the group's colour for the bar of the row it shows. */
export const linkStyle = (link: LinkColor | null): CSSProperties => (link ? ({ ['--link' as string]: LINK_HEX[link] } as CSSProperties) : {});

/** A market's type tag: SPOT, a HIP-3 dex's name, none for Hyperliquid's own perps. */
export function KindTag({ quote }: { quote: Pick<Quote, 'kind' | 'dex'> }) {
  const t = useT('quotes');
  const type = typeOf(quote);
  if (type === 'perp') return null;
  if (type === 'spot') return <span className={`${s.tag} ${s.tagSpot}`}>{t('kinds.spot')}</span>;
  return (
    <span className={`${s.tag} ${s.tagHip3}`} title={t('kinds.hip3')}>
      {quote.dex}
    </span>
  );
}

/** A market as one cell: the dot of the person's own position, the ticker as people call it, its type, its name dim. */
export function MarketCell({ quote, name = true }: { quote: Quote; name?: boolean }) {
  const t = useT('quotes');
  const mine = useDeskMarks((st) => st.held.has(quote.coin));
  const named = name && quote.name !== quote.base;
  return (
    <span className={s.coin}>
      {mine && <span className={s.mine} role="img" aria-label={t('mine')} title={t('mine')} />}
      <span className={s.base}>{quote.base}</span>
      <KindTag quote={quote} />
      {named && <span className={`${s.faint} ${s.cell}`}>{quote.name}</span>}
    </span>
  );
}

/** The figures as the desk writes them. */
export function useFigures() {
  const f = useFormat();
  return {
    price: (q: Pick<Quote, 'price' | 'pxSz'>) => (q.price === null ? '—' : formatPrice(q.price, q.pxSz)),
    pct: (n: number | null, digits = 2) => (n === null ? '—' : `${f.number(n, { signDisplay: 'exceptZero', minimumFractionDigits: digits, maximumFractionDigits: digits })}%`),
    usd: (n: number | null) => (n === null ? '—' : f.usd(n, { notation: 'compact', maximumFractionDigits: n >= 1e9 ? 2 : 1 })),
    funding: (n: number | null) => (n === null ? '—' : `${f.number(n * 100, { signDisplay: 'exceptZero', minimumFractionDigits: 4, maximumFractionDigits: 4 })}%`),
    number: f.number,
    /** A moment on the person's own clock: «14:05:09». */
    time: (t: number) => f.date(t, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: localZone() }),
    /** How long ago, in the largest whole unit: «2 days ago», «5 minutes ago». */
    ago: (t: number, now = Date.now()) => {
      const s = Math.max(0, (now - t) / 1000);
      if (s >= 86_400) return f.relative(-Math.floor(s / 86_400), 'day');
      if (s >= 3_600) return f.relative(-Math.floor(s / 3_600), 'hour');
      return f.relative(-Math.max(1, Math.floor(s / 60)), 'minute');
    },
  };
}

/** The person's own time zone, as the browser knows it. */
const localZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

/** The colour class of a change: up — the desk's buy, down — its sell. */
export const moveClass = (n: number | null): string => (n === null || n === 0 ? s.dim : n > 0 ? s.buy : s.sell);

/** The rows in view of a list of fixed-height rows, and a few past each edge. */
export function useVisible(box: RefObject<HTMLDivElement | null>, count: number, row: number, head = 0): Readonly<{ from: number; to: number }> {
  const [view, setView] = useState({ top: 0, height: 600 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setView({ top: el.scrollTop, height: el.clientHeight });
    read();
    el.addEventListener('scroll', read, { passive: true });
    const sizes = new ResizeObserver(read);
    sizes.observe(el);
    return () => {
      el.removeEventListener('scroll', read);
      sizes.disconnect();
    };
  }, [box]);
  const from = Math.max(0, Math.floor((view.top - head) / row) - 8);
  const to = Math.min(count, Math.ceil((view.top - head + view.height) / row) + 8);
  return { from, to };
}

/** Closes a panel on a press outside it or Escape. */
export function useDismiss(open: boolean, close: () => void, ...boxes: RefObject<HTMLElement | null>[]): void {
  const held = useRef(close);
  held.current = close;
  const inside = useCallback((target: EventTarget | null) => boxes.some((b) => b.current && target instanceof Node && b.current.contains(target)), [boxes]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!inside(e.target)) held.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') held.current();
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key);
    };
  }, [open, inside]);
}
