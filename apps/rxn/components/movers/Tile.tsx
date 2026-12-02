'use client';

import { memo, useEffect, useRef } from 'react';
import { useHref, useT } from '@/i18n/client';
import type { Frame } from '@/engine/movers';
import type { NearLevel } from '@/engine/near-level';
import type { MarketClass } from '@/lib/market/classes';
import { useFavourites } from '@/lib/market/favourites';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import { deskHrefOf } from '@/lib/movers/desk';
import { candlesFor, isRead, useMovers } from '@/lib/movers/feed';
import { PRO_DESK } from '@/lib/network';
import { drawTile, paletteOf, type Palette } from './draw';
import s from './movers.module.css';

export type TileRow = Readonly<{
  coin: string;
  /** What a person reads: `BTC`, `TSLA`. */
  label: string;
  cls: MarketClass | null;
  price: number | null;
  szDecimals: number;
  change: number | null;
  volume: number;
}>;

/** The width of a candle on the picture, by the room a tile has. */
const stepOf = (width: number) => (width < 220 ? 3.4 : 4.6);

let palette: Palette | null = null;

/** Trades as a person reads them: 980, 45K, 1.2M. */
const countOf = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

/** A level's distance as the tile writes it, as the day's move is written: `+0.42%` over the price, `−0.42%` under it. */
const signedPct = (level: NearLevel) => formatPct(level.side === 'below' ? -level.pct : level.pct);
/** The same without its sign, for a sentence that says the side. */
const unsignedPct = (level: NearLevel) => formatPct(level.pct).replace(/^[+−-]/, '');

/**
 * One market of the grid: its name and class, the price and the day's move, its live candles, and under them
 * the day's volume, volatility and trades — a burst of volume marked beside them. The whole tile is the link to the
 * terminal on this market, in the same window; the star keeps it among the favourites. In Near a level the
 * market's nearest level stands on the picture as a line and beside the figures with its distance and touches.
 */
export const Tile = memo(function Tile({
  row,
  frame,
  onSeen,
  level,
  onExpand,
}: {
  row: TileRow;
  frame: Frame;
  onSeen: (coin: string, seen: boolean) => void;
  level?: NearLevel | null;
  onExpand?: (coin: string) => void;
}) {
  const t = useT('movers');
  const d = useT('desk');
  const lv = useT('levels');
  const href = useHref();
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // Drawn until the browser says the tile stands off screen: a page it has not drawn yet says nothing at all.
  const seen = useRef(true);
  // Redraw only when this coin's own candles, price, or level change (not on unrelated coins' ticks).
  const coinVer = useMovers((st) => st.coinVersion[row.coin] ?? 0);
  const figures = useMovers((st) => st.figures[row.coin]);
  const starred = useFavourites((f) => f.coins.has(row.coin));
  const toggle = useFavourites((f) => f.toggle);
  const candles = candlesFor(row.coin, frame);
  const price = row.price === null ? null : formatPrice(row.price, row.szDecimals);

  // Drawn when this coin's candles, price, frame or level change, on entering the screen, and on a new size.
  const paint = useRef(() => {});
  paint.current = () => {
    const el = canvas.current;
    const now = candlesFor(row.coin, frame);
    if (!el || !now || !seen.current) return;
    palette ??= paletteOf(el);
    drawTile(el, now, palette, price, stepOf(el.clientWidth), level ? { price: level.price, low: level.low, high: level.high } : null);
  };
  useEffect(() => {
    paint.current();
  }, [row.coin, frame, coinVer, price, level?.price, level?.low, level?.high]);

  // The grid reads first what stands on screen, and draws only that.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      seen.current = entry?.isIntersecting ?? false;
      onSeen(row.coin, seen.current);
      paint.current();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      onSeen(row.coin, false);
    };
  }, [row.coin, onSeen]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(() => paint.current());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const quiet = isRead(row.coin) && candles !== null && candles.length === 0;
  const burst = figures?.burst ?? null;
  const tone = row.change === null ? '' : row.change < 0 ? s.down : s.up;
  return (
    <div ref={box} className={s.tile} data-coin={row.coin} data-read={candles ? '1' : '0'}>
      <div className={s.head}>
        <span className={s.ticker}>{row.label}</span>
        {row.cls && <span className={s.cls}>{d(`markets.classOne.${row.cls}`)}</span>}
        <span className={s.price}>{price ?? '—'}</span>
        <span className={`${s.change} ${tone}`}>{row.change === null ? '—' : formatPct(row.change)}</span>
      </div>
      <div className={s.picture}>
        <canvas ref={canvas} className={s.canvas} aria-hidden="true" />
        {!candles && <span className={s.pictureNote}>{t('tile.reading')}</span>}
        {quiet && <span className={s.pictureNote}>{t('tile.quiet')}</span>}
        <span className={s.openHint}>
          {onExpand && (
            <button
              type="button"
              className={s.deskLink}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onExpand(row.coin);
              }}
              aria-label={t('v2.pro.expandTitle')}
              title={t('v2.pro.expandTitle')}
              style={{ cursor: 'pointer', position: 'relative', zIndex: 3 }}
            >
              ⛶ Pro
            </button>
          )}
          <span aria-hidden="true">{t('tile.open')} ↗</span>
          {/* The scalp desk on this market, where the deployment serves the desk: a computer's, so not on a phone. */}
          {PRO_DESK && (
            <a className={s.deskLink} href={href(deskHrefOf(row.coin))} aria-label={t('tile.deskAria', { name: row.label })} data-desk>
              {t('tile.desk')}
            </a>
          )}
        </span>
      </div>
      <div className={s.figures}>
        <span>
          {t('tile.volume')} <b>{formatUsdCompact(row.volume)}</b>
        </span>
        {/* In Near a level the level is the figure: volatility and trades give it their room. */}
        {!level && (
          <span className={s.wide}>
            {t('tile.natr')} <b>{figures?.natr == null ? '—' : `${figures.natr.toFixed(2)}%`}</b>
          </span>
        )}
        {!level && (
          <span className={s.wider}>
            {t('tile.trades')} <b>{figures?.trades == null ? '—' : countOf(figures.trades)}</b>
          </span>
        )}
        {level && (
          <span className={s.near} data-level={level.side} title={level.side === 'at' ? t('tile.atLevelTitle', { touches: lv('touches', { n: level.touches }) }) : t(level.side === 'above' ? 'tile.levelAboveTitle' : 'tile.levelBelowTitle', { pct: unsignedPct(level), touches: lv('touches', { n: level.touches }) })}>
            {level.side === 'at' ? t('tile.atLevel') : t('tile.level', { pct: signedPct(level) })}
            <span className={s.wide}> · {lv('touches', { n: level.touches })}</span>
          </span>
        )}
        {burst !== null && burst >= 2 && (
          <span className={s.burst} title={t('tile.burstTitle', { x: burst.toFixed(1) })}>
            {t('tile.burst', { x: burst.toFixed(1) })}
          </span>
        )}
      </div>
      {/* The whole tile opens the market in the terminal: a link stretched over it, under the star. */}
      <a className={s.link} href={href(`/trade?market=${row.coin}`)} aria-label={t('tile.openAria', { name: row.label })} />
      <button type="button" data-star className={`${s.star} ${starred ? s.starred : ''}`} aria-pressed={starred} aria-label={starred ? t('tile.unstar') : t('tile.star')} onClick={() => toggle(row.coin)}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.6l1.9 4 4.4.5-3.3 3 .9 4.3L8 11.2l-3.9 2.2.9-4.3-3.3-3 4.4-.5z" />
        </svg>
      </button>
    </div>
  );
});
