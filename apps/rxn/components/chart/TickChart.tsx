'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import { useT } from '@/i18n/client';
import { chartFeed } from '@/lib/chart/feed';
import { stepAt } from '@/lib/chart/hyperliquid';
import { formatPrice, marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { COLOURS, drawFrame, type DrawnFill, type DrawnLevel, type LevelKind } from '@/lib/perps-chart/draw';
import { EASE_MS, PLAYBACK_DELAY_MS, easeToward, valueAt } from '@/lib/perps-chart/ease';
import { holdFeed, type FeedDeps, type FeedSnapshot, type TickFeed } from '@/lib/perps-chart/feed';
import { bigTradeUsd } from '@/lib/perps-chart/market';
import { dragToPrice, placeLevel, spreadLabels, targetDomain, withLevels, type Box, type Domain, type PositionSide, type StageKind } from '@/lib/perps-chart/scale';
import s from './chart.module.css';

/** A position's levels as the engine reads them; any of them may be missing. Comes with the wallet. */
export type PerpPosition = Readonly<{ side: PositionSide; entry: number | null; liquidation: number | null; tp: number | null; sl: number | null }>;

/**
 * A TP or SL line moved on the chart — staged only: nothing is sent. `move` while the finger is down, `end` on release,
 * `cancel` when the person lets it go back (Escape). The ticket that owns the order decides what to do with it.
 */
export type StageEvent = Readonly<{ symbol: string; kind: StageKind; price: number | null; phase: 'move' | 'end' | 'cancel' }>;

/** The DOM event the chart also dispatches (bubbling) for a host that listens rather than passes a callback. */
export const STAGE_EVENT = 'rxn:perps-stage';

type Props = Readonly<{
  coin: string;
  position?: PerpPosition | null;
  onStage?: (event: StageEvent) => void;
  /** Forces the still mode (one redraw a second, no glide); default: the person's system setting. */
  reducedMotion?: boolean;
  /** History across the plot, ms; default two minutes on a desk, seventy-five seconds on a phone. */
  spanMs?: number;
}>;

const TOP = 18;
const FOOT = 14;
/** Two level chips never stand closer than this, px. */
const CHIP_GAP = 26;
/** The least span a line just opened is drawn over, ms: a few trades are not stretched across the whole plot. */
const MIN_SPAN_MS = 15_000;

const noSubscribe = () => () => {};
const noSnapshot = (): FeedSnapshot | null => null;

function useReducedMotion(forced: boolean | undefined): boolean {
  const [system, setSystem] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSystem(query.matches);
    const on = (event: MediaQueryListEvent) => setSystem(event.matches);
    query.addEventListener('change', on);
    return () => query.removeEventListener('change', on);
  }, []);
  return forced ?? system;
}

/** What the tick feed reads of the page: the chart feed's trades and socket, the market's step and its day. */
function feedDeps(coin: string): FeedDeps {
  const feed = chartFeed();
  return {
    holdTrades: feed.holdTrades,
    recent: feed.recentTrades,
    up: () => feed.socketUp(),
    facts: () => {
      const st = useMarket.getState();
      const ctx = st.ctx[coin];
      const asset = st.known[coin];
      const px = ctx?.markPx ?? st.mids[coin] ?? null;
      // Until the market's day is read there is no threshold, and no ring.
      return { tickUsd: px !== null && asset ? Number(stepAt(px, asset.szDecimals)) : null, dayVolumeUsd: ctx?.dayNtlVlm ?? null, bigTradeUsd: ctx ? bigTradeUsd(ctx.dayNtlVlm) : Infinity };
    },
  };
}

/** The feed of a market, held while the component shows it. */
export function useTickFeed(coin: string): FeedSnapshot | null {
  const [feed, setFeed] = useState<TickFeed | null>(null);
  useEffect(() => {
    const held = holdFeed(coin, feedDeps(coin));
    setFeed(held.feed);
    return held.release;
  }, [coin]);
  return useSyncExternalStore(feed?.subscribe ?? noSubscribe, feed ? feed.getSnapshot : noSnapshot, noSnapshot);
}

