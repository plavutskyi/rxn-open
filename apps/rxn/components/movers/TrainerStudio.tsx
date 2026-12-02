'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Level } from '@/engine/levels';
import { DEFAULT_COSTS } from '@/engine/backtest';
import { DEFAULT_STRATEGIES, type UserStrategy } from '@/engine/strategies';
import { strategyToBotDraft, strategyToBotHref } from '@/engine/strategy-bot-bridge';
import {
  closeTrainerPosition,
  initTrainerSession,
  openTrainerPosition,
  stepTrainer,
  TRAINER_DEFAULT_EQUITY,
  trainerEquityNow,
  trainerFloatingPnl,
  trainerLevelsAt,
  trainerSummaryOf,
  type TrainerPosition,
  type TrainerSide,
  type TrainerState,
  type TrainerTrade,
} from '@/engine/trainer-backtest';
import { useHref, useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useStrategies } from '@/lib/movers/strategies';
import {
  fetchTrainerCandles,
  TRAINER_INTERVAL_MS,
  useTrainerTrades,
  type TrainerInterval,
} from '@/lib/movers/trainer-store';
import v from './screener-v2.module.css';

const BUILTIN_NAMES = new Set(DEFAULT_STRATEGIES.map((s) => s.name));
const INTERVALS: readonly TrainerInterval[] = ['5m', '15m', '1h'];
const REWIND_PRESETS = [1, 3, 7, 14] as const;
const SPEEDS = [1, 3, 10] as const;
const MARGIN_PRESETS = [100, 250, 500, 1000] as const;
const LEVERAGE_PRESETS = [2, 5, 10] as const;
const SL_PRESETS: readonly (number | null)[] = [null, 0.5, 1, 2];
const TP_PRESETS: readonly (number | null)[] = [null, 1, 2, 4];
const SPEED_MS: Readonly<Record<(typeof SPEEDS)[number], number>> = { 1: 680, 3: 240, 10: 85 };
const DAY_MS = 24 * 60 * 60_000;

function fmtUsd(n: number, signed = false): string {
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (signed) return `${n >= 0 ? '+' : '−'}$${abs}`;
  return `$${abs}`;
}

function fmtPx(px: number): string {
  return formatPrice(px, px >= 1000 ? 1 : px >= 10 ? 2 : px >= 1 ? 3 : 4);
}

