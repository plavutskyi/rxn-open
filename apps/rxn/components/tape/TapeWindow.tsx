'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TakerJoin, baseStep, stepDecimals, type JoinRule, type Side, type Taker } from '@/engine/cluster';
import { useT } from '@/i18n/client';
import { autoBig, clockText, compactSize, compactUsd, priceText } from '@/lib/trades/bubbles';
import { tradeStream } from '@/lib/trades/hub';
import { observedDecimals } from '@/lib/trades/market';
import { BUBBLE_SIZES, JOIN_BY, JOIN_MS, MAX_USD, MIN_USD_PICKS, SPAN_SECONDS, TAPE_DEFAULTS, tapeSettings, type TapeSettings } from '@/lib/trades/settings';
import type { StreamState, TradeStream } from '@/lib/trades/stream';
import { fitCanvas, inSight, useBox, useFigures, withAlpha } from './canvas';
import { LINK_HEX } from '@/lib/workspace/colors';
import type { WindowProps } from '@/lib/workspace/contract';
import { useWire } from '@/lib/workspace/market';
import { AXIS_W, TIME_H, drawTape, edgeRoom, firstFrom } from './draw';
import { Amount, Chips, GearButton, Panel, Row, Toggle } from './Panel';
import s from './window.module.css';

/** Rows a window keeps: far more than a quarter of an hour of a busy market's joined trades. */
const ROWS_KEPT = 40_000;
const LIST_EVERY_MS = 120;
const BIG_EVERY_MS = 5_000;
/** The big trade before the market has traded enough to name its own. */
const BIG_FALLBACK = 10_000;
const LIST_ROW_H = 18;
/** The list beside the circles needs this much width for itself and the circles. */
const LIST_FROM_W = 400;

type ListRow = Readonly<{ id: number; time: number; price: number; size: number; usd: number; side: Side; big: boolean; prints: number }>;
type Pill = Readonly<{ state: StreamState | 'paused'; fresh: number }>;

/** The window's trades, joined under its rule, oldest first — read from the shared stream's buffer by its own cursor. */
class TapeModel {
  readonly stream: TradeStream;
  readonly rule: JoinRule;
  rows: Taker[] = [];
  last: { price: number; side: Side; time: number } | null = null;
  /** The venue's clock less the device's, ms, as the newest trades tell it: the right edge is the venue's now. */
  skew = 0;
  /** Trades joined since the counter was last read (while the window is paused). */
  fresh = 0;
  private readonly join: TakerJoin;
  private cursor = 0;
  private skewKnown = false;

  constructor(stream: TradeStream, rule: JoinRule) {
    this.stream = stream;
    this.rule = rule;
    this.join = new TakerJoin(rule);
  }

  /** Reads what came since the last read; true when anything did. */
  sync(now: number, minUsd: number): boolean {
    const ring = this.stream.ring;
    if (this.cursor >= ring.nextSeq) return false;
    let newest = -Infinity;
    this.cursor = ring.forEachSince(this.cursor, (trade) => {
      const { taker, fresh } = this.join.push(trade);
      if (fresh) {
        const rows = this.rows;
        if (!rows.length || taker.time >= rows[rows.length - 1]!.time) rows.push(taker);
        else rows.splice(firstFrom(rows, taker.time + 1), 0, taker);
      }
      if (fresh && taker.usd >= minUsd) this.fresh += 1;
      if (!this.last || trade.time >= this.last.time) this.last = { price: trade.price, side: trade.side, time: trade.time };
      if (trade.time > newest) newest = trade.time;
    });
    /* The venue's last trades are old by the time they come: only a trade of the last few seconds tells the clock. */
    const gap = newest - now;
    if (Math.abs(gap) < 10_000) {
      this.skew = this.skewKnown ? this.skew + (gap - this.skew) * 0.2 : gap;
      this.skewKnown = true;
    }
    if (this.rows.length > ROWS_KEPT) this.rows.splice(0, this.rows.length - ROWS_KEPT);
    return true;
  }
}

