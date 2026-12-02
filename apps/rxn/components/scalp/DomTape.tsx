'use client';

import { useEffect, useMemo, useState } from 'react';
import { rowKey } from '@/engine/dom';
import { useFormat } from '@/i18n/client';
import { keepFills, tapeRows, TAPE_FILLS } from '@/lib/book/tape';
import type { Trade } from '@/lib/chart/hyperliquid';
import { chartFeed } from '@/lib/chart/feed';
import d from './dom.module.css';

/** How far back the tape beside a ladder reaches, ms: a minute from the ladder's edge to the far side. */
const WINDOW_MS = 60_000;
/** How often the circles move along, ms. */
const TICK_MS = 500;
/** Joined taker orders read for the circles at most. */
const MOST = 240;

/**
 * A market's newest fills: the venue's last trades first — a quiet market's tape is not empty — then the same trades the
 * chart's ticks and the order book's tape read, as they come; nothing while `on` is false (the page is hidden).
 */
function useFills(coin: string, on: boolean): readonly Trade[] {
  const [fills, setFills] = useState<{ coin: string; list: readonly Trade[] }>({ coin, list: [] });
  useEffect(() => {
    if (!on) return;
    let kept: Trade[] = [];
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      if (live) setFills({ coin, list: kept });
    };
    const take = (trades: readonly Trade[]) => {
      if (!live) return;
      kept = keepFills(kept, trades.length > TAPE_FILLS ? trades.slice(-TAPE_FILLS) : trades);
      timer ??= setTimeout(flush, 200);
    };
    const feed = chartFeed();
    feed.recentTrades(coin).then(take, () => {});
    const release = feed.holdTrades(coin, take);
    return () => {
      live = false;
      release();
      if (timer) clearTimeout(timer);
    };
  }, [coin, on]);
  return fills.coin === coin ? fills.list : [];
}

/**
 * The tape beside the ladder, as CScalp and Tiger draw it: each taker order a circle on the row of its price — the fills
 * one order took from the book in one go joined into one (`lib/book/tape.ts`) — its size the order's worth, bought in the
 * rising colour and sold in the falling one; the newest at the ladder's edge, moving away over a minute. Orders under
 * `minUsd` are left out. The rows are the ladder's own (`keys`, top first), so a circle stands beside its price.
 */
export function DomTape({ coin, keys, step, rowPx, width, minUsd, on }: { coin: string; keys: readonly number[]; step: number; rowPx: number; width: number; minUsd: number; on: boolean }) {
  const f = useFormat();
  const fills = useFills(coin, on);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [on]);
  const orders = useMemo(() => tapeRows(fills, null, MOST), [fills]);
  if (keys.length === 0 || !(step > 0) || width <= 0) return null;
  const top = keys[0]!;
  const height = keys.length * rowPx;
  const shown = orders.filter((o) => o.usd >= minUsd && now - o.t <= WINDOW_MS && now - o.t >= -2_000);
  const largest = shown.reduce((max, o) => Math.max(max, o.usd), 0);
  const most = Math.max(4, Math.min(rowPx * 0.85, width / 4));
  return (
    <svg className={d.tape} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" data-testid="dom-tape" data-count={shown.length}>
      {shown
        .slice()
        .reverse()
        .map((o) => {
          const index = top - rowKey(o.price, step);
          if (index < 0 || index >= keys.length) return null;
          const r = Math.max(2, most * Math.sqrt(largest > 0 ? o.usd / largest : 0));
          const age = Math.max(0, now - o.t);
          const cx = width - most - (age / WINDOW_MS) * (width - 2 * most);
          const cy = index * rowPx + rowPx / 2;
          return (
            <g key={`${o.id}:${o.t}`} data-side={o.side}>
              <circle className={o.side === 'buy' ? d.bubbleBuy : d.bubbleSell} cx={cx} cy={cy} r={r} />
              {r >= 9 ? (
                <text className={d.bubbleText} x={cx} y={cy} dy="0.32em" textAnchor="middle">
                  {f.compact(o.usd, { maximumFractionDigits: 0 })}
                </text>
              ) : null}
            </g>
          );
        })}
    </svg>
  );
}
