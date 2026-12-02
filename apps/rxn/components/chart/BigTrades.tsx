'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { agoParts, bigTrades, compactUsd } from '@/lib/perps-chart/tape';
import { useTickFeed } from './TickChart';
import s from './chart.module.css';

/** Rows on the tape at once. */
const ROWS = 4;

/**
 * The market's big trades: the newest taker orders at or over the market's own threshold — the same ones the
 * tick line rings, from the same feed. A buy in mint, a sell in flare. Nothing until the first big one: an empty tape
 * draws nothing at all.
 */
export function BigTrades({ coin }: Readonly<{ coin: string }>) {
  const t = useT('chart');
  const snap = useTickFeed(coin);
  const sz = useMarket((st) => st.known[coin]?.szDecimals ?? null);
  /* The ages tick on their own when the market is quiet. */
  const [, setClock] = useState(0);
  useEffect(() => {
    const every = window.setInterval(() => setClock((n) => n + 1), 5_000);
    return () => window.clearInterval(every);
  }, []);

  const threshold = snap?.market?.bigTradeUsd ?? null;
  const rows = threshold === null || !snap ? [] : bigTrades(snap.fills, threshold, ROWS);
  if (!rows.length || threshold === null) return null;
  const now = Date.now();
  const ago = (ms: number) => {
    const { n, unit } = agoParts(ms);
    return t(`bigTrades.${unit}`, { n: String(n) });
  };

  return (
    <section className={s.tape} aria-label={t('bigTrades.label', { threshold: compactUsd(threshold) })}>
      <header className={s.tapeHead}>
        <span className={s.kicker}>{t('bigTrades.title')}</span>
        <span className={s.tapeFrom}>{t('bigTrades.from', { threshold: compactUsd(threshold) })}</span>
      </header>
      <ol className={s.tapeRows}>
        {rows.map((fill) => (
          <li key={fill.id} className={s.tapeRow} data-side={fill.side ?? 'none'}>
            <i className={s.tapeDot} />
            <b className={s.tapeUsd}>{compactUsd(fill.usd)}</b>
            <span className={s.tapePrice}>{sz === null ? fill.price : formatPrice(fill.price, sz)}</span>
            <span className={s.tapeAgo}>{ago(now - fill.at)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