function fmtBarTime(ts: number): string {
  const d = new Date(ts);
  const mon = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${mon} ${hh}:${mm} UTC`;
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * DAY_MS);
  return d.toISOString().slice(0, 10);
}

/* ---------------------------------------------------------- HiDPI Replay Chart Canvas -- */

function TrainerChartCanvas({
  state,
  levels,
  showLevels,
}: {
  state: TrainerState;
  levels: readonly Level[];
  showLevels: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [box, setBox] = useState({ w: 800, h: 400 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(box.w * dpr);
    canvas.height = Math.round(box.h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    const W = box.w;
    const H = box.h;
    ctx.clearRect(0, 0, W, H);

    // Strictly past-only visible candles ending at cursor
    const maxVisible = W < 520 ? 44 : 76;
    const startIdx = Math.max(0, state.cursor - maxVisible + 1);
    const visible = state.candles.slice(startIdx, state.cursor + 1);
    if (!visible.length) {
      ctx.restore();
      return;
    }

    const padL = 12;
    const padR = 68;
    const padT = 18;
    const padB = 26;
    const plotW = Math.max(80, W - padL - padR);
    const plotH = Math.max(80, H - padT - padB);
    const volH = Math.round(plotH * 0.14);
    const candleH = plotH - volH - 6;

    let hi = -Infinity;
    let lo = Infinity;
    let maxVol = 0;
    for (const c of visible) {
      if (c[2] > hi) hi = c[2];
      if (c[3] < lo) lo = c[3];
      if (c[5] > maxVol) maxVol = c[5];
    }
    const pos = state.position;
    if (pos) {
      hi = Math.max(hi, pos.entryPx);
      lo = Math.min(lo, pos.entryPx);
      if (pos.stopPx !== null) {
        hi = Math.max(hi, pos.stopPx);
        lo = Math.min(lo, pos.stopPx);
      }
      if (pos.targetPx !== null) {
        hi = Math.max(hi, pos.targetPx);
        lo = Math.min(lo, pos.targetPx);
      }
    }
    const span = Math.max(hi - lo, hi * 0.002, 1e-8);
    hi += span * 0.08;
    lo -= span * 0.08;
    const totalSpan = hi - lo;

    const yOf = (px: number) => padT + ((hi - px) / totalSpan) * candleH;
    const slotCount = Math.max(visible.length + 5, 24);
    const stepX = plotW / slotCount;
    const xOf = (idx: number) => padL + (idx + 0.5) * stepX;

    // Horizontal gridlines + price axis (skip axis labels colliding with current-price pill)
    const lastBarEarly = visible[visible.length - 1]!;
    const lastPillYEarly = Math.max(padT + 9, Math.min(padT + candleH - 9, yOf(lastBarEarly[4])));
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    const gridRows = 5;
    for (let g = 0; g <= gridRows; g += 1) {
      const y = padT + (candleH * g) / gridRows;
      const px = hi - (totalSpan * g) / gridRows;
      ctx.strokeStyle = 'rgba(238, 241, 255, 0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();

      if (Math.abs(y - lastPillYEarly) >= 15) {
        ctx.fillStyle = 'rgba(238, 241, 255, 0.48)';
        ctx.textAlign = 'left';
        ctx.fillText(fmtPx(px), W - padR + 6, y);
      }
    }

    // Past-only auto-levels (zero lookahead)
    if (showLevels && levels.length > 0) {
      for (const lvl of levels) {
        if (lvl.price < lo || lvl.price > hi) continue;
        const y = yOf(lvl.price);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(181, 134, 255, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(W - padR, y);
        ctx.stroke();
        ctx.restore();

        const tag = `×${lvl.touches}`;
        ctx.fillStyle = 'rgba(155, 92, 255, 0.22)';
        ctx.fillRect(padL + 2, y - 8, 28, 16);
        ctx.fillStyle = '#d7bfff';
        ctx.textAlign = 'left';
        ctx.fillText(tag, padL + 6, y);
      }
    }

    // Volume bars + Candlesticks
    const bodyW = Math.max(2, Math.min(11, stepX * 0.64));
    for (let i = 0; i < visible.length; i += 1) {
      const [, o, h, l, c, vol] = visible[i]!;
      const x = xOf(i);
      const up = c >= o;
      const col = up ? '#14f195' : '#ff4b3a';

      // Subtle volume bar
      if (maxVol > 0 && vol > 0) {
        const vh = Math.max(1, (vol / maxVol) * volH);
        ctx.fillStyle = up ? 'rgba(20, 241, 149, 0.16)' : 'rgba(255, 75, 58, 0.16)';
        ctx.fillRect(x - bodyW / 2, padT + plotH - vh, bodyW, vh);
      }

      // Wick
      const yH = yOf(h);
      const yL = yOf(l);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x, yH);
      ctx.lineTo(x, yL);
      ctx.stroke();

      // Body
      const yO = yOf(o);
      const yC = yOf(c);
      const top = Math.min(yO, yC);
      const bh = Math.max(1.5, Math.abs(yC - yO));
      ctx.fillStyle = col;
      ctx.fillRect(x - bodyW / 2, top, bodyW, bh);
    }

    // Closed trade markers on visible bars
    const timeToIdx = new Map<number, number>();
    for (let i = 0; i < visible.length; i += 1) timeToIdx.set(visible[i]![0], i);
    for (const tr of state.trades) {
      const openI = timeToIdx.get(tr.openedAt);
      if (openI !== undefined) {
        const mx = xOf(openI);
        const my = yOf(tr.entryPx);
        ctx.fillStyle = tr.side === 'long' ? '#14f195' : '#ff4b3a';
        ctx.beginPath();
        if (tr.side === 'long') {
          ctx.moveTo(mx, my + 4);
          ctx.lineTo(mx - 5, my + 12);
          ctx.lineTo(mx + 5, my + 12);
        } else {
          ctx.moveTo(mx, my - 4);
          ctx.lineTo(mx - 5, my - 12);
          ctx.lineTo(mx + 5, my - 12);
        }
        ctx.closePath();
        ctx.fill();
      }
      const closeI = timeToIdx.get(tr.closedAt);
      if (closeI !== undefined) {
        const mx = xOf(closeI);
        const my = yOf(tr.exitPx);
        ctx.strokeStyle = tr.netUsd >= 0 ? '#14f195' : '#ff4b3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Active position horizontal lines (Entry, SL, TP, Liq) with right-axis pill collision avoidance
    const usedPillYs: number[] = [];
    const safePillY = (rawY: number) => {
      let y = Math.max(padT + 9, Math.min(padT + candleH - 9, rawY));
      for (let pass = 0; pass < 6; pass += 1) {
        const hit = usedPillYs.find((py) => Math.abs(py - y) < 19);
        if (hit === undefined) break;
        y = y >= hit ? hit + 19 : hit - 19;
      }
      y = Math.max(padT + 9, Math.min(padT + candleH - 9, y));
      usedPillYs.push(y);
      return y;
    };

    const drawOverlayLine = (px: number, color: string, label: string, dash: number[] = [5, 3]) => {
      if (px < lo || px > hi) return;
      const y = yOf(px);
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.restore();

      const py = safePillY(y);
      ctx.fillStyle = color;
      ctx.fillRect(W - padR + 2, py - 9, padR - 4, 18);
      ctx.fillStyle = '#07060d';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, W - padR + 6, py);
    };

    // Current candle close dashed line + bright right-axis pill (reserves its own pill slot first)
    const lastBar = visible[visible.length - 1]!;
    const lastPx = lastBar[4];
    const lastY = yOf(lastPx);
    const lastUp = lastBar[4] >= lastBar[1];
    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = lastUp ? 'rgba(20, 241, 149, 0.5)' : 'rgba(255, 75, 58, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, lastY);
    ctx.lineTo(W - padR, lastY);
    ctx.stroke();
    ctx.restore();

    const lastPillY = safePillY(lastY);
    ctx.fillStyle = lastUp ? '#14f195' : '#ff4b3a';
    ctx.fillRect(W - padR + 2, lastPillY - 9, padR - 4, 18);
    ctx.fillStyle = '#07060d';
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(fmtPx(lastPx), W - padR + 5, lastPillY);

    if (pos) {
      drawOverlayLine(pos.entryPx, '#c9a2ff', 'ENTRY', [6, 3]);
      if (pos.stopPx !== null) drawOverlayLine(pos.stopPx, '#ff4b3a', 'SL', [4, 3]);
      if (pos.targetPx !== null) drawOverlayLine(pos.targetPx, '#14f195', 'TP', [4, 3]);
      if (pos.liquidationPx > lo && pos.liquidationPx < hi) {
        drawOverlayLine(pos.liquidationPx, '#ffb23f', 'LIQ', [2, 3]);
      }
    }

    // Bottom time labels (3 on narrow mobile screens, 4 on desktop — zero overlap)
    ctx.fillStyle = 'rgba(238, 241, 255, 0.42)';
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    const ticks = Math.min(W < 460 ? 3 : 4, visible.length);
    for (let k = 0; k < ticks; k += 1) {
      const idx = Math.floor((k * (visible.length - 1)) / Math.max(1, ticks - 1));
      const d = new Date(visible[idx]![0]);
      const lbl =
        W < 460
          ? `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
          : `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
      ctx.fillText(lbl, Math.max(padL + 28, Math.min(W - padR - 28, xOf(idx))), H - 10);
    }

    ctx.restore();
  }, [box, state.candles, state.cursor, state.position, state.trades, levels, showLevels]);

  const curBar = state.candles[state.cursor];
  const floatPnl = curBar && state.position ? trainerFloatingPnl(state.position, curBar[4]) : null;
  const floatPct =
    floatPnl !== null && state.position && state.position.marginUsd > 0
      ? (floatPnl / state.position.marginUsd) * 100
      : null;

  return (
    <div ref={wrapRef} className={v.trainerCanvasWrap} data-testid="trainer-chart">
      <canvas ref={canvasRef} className={v.trainerCanvas} />
      {state.position && floatPnl !== null && (
        <div
          className={`${v.trainerFloatPill} ${floatPnl >= 0 ? v.trainerFloatUp : v.trainerFloatDown}`}
          data-testid="trainer-floating-pnl"
        >
          <span>{state.position.side === 'long' ? 'LONG' : 'SHORT'} {state.position.leverage}×</span>
          <b>
            {fmtUsd(floatPnl, true)} ({floatPct! >= 0 ? '+' : ''}
            {floatPct!.toFixed(1)}%)
          </b>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- Main Trainer Studio -- */

export function TrainerStudio({
  coins,
  initialCoin,
  initialStrategyId,
  onSelectCoin,
}: {
  coins: readonly string[];
  initialCoin: string;
  initialStrategyId: string | null;
  onSelectCoin?: (coin: string) => void;
}) {
  const t = useT('movers');
  const href = useHref();
  const strategies = useStrategies((s) => s.strategies);
  const tagTrade = useStrategies((s) => s.tagTrade);
  const savedTrades = useTrainerTrades((s) => s.trades);
  const recordTrade = useTrainerTrades((s) => s.recordTrade);

  useEffect(() => {
    useTrainerTrades.getState().load();
  }, []);

  const coinOptions = useMemo(() => {
    const base = ['BTC', 'ETH', 'SOL', 'HYPE', 'XRP', 'DOGE', 'SUI', 'ARB', 'AVAX', 'LINK'];
    const set = new Set<string>(base);
    for (const c of coins.slice(0, 60)) set.add(c);
    if (initialCoin) set.add(initialCoin);
    return [...set];
  }, [coins, initialCoin]);

  const [coin, setCoin] = useState<string>(initialCoin || 'BTC');
  const [interval, setIntervalVal] = useState<TrainerInterval>('15m');
  const [rewindDays, setRewindDays] = useState<number>(3);
  const [customDate, setCustomDate] = useState<string>(() => isoDateDaysAgo(3));
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(3);
  const [playing, setPlaying] = useState(false);
  const [showLevels, setShowLevels] = useState(true);
  const [strategyId, setStrategyId] = useState<string>(initialStrategyId ?? '');

  // Ticket inputs
  const [side, setSide] = useState<TrainerSide>('long');
  const [marginUsd, setMarginUsd] = useState<number>(500);
  const [leverage, setLeverage] = useState<number>(5);
  const [slPct, setSlPct] = useState<number | null>(1);
  const [tpPct, setTpPct] = useState<number | null>(2);
  const [slCustom, setSlCustom] = useState<string>('');
  const [tpCustom, setTpCustom] = useState<string>('');
  const [note, setNote] = useState<string>('');

  const [state, setState] = useState<TrainerState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const recordedIdsRef = useRef<Set<string>>(new Set());

  // Sync external initialCoin / initialStrategyId changes (e.g. jump from StrategyDrawer Backtest tab)
  useEffect(() => {
    if (initialCoin) setCoin(initialCoin);
  }, [initialCoin]);

  useEffect(() => {
    if (initialStrategyId) setStrategyId(initialStrategyId);
  }, [initialStrategyId]);

  const stratLabel = useCallback(
    (s: UserStrategy) =>
      s.builtin && BUILTIN_NAMES.has(s.name)
        ? t(`v2.strategy.templates.${s.name}` as Parameters<typeof t>[0])
        : s.name,
    [t],
  );

  // Load real Hyperliquid historical candles for the selected coin/interval/rewind date
  useEffect(() => {
    let alive = true;
    setPlaying(false);
    setLoading(true);
    setError(null);

    const step = TRAINER_INTERVAL_MS[interval];
    const warmupBars = 72;
    const replayBars = interval === '5m' ? 280 : interval === '15m' ? 240 : 180;
    const parsedStart = Date.parse(`${customDate}T00:00:00Z`);
    const nowMs = Date.now();
    const minAnchor = nowMs - 45 * DAY_MS;
    const maxAnchor = nowMs - Math.max(60 * step, 12 * 3_600_000);
    const anchorMs = Number.isFinite(parsedStart)
      ? Math.max(minAnchor, Math.min(maxAnchor, parsedStart))
      : nowMs - rewindDays * DAY_MS;
    const startMs = anchorMs - warmupBars * step;
    const endMs = Math.min(nowMs, anchorMs + replayBars * step);

    fetchTrainerCandles(coin, interval, startMs, endMs)
      .then((candles) => {
        if (!alive) return;
        if (candles.length < 60) {
          setState(null);
          setError(t('v2.trainer.noCandles'));
          setLoading(false);
          return;
        }
        const anchorIdx = candles.findIndex((c) => c[0] >= anchorMs);
        const startCursor = anchorIdx >= 48 && anchorIdx < candles.length - 12 ? anchorIdx : Math.min(60, candles.length - 20);
        setState(initTrainerSession({ coin, candles, startCursor, startEquityUsd: TRAINER_DEFAULT_EQUITY }));
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setState(null);
        setError(t('v2.trainer.loadFailed'));
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [coin, interval, customDate, rewindDays, reloadNonce, t]);

  // Persist every newly closed trainer trade into rxn.journal.trainer.v1 (and strategy tag store)
  useEffect(() => {
    if (!state) return;
    for (const tr of state.trades) {
      if (recordedIdsRef.current.has(tr.id)) continue;
      recordedIdsRef.current.add(tr.id);
      recordTrade(tr);
      if (tr.strategyId) {
        tagTrade(tr.id, { strategyId: tr.strategyId, version: tr.strategyVersion, adherence: 'on' });
      }
    }
  }, [state, recordTrade, tagTrade]);

  const atEnd = state ? state.cursor >= state.candles.length - 1 : true;

  const stepOne = useCallback(() => {
    setState((prev) => {
      if (!prev || prev.cursor >= prev.candles.length - 1) return prev;
      return stepTrainer(prev, 1);
    });
  }, []);

  // Playback timer
  useEffect(() => {
    if (!playing || atEnd) {
      if (playing && atEnd) setPlaying(false);
      return;
    }
    const id = window.setInterval(() => {
      setState((prev) => {
        if (!prev || prev.cursor >= prev.candles.length - 1) {
          setPlaying(false);
          return prev;
        }
        return stepTrainer(prev, 1);
      });
    }, SPEED_MS[speed]);
    return () => window.clearInterval(id);
  }, [playing, speed, atEnd]);

  // Keyboard shortcuts: Space (play/pause), ArrowRight (+1 bar)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!atEnd) setPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        stepOne();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [atEnd, stepOne]);

  const levels = useMemo(
    () => (state && showLevels ? trainerLevelsAt(state.candles, state.cursor, '1h') : []),
    [state, showLevels],
  );

  const curBar = state ? state.candles[state.cursor] : null;
  const curPx = curBar ? curBar[4] : 0;
  const equityNow = state ? trainerEquityNow(state) : TRAINER_DEFAULT_EQUITY;
  const summary = useMemo(
    () => trainerSummaryOf(state?.trades ?? [], state?.startEquityUsd ?? TRAINER_DEFAULT_EQUITY),
    [state?.trades, state?.startEquityUsd],
  );

  // Derived SL & TP prices for preview & order entry
  const resolvedSlPx = useMemo(() => {
    const customNum = Number(slCustom);
    if (slCustom.trim() && Number.isFinite(customNum) && customNum > 0) return customNum;
    if (slPct === null || curPx <= 0) return null;
    return side === 'long' ? curPx * (1 - slPct / 100) : curPx * (1 + slPct / 100);
  }, [slCustom, slPct, curPx, side]);

  const resolvedTpPx = useMemo(() => {
    const customNum = Number(tpCustom);
    if (tpCustom.trim() && Number.isFinite(customNum) && customNum > 0) return customNum;
    if (tpPct === null || curPx <= 0) return null;
    return side === 'long' ? curPx * (1 + tpPct / 100) : curPx * (1 - tpPct / 100);
  }, [tpCustom, tpPct, curPx, side]);

  const activeStrat = useMemo(() => strategies.find((s) => s.id === strategyId) ?? null, [strategies, strategyId]);

  const handleOpen = () => {
    if (!state || state.position || curPx <= 0) return;
    setState((prev) => {
      if (!prev) return prev;
      return openTrainerPosition(prev, {
        side,
        marginUsd,
        leverage,
        stopPx: resolvedSlPx,
        targetPx: resolvedTpPx,
        strategyId: activeStrat?.id ?? null,
        strategyVersion: activeStrat?.version ?? 'v1.0',
        note: note.trim(),
      });
    });
    setNote('');
  };

  const handleClosePos = () => {
    setState((prev) => (prev && prev.position ? closeTrainerPosition(prev, 'manual') : prev));
  };

  const handleReset = () => {
    setPlaying(false);
    setState((prev) =>
      prev
        ? initTrainerSession({
            coin: prev.coin,
            candles: prev.candles,
            startCursor: prev.startCursor,
            startEquityUsd: TRAINER_DEFAULT_EQUITY,
          })
        : prev,
    );
  };

  const pickRewindDays = (d: number) => {
    setRewindDays(d);
    setCustomDate(isoDateDaysAgo(d));
  };

  const totalTakerPct = ((DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker) * 100).toFixed(3);
  const progressPct =
    state && state.candles.length > state.startCursor + 1
      ? Math.round(((state.cursor - state.startCursor) / (state.candles.length - 1 - state.startCursor)) * 100)
      : 0;

  return (
    <section className={v.trainerWrap} data-testid="trainer-studio">
      {/* Top Control Bar */}
      <div className={v.trainerBar}>
        <div className={v.trainerBarGroup}>
          <select
            className={v.trainerSelect}
            value={coin}
            aria-label={t('v2.trainer.coinLabel')}
            data-testid="trainer-coin"
            onChange={(e) => {
              setCoin(e.target.value);
              onSelectCoin?.(e.target.value);
            }}
          >
            {coinOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className={v.seg} role="group" aria-label={t('v2.trainer.frameLabel')}>
            {INTERVALS.map((iv) => (
              <button
                key={iv}
                type="button"
                className={v.segBtn}
                aria-pressed={interval === iv}
                onClick={() => setIntervalVal(iv)}
              >
                {iv}
              </button>
            ))}
          </div>

          <div className={v.seg} role="group" aria-label={t('v2.trainer.rewindLabel')}>
            {REWIND_PRESETS.map((d) => (
              <button
                key={d}
                type="button"
                className={v.segBtn}
                aria-pressed={rewindDays === d && customDate === isoDateDaysAgo(d)}
                onClick={() => pickRewindDays(d)}
              >
                −{d}d
              </button>
            ))}
          </div>

          <input
            type="date"
            className={v.trainerDate}
            value={customDate}
            max={isoDateDaysAgo(1)}
            min={isoDateDaysAgo(42)}
            aria-label={t('v2.trainer.dateLabel')}
            onChange={(e) => {
              if (e.target.value) setCustomDate(e.target.value);
            }}
          />
        </div>

        <div className={v.trainerBarGroup}>
          <button
            type="button"
            className={`${v.trainerPlayBtn} ${playing ? v.trainerPlayOn : ''}`}
            disabled={!state || atEnd}
            onClick={() => setPlaying((p) => !p)}
            data-testid="trainer-play"
          >
            {playing ? `⏸ ${t('v2.trainer.pause')}` : `▶ ${t('v2.trainer.play')}`}
          </button>

          <button
            type="button"
            className={v.headActionBtn}
            disabled={!state || atEnd}
            onClick={() => {
              setPlaying(false);
              stepOne();
            }}
            data-testid="trainer-step"
          >
            ⏭ +1
          </button>

          <div className={v.seg} role="group" aria-label={t('v2.trainer.speedLabel')}>
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                className={v.segBtn}
                aria-pressed={speed === sp}
                onClick={() => setSpeed(sp)}
              >
                {sp}×
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`${v.headActionBtn} ${showLevels ? v.headActionActive : ''}`}
            onClick={() => setShowLevels((s) => !s)}
            data-testid="trainer-levels-toggle"
          >
            ≡ {t('v2.trainer.levelsBtn')}
          </button>

          <button type="button" className={v.headActionBtn} disabled={!state} onClick={handleReset} title={t('v2.trainer.reset')}>
            ↺
          </button>
        </div>
      </div>

      {/* Main 70/30 Stage */}
      <div className={v.trainerStage}>
        {/* Left: Replay Chart Card */}
        <div className={v.trainerChartCard}>
          <div className={v.trainerChartHead}>
            <div className={v.trainerChartTitle}>
              <b>{coin}-PERP</b>
              <span className={v.trainerBadge}>{interval}</span>
              <span className={v.trainerSimBadge}>{t('v2.trainer.simBadge')}</span>
              {curBar && <span className={v.trainerTime}>{fmtBarTime(curBar[0])}</span>}
            </div>
            {curBar && state && (
              <div className={v.trainerOhlc}>
                <span>O <b>{fmtPx(curBar[1])}</b></span>
                <span>H <b>{fmtPx(curBar[2])}</b></span>
                <span>L <b>{fmtPx(curBar[3])}</b></span>
                <span>C <b>{fmtPx(curBar[4])}</b></span>
                <span className={v.trainerProgress}>{progressPct}%</span>
              </div>
            )}
          </div>

          {loading ? (
            <div className={v.trainerEmpty}>{t('v2.trainer.loading')}</div>
          ) : error || !state ? (
            <div className={v.trainerEmpty}>
              <p>{error || t('v2.trainer.noCandles')}</p>
              <button type="button" className={v.headActionBtn} onClick={() => setReloadNonce((n) => n + 1)}>
                ↺ {t('v2.trainer.retry')}
              </button>
            </div>
          ) : (
            <TrainerChartCanvas state={state} levels={levels} showLevels={showLevels} />
          )}

          {state && (
            <div className={v.trainerFootNote}>
              <span>{t('v2.trainer.keysHint')}</span>
              {atEnd && <b className={v.trainerEndTag}>{t('v2.trainer.sessionEnd')}</b>}
            </div>
          )}
        </div>

        {/* Right: Demo Replay Ticket */}
        <aside className={v.trainerTicket} data-testid="trainer-ticket">
          <div className={v.trainerEqRow}>
            <div>
              <small>{t('v2.trainer.equity')}</small>
              <b className={equityNow >= TRAINER_DEFAULT_EQUITY ? v.pos : v.neg}>{fmtUsd(equityNow)}</b>
            </div>
            <div>
              <small>{t('v2.trainer.netPnl')}</small>
              <b className={summary.netUsd >= 0 ? v.pos : v.neg}>{fmtUsd(summary.netUsd, true)}</b>
            </div>
            <div>
              <small>{t('v2.trainer.cash')}</small>
              <b>{fmtUsd(state?.cashUsd ?? TRAINER_DEFAULT_EQUITY)}</b>
            </div>
          </div>

          {state?.position ? (
            <OpenPositionBox
              pos={state.position}
              curPx={curPx}
              atEnd={atEnd}
              playing={playing}
              onClosePos={handleClosePos}
              onStep={stepOne}
              onTogglePlay={() => setPlaying((p) => !p)}
            />
          ) : (
            <div className={v.trainerOrderForm}>
              <div className={v.trainerSideGrid}>
                <button
                  type="button"
                  className={`${v.trainerSideBtn} ${side === 'long' ? v.trainerSideLong : ''}`}
                  onClick={() => setSide('long')}
                  data-testid="trainer-side-long"
                >
                  {t('v2.trainer.long')}
                </button>
                <button
                  type="button"
                  className={`${v.trainerSideBtn} ${side === 'short' ? v.trainerSideShort : ''}`}
                  onClick={() => setSide('short')}
                  data-testid="trainer-side-short"
                >
                  {t('v2.trainer.short')}
                </button>
              </div>

              <div className={v.trainerField}>
                <span>{t('v2.trainer.margin')}</span>
                <div className={v.trainerChips}>
                  {MARGIN_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={v.trainerChip}
                      aria-pressed={marginUsd === m}
                      onClick={() => setMarginUsd(m)}
                    >
                      ${m}
                    </button>
                  ))}
                </div>
              </div>

              <div className={v.trainerField}>
                <span>{t('v2.trainer.leverage')} · {fmtUsd(marginUsd * leverage)}</span>
                <div className={v.trainerChips}>
                  {LEVERAGE_PRESETS.map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      className={v.trainerChip}
                      aria-pressed={leverage === lv}
                      onClick={() => setLeverage(lv)}
                    >
                      {lv}×
                    </button>
                  ))}
                </div>
              </div>

              <div className={v.trainerSlTpGrid}>
                <div className={v.trainerField}>
                  <span>{t('v2.trainer.stopLoss')}</span>
                  <div className={v.trainerMiniChips}>
                    {SL_PRESETS.map((pct) => (
                      <button
                        key={String(pct)}
                        type="button"
                        className={v.trainerChip}
                        aria-pressed={!slCustom && slPct === pct}
                        onClick={() => {
                          setSlCustom('');
                          setSlPct(pct);
                        }}
                      >
                        {pct === null ? '—' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="any"
                    className={v.trainerInput}
                    value={slCustom}
                    placeholder={resolvedSlPx ? fmtPx(resolvedSlPx) : '—'}
                    onChange={(e) => setSlCustom(e.target.value)}
                  />
                </div>

                <div className={v.trainerField}>
                  <span>{t('v2.trainer.takeProfit')}</span>
                  <div className={v.trainerMiniChips}>
                    {TP_PRESETS.map((pct) => (
                      <button
                        key={String(pct)}
                        type="button"
                        className={v.trainerChip}
                        aria-pressed={!tpCustom && tpPct === pct}
                        onClick={() => {
                          setTpCustom('');
                          setTpPct(pct);
                        }}
                      >
                        {pct === null ? '—' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="any"
                    className={v.trainerInput}
                    value={tpCustom}
                    placeholder={resolvedTpPx ? fmtPx(resolvedTpPx) : '—'}
                    onChange={(e) => setTpCustom(e.target.value)}
                  />
                </div>
              </div>

              <label className={v.trainerField}>
                <span>⚑ {t('v2.trainer.strategyTag')}</span>
                <select
                  className={v.trainerSelectFull}
                  value={strategyId}
                  onChange={(e) => setStrategyId(e.target.value)}
                  data-testid="trainer-strategy-select"
                >
                  <option value="">{t('v2.trainer.noStrategy')}</option>
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {stratLabel(s)} ({s.version})
                    </option>
                  ))}
                </select>
              </label>

              <input
                type="text"
                className={v.trainerInput}
                value={note}
                maxLength={120}
                placeholder={t('v2.trainer.noteHint')}
                onChange={(e) => setNote(e.target.value)}
              />

              <button
                type="button"
                className={`${v.trainerSubmitBtn} ${side === 'long' ? v.trainerSubmitLong : v.trainerSubmitShort}`}
                disabled={!state || curPx <= 0 || atEnd}
                onClick={handleOpen}
                data-testid="trainer-open-btn"
              >
                {side === 'long' ? t('v2.trainer.openLong') : t('v2.trainer.openShort')} · {curPx > 0 ? fmtPx(curPx) : '—'}
              </button>

              <p className={v.trainerCostLine}>
                {t('v2.trainer.costNote', { fee: totalTakerPct, slip: String(DEFAULT_COSTS.slippageBps) })}
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Session Summary & Trades Log */}
      <div className={v.trainerBottom}>
        <div className={v.trainerKpiRow}>
          <div className={v.trainerKpi}>
            <small>{t('v2.trainer.tradesCount')}</small>
            <b>{summary.trades}</b>
          </div>
          <div className={v.trainerKpi}>
            <small>{t('v2.trainer.winRate')}</small>
            <b>{summary.trades > 0 ? `${summary.winRatePct}%` : '—'}</b>
          </div>
          <div className={v.trainerKpi}>
            <small>{t('v2.trainer.profitFactor')}</small>
            <b>{summary.profitFactor !== null ? summary.profitFactor.toFixed(2) : '—'}</b>
          </div>
          <div className={v.trainerKpi}>
            <small>{t('v2.trainer.feesAndSlip')}</small>
            <b>{fmtUsd(summary.feesUsd + summary.slippageUsd)}</b>
          </div>
          <div className={v.trainerKpi}>
            <small>{t('v2.trainer.maxDd')}</small>
            <b>{fmtUsd(summary.maxDrawdownUsd)}</b>
          </div>
          <a
            href={href(
              strategyToBotHref(
                strategyToBotDraft({
                  coin,
                  strategy: strategies.find((s) => s.id === strategyId) ?? null,
                  strategyName: (() => {
                    const found = strategies.find((s) => s.id === strategyId);
                    return found ? `${stratLabel(found)} ${found.version}` : null;
                  })(),
                  riskUsd: Math.max(25, Math.round(marginUsd * 0.25)),
                }),
              ),
            )}
            className={v.headActionBtn}
            style={{ textDecoration: 'none' }}
            data-testid="trainer-run-bot"
          >
            ⚡ {t('v2.backtest.runAsBot')} →
          </a>
          <a href={href('/journal?place=trainer')} className={v.trainerJournalLink} data-testid="trainer-journal-link">
            {t('v2.trainer.openJournal', { n: String(savedTrades.length) })} ↗
          </a>
        </div>

        {state && state.trades.length > 0 && (
          <div className={v.trainerTradesWrap}>
            <table className={v.trainerTable}>
              <thead>
                <tr>
                  <th>{t('v2.trainer.colSide')}</th>
                  <th>{t('v2.trainer.colEntryExit')}</th>
                  <th>{t('v2.trainer.colReason')}</th>
                  <th>{t('v2.trainer.colFees')}</th>
                  <th>{t('v2.trainer.colNet')}</th>
                </tr>
              </thead>
              <tbody>
                {[...state.trades].reverse().map((tr: TrainerTrade) => (
                  <tr key={tr.id}>
                    <td>
                      <span className={tr.side === 'long' ? v.pos : v.neg}>
                        {tr.side === 'long' ? t('v2.trainer.long') : t('v2.trainer.short')} {tr.leverage}×
                      </span>
                    </td>
                    <td>
                      {fmtPx(tr.entryPx)} → {fmtPx(tr.exitPx)}
                    </td>
                    <td>
                      <span className={v.trainerReasonTag}>{t(`v2.trainer.reasons.${tr.reason}` as Parameters<typeof t>[0])}</span>
                    </td>
                    <td>{fmtUsd(tr.feesUsd + tr.slippageUsd)}</td>
                    <td className={tr.netUsd >= 0 ? v.pos : v.neg}>
                      <b>{fmtUsd(tr.netUsd, true)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function OpenPositionBox({
  pos,
  curPx,
  atEnd,
  playing,
  onClosePos,
  onStep,
  onTogglePlay,
}: {
  pos: TrainerPosition;
  curPx: number;
  atEnd: boolean;
  playing: boolean;
  onClosePos: () => void;
  onStep: () => void;
  onTogglePlay: () => void;
}) {
  const t = useT('movers');
  const floatPnl = trainerFloatingPnl(pos, curPx);
  const floatPct = pos.marginUsd > 0 ? (floatPnl / pos.marginUsd) * 100 : 0;
  return (
    <div className={v.trainerPosBox} data-testid="trainer-open-pos">
      <div className={v.trainerPosHead}>
        <span className={pos.side === 'long' ? v.pos : v.neg}>
          <b>
            {pos.side === 'long' ? t('v2.trainer.long') : t('v2.trainer.short')} {pos.leverage}×
          </b>
        </span>
        <b className={floatPnl >= 0 ? v.pos : v.neg}>
          {fmtUsd(floatPnl, true)} ({floatPct >= 0 ? '+' : ''}
          {floatPct.toFixed(1)}%)
        </b>
      </div>

      <div className={v.trainerPosGrid}>
        <div>
          <small>{t('v2.trainer.entryPx')}</small>
          <b>{fmtPx(pos.entryPx)}</b>
        </div>
        <div>
          <small>{t('v2.trainer.markPx')}</small>
          <b>{fmtPx(curPx)}</b>
        </div>
        <div>
          <small>{t('v2.trainer.stopLoss')}</small>
          <b>{pos.stopPx ? fmtPx(pos.stopPx) : '—'}</b>
        </div>
        <div>
          <small>{t('v2.trainer.takeProfit')}</small>
          <b>{pos.targetPx ? fmtPx(pos.targetPx) : '—'}</b>
        </div>
        <div>
          <small>{t('v2.trainer.notional')}</small>
          <b>{fmtUsd(pos.notionalUsd)}</b>
        </div>
        <div>
          <small>{t('v2.trainer.liqPx')}</small>
          <b>{fmtPx(pos.liquidationPx)}</b>
        </div>
      </div>

      <button type="button" className={v.trainerCloseBtn} onClick={onClosePos} data-testid="trainer-close-btn">
        {t('v2.trainer.closeMarket')}
      </button>

      <div className={v.trainerQuickPlay}>
        <button type="button" className={v.headActionBtn} disabled={atEnd} onClick={onTogglePlay}>
          {playing ? `⏸ ${t('v2.trainer.pause')}` : `▶ ${t('v2.trainer.play')}`}
        </button>
        <button type="button" className={v.headActionBtn} disabled={atEnd} onClick={onStep}>
          ⏭ +1
        </button>
      </div>
    </div>
  );
}
