'use client';

import { useMemo, useState } from 'react';
import { useT } from '@/i18n/client';
import { squarifyTreemap, type ProRow } from '@/engine/screener-pro';
import { formatPct, formatUsdCompact } from '@/lib/market/hyperliquid';
import v from './screener-v2.module.css';

type SizeMetric = 'volume' | 'openInterest';
type ColorMetric = 'change24h' | 'change1h' | 'funding' | 'natr';

function tileColor(row: ProRow, metric: ColorMetric): string {
  if (metric === 'natr') {
    const n = row.natr ?? 0;
    const t = Math.min(1, n / 1.4);
    const a = 0.22 + t * 0.58;
    return `linear-gradient(155deg, rgba(153,69,255,${a.toFixed(2)}), rgba(68,26,128,${(a * 0.9).toFixed(2)}))`;
  }
  if (metric === 'funding') {
    const f = (row.funding ?? 0) * 10_000; // bps/h
    const t = Math.min(1, Math.abs(f) / 3);
    const a = 0.2 + t * 0.62;
    return f < 0
      ? `linear-gradient(155deg, rgba(20,200,130,${a.toFixed(2)}), rgba(10,110,72,${(a * 0.9).toFixed(2)}))`
      : `linear-gradient(155deg, rgba(225,65,55,${a.toFixed(2)}), rgba(125,28,24,${(a * 0.9).toFixed(2)}))`;
  }
  const pct = metric === 'change1h' ? (row.change1h ?? 0) : (row.change24h ?? 0);
  const cap = metric === 'change1h' ? 4 : 10;
  const t = Math.min(1, Math.abs(pct) / cap);
  if (Math.abs(pct) < 0.2) return 'linear-gradient(155deg, rgba(46,42,68,0.85), rgba(26,24,42,0.92))';
  const a = 0.26 + t * 0.62;
  return pct > 0
    ? `linear-gradient(155deg, rgba(16,185,129,${a.toFixed(2)}), rgba(6,95,70,${(a * 0.95).toFixed(2)}))`
    : `linear-gradient(155deg, rgba(239,68,68,${a.toFixed(2)}), rgba(127,29,29,${(a * 0.95).toFixed(2)}))`;
}

function metricLabel(row: ProRow, metric: ColorMetric): string {
  if (metric === 'change24h') return row.change24h !== null ? formatPct(row.change24h) : '—';
  if (metric === 'change1h') return row.change1h !== null ? formatPct(row.change1h) : '—';
  if (metric === 'natr') return row.natr !== null ? `${row.natr.toFixed(2)}%` : '—';
  return row.funding !== null ? `${(row.funding * 100).toFixed(4)}%` : '—';
}

/**
 * Interactive Squarified Treemap Heatmap (CoinGlass / Finviz clarity without Digash's overlapping radar bubbles).
 * Click any block to open its linked Quick-Inspect panel with live levels, walls, and 1-click trade.
 */
export function ScreenerHeatmap({
  rows,
  selectedCoin,
  onSelect,
}: {
  rows: readonly ProRow[];
  selectedCoin: string | null;
  onSelect: (coin: string) => void;
}) {
  const t = useT('movers');
  const [sizeBy, setSizeBy] = useState<SizeMetric>('volume');
  const [colorBy, setColorBy] = useState<ColorMetric>('change24h');

  const topRows = useMemo(() => {
    return rows
      .filter((r) => (sizeBy === 'volume' ? r.volume > 0 : r.openInterest > 0))
      .slice()
      .sort((a, b) => (sizeBy === 'volume' ? b.volume - a.volume : b.openInterest - a.openInterest))
      .slice(0, 36);
  }, [rows, sizeBy]);

  const byId = useMemo(() => new Map(topRows.map((r) => [r.coin, r])), [topRows]);

  const rects = useMemo(
    () =>
      squarifyTreemap(
        topRows.map((r) => ({ id: r.coin, weight: Math.pow(sizeBy === 'volume' ? r.volume : r.openInterest, 0.72) })),
        100,
        100,
      ),
    [topRows, sizeBy],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className={v.heatmapControls}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className={v.dim} style={{ fontSize: 12, fontWeight: 600 }}>
            {t('v2.heatmap.sizeBy')}
          </span>
          <div className={v.seg}>
            <button type="button" className={v.segBtn} aria-pressed={sizeBy === 'volume'} onClick={() => setSizeBy('volume')}>
              {t('v2.cols.volume')}
            </button>
            <button type="button" className={v.segBtn} aria-pressed={sizeBy === 'openInterest'} onClick={() => setSizeBy('openInterest')}>
              {t('v2.cols.oi')}
            </button>
          </div>
          <span className={v.dim} style={{ fontSize: 12, fontWeight: 600, marginLeft: 6 }}>
            {t('v2.heatmap.colorBy')}
          </span>
          <div className={v.seg}>
            {(['change24h', 'change1h', 'funding', 'natr'] as const).map((m) => (
              <button key={m} type="button" className={v.segBtn} aria-pressed={colorBy === m} onClick={() => setColorBy(m)}>
                {t(`v2.heatmap.metric.${m}`)}
              </button>
            ))}
          </div>
        </div>
        <span className={v.dim} style={{ fontSize: 12 }}>
          {t('v2.heatmap.hint')}
        </span>
      </div>

      <div className={v.heatmapStage}>
        {rects.map((rect) => {
          const row = byId.get(rect.id);
          if (!row) return null;
          // Size text strictly against both height % and width % so short horizontal tiles never clip top glyphs.
          const big = rect.h >= 14 && rect.w >= 12;
          const mid = !big && rect.h >= 8.2 && rect.w >= 7.5;
          const compact = !big && !mid && rect.h >= 4.6 && rect.w >= 5.5;
          const fontSize = big ? 16 : mid ? 11.5 : compact ? 10 : 9;
          const metricSize = big ? 13 : mid ? 10 : 9.5;
          const showMetric = big || mid || (compact && rect.w >= 11);
          const inlineRow = compact && rect.w >= 11;
          return (
            <button
              key={rect.id}
              type="button"
              className={`${v.heatTile} ${row.coin === selectedCoin ? v.heatTileSelected : ''}`}
              style={{
                left: `${rect.x}%`,
                top: `${rect.y}%`,
                width: `${rect.w}%`,
                height: `${rect.h}%`,
              }}
              title={`${row.symbol} · ${metricLabel(row, colorBy)} · ${formatUsdCompact(sizeBy === 'volume' ? row.volume : row.openInterest)}`}
              onClick={() => onSelect(row.coin)}
            >
              <div
                className={v.heatTileInner}
                style={{
                  background: tileColor(row, colorBy),
                  flexDirection: inlineRow ? 'row' : 'column',
                  gap: inlineRow ? 4 : big ? 2 : 1,
                  padding: big ? '6px 7px' : mid ? '2px 4px' : '1px 3px',
                }}
              >
                <span className={v.heatSym} style={{ fontSize }}>
                  {row.symbol}
                </span>
                {showMetric && (
                  <span className={v.heatMetric} style={{ fontSize: metricSize }}>
                    {metricLabel(row, colorBy)}
                  </span>
                )}
                {big && (
                  <span className={v.heatSub}>
                    {formatUsdCompact(sizeBy === 'volume' ? row.volume : row.openInterest)}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
