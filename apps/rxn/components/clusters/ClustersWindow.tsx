'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { FRAME_MS, Footprint, HISTORY_INTERVAL, autoGroup, baseStep, deltaOf, frameStart, stepDecimals, volumeOf, type ClusterFrame, type GroupMultiple } from '@/engine/cluster';
import { useT } from '@/i18n/client';
import { clockText, compactSize, priceText } from '@/lib/trades/bubbles';
import { readHistory, type HistoryCandle } from '@/lib/trades/history';
import { tradeStream } from '@/lib/trades/hub';
import { observedDecimals } from '@/lib/trades/market';
import { CLUSTER_DEFAULTS, CLUSTER_FRAMES, CLUSTER_MODES, COL_WIDTH, GROUPS, MAX_USD, RATIO_PICKS, RATIO_RANGE, ROW_HEIGHT, clusterSettings, type ClusterSettings } from '@/lib/trades/settings';
import type { StreamState, TradeStream } from '@/lib/trades/stream';
import { fitCanvas, inSight, useBox, useFigures } from '@/components/tape/canvas';
import { Amount, Chips, GearButton, Panel, Row, Toggle } from '@/components/tape/Panel';
import { LINK_HEX } from '@/lib/workspace/colors';
import type { WindowProps } from '@/lib/workspace/contract';
import { useWire } from '@/lib/workspace/market';
import w from '@/components/tape/window.module.css';
import { AXIS_W, FOOT_H, drawClusters, plotOf, type ClusterHit } from './draw';
import s from './clusters.module.css';

const TICK_MS = 250;
const GROUP_EVERY_MS = 5_000;
/** Below this width the bar's frames and modes fold into lists. */
const NARROW_W = 620;

/** The window's footprint: one frame, one step, fed from the shared stream's buffer by its own cursor. */
class ClusterModel {
  readonly stream: TradeStream;
  readonly frame: ClusterFrame;
  readonly frameMs: number;
  fp: Footprint | null = null;
  /** The decimals the step was built on; a market read later with others builds it again. */
  decimals: number | null = null;
  last: { price: number; up: boolean; time: number } | null = null;
  skew = 0;
  private skewKnown = false;
  private cursor = 0;

  constructor(stream: TradeStream, frame: ClusterFrame) {
    this.stream = stream;
    this.frame = frame;
    this.frameMs = FRAME_MS[frame];
  }

  /** Reads what came since the last read; true when anything did. */
  sync(now: number, decimals: number | null): boolean {
    const ring = this.stream.ring;
    if (!ring.size) return false;
    if (!this.fp || (decimals !== null && decimals !== this.decimals)) {
      const sample: number[] = [];
      ring.forEachSince(Math.max(ring.firstSeq, ring.nextSeq - 200), (t) => sample.push(t.price));
      const most = decimals ?? observedDecimals(sample);
      const ref = sample[sample.length - 1]!;
      this.decimals = decimals ?? null;
      this.fp = new Footprint({ frameMs: this.frameMs, step: baseStep(ref, most) });
      this.cursor = 0;
      this.last = null;
    }
    if (this.cursor >= ring.nextSeq) return false;
    let newest = -Infinity;
    const fp = this.fp;
    this.cursor = ring.forEachSince(this.cursor, (trade) => {
      fp.add(trade);
      if (!this.last || trade.time >= this.last.time) this.last = { price: trade.price, up: trade.side === 'buy', time: trade.time };
      if (trade.time > newest) newest = trade.time;
    });
    const gap = newest - now;
    if (Math.abs(gap) < 10_000) {
      this.skew = this.skewKnown ? this.skew + (gap - this.skew) * 0.2 : gap;
      this.skewKnown = true;
    }
    return true;
  }
}