/** The tape window: the trades of one instrument as circles on time and price, and the classic list beside them. */
export function TapeWindow({ instrument, link, settings: raw, onSettings, size }: WindowProps) {
  const t = useT('tape');
  const settings = useMemo(() => tapeSettings(raw), [raw]);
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
  const [pill, setPill] = useState<Pill>({ state: 'waiting', fresh: 0 });
  const [list, setList] = useState<readonly ListRow[]>([]);
  const [following, setFollowing] = useState(true);
  const [empty, setEmpty] = useState(true);
  const [decimals, setDecimals] = useState(2);
  const [big, setBig] = useState(settings.bigUsd || BIG_FALLBACK);

  const showList = settings.list && size.w >= LIST_FROM_W;
  const listW = showList ? Math.min(settings.listWidth, Math.floor(size.w * 0.45)) : 0;
  const plotRef = useRef<HTMLDivElement>(null);
  const box = useBox(plotRef, { w: Math.max(0, size.w - listW - (showList ? 1 : 0)), h: Math.max(0, size.h - 28) });
  const plotW = box.w;
  const plotH = box.h;
  const listRows = Math.max(1, Math.floor((plotH - 22) / LIST_ROW_H));

  /* Everything the drawing reads, kept out of React's state: the canvas redraws without a render. */
  const live = useRef({
    model: null as TapeModel | null,
    settings,
    decimals: 2,
    big: settings.bigUsd || BIG_FALLBACK,
    follow: true,
    paused: false,
    pausedAt: 0,
    anchor: 0,
    span: settings.span * 1_000,
    manual: null as { lo: number; hi: number } | null,
    auto: null as { lo: number; hi: number } | null,
    pointer: null as { x: number; y: number } | null,
    drag: null as { x: number; y: number; anchor: number; lo: number; hi: number; moved: boolean } | null,
    dirty: true,
    version: -1,
    lastFrom: 0,
    lastTo: 0,
    lastLo: 0,
    lastHi: 0,
  });
  live.current.settings = settings;
  live.current.decimals = decimals;
  live.current.big = settings.bigUsd || big;

  const ruleKey = `${settings.join}:${settings.joinMs}`;
  /* One model per stream and join rule: a new rule joins the buffer again from its oldest trade. */
  useEffect(() => {
    if (!stream) return;
    const l = live.current;
    l.model = new TapeModel(stream, { by: settings.join, ms: settings.joinMs });
    l.model.sync(Date.now(), settings.minUsd);
    l.dirty = true;
    const stop = stream.listen(() => (live.current.dirty = true));
    return () => {
      stop();
      if (live.current.model?.stream === stream) live.current.model = null;
    };
    /* The rule is the key; the filter is read live. */
  }, [stream, ruleKey]);

  useEffect(() => {
    live.current.span = settings.span * 1_000;
    live.current.dirty = true;
  }, [settings.span]);

  useEffect(() => {
    live.current.dirty = true;
  }, [settings, figures, size.w, size.h, decimals, big, listW]);

  /* A zoom kept as the window's own setting, once the wheel rests. */
  const spanTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepSpan = useCallback(() => {
    if (spanTimer.current) clearTimeout(spanTimer.current);
    spanTimer.current = setTimeout(() => {
      const seconds = Math.round(live.current.span / 100) / 10;
      if (Math.abs(seconds - live.current.settings.span) >= 0.1) onSettings({ ...live.current.settings, span: seconds });
    }, 500);
  }, [onSettings]);
  useEffect(() => () => void (spanTimer.current && clearTimeout(spanTimer.current)), []);

  /* The drawing: every frame while the tape moves, otherwise only when something changed. */
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!inSight()) return;
      const l = live.current;
      const model = l.model;
      const now = Date.now();
      if (model && stream && stream.version !== l.version) {
        l.version = stream.version;
        if (model.sync(now, l.settings.minUsd)) l.dirty = true;
      }
      const moving = l.follow && !l.paused && !!model?.rows.length;
      const ctx = fitCanvas(canvasRef.current, plotW, plotH);
      if (!ctx || (!moving && !l.dirty)) return;
      l.dirty = false;
      const rows = model?.rows ?? [];
      const venueNow = now + (model?.skew ?? 0);
      const to = l.paused && l.follow ? l.pausedAt : l.follow ? venueNow + edgeRoom(plotW, l.span, l.settings.bubble) : l.anchor;
      const from = to - l.span;
      /* The price range: the person's, or fitted to the trades in sight and eased toward them. */
      let lo: number;
      let hi: number;
      if (l.manual) ({ lo, hi } = l.manual);
      else {
        let min = Infinity;
        let max = -Infinity;
        for (let i = firstFrom(rows, from); i < rows.length; i += 1) {
          const row = rows[i]!;
          if (row.time > to) break;
          if (row.low < min) min = row.low;
          if (row.high > max) max = row.high;
        }
        const ref = model?.last?.price ?? null;
        if (!(max >= min)) {
          if (ref === null) ({ min, max } = { min: 0, max: 1 });
          else ({ min, max } = { min: ref, max: ref });
        }
        const step = ref ? baseStep(ref, 12) : 1;
        const floor = Math.max(step * 16, (min + max) * 0.00005);
        const pad = Math.max((max - min) * 0.14, (floor - (max - min)) / 2);
        const target = { lo: min - pad, hi: max + pad };
        if (!l.auto || !(l.auto.hi > l.auto.lo)) l.auto = target;
        else {
          const ease = 0.18;
          l.auto = { lo: l.auto.lo + (target.lo - l.auto.lo) * ease, hi: l.auto.hi + (target.hi - l.auto.hi) * ease };
          if (Math.abs(l.auto.lo - target.lo) + Math.abs(l.auto.hi - target.hi) > (target.hi - target.lo) * 0.002) l.dirty = true;
        }
        ({ lo, hi } = l.auto);
      }
      l.lastFrom = from;
      l.lastTo = to;
      l.lastLo = lo;
      l.lastHi = hi;
      drawTape(ctx, {
        w: plotW,
        h: plotH,
        face: figures.face,
        rows,
        from,
        to,
        lo,
        hi,
        minUsd: l.settings.minUsd,
        bigUsd: l.big,
        bubble: l.settings.bubble,
        trace: l.settings.trace,
        buy: l.settings.buy,
        sell: l.settings.sell,
        decimals: l.decimals,
        units: l.settings.units,
        last: model?.last ?? null,
        pointer: l.pointer,
        gaps: stream?.gaps ?? [],
      });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [stream, plotW, plotH, figures.face]);

  /* The list, the state and the market's own numbers, a few times a second; held while the window is paused. */
  useEffect(() => {
    let lastBig = 0;
    const tick = () => {
      const l = live.current;
      const model = l.model;
      if (!model || !stream) return;
      const now = Date.now();
      if (l.paused) setPill((p) => (p.state === 'paused' && p.fresh === model.fresh ? p : { state: 'paused', fresh: model.fresh }));
      else {
        model.fresh = 0;
        setPill((p) => (p.state === stream.state && p.fresh === 0 ? p : { state: stream.state, fresh: 0 }));
      }
      setEmpty(model.rows.length === 0);
      if (model.last) {
        const most = listedRef.current ?? observedDecimals(model.rows.slice(-200).map((r) => r.last));
        const d = stepDecimals(baseStep(model.last.price, most));
        setDecimals((prev) => (prev === d ? prev : d));
      }
      if (now - lastBig > BIG_EVERY_MS) {
        lastBig = now;
        const own = autoBig(model.rows.slice(-3_000).map((r) => r.usd));
        if (own !== null) setBig((prev) => (prev === own ? prev : own));
      }
      if (l.paused) return;
      const out: ListRow[] = [];
      const threshold = l.settings.bigUsd || l.big;
      for (let i = model.rows.length - 1; i >= 0 && out.length < listRows; i -= 1) {
        const row = model.rows[i]!;
        if (row.usd < l.settings.minUsd) continue;
        out.push({ id: row.id, time: row.time, price: row.price, size: row.size, usd: row.usd, side: row.side, big: row.usd >= threshold, prints: row.prints });
      }
      setList((prev) => (prev.length === out.length && prev.every((r, i) => r.id === out[i]!.id && r.size === out[i]!.size) ? prev : out));
    };
    tick();
    const timer = setInterval(tick, LIST_EVERY_MS);
    return () => clearInterval(timer);
  }, [stream, listRows]);

  /* Pointer and wheel on the circles. */
  const toLive = useCallback(() => {
    const l = live.current;
    l.follow = true;
    l.manual = null;
    /* Still under the pointer: held, but at the newest moment. */
    l.pausedAt = Date.now() + (l.model?.skew ?? 0) + edgeRoom(plotW, l.span, l.settings.bubble);
    l.dirty = true;
    setFollowing(true);
  }, [plotW]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const l = live.current;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const pw = rect.width - AXIS_W;
      const ph = rect.height - TIME_H;
      const factor = Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * 0.0015)));
      if (e.shiftKey || e.ctrlKey || e.metaKey || x > pw) {
        /* The price: around the price under the pointer. */
        const lo = l.lastLo;
        const hi = l.lastHi;
        if (!(hi > lo)) return;
        const at = lo + ((ph - Math.min(ph, Math.max(0, y))) / ph) * (hi - lo);
        l.manual = { lo: at - (at - lo) * factor, hi: at + (hi - at) * factor };
      } else {
        /* Time: around the moment under the pointer; following, around the right edge. */
        const span = Math.min(SPAN_SECONDS[1] * 1_000, Math.max(SPAN_SECONDS[0] * 1_000, l.span * factor));
        if (!l.follow) {
          const at = l.lastFrom + (Math.min(pw, Math.max(0, x)) / pw) * (l.lastTo - l.lastFrom);
          l.anchor = at + (l.lastTo - at) * (span / l.span);
        }
        l.span = span;
        keepSpan();
      }
      l.dirty = true;
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => canvas.removeEventListener('wheel', wheel);
  }, [keepSpan]);

  const pointerAt = (e: ReactPointerEvent<HTMLElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : null;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const at = pointerAt(e);
    if (!at) return;
    const l = live.current;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    l.drag = { x: at.x, y: at.y, anchor: l.lastTo, lo: l.lastLo, hi: l.lastHi, moved: false };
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
    const pw = Math.max(1, plotW - AXIS_W);
    const ph = Math.max(1, plotH - TIME_H);
    if (Math.abs(dx) > 2 || !l.follow) {
      l.follow = false;
      setFollowing(false);
      l.anchor = drag.anchor - (dx / pw) * l.span;
    }
    if (Math.abs(dy) > 2 || l.manual) {
      const shift = (dy / ph) * (drag.hi - drag.lo);
      l.manual = { lo: drag.lo + shift, hi: drag.hi + shift };
    }
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    live.current.drag = null;
    delete e.currentTarget.dataset.drag;
  };

  const pause = (on: boolean) => {
    const l = live.current;
    if (l.paused === on) return;
    l.paused = on;
    if (on) {
      l.pausedAt = l.lastTo;
      if (l.model) l.model.fresh = 0;
    } else l.pointer = null;
    l.dirty = true;
  };

  const set = useCallback((patch: Partial<TapeSettings>) => onSettings({ ...live.current.settings, ...patch }), [onSettings]);
  const name = wire.name;
  const usdPicks = MIN_USD_PICKS.includes(settings.minUsd as (typeof MIN_USD_PICKS)[number]) ? MIN_USD_PICKS : [...MIN_USD_PICKS, settings.minUsd].sort((a, b) => a - b);
  const pillText = pill.state === 'paused' ? (pill.fresh ? t('pausedNew', { n: String(pill.fresh) }) : t('paused')) : t(`state.${pill.state}`);

  return (
    <section className={s.window} style={{ width: size.w, height: size.h }} aria-label={t('label', { market: name })} data-testid="tape-window" data-coin={coin ?? ''}>
      <header className={s.bar}>
        {link ? <span className={s.link} style={{ background: LINK_HEX[link] }} aria-hidden="true" /> : null}
        <span className={s.name}>
          {name} <span className={s.kind}>{t('title')}</span>
        </span>
        <span className={s.pill} data-state={pill.state} data-testid="tape-state" aria-live="polite">
          {pillText}
        </span>
        <span className={s.spacer} />
        <select className={s.select} aria-label={t('filter')} title={t('filter')} value={settings.minUsd} onChange={(e) => set({ minUsd: Number(e.target.value) })} data-testid="tape-filter">
          {usdPicks.map((v) => (
            <option key={v} value={v}>
              {v === 0 ? t('filterAll') : `≥ ${compactUsd(v)}`}
            </option>
          ))}
        </select>
        <GearButton open={open} onClick={() => setOpen((o) => !o)} label={t('settings')} />
      </header>
      <div className={s.body} onPointerEnter={() => pause(true)} onPointerLeave={() => pause(false)}>
        <div
          ref={plotRef}
          className={s.plot}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={toLive}
          title={t('how')}
        >
          <canvas ref={canvasRef} className={s.canvas} role="img" aria-label={t('label', { market: name })} data-testid="tape-canvas" />
          {empty ? <div className={s.empty}>{coin ? t(pill.state === 'down' ? 'down' : 'waiting') : t('noMarket')}</div> : null}
          {!following ? (
            <button type="button" className={`${s.tool} ${s.live}`} onClick={toLive} data-testid="tape-live">
              {t('back')}
            </button>
          ) : null}
        </div>
        {showList ? (
          <div className={s.list} style={{ width: listW }} aria-label={t('listLabel', { market: name })} data-testid="tape-list">
            <div className={s.listHead} aria-hidden="true">
              <span>{t('cols.time')}</span>
              <span>{t('cols.price')}</span>
              <span>{settings.units === 'usd' ? t('cols.usd') : t('cols.size')}</span>
              <span />
            </div>
            <ol className={s.listBody}>
              {list.map((row) => {
                const color = row.side === 'buy' ? settings.buy : settings.sell;
                return (
                  <li
                    key={row.id}
                    className={s.listRow}
                    data-big={row.big || undefined}
                    style={row.big ? { background: withAlpha(color, 0.16), color } : undefined}
                    aria-label={t(row.side === 'buy' ? 'rowBuy' : 'rowSell', { time: clockText(row.time), price: priceText(row.price, decimals), usd: compactUsd(row.usd) })}
                  >
                    <span>{clockText(row.time)}</span>
                    <span style={{ color }}>{priceText(row.price, decimals)}</span>
                    <span>{settings.units === 'usd' ? compactUsd(row.usd) : compactSize(row.size)}</span>
                    <span className={s.side} style={{ color }} aria-hidden="true">
                      {row.side === 'buy' ? '▲' : '▼'}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}
      </div>
      {open ? (
        <Panel title={t('settingsTitle')} onClose={() => setOpen(false)} onReset={() => onSettings({ ...TAPE_DEFAULTS } as Record<string, unknown>)} resetLabel={t('reset')} closeLabel={t('close')}>
          <Row label={t('s.minUsd')}>
            <Amount value={settings.minUsd} min={0} max={MAX_USD} prefix="$" label={t('s.minUsd')} onChange={(v) => set({ minUsd: v })} testId="tape-min" />
          </Row>
          <Row label={t('s.bigUsd')} hint={settings.bigUsd ? undefined : t('s.auto', { usd: compactUsd(big) })}>
            <Amount value={settings.bigUsd} min={0} max={MAX_USD} prefix="$" label={t('s.bigUsd')} onChange={(v) => set({ bigUsd: v })} testId="tape-big" />
          </Row>
          <Row label={t('s.join')}>
            <Chips
              label={t('s.join')}
              value={settings.join}
              onChange={(v) => set({ join: v })}
              options={JOIN_BY.map((v) => ({ value: v, label: t(`s.joinBy.${v}`) }))}
              testId="tape-join"
            />
          </Row>
          {settings.join === 'burst' ? (
            <Row label={t('s.joinMs')}>
              <Chips label={t('s.joinMs')} value={settings.joinMs} onChange={(v) => set({ joinMs: v })} options={JOIN_MS.map((v) => ({ value: v, label: t('ms', { ms: String(v) }) }))} />
            </Row>
          ) : null}
          <Row label={t('s.bubble')}>
            <Chips label={t('s.bubble')} value={settings.bubble} onChange={(v) => set({ bubble: v })} options={BUBBLE_SIZES.map((v) => ({ value: v, label: t(`s.size.${v}`) }))} />
          </Row>
          <Row label={t('s.trace')}>
            <Toggle label={t('s.trace')} checked={settings.trace} onChange={(v) => set({ trace: v })} />
          </Row>
          <Row label={t('s.list')}>
            <Toggle label={t('s.list')} checked={settings.list} onChange={(v) => set({ list: v })} />
          </Row>
          <Row label={t('s.units')}>
            <Chips
              label={t('s.units')}
              value={settings.units}
              onChange={(v) => set({ units: v })}
              options={[
                { value: 'usd' as const, label: t('s.usd') },
                { value: 'coin' as const, label: t('s.coin') },
              ]}
            />
          </Row>
        </Panel>
      ) : null}
    </section>
  );
}
