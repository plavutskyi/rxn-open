'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useHref, useT } from '@/i18n/client';
import type { LiveSetup, SetupHorizon, SetupKind } from '@/engine/screener-pro';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import { candlesFor, useMovers } from '@/lib/movers/feed';
import { drawTile, paletteOf, type Palette } from './draw';
import v from './screener-v2.module.css';

let setupPalette: Palette | null = null;

const KINDS: readonly ('all' | SetupKind)[] = ['all', 'near_level', 'volume_burst', 'range_break', 'funding_squeeze', 'btc_decouple'];

function SetupMiniChart({ setup, onInspect }: { setup: LiveSetup; onInspect: (coin: string) => void }) {
  const t = useT('movers');
  const canvas = useRef<HTMLCanvasElement>(null);
  const coinVer = useMovers((st) => st.coinVersion[setup.coin] ?? 0);
  const frame = setup.horizon === 'scalp' ? '5m' : '15m';
  const candles = candlesFor(setup.coin, frame);
  const pxText = setup.price !== null ? formatPrice(setup.price, setup.szDecimals) : null;

  const paint = useRef(() => {});
  paint.current = () => {
    const el = canvas.current;
    const data = candlesFor(setup.coin, frame);
    if (!el || !data || data.length === 0) return;
    setupPalette ??= paletteOf(el);
    drawTile(
      el,
      data,
      setupPalette,
      pxText,
      4.4,
      setup.nearLevel ? { price: setup.nearLevel.price, low: setup.nearLevel.low, high: setup.nearLevel.high } : null,
    );
  };
  useEffect(() => {
    paint.current();
  }, [setup.coin, frame, coinVer, pxText, setup.nearLevel?.price, setup.nearLevel?.low, setup.nearLevel?.high]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => paint.current());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className={v.setupChart} onClick={() => onInspect(setup.coin)}>
      <canvas ref={canvas} className={v.chartCanvas} />
      {(!candles || candles.length === 0) && <span className={v.chartEmpty}>{t('tile.reading')}</span>}
    </div>
  );
}

/**
 * Live Setups Feed (honest upgrade over Digash Formations):
 * Real-time observable Hyperliquid market states — approaching levels, volume bursts, 24h range extremes, funding
 * squeeze pressure, and BTC decoupling — each rendered as a crisp glass card with live candlestick chart + 6 metrics.
 * Zero fabricated winrates, zero duplicate spam.
 */