/** The footprint window: candles with the volume at every price inside them, of one instrument. */
export function ClustersWindow({ instrument, link, settings: raw, onSettings, size }: WindowProps) {
  const t = useT('tape');
  const settings = useMemo(() => clusterSettings(raw), [raw]);
  /* The venue's name of the window's market, by the desk's one rule (`lib/workspace/wire.ts`): a spot coin is its pair. */
  const wire = useWire(instrument);
  const coin = wire.coin;
  /* The market's most price decimals, as the venue lists it: what the finest step is built on. */
  const listedRef = useRef<number | null>(null);
  listedRef.current = wire.decimals;
  const stream = useMemo(() => (coin ? tradeStream(coin) : null), [coin]);
  const figures = useFigures();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<StreamState>('waiting');
  const [empty, setEmpty] = useState(true);
  const [autoFactor, setAutoFactor] = useState<GroupMultiple>(1);
  const [hit, setHit] = useState<ClusterHit | null>(null);
  const [following, setFollowing] = useState(true);
  const [since, setSince] = useState<number | null>(null);

  const plotRef = useRef<HTMLDivElement>(null);
  const box = useBox(plotRef, { w: Math.max(0, size.w), h: Math.max(0, size.h - 28) });
  const plotW = box.w;
  const plotH = box.h;
  const narrow = size.w < NARROW_W;
  const factor = settings.group || autoFactor;

  const live = useRef({
    model: null as ClusterModel | null,
    settings,
    factor,
    history: new Map<number, HistoryCandle>(),
    colW: settings.colWidth,
    rowH: settings.rowHeight,
    offset: 0,
    follow: true,
    center: null as number | null,
    manual: false,
    pointer: null as { x: number; y: number } | null,
    drag: null as { x: number; y: number; offset: number; center: number; moved: boolean } | null,
    dirty: true,
    version: -1,
    hitKey: '',
    nowStart: 0,
  });
  live.current.settings = settings;
  live.current.factor = factor;

  useEffect(() => {
    live.current.colW = settings.colWidth;
    live.current.rowH = settings.rowHeight;
    live.current.dirty = true;
  }, [settings.colWidth, settings.rowHeight]);

  /* One model per stream and frame: a new frame folds the buffer again from its oldest trade. */
  useEffect(() => {
    if (!stream) return;
    const l = live.current;
    l.model = new ClusterModel(stream, settings.frame);
    l.model.sync(Date.now(), listedRef.current);
    l.dirty = true;
    const stop = stream.listen(() => (live.current.dirty = true));
    return () => {
      stop();
      if (live.current.model?.stream === stream) live.current.model = null;
    };
  }, [stream, settings.frame]);

  /* The venue's own candles before the page heard any trade — from a minute up, when the person keeps them. */
  useEffect(() => {
    live.current.history = new Map();
    live.current.dirty = true;
    if (!coin || !settings.history || !HISTORY_INTERVAL[settings.frame]) return;
    let on = true;
    readHistory(coin, settings.frame).then((candles) => {
      if (!on) return;
      live.current.history = new Map(candles.map((c) => [c.start, c]));
      live.current.dirty = true;
    });
    return () => {
      on = false;
    };
  }, [coin, settings.frame, settings.history]);

  useEffect(() => {
    live.current.dirty = true;
  }, [settings, figures, size.w, size.h, factor]);

  /* A zoom kept as the window's own setting, once the wheel rests. */
  const zoomTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepZoom = useCallback(() => {
    if (zoomTimer.current) clearTimeout(zoomTimer.current);
    zoomTimer.current = setTimeout(() => {
      const l = live.current;
      const colWidth = Math.round(l.colW);
      const rowHeight = Math.round(l.rowH);
      if (colWidth !== l.settings.colWidth || rowHeight !== l.settings.rowHeight) onSettings({ ...l.settings, colWidth, rowHeight });
    }, 500);
  }, [onSettings]);
  useEffect(() => () => void (zoomTimer.current && clearTimeout(zoomTimer.current)), []);

  /* The drawing: on every change, and once a second for the clock of the newest candle. */
  useEffect(() => {
    let raf = 0;
    let lastStart = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!inSight()) return;
      const l = live.current;
      const model = l.model;
      const now = Date.now();
      if (model && stream && stream.version !== l.version) {
        l.version = stream.version;
        if (model.sync(now, listedRef.current)) l.dirty = true;
      }
      const venueNow = now + (model?.skew ?? 0);
      const frameMs = model?.frameMs ?? FRAME_MS[l.settings.frame];
      const nowStart = frameStart(Math.max(venueNow, model?.last?.time ?? 0), frameMs);
      if (nowStart !== lastStart) {
        lastStart = nowStart;
        l.dirty = true;
      }
      const ctx = fitCanvas(canvasRef.current, plotW, plotH);
      if (!ctx || !l.dirty) return;
      l.dirty = false;
      l.nowStart = nowStart;
      const fp = model?.fp ?? null;
      const step = (fp?.step ?? 1) as number;
      const gstep = step * l.factor;
      const { ph } = plotOf(plotW, plotH, l.settings.profile);
      /* The price in the middle: the person's, or the last price — moved only when it nears the edge. */
      const lastPrice = model?.last?.price ?? null;
      if (lastPrice !== null && (!l.manual || l.center === null)) {
        if (l.center === null) l.center = lastPrice;
        else {
          const band = ((ph / 2) * 0.6 * gstep) / l.rowH;
          if (Math.abs(lastPrice - l.center) > band) {
            const target = lastPrice;
            l.center += (target - l.center) * 0.25;
            if (Math.abs(target - l.center) > gstep * 0.5) l.dirty = true;
          }
        }
      }
      const hitNow = drawClusters(ctx, {
        w: plotW,
        h: plotH,
        face: figures.face,
        frameMs,
        nowStart,
        offset: l.follow ? 0 : l.offset,
        colW: l.colW,
        rowH: l.rowH,
        center: l.center ?? 0,
        step,
        factor: l.factor,
        decimals: stepDecimals(step),
        mode: l.settings.mode,
        ratio: l.settings.ratio,
        minImbalance: l.settings.minImbalance,
        units: l.settings.units,
        profile: l.settings.profile,
        buy: l.settings.buy,
        sell: l.settings.sell,
        candleAt: (start) => fp?.at(start) ?? null,
        historyAt: (start) => (fp && fp.size && start >= fp.candles()[0]!.start ? null : (l.history.get(start) ?? null)),
        wholeFrom: stream?.wholeFrom ?? null,
        last: model?.last ?? null,
        pointer: l.pointer,
        gaps: stream?.gaps ?? [],
        labels: { vol: t('clusters.vol'), delta: t('clusters.delta'), partial: t('clusters.partial') },
      });
      const key = hitNow ? `${hitNow.start}:${hitNow.price}:${hitNow.candle?.version ?? 'h'}` : '';
      if (key !== l.hitKey) {
        l.hitKey = key;
        setHit(hitNow);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [stream, plotW, plotH, figures.face, t]);

  /* The state, the fitted grouping and what the footprint holds, a few times a second. */
  useEffect(() => {
    let lastGroup = 0;
    const tick = () => {
      const model = live.current.model;
      if (!stream) return;
      setState(stream.state);
      setSince(stream.wholeFrom);
      const fp = model?.fp ?? null;
      setEmpty(!fp || fp.size === 0);
      const now = Date.now();
      if (fp && now - lastGroup > GROUP_EVERY_MS) {
        lastGroup = now;
        const ranges = fp.candles().slice(-30).map((c) => (c.high - c.low) / fp.step);
        const { ph } = plotOf(plotW, plotH, live.current.settings.profile);
        const rows = Math.max(6, Math.floor(ph / live.current.rowH / 2));
        const next = autoGroup(ranges, rows);
        setAutoFactor((prev) => (prev === next ? prev : next));
      }
    };
    tick();
    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  }, [stream, plotW, plotH]);

  const toLive = useCallback(() => {
    const l = live.current;
    l.follow = true;
    l.offset = 0;
    l.manual = false;
    l.center = l.model?.last?.price ?? l.center;
    l.dirty = true;
    setFollowing(true);
  }, []);

  /* Wheel: the candles' width around the pointer; with Shift, Ctrl or over the axis, the rows' height. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const l = live.current;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const { pw, ph } = plotOf(rect.width, rect.height, l.settings.profile);
      const factor = Math.exp(Math.max(-0.4, Math.min(0.4, -e.deltaY * 0.0015)));
      if (e.shiftKey || e.ctrlKey || e.metaKey || x > pw) {
        const rowH = Math.min(ROW_HEIGHT[1], Math.max(ROW_HEIGHT[0], l.rowH * factor));
        if (l.center !== null && y <= ph) {
          const gstep = (l.model?.fp?.step ?? 1) * l.factor;
          const at = l.center + ((ph / 2 - y) / l.rowH) * gstep;
          l.center = at - ((ph / 2 - y) / rowH) * gstep;
          l.manual = true;
        }
        l.rowH = rowH;
      } else {
        const colW = Math.min(COL_WIDTH[1], Math.max(COL_WIDTH[0], l.colW * factor));
        if (!l.follow) {
          const from = (pw - 10 - x) / l.colW + l.offset;
          l.offset = Math.max(0, from - (pw - 10 - x) / colW);
        }
        l.colW = colW;
      }
      l.dirty = true;
      keepZoom();
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => canvas.removeEventListener('wheel', wheel);
  }, [keepZoom]);

  const pointerAt = (e: ReactPointerEvent<HTMLElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : null;
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const at = pointerAt(e);
    if (!at) return;
    const l = live.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    l.drag = { x: at.x, y: at.y, offset: l.follow ? 0 : l.offset, center: l.center ?? 0, moved: false };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const at = pointerAt(e);
    const l = live.current;
    l.pointer = at;
    l.dirty = true;
    const drag = l.drag;
    if (!drag || !at) return;
    const dx = at.x - drag.x;
    const dy = at.y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      e.currentTarget.dataset.drag = '';
    }
    const offset = Math.max(0, drag.offset + dx / l.colW);
    if (offset > 0.05) {
      l.follow = false;
      setFollowing(false);
    }
    l.offset = offset;
    if (Math.abs(dy) > 2 || l.manual) {
      const gstep = (l.model?.fp?.step ?? 1) * l.factor;
      l.center = drag.center + (dy / l.rowH) * gstep;
      l.manual = true;
      setFollowing(false);
    }
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    live.current.drag = null;
    delete e.currentTarget.dataset.drag;
  };
  const onPointerLeave = () => {
    live.current.pointer = null;
    live.current.dirty = true;
  };

  const set = useCallback((patch: Partial<ClusterSettings>) => onSettings({ ...live.current.settings, ...patch }), [onSettings]);
  const name = wire.name;
  const frameLabel = (f: ClusterFrame) => (f.endsWith('s') ? t('frame.s', { n: f.slice(0, -1) }) : f.endsWith('m') ? t('frame.m', { n: f.slice(0, -1) }) : t('frame.h', { n: f.slice(0, -1) }));
  const modeLabel = (m: (typeof CLUSTER_MODES)[number]) => t(`clusters.mode.${m}`);
  const fp = live.current.model?.fp ?? null;
  const decimals = fp ? stepDecimals(fp.step) : 2;
  const units = settings.units;
  const ref = hit?.candle?.close ?? hit?.history?.close ?? 0;
  const amount = (v: number) => compactSize(units === 'usd' ? v * ref : v);

  return (
    <section className={w.window} style={{ width: size.w, height: size.h }} aria-label={t('clusters.label', { market: name })} data-testid="clusters-window" data-coin={coin ?? ''}>
      <header className={w.bar}>
        {link ? <span className={w.link} style={{ background: LINK_HEX[link] }} aria-hidden="true" /> : null}
        <span className={w.name}>
          {name} <span className={w.kind}>{t('clusters.title')}</span>
        </span>
        <span className={w.pill} data-state={state} data-testid="clusters-state">
          {t(`state.${state}`)}
        </span>
        <span className={w.spacer} />
        {narrow ? (
          <select className={w.select} aria-label={t('clusters.frame')} value={settings.frame} onChange={(e) => set({ frame: e.target.value as ClusterFrame })} data-testid="clusters-frame">
            {CLUSTER_FRAMES.map((f) => (
              <option key={f} value={f}>
                {frameLabel(f)}
              </option>
            ))}
          </select>
        ) : (
          <span className={w.group} role="radiogroup" aria-label={t('clusters.frame')} data-testid="clusters-frame">
            {CLUSTER_FRAMES.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={settings.frame === f} className={w.tool} onClick={() => set({ frame: f })}>
                {frameLabel(f)}
              </button>
            ))}
          </span>
        )}
        <select className={w.select} aria-label={t('clusters.group')} title={t('clusters.group')} value={settings.group} onChange={(e) => set({ group: Number(e.target.value) as ClusterSettings['group'] })} data-testid="clusters-group">
          {GROUPS.map((g) => (
            <option key={g} value={g}>
              {g === 0 ? t('clusters.groupAuto', { n: String(autoFactor) }) : `×${g}`}
            </option>
          ))}
        </select>
        {narrow ? (
          <select className={w.select} aria-label={t('clusters.show')} value={settings.mode} onChange={(e) => set({ mode: e.target.value as ClusterSettings['mode'] })} data-testid="clusters-mode">
            {CLUSTER_MODES.map((m) => (
              <option key={m} value={m}>
                {modeLabel(m)}
              </option>
            ))}
          </select>
        ) : (
          <span className={w.group} role="radiogroup" aria-label={t('clusters.show')} data-testid="clusters-mode">
            {CLUSTER_MODES.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={settings.mode === m} className={w.tool} onClick={() => set({ mode: m })}>
                {modeLabel(m)}
              </button>
            ))}
          </span>
        )}
        <GearButton open={open} onClick={() => setOpen((o) => !o)} label={t('settings')} />
      </header>
      <div className={w.body}>
        <div ref={plotRef} className={w.plot} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={onPointerLeave} onDoubleClick={toLive} title={t('clusters.how')}>
          <canvas ref={canvasRef} className={w.canvas} role="img" aria-label={t('clusters.label', { market: name })} data-testid="clusters-canvas" />
          {hit ? (
            <div className={s.info} data-testid="clusters-info">
              <span>{clockText(hit.start, settings.frame.endsWith('s'))}</span>
              {hit.candle ? (
                <>
                  <span>
                    {t('clusters.ohlc', { o: priceText(hit.candle.open, decimals), h: priceText(hit.candle.high, decimals), l: priceText(hit.candle.low, decimals), c: priceText(hit.candle.close, decimals) })}
                  </span>
                  <span>
                    {t('clusters.vol')} {amount(volumeOf(hit.candle))}
                  </span>
                  <span style={{ color: deltaOf(hit.candle) >= 0 ? settings.buy : settings.sell }}>
                    {t('clusters.delta')} {deltaOf(hit.candle) > 0 ? '+' : ''}
                    {amount(deltaOf(hit.candle))}
                  </span>
                  {hit.level ? (
                    <span>
                      {priceText(hit.price, decimals)}: <b style={{ color: settings.sell }}>{amount(hit.level.sell)}</b> × <b style={{ color: settings.buy }}>{amount(hit.level.buy)}</b>
                    </span>
                  ) : null}
                </>
              ) : hit.history ? (
                <>
                  <span>
                    {t('clusters.ohlc', { o: priceText(hit.history.open, decimals), h: priceText(hit.history.high, decimals), l: priceText(hit.history.low, decimals), c: priceText(hit.history.close, decimals) })}
                  </span>
                  <span className={s.note}>{t('clusters.historyNote')}</span>
                </>
              ) : (
                <span className={s.note}>{t('clusters.none')}</span>
              )}
            </div>
          ) : since !== null ? (
            <div className={`${s.info} ${s.since}`} data-testid="clusters-since">
              <span className={s.note}>{t('clusters.since', { time: clockText(since) })}</span>
            </div>
          ) : null}
          {empty ? <div className={w.empty} style={{ inset: `0 ${AXIS_W}px ${FOOT_H}px 0` }}>{coin ? t(state === 'down' ? 'down' : 'waiting') : t('noMarket')}</div> : null}
          {!following ? (
            <button type="button" className={`${w.tool} ${s.live}`} onClick={toLive} data-testid="clusters-live">
              {t('back')}
            </button>
          ) : null}
        </div>
      </div>
      {open ? (
        <Panel title={t('clusters.settingsTitle')} onClose={() => setOpen(false)} onReset={() => onSettings({ ...CLUSTER_DEFAULTS } as Record<string, unknown>)} resetLabel={t('reset')} closeLabel={t('close')}>
          <Row label={t('clusters.ratio')} hint={t('clusters.ratioHint')}>
            <Chips label={t('clusters.ratio')} value={settings.ratio} onChange={(v) => set({ ratio: v })} options={RATIO_PICKS.map((v) => ({ value: v as number, label: `${v}×` }))} testId="clusters-ratio" />
            <Amount value={settings.ratio} min={RATIO_RANGE[0]} max={RATIO_RANGE[1]} suffix="×" label={t('clusters.ratio')} onChange={(v) => set({ ratio: v })} />
          </Row>
          <Row label={t('clusters.minImbalance')}>
            <Amount value={settings.minImbalance} min={0} max={MAX_USD} label={t('clusters.minImbalance')} onChange={(v) => set({ minImbalance: v })} />
          </Row>
          <Row label={t('clusters.profile')}>
            <Toggle label={t('clusters.profile')} checked={settings.profile} onChange={(v) => set({ profile: v })} />
          </Row>
          <Row label={t('clusters.history')} hint={HISTORY_INTERVAL[settings.frame] ? undefined : t('clusters.historyNone')}>
            <Toggle label={t('clusters.history')} checked={settings.history} onChange={(v) => set({ history: v })} />
          </Row>
          <Row label={t('s.units')}>
            <Chips
              label={t('s.units')}
              value={settings.units}
              onChange={(v) => set({ units: v })}
              options={[
                { value: 'coin' as const, label: t('s.coin') },
                { value: 'usd' as const, label: t('s.usd') },
              ]}
            />
          </Row>
        </Panel>
      ) : null}
    </section>
  );
}
