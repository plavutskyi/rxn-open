'use client';

import '@ryntra/core/chart.css';
import { loadChartEngine, parseResolution, RyntraChart, resolutionKey } from '@ryntra/core/chart';
import { useEffect, useMemo, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { ChartLevel, ChartSource, Instrument as ChartInstrument, Resolution } from '@/lib/chart/contract';
import { chartFeed } from '@/lib/chart/feed';
import { RESOLUTIONS } from '@/lib/chart/hyperliquid';
import { decimal, perpsLayersFor } from '@/lib/chart/perps-layers';
import { targetKey, useProHolding } from '@/lib/prodom/hand';
import { usePractice } from '@/lib/practice/store';
import { EMPTY_LEVELS, useSignalLevels } from '@/lib/desklink/levels';
import { linkCrosshair } from '@/lib/workspace/crosshair';
import { tickCount, useChartPrefs } from '@/lib/chart/prefs';
import type { WindowProps } from '@/lib/workspace/contract';
import { useWire } from '@/lib/workspace/market';
import { ChartSettings, IntervalPicker } from '../../chart/ChartControls';
import { useChartLang } from '../../chart/lang';
import cs from '../../chart/chart.module.css';
import { useChartTrade } from './ChartTrade';
import { Waiting } from './Waiting';
import s from './windows.module.css';

// The chart's drawing engine is asked for as this code arrives, not once the chart is drawn: the candles wait for nothing.
if (typeof window !== 'undefined') void loadChartEngine().catch(() => undefined);

/** The core chart's indicators, counted in a worker from this site's own file. */
const indicatorWorker = () => new Worker(new URL('../../chart/indicator-worker.ts', import.meta.url), { type: 'module' });

/** Drawings stay in this browser until there is a profile on a server to keep them. */
const DRAWINGS = { profile: null };

/** The interval a chart window opens on, until the person picks another. */
const DEFAULT_FRAME = '1m';

/** The core chart's key of an interval: `1D`, `1W` and `1M` for a day, a week and a month; a lower `d` or `w` read as theirs. */
const keyOf = (value: string): string => value.replace(/^(\d+)d$/, '$1D').replace(/^(\d+)w$/, '$1W');

/** An interval as a window's settings keep it: a time (`1m`), never a count of trades — the desk's charts are time. */
function frameOf(value: unknown): Resolution {
  const key = typeof value === 'string' && tickCount(value) === null ? keyOf(value) : DEFAULT_FRAME;
  return parseResolution(key) ?? parseResolution(DEFAULT_FRAME)!;
}

/** Every time interval the source serves on a market, and the market as the chart's source names it (its trading basis). */
function useFrames(source: ChartSource, coin: string | null): Readonly<{ frames: readonly Resolution[]; found: ChartInstrument | null }> {
  const [frames, setFrames] = useState<readonly Resolution[]>(RESOLUTIONS.filter((r) => r.kind === 'time'));
  const [found, setFound] = useState<ChartInstrument | null>(null);
  useEffect(() => {
    if (!coin) return;
    let on = true;
    source
      .instrument(coin)
      .then((got) => {
        if (!on) return;
        setFrames(got.resolutions.filter((r) => r.kind === 'time'));
        setFound(got);
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [source, coin]);
  return { frames, found: found?.id === coin ? found : null };
}

/**
 * The person's position on the chart's market, as the desk's order books hold it (Demo's paper account or the live one,
 * whichever the tab trades): its entry — the average price — as a level across the candles, labelled with its side, size
 * and result now. The desk's one colour of a position is the chart's level colour for it.
 */
function usePositionLevel(kind: 'perp' | 'spot', coin: string | null, basis: ChartInstrument['trading_basis'] | null): ChartLevel | null {
  const t = useT('workspace');
  const f = useFormat();
  const demo = usePractice((st) => st.on);
  const held = useProHolding(demo ? 'paper' : 'live', coin ? targetKey(kind, coin) : '');
  const position = held.position;
  return useMemo(() => {
    if (!basis || !position || position.size === 0 || !position.entry || !(position.entry > 0)) return null;
    const size = f.number(Math.abs(position.size), { maximumFractionDigits: 8 });
    const label = t(position.size > 0 ? 'chart.long' : 'chart.short', { size, price: f.number(position.entry, { maximumFractionDigits: 8 }) });
    return { id: 'position', kind: 'level', price: decimal(position.entry), basis, label };
  }, [basis, position, f, t]);
}

/**
 * A chart window: the core chart of the window's own market — its perp, or its spot pair — at the window's own
 * interval, so three charts of one coin stand at 1m, 1h and 1d side by side. The look (candles, scale, volume, colours,
 * time zone) is the page's one choice, as on the terminal; the interval and the pins are the window's. It trades with a
 * click in either of two modes, with Close and Reverse at its foot (`ChartTrade.tsx`) — «View» every time it
 * opens, and again on the way to Live.
 */
export function ChartWindow({ id, instrument, link, settings, onSettings }: WindowProps) {
  const t = useT('chart');
  const w = useT('workspace');
  const lang = useChartLang();
  const wire = useWire(instrument);
  const look = useChartPrefs((st) => st.look);
  useEffect(() => useChartPrefs.getState().load(), []);
  const source = chartFeed().source;
  const { frames, found } = useFrames(source, wire.coin);
  const position = usePositionLevel(instrument.kind, wire.coin, found?.trading_basis ?? null);
  /* Synced Chart ↔ DOM horizontal signal levels (KeyZ in DOM, broadcast across windows). */
  useEffect(() => useSignalLevels.getState().load(), []);
  const sigLevels = useSignalLevels((st) => (wire.coin ? (st.byCoin[wire.coin] ?? EMPTY_LEVELS) : EMPTY_LEVELS));
  const chartSignalLevels = useMemo<readonly ChartLevel[]>(() => {
    const basis = found?.trading_basis ?? null;
    if (!basis || sigLevels.length === 0) return [];
    return sigLevels.map((lv) => ({
      id: `signal:${lv.id}`,
      kind: 'level' as const,
      price: decimal(lv.price),
      basis,
      label: `${lv.push ? '● ' : ''}${lv.label || 'LVL'}`,
    }));
  }, [found?.trading_basis, sigLevels]);
  /* Trading from the chart: the mode in the chart's bar, the size, Close and Reverse at its foot, the person's orders as levels. */
  const trade = useChartTrade({ instrument, settings, onSettings, basis: found?.trading_basis ?? null });
  const marks = useMemo(
    () =>
      position || trade.levels.length || chartSignalLevels.length
        ? { marks: [], levels: [...(position ? [position] : []), ...trade.levels, ...chartSignalLevels] }
        : null,
    [position, trade.levels, chartSignalLevels],
  );
  /* Charts of one colour share the crosshair: the bar under the pointer in one is lit in the others, whatever their interval. */
  const crosshair = useMemo(() => (link ? { channel: linkCrosshair(link), id } : null), [link, id]);
  const frame = useMemo(() => frameOf(settings.frame), [settings.frame]);
  const pinned = useMemo(() => (Array.isArray(settings.pinned) ? settings.pinned.filter((p): p is string => typeof p === 'string').map(keyOf).slice(0, 12) : ['1m', '5m', '15m', '1h', '4h', '1D']), [settings.pinned]);
  const pick = (r: Resolution) => onSettings({ ...settings, frame: resolutionKey(r) });
  const pin = (key: string) => onSettings({ ...settings, pinned: pinned.includes(key) ? pinned.filter((p) => p !== key) : [...pinned, key] });

  if (!wire.coin) return <Waiting reading={wire.reading} line={instrument.kind === 'spot' ? w('market.noSpot', { coin: instrument.coin }) : w('market.noPerp', { coin: instrument.coin })} />;
  return (
    <div
      ref={trade.capture.ref}
      className={`${cs.root} ${s.chart}`}
      data-place="trade"
      data-mode="candles"
      data-theme={look.colors}
      data-tags={look.tags}
      data-trade={trade.mode}
      onPointerDownCapture={trade.capture.onPointerDownCapture}
      onPointerUpCapture={trade.capture.onPointerUpCapture}
      onPointerEnter={trade.capture.onPointerEnter}
      onPointerMove={trade.capture.onPointerMove}
      onPointerLeave={trade.capture.onPointerLeave}
    >
      <span className={cs.watermark} aria-hidden="true">
        {wire.name}
      </span>
      {lang && (
        <RyntraChart
          key={wire.coin}
          className={cs.core}
          source={source}
          instrument={wire.coin}
          resolution={frame}
          onResolutionChange={pick}
          lang={lang}
          label={t('label', { market: wire.name })}
          symbol={
            <>
              <IntervalPicker frames={frames} current={resolutionKey(frame)} pinned={pinned} tick={null} onPick={pick} onPin={pin} />
              <ChartSettings panels={instrument.kind === 'perp'} />
              {trade.switcher}
            </>
          }
          indicatorWorker={indicatorWorker}
          drawings={DRAWINGS}
          candleType={look.candle}
          scale={look.scale}
          volume={look.volume}
          onVolumeChange={(volume) => useChartPrefs.getState().setLook({ volume })}
          onLookChange={({ candle, scale }) => useChartPrefs.getState().setLook({ candle, scale })}
          grid={look.grid}
          timezone={look.zone ?? undefined}
          marks={marks}
          crosshair={crosshair}
          onPriceClick={trade.onPriceClick}
          {...(instrument.kind === 'perp' ? perpsLayersFor(wire.coin, 'trade', look) : {})}
        />
      )}
      {trade.foot}
    </div>
  );
}