export function ScreenerSetups({
  setups,
  pinnedCoins,
  onInspect,
  onToggleFocus,
}: {
  setups: readonly LiveSetup[];
  pinnedCoins: ReadonlySet<string>;
  onInspect: (coin: string) => void;
  onToggleFocus: (coin: string, price: number | null) => void;
}) {
  const t = useT('movers');
  const href = useHref();
  const [kind, setKind] = useState<'all' | SetupKind>('all');
  const [horizon, setHorizon] = useState<'all' | SetupHorizon>('all');

  const filtered = useMemo(
    () => setups.filter((s) => (kind === 'all' || s.kind === kind) && (horizon === 'all' || s.horizon === horizon)),
    [setups, kind, horizon],
  );

  const summaryText = (s: LiveSetup): string => {
    switch (s.kind) {
      case 'near_level':
        return t('v2.setups.desc.near_level', {
          pct: s.nearLevel ? s.nearLevel.pct.toFixed(2) : '0',
          n: String(s.nearLevel?.touches ?? 2),
        });
      case 'volume_burst':
        return t('v2.setups.desc.volume_burst', { x: s.burst !== null ? s.burst.toFixed(1) : '2.5' });
      case 'range_break':
        return t(s.direction === 'up' ? 'v2.setups.desc.range_high' : 'v2.setups.desc.range_low', {
          pct: s.change24h !== null ? formatPct(s.change24h) : '—',
        });
      case 'funding_squeeze':
        return t(s.direction === 'up' ? 'v2.setups.desc.squeeze_short' : 'v2.setups.desc.squeeze_long', {
          rate: s.funding !== null ? `${(s.funding * 100).toFixed(4)}%` : '—',
        });
      case 'btc_decouple':
        return t('v2.setups.desc.btc_decouple', {
          rs: s.rsVsBtc !== null ? `${s.rsVsBtc >= 0 ? '+' : ''}${s.rsVsBtc.toFixed(1)}%` : '—',
        });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className={v.setupsBar}>
        <div className={v.presetsRow}>
          {KINDS.map((k) => {
            const cnt = k === 'all' ? setups.length : setups.filter((s) => s.kind === k).length;
            return (
              <button key={k} type="button" className={v.presetBtn} aria-pressed={kind === k} onClick={() => setKind(k)}>
                <span>{t(`v2.setups.kind.${k}`)}</span>
                <span className={v.presetCount}>{cnt}</span>
              </button>
            );
          })}
        </div>
        <div className={v.seg}>
          {(['all', 'scalp', 'intraday'] as const).map((h) => (
            <button key={h} type="button" className={v.segBtn} aria-pressed={horizon === h} onClick={() => setHorizon(h)}>
              {t(`v2.setups.horizon.${h}`)}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={v.tableCard} style={{ padding: 36, textAlign: 'center', color: 'var(--text-dim)' }}>
          {t('v2.setups.empty')}
        </div>
      ) : (
        <div className={v.setupsGrid}>
          {filtered.map((s) => {
            const pinned = pinnedCoins.has(s.coin);
            const tagCls =
              s.kind === 'near_level' || s.kind === 'volume_burst'
                ? v.heatGold
                : s.direction === 'up'
                  ? v.heatUpStrong
                  : s.direction === 'down'
                    ? v.heatDownStrong
                    : v.heatViolet;
            return (
              <article key={s.id} className={v.setupCard} data-setup={s.kind}>
                <div className={v.setupHead}>
                  <div className={v.setupHeadLeft}>
                    <strong className={v.coinTicker}>{s.symbol}</strong>
                    <span className={`${v.setupTag} ${tagCls}`}>{t(`v2.setups.kind.${s.kind}`)}</span>
                    <span className={v.setupHorizon}>{t(`v2.setups.horizon.${s.horizon}`)}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, fontVariantNumeric: 'tabular-nums' }}>
                    <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                      {s.price !== null ? formatPrice(s.price, s.szDecimals) : '—'}
                    </span>
                    <span className={s.change24h !== null && s.change24h < 0 ? v.down : v.up} style={{ fontWeight: 700, fontSize: 12.5 }}>
                      {s.change24h !== null ? formatPct(s.change24h) : '—'}
                    </span>
                  </div>
                </div>

                <SetupMiniChart setup={s} onInspect={onInspect} />

                <div className={v.setupStrip}>
                  <div className={v.setupStripCell}>
                    <small>{t('v2.cols.natr')}</small>
                    <b>{s.natr !== null ? `${s.natr.toFixed(2)}%` : '—'}</b>
                  </div>
                  <div className={v.setupStripCell}>
                    <small>{t('v2.cols.funding')}</small>
                    <b className={s.funding !== null && s.funding < 0 ? v.up : undefined}>
                      {s.funding !== null ? `${(s.funding * 100).toFixed(3)}%` : '—'}
                    </b>
                  </div>
                  <div className={v.setupStripCell}>
                    <small>{t('v2.cols.volume')}</small>
                    <b>{formatUsdCompact(s.volume)}</b>
                  </div>
                  <div className={v.setupStripCell}>
                    <small>{t('v2.cols.oi')}</small>
                    <b>{formatUsdCompact(s.openInterest)}</b>
                  </div>
                  <div className={v.setupStripCell}>
                    <small>{t('v2.cols.corr')}</small>
                    <b>{s.corrBtc !== null ? s.corrBtc.toFixed(2) : '—'}</b>
                  </div>
                  <div className={v.setupStripCell}>
                    <small>{t('v2.cols.burst')}</small>
                    <b className={s.burst !== null && s.burst >= 2 ? v.up : undefined}>
                      {s.burst !== null ? `×${s.burst.toFixed(1)}` : '—'}
                    </b>
                  </div>
                </div>

                <p className={v.setupSummary}>{summaryText(s)}</p>

                <div className={v.setupFoot}>
                  <button type="button" className={v.setupBtn} onClick={() => onToggleFocus(s.coin, s.price)}>
                    {pinned ? `★ ${t('v2.plan.inPlan')}` : `+ ${t('v2.plan.addShort')}`}
                  </button>
                  <button type="button" className={v.setupBtn} onClick={() => onInspect(s.coin)}>
                    {t('v2.inspect.button')}
                  </button>
                  <a className={`${v.setupBtn} ${v.setupBtnPrimary}`} href={href(`/trade?market=${s.coin}`)}>
                    {t('v2.inspect.tradeShort')} ↗
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