/**
 * The tick line (here on Hyperliquid's trades): the market's last traded price as a line that runs at sixty
 * frames a second and glides to each new trade in 150 ms, the amber tag on the newest price, a faint area under it, the
 * market's taker orders as dots and its big ones ringed, and — once a wallet is in — the position's levels: entry, take
 * profit, stop loss and the liquidation, pointed at from the edge when far off; TP and SL drag, staged only. Reduced
 * motion redraws once a second without the glide.
 */
export function TickChart({ coin, position = null, onStage, reducedMotion, spanMs }: Props) {
  const t = useT('chart');
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tagRef = useRef<HTMLSpanElement>(null);
  const chipRefs = useRef(new Map<LevelKind, HTMLSpanElement>());
  const reduced = useReducedMotion(reducedMotion);
  const snap = useTickFeed(coin);
  const sz = useMarket((st) => st.known[coin]?.szDecimals ?? null);
  const priceText = useCallback((value: number | null) => (value === null ? '—' : sz === null ? String(value) : formatPrice(value, sz)), [sz]);

  /* ---- staged TP / SL: the drawn price until the position's own changes ---- */
  const [staged, setStaged] = useState<Partial<Record<StageKind, number>>>({});
  const [dragging, setDragging] = useState<StageKind | null>(null);
  const lastStaged = useRef<number | null>(null);
  const grab = useRef<{ y: number; price: number } | null>(null);
  useEffect(() => setStaged({}), [coin, position?.tp, position?.sl]);

  const levels = useMemo<DrawnLevel[]>(() => {
    if (!position) return [];
    const out: DrawnLevel[] = [];
    const add = (kind: LevelKind, value: number | null | undefined, isStaged = false) => {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) out.push({ kind, price: value, staged: isStaged });
    };
    add('entry', position.entry);
    add('liquidation', position.liquidation);
    add('tp', staged.tp ?? position.tp, staged.tp !== undefined);
    add('sl', staged.sl ?? position.sl, staged.sl !== undefined);
    return out;
  }, [position, staged]);

  /* The loop reads the newest of everything through one ref, so it is set up once. */
  const live = useRef({ levels, reduced, spanMs, dragging, snap, priceText });
  live.current = { levels, reduced, spanMs, dragging, snap, priceText };
  const geometry = useRef<{ domain: Domain | null; box: Box; width: number; height: number; at: number }>({ domain: null, box: { left: 0, right: 0, top: 0, bottom: 0 }, width: 0, height: 0, at: 0 });

  useEffect(() => {
    geometry.current.domain = null;
  }, [coin]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let font = 'sans-serif';
    let lastText = '';
    /* The dots of the trades, made again only when the trades or the threshold change — not on every frame. */
    let dots: { from: unknown; big: number; fills: DrawnFill[] } = { from: null, big: 0, fills: [] };
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const axis = rect.width < 520 ? 66 : 78;
      wrap.style.setProperty('--axis', `${axis}px`);
      geometry.current = { ...geometry.current, width: rect.width, height: rect.height, box: { left: 0, right: rect.width - axis, top: TOP, bottom: rect.height - FOOT } };
      font = getComputedStyle(wrap).fontFamily || font;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    const draw = (clock: number) => {
      const g = geometry.current;
      const state = live.current;
      const current = state.snap;
      if (g.width <= 0 || !current) return;
      const now = Date.now() - PLAYBACK_DELAY_MS;
      /* The span the line has trades for, up to the whole: a line just opened fills the plot, never a blank left. */
      const whole = state.spanMs ?? (g.width < 520 ? 75_000 : 120_000);
      const first = current.steps[0]?.t;
      const span = first === undefined ? whole : Math.min(whole, Math.max(MIN_SPAN_MS, now - first + 1_000));
      const ease = state.reduced ? 0 : EASE_MS;
      const head = valueAt(current.steps, now, ease);
      /* The range: what is drawn, the head, and the levels close enough to show in place. */
      const values: number[] = [];
      const from = valueAt(current.steps, now - span, ease);
      if (from !== null) values.push(from);
      for (const step of current.steps) if (step.t > now - span) values.push(step.p, step.from);
      for (const fill of current.fills) if (fill.t > now - span && fill.t <= now) values.push(fill.price);
      if (head !== null) values.push(head);
      const target = targetDomain(values);
      const dt = clock - g.at;
      g.at = clock;
      if (target && head !== null) {
        const wanted = withLevels(target, state.levels.map((level) => level.price), head);
        /* Under a dragging finger the range holds still, so the line stays under it. */
        if (!state.dragging) {
          g.domain = !g.domain || state.reduced || dt > 1_000 ? wanted : { lo: easeToward(g.domain.lo, wanted.lo, dt), hi: easeToward(g.domain.hi, wanted.hi, dt) };
        }
      }
      const domain = g.domain;
      if (!domain) {
        ctx.clearRect(0, 0, g.width, g.height);
        return;
      }
      const bigUsd = current.market?.bigTradeUsd ?? Infinity;
      // Keyed by the list itself: another market's feed (or a newer read) is never mistaken for this one.
      if (dots.from !== current.fills || dots.big !== bigUsd) {
        dots = { from: current.fills, big: bigUsd, fills: current.fills.map((fill) => ({ t: fill.t, price: fill.price, side: fill.side, big: fill.usd >= bigUsd })) };
      }
      drawFrame(ctx, {
        width: g.width,
        height: g.height,
        box: g.box,
        domain,
        now,
        span,
        ease,
        steps: current.steps,
        fills: dots.fills,
        levels: state.levels,
        candles: null,
        barMs: 60_000,
        head,
        pulse: state.reduced ? 0 : (Math.sin(clock / 650) + 1) / 2,
        font,
      });
      /* The DOM text that rides the canvas: the tag on the head, a chip on each level or at the edge it is beyond. */
      const tag = tagRef.current;
      if (tag && head !== null) {
        const y = placeLevel(head, domain, g.box).y;
        tag.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        const text = state.priceText(current.mark);
        if (text !== lastText) {
          tag.textContent = text;
          lastText = text;
        }
      }
      const places = state.levels.map((level) => placeLevel(level.price, domain, g.box));
      /* The chips on the chart stand by their lines, pushed apart so none covers another; a pointer to a level past the
         edge has its own column at the plot's left, just inside that edge. */
      const inside = places.map((place, index) => (place.off ? -1 : index)).filter((index) => index >= 0);
      const spread = spreadLabels(inside.map((index) => places[index]!.y), CHIP_GAP, g.box.top + 12, g.box.bottom - 12);
      const ys = places.map((place) => (place.off === 'above' ? g.box.top + 14 : g.box.bottom - 14));
      inside.forEach((index, i) => {
        ys[index] = spread[i]!;
      });
      state.levels.forEach((level, index) => {
        const chip = chipRefs.current.get(level.kind);
        if (!chip) return;
        const off = places[index]!.off ?? '';
        chip.style.transform = `translate3d(0, ${ys[index]!.toFixed(1)}px, 0)`;
        if (chip.dataset.off !== off) chip.dataset.off = off;
      });
    };

    let raf = 0;
    let every = 0;
    if (live.current.reduced) {
      draw(performance.now());
      every = window.setInterval(() => draw(performance.now()), 1_000);
    } else {
      const loop = (clock: number) => {
        draw(clock);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(every);
      observer.disconnect();
    };
  }, [reduced]);

  /* ---- dragging a TP or SL ---- */
  const emit = useCallback(
    (event: StageEvent) => {
      onStage?.(event);
      wrapRef.current?.dispatchEvent(new CustomEvent(STAGE_EVENT, { detail: event, bubbles: true }));
    },
    [onStage],
  );

  const draggable = (y: number, target: EventTarget | null, touch: boolean): StageKind | null => {
    const g = geometry.current;
    if (!position || !g.domain || !snap?.mark) return null;
    const handle = target instanceof HTMLElement ? target.closest<HTMLElement>('[data-drag]')?.dataset.drag : undefined;
    if (handle === 'tp' || handle === 'sl') return handle;
    let best: StageKind | null = null;
    let gap = touch ? 22 : 10;
    for (const level of levels) {
      if (level.kind !== 'tp' && level.kind !== 'sl') continue;
      const place = placeLevel(level.price, g.domain, g.box);
      if (place.off) continue;
      const d = Math.abs(place.y - y);
      if (d < gap) {
        gap = d;
        best = level.kind;
      }
    }
    return best;
  };

  const localY = (event: ReactPointerEvent) => event.clientY - (wrapRef.current?.getBoundingClientRect().top ?? 0);

  const stageAt = (kind: StageKind, y: number) => {
    const g = geometry.current;
    if (!position || !g.domain || !snap?.mark) return null;
    const value = dragToPrice(y, g.domain, g.box, { side: position.side, kind, mark: snap.mark, liquidation: position.liquidation, tickUsd: snap.market?.tickUsd ?? null }, grab.current ?? undefined);
    lastStaged.current = value;
    setStaged((current) => ({ ...current, [kind]: value }));
    return value;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const kind = draggable(localY(event), event.target, event.pointerType !== 'mouse');
    if (!kind) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const from = levels.find((level) => level.kind === kind)?.price;
    grab.current = from === undefined ? null : { y: localY(event), price: from };
    setDragging(kind);
    emit({ symbol: coin, kind, price: stageAt(kind, localY(event)), phase: 'move' });
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging) {
      emit({ symbol: coin, kind: dragging, price: stageAt(dragging, localY(event)), phase: 'move' });
      return;
    }
    if (event.pointerType === 'mouse' && position) event.currentTarget.style.cursor = draggable(localY(event), event.target, false) ? 'ns-resize' : '';
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    emit({ symbol: coin, kind: dragging, price: lastStaged.current, phase: 'end' });
    grab.current = null;
    setDragging(null);
  };
  useEffect(() => {
    const kinds = Object.keys(staged) as StageKind[];
    if (!kinds.length) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setDragging(null);
      setStaged({});
      for (const kind of kinds) emit({ symbol: coin, kind, price: null, phase: 'cancel' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [staged, emit, coin]);

  const empty = !snap || snap.steps.length === 0;

  return (
    <div className={s.tick} data-reduced={reduced ? '' : undefined}>
      <div
        ref={wrapRef}
        className={s.plot}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="img"
        aria-label={snap?.mark ? t('tick.lastPriceAt', { market: marketName(coin), price: priceText(snap.mark) }) : t('tick.lastPrice', { market: marketName(coin) })}
      >
        <canvas ref={canvasRef} className={s.canvas} />
        {!empty ? <span ref={tagRef} className={s.tag} /> : null}
        {!empty
          ? levels.map((level) => (
              <span
                key={level.kind}
                ref={(el) => {
                  if (el) chipRefs.current.set(level.kind, el);
                  else chipRefs.current.delete(level.kind);
                }}
                className={`${s.chip} ${level.staged ? s.chipStaged : ''}`}
                style={{ ['--tone' as string]: level.kind === 'entry' ? COLOURS.lilac : level.kind === 'tp' ? COLOURS.mint : level.kind === 'sl' ? COLOURS.flare : COLOURS.liquidation }}
                data-kind={level.kind}
                data-drag={level.kind === 'tp' || level.kind === 'sl' ? level.kind : undefined}
              >
                <b>{t(`tick.${level.kind}`)}</b>
                {priceText(level.price)}
              </span>
            ))
          : null}
        {empty ? (
          <div className={s.empty} aria-hidden="true">
            <span className={s.emptyLight} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
