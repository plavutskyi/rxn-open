'use client';

import '@ryntra/core/chart.css';
import { loadChartEngine, parseResolution, RyntraChart, resolutionKey } from '@ryntra/core/chart';
import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n/client';
import type { Resolution } from '@/lib/chart/contract';
import { chartFeed } from '@/lib/chart/feed';
import { RESOLUTIONS } from '@/lib/chart/hyperliquid';
import { DEFAULT_PINNED, togglePin, useChartPrefs } from '@/lib/chart/prefs';
import { labelOf, type ListedPair } from '@/lib/spot/list';
import { ChartSettings, IntervalPicker } from '../../chart/ChartControls';
import { useChartLang } from '../../chart/lang';
import c from '../../chart/chart.module.css';
import s from './pro.module.css';

// The chart's drawing engine is asked for as this code arrives, not once the chart is drawn: the candles wait for nothing.
if (typeof window !== 'undefined') void loadChartEngine().catch(() => undefined);

/**
 * The pair's chart: the terminal's own chart core on the pair's spot candles, from the page's one feed — the
 * same source, intervals, candles, scale and colours as the terminal's chart, kept with the person's chart settings. The
 * interval and its pinned chips are the spot page's own, kept on this device.
 */

const FRAME_KEY = 'rxn.spot.frame.v1';
const PINS_KEY = 'rxn.spot.pins.v1';
const DEFAULT_FRAME = '1h';
const indicatorWorker = () => new Worker(new URL('../../chart/indicator-worker.ts', import.meta.url), { type: 'module' });

const kept = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const keep = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Kept for this visit. */
  }
};

/** The intervals the source serves for a pair: time and ticks, as the terminal's chart offers them. */
function useFrames(coin: string): readonly Resolution[] {
  const [frames, setFrames] = useState<readonly Resolution[]>(RESOLUTIONS);
  useEffect(() => {
    let on = true;
    chartFeed()
      .source.instrument(coin)
      .then((found) => on && setFrames(found.resolutions.filter((r) => r.kind === 'time')))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [coin]);
  return frames;
}

export function SpotChart({ pair }: { pair: ListedPair }) {
  const t = useT('chart');
  const lang = useChartLang();
  const look = useChartPrefs((st) => st.look);
  const [frameKey, setFrameKey] = useState(DEFAULT_FRAME);
  const [pinned, setPinned] = useState<readonly string[]>(DEFAULT_PINNED.trade);
  useEffect(() => {
    useChartPrefs.getState().load();
    const frame = kept(FRAME_KEY);
    if (frame && parseResolution(frame)) setFrameKey(frame);
    try {
      const pins = JSON.parse(kept(PINS_KEY) ?? 'null') as unknown;
      if (Array.isArray(pins) && pins.every((p) => typeof p === 'string')) setPinned(pins as string[]);
    } catch {
      /* The default chips. */
    }
  }, []);
  const frame = useMemo(() => parseResolution(frameKey) ?? parseResolution(DEFAULT_FRAME)!, [frameKey]);
  const frames = useFrames(pair.coin);
  const feed = chartFeed();
  const label = labelOf(pair);
  const pick = (r: Resolution) => {
    const key = resolutionKey(r);
    setFrameKey(key);
    keep(FRAME_KEY, key);
  };
  const pin = (key: string) => {
    const next = togglePin(pinned, key);
    setPinned(next);
    keep(PINS_KEY, JSON.stringify(next));
  };
  return (
    <div className={`${c.root} ${s.chart}`} data-place="trade" data-mode="candles" data-theme={look.colors} data-testid="spot-chart">
      <span className={c.watermark} aria-hidden="true">
        {label}
      </span>
      {lang && (
        <RyntraChart
          className={c.core}
          source={feed.source}
          instrument={pair.coin}
          resolution={frame}
          onResolutionChange={pick}
          lang={lang}
          label={t('label', { market: label })}
          symbol={
            <>
              <IntervalPicker frames={frames} current={resolutionKey(frame)} pinned={pinned} tick={null} onPick={pick} onPin={pin} />
              <ChartSettings panels={false} />
            </>
          }
          indicatorWorker={indicatorWorker}
          candleType={look.candle}
          scale={look.scale}
          volume={look.volume}
          onVolumeChange={(volume) => useChartPrefs.getState().setLook({ volume })}
          onLookChange={({ candle, scale }) => useChartPrefs.getState().setLook({ candle, scale })}
          grid={look.grid}
          timezone={look.zone ?? undefined}
        />
      )}
    </div>
  );
}
