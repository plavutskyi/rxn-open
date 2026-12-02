'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { isRepeat, pressKey, type DomPress, type DomSide } from '@/engine/dom';
import {
  NO_TRACK,
  bookRefusal,
  cancelOids,
  clickPlan,
  closePlan,
  densityCalls,
  densityRows,
  densityThreshold,
  distance,
  dragPnlPreview,
  groupSide,
  mineRows,
  movePlan,
  nextGroup,
  nextQuick,
  positionResult,
  printRow,
  quickOf,
  rowChip,
  SIZE_ASK_USD,
  stopMovePlan,
  reversePlan,
  rowOf,
  rowPrice,
  rowText,
  sizeAt,
  stepAt,
  stepSize,
  stopPlan,
  tickAt,
  trackDensities,
  tradedRows,
  type Column,
  type DensityTrack,
  type ProBook,
  type ProPlan,
  type ProRefusal,
  type Step,
} from '@/engine/prodom';
import { BOOK_DEPTH, deepStep, rowGrouping, tailGrouping, type DeepGrouping } from '@/engine/book-depth';
import {
  EMPTY_PULL_STACK,
  EMPTY_WALLS,
  pushHeatmapSlice,
  trackPullStack,
  updateWallTracker,
  type HeatmapSlice,
  type PullStackState,
  type WallInfo,
  type WallTracker,
} from '@/engine/prodom-flow';
import { autoBracketPlans, breakevenAgainst, breakevenPlan, holdBracketPlan, restingOidsToCancelOnClose, shouldAutoBreakeven, wallTierThresholds } from '@/engine/prodom-brackets';
import type { DeskRiskWhy } from '@/engine/desk-risk';
import { useFormat, useT } from '@/i18n/client';
import { LEVEL_COLORS, useSignalLevels } from '@/lib/desklink/levels';
import { SETUP_TAGS, encodeSetupUrl, type SetupTag } from '@/lib/desklink/setup-share';
import { useDesk } from '@/lib/workspace/store';
import { keptOver, yesStands } from '@/lib/prodom/confirm';
import { holdOver, proFeeds } from '@/lib/prodom/feed';
import { hasPosition, targetKey, useProHand, useProHolding, type ProAnswer, type ProHolding, type ProTarget } from '@/lib/prodom/hand';
import { bookKeys, typing } from '@/lib/prodom/keys';
import { columnAt, compactSize, edgeAt, ladderNumber, placeColumns, quantile, rowAt, rowsFit, shortNumber, shouldRecentre } from '@/lib/prodom/layout';
import { useProMarket, type ProMarketInfo } from '@/lib/prodom/market';
import { useProDomGlobal } from '@/lib/prodom/global';
import { CLUSTER_SPANS, COLUMN_MIN, effectiveSettings, keyAction, ownFields, ownWith, widen, type ProDomSettings } from '@/lib/prodom/settings';
import { paletteCssVars, resolvePalette } from '@/lib/prodom/themes';
import { QUICK_MAX_USD } from '@/engine/prodom';
import { dayClosed, noteExit, riskWhy, riskWords, useDeskRisk, useRisk, type RiskMode } from '@/lib/prodom/risk';
import { useDeskTerms } from '@/lib/prodom/terms';
import { deskRiskSet } from '@/engine/desk-risk';
import { loadPractice, startPractice, stopPractice } from '@/lib/practice/engine';
import { usePractice } from '@/lib/practice/store';
import { LINK_HEX } from '@/lib/workspace/colors';
import { speedOf } from '@/lib/workspace/network';
import { autoMarks } from '@/lib/prodom/auto-marks';
import { useAlerts } from '@/lib/pwa/notify';
import type { WindowProps } from '@/lib/workspace/contract';
import { panelCancelOids, positionBox } from '@/engine/prodom-panel';
import { panelPressKey, panelStep, type PanelButton } from '@/lib/prodom/panel';
import { mouseMeans, type MouseButton } from '@/engine/prodom-mouse';
import { asksNow, firstSeen, markFirstSeen } from '@/lib/prodom/first';
import { drawFrame, type DragGhost, type Frame, type HoverAct, type SignalLevelMark, type StopMark, type TapeDot } from './draw';
import { usePaperHand } from './hands';
import { ProDomSettingsPanel, type GearTab } from './Settings';
import { PANEL_FROM, TradePanel } from './TradePanel';
import { densityTone, fillTone, levelTone, tapeTone } from './sound';
import d from './prodom.module.css';

/**
 * The window's props: the desk's window contract (`lib/workspace/contract.ts`). Its `settings` are only what was changed
 * in this book; the rest follows the desk's global settings for every book.
 */
export type ProDomProps = WindowProps;

/** The head's height over the rows, px (the stylesheet's): the only part over them — nothing stands under them. */
const HEAD_PX = 26;
/** The lines between the head and the rows and the window's own frame. */
const LINES_PX = 3;
const CHROME_PX = HEAD_PX + LINES_PX;
/** How many of the newest prints the tape considers: more than any window's width holds. */
const TAPE_MOST = 600;
/** Prints of one side this close in time are one trade to the eye: a sweep of several levels is one circle, ms. */
const TAPE_MERGE_MS = 40;
/** A pointer moved this far from its press is a drag, px. */
const DRAG_PX = 4;
/** After the rows came back to the price under the pointer, a press is not taken this long, ms: time to see the row. */
const JUMP_GUARD_MS = 350;
/** How long a row says what its order did, ms. */
const FLASH_MS = 900;
/** How long the status line keeps a message over the row under the pointer, ms. */
const SAID_MS = 2_500;
/** A press not answered this long stops counting as on its way. */
const FLYING_MS = 15_000;
/** Wheel travel for one row, px (a mouse notch is about 100). */
const WHEEL_ROW_PX = 33;
/** How long a row a large order just appeared on stays lit by the signal, ms. */
const SIGNAL_MS = 2_400;
/** A row the signal called out is not called out again this soon: a wall that flickers over its bar says so once, ms. */
const SIGNAL_AGAIN_MS = 10_000;
/** How far from the rows' middle the price may wander before the rows come back to it, as a share of the rows: the spread stays about the middle third. */
const RECENTRE_SHARE = 0.18;
/** A book this wide says its risk limits in words at its head; a narrower one shows the shield, its words its title, px. */
const RISK_WORDS_PX = 560;
/**
 * How far from the price a deeper book is asked to reach, as a share of the rows in view: the rows follow the price
 * within a band of their middle (`shouldRecentre`), so the farthest row stands this far at most — one grouping serves
 * the whole band, never changed as the price wanders in it.
 */
const DEEP_REACH = 0.78;

type Said = Readonly<{ text: string; tone: 'good' | 'bad' | 'info'; at: number; signal?: true }>;
/**
 * An order waiting for the person's yes: a press's plan, or Close or Reverse (asked too while the settings ask) — and
 * the mode it was asked in: a switch between Demo and Live drops it, and a yes from the other mode sends nothing.
 */
/** What waits for the person's yes; `first` — asked only because it is this device's first order (`lib/prodom/first.ts`). */
type Pending = Readonly<{ act: 'place' | 'close' | 'reverse'; plan: Exclude<ProPlan, { kind: 'refuse' }>; text: string; key: number; demo: boolean; first?: boolean }>;
/** A press on a draggable object in the ladder margin: limits, SL/TP/stop, signal level, or entry bracket spawn. */
type Drag =
  | { kind: 'limit'; side: DomSide; fromKey: number; fromPrice: number; oids: readonly number[]; x: number; y: number; moved: boolean; pointer: number }
  | { kind: 'stop'; side: DomSide; stopKind: 'stop' | 'sl' | 'tp'; fromKey: number; fromPrice: number; oids: readonly number[]; x: number; y: number; moved: boolean; pointer: number }
  | { kind: 'level'; levelId: string; label?: string; color: string; fromKey: number; fromPrice: number; x: number; y: number; moved: boolean; pointer: number }
  | { kind: 'bracket'; side: DomSide; fromKey: number; fromPrice: number; x: number; y: number; moved: boolean; pointer: number };

/** Event dispatched on `window` when the user triggers «Center all books» (`Space`). */
const CENTER_ALL_EVENT = 'rxn-prodom-center-all';

type LevelEditState = Readonly<{ id: string; price: string; label: string; color: string; push: boolean; y: number }>;

/**
 * The pro desk's order book window (`dom`): a market's whole book on a canvas at its tick or a grouping of it,
 * the tape of circles and the cluster columns beside the ladder, the person's orders, stops and position on its rows,
 * the session's volume and the delta at each price — and trading from it with the mouse, the wheel and the keys. Its head
 * says the price and the position with its result; the cluster frame and the step ×N are a click there; the quick sizes
 * stand at its foot. Every press is the engine's (`engine/prodom.ts`); the order goes through the hand of the tab's mode
 * — Demo's paper accounts or the live trading code — nothing goes from a book that is not fresh, and nothing is refused
 * without a reason said in the window's line. Its keys are the page's book under the pointer's alone — the book holding
 * the focus only while the pointer is over none (`lib/prodom/keys.ts`): never two books on one key.
 *
 * The cluster cells say bid × ask at each price; a large order come near the price is signalled on its row and
 * in the line (a sound only once turned on); past the book's own twenty levels it lays the coarser levels Hyperliquid
 * sends (one grouped book a market, `lib/prodom/feed.ts` `holdDeep`); and every order asks the desk's risk limits first
 * (`lib/prodom/risk.ts`, `engine/desk-risk.ts`) — at a limit only a way out goes.
 */
export function ProDom(props: ProDomProps) {
  const t = useT('prodom');
  const global = useProDomGlobal((st) => st.raw);
  useEffect(() => useProDomGlobal.getState().load(), []);
  const settings = useMemo(() => effectiveSettings(global, props.settings), [global, props.settings]);
  const basePalette = useMemo(() => resolvePalette(settings.theme, settings.customColors), [settings.theme, settings.customColors]);
  const { market, missing } = useProMarket(props.instrument);
  useEffect(() => loadPractice(), []);
  /* The window fills its pane: the pane's own box, not a size handed down that may be a few pixels off it. */
  const style = {
    width: '100%',
    height: '100%',
    ...paletteCssVars(basePalette),
    ['--link' as string]: props.link ? LINK_HEX[props.link] : 'transparent',
  } as CSSProperties;
  if (!market)
    return (
      <section className={`${d.window} ${basePalette.light ? d.lightTheme : ''}`} style={style} data-testid="prodom" data-theme={settings.theme} data-state={missing ? 'missing' : 'loading'}>
        <p className={d.wait}>{missing ? t('missing', { coin: props.instrument.coin }) : t('loading')}</p>
      </section>
    );
  return <Ladder {...props} key={`${market.kind}:${market.coin}`} market={market} own={props.settings} settings={settings} style={style} />;
}

function Ladder({ market, own, settings, onSettings, size, link, style }: Omit<ProDomProps, 'settings'> & { market: ProMarketInfo; own: unknown; settings: ProDomSettings; style: CSSProperties }) {
  const t = useT('prodom');
  const f = useFormat();
  const demo = usePractice((st) => st.on);
  usePaperHand(demo);
  const hands = useProHand();
  const hand = demo ? hands.paper : hands.live;
  const key = targetKey(market.kind, market.coin);
  const holding = useProHolding(demo ? 'paper' : 'live', key);
  const clusterMs = settings.clusterMin * 60_000;
  const feeds = proFeeds();
  /* The market held with the cluster frame's span: a new frame is held before the old is let go (`holdOver`), so the
     book's subscription and the session's volume and delta live through the switch. Let go when the window closes. */
  const marketHold = useRef<(() => void) | null>(null);
  useEffect(() => {
    marketHold.current = holdOver(marketHold.current, () => feeds.hold(market.coin, market.decimals, clusterMs, clusterMs));
  }, [feeds, market.coin, market.decimals, clusterMs]);
  useEffect(
    () => () => {
      marketHold.current?.();
      marketHold.current = null;
    },
    [],
  );
  /* Whatever the hand needs to trade this market is asked for as the book opens on it (a HIP-3 dex's list). */
  useEffect(() => {
    hand?.prepare?.({ kind: market.kind, coin: market.coin, szDecimals: market.szDecimals, asset: market.asset, perp: market.perp, base: market.base, quote: market.quote, bid: null, ask: null });
  }, [hand, market]);

  // A change made in the window is the window's own; «All books» updates global AND clears stale per-DOM overrides across the desk.
  const set = useCallback((patch: Partial<ProDomSettings>) => onSettings(ownWith(own, patch)), [onSettings, own]);
  const setAll = useCallback(
    (patch: Partial<ProDomSettings>) => {
      const keys = Object.keys(patch);
      useProDomGlobal.getState().set(patch);
      onSettings(ownWith(own, {}, keys));
      useDesk.getState().dispatch({ t: 'clearDomSetting', keys });
    },
    [onSettings, own],
  );
  const [panel, setPanel] = useState(false);
  const [shoutOpen, setShoutOpen] = useState(false);
  const [levelEdit, setLevelEdit] = useState<LevelEditState | null>(null);
  /* The gear's page as it opens: the head's risk chip opens the orders' page, where the limits are. */
  const [gearStart, setGearStart] = useState<GearTab>('view');

  // The canvas and its size.
  /* The rows' box as the page laid it out — measured, so the canvas never runs past the window (a pane a few pixels
     shorter than the size handed down cut the head off and the last rows). The handed-down size until the first measure. */
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<Readonly<{ w: number; h: number }> | null>(null);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const read = () => setBox((was) => {
      const w = Math.floor(el.clientWidth);
      const h = Math.floor(el.clientHeight);
      return was && was.w === w && was.h === h ? was : { w, h };
    });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const bodyH = Math.max(60, box?.h ?? Math.max(60, size.h - CHROME_PX));
  /* Never force a 120px floor wider than the measured container — zero right-edge clipping at any narrow width. */
  const bodyW = Math.max(48, box?.w ?? Math.max(48, size.w - 2));
  const [liveWidths, setLiveWidths] = useState<ProDomSettings['columns'] | null>(null);
  /* Synced Chart ↔ DOM horizontal signal levels for this market. */
  useEffect(() => useSignalLevels.getState().load(), []);
  const coinLevels = useSignalLevels((st) => st.byCoin[market.coin]);
  const coinLevelsRef = useRef(coinLevels);
  coinLevelsRef.current = coinLevels;
  const [lastRttMs, setLastRttMs] = useState<number | null>(null);
  /* The cluster columns start populated immediately via historical OHLCV backfill, then upgrade to live ticks. */
  const [clusterLive, setClusterLive] = useState(settings.clusterCount);
  const clusterLiveRef = useRef(settings.clusterCount);
  const pullStackRef = useRef<PullStackState>(EMPTY_PULL_STACK);
  const wallTrackerRef = useRef<WallTracker>(EMPTY_WALLS);
  const heatmapRef = useRef<readonly HeatmapSlice[]>([]);
  const lastSoundTimeRef = useRef(0);
  const lastMidForLevelRef = useRef<number | null>(null);
  /** The auto-breakeven's watch, as this render has it (its hand, its mode, its book). */
  const autoBe = useRef<() => void>(() => undefined);
  /** A breakeven of the watch on its way: the next beat waits for its answer. */
  const autoBeBusy = useRef(false);
  const palette = useMemo(() => resolvePalette(settings.theme, settings.customColors), [settings.theme, settings.customColors]);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const columns = useMemo(() => {
    const base = liveWidths ?? settings.columns;
    const shown = Math.max(1, Math.min(settings.clusterCount, clusterLive));
    const fitted = shown >= settings.clusterCount ? base : base.map((c) => (c.key === 'clusters' ? { ...c, width: Math.max(COLUMN_MIN, Math.round((c.width * shown) / settings.clusterCount)) } : c));
    return placeColumns(fitted, bodyW);
  }, [liveWidths, settings.columns, settings.clusterCount, clusterLive, bodyW]);
  const rows = rowsFit(bodyH, settings.rowHeight);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  // The view: the top row's key and whether the rows were moved off the price by hand.
  const view = useRef<{ topKey: number | null; manual: boolean; step: Step | null; wheel: number }>({ topKey: null, manual: false, step: null, wheel: 0 });
  const pointer = useRef<{ x: number; y: number; inside: boolean; shift: boolean }>({ x: 0, y: 0, inside: false, shift: false });
  const drag = useRef<Drag | null>(null);
  /** A column's edge being dragged: the column, which way the drag widens it, where it began, the widths then. */
  const resizing = useRef<{ key: Column; sign: 1 | -1; x: number; base: ProDomSettings['columns']; pointer: number } | null>(null);
  const flashes = useRef(new Map<number, { ok: boolean; until: number }>());
  const dens = useRef<DensityTrack>(NO_TRACK);
  const dirty = useRef(true);
  const [hover, setHover] = useState<{ key: number; column: Column | null; shift: boolean } | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  /* Demo ⇄ Live: a question asked in the other mode is gone. */
  useEffect(() => setPending((was) => keptOver(was, demo)), [demo]);
  const [freshNow, setFreshNow] = useState(() => feeds.fresh(market.coin));
  const [offPrice, setOffPrice] = useState<'up' | 'down' | null>(null);
  const flying = useRef(new Set<string>());
  /* The signal of a large order: the rows it lit and when, the rows it called out (their going is heard too),
     and whether the densities in view are to be taken as they stand — as the window opens or its step changes, the walls
     already there are no news. */
  const signalRows = useRef(new Map<number, number>());
  const called = useRef(new Set<number>());
  const calledAt = useRef(new Map<number, number>());
  const seedDens = useRef(true);
  const signalSay = useRef<(key: number, side: DomSide, usd: number, pct: number) => void>(() => undefined);
  /* The deeper book: the coarser grouping the rows in view call for, held beside the own book while they do. */
  const [deepWant, setDeepWant] = useState<DeepGrouping | null>(null);
  const deepRef = useRef<DeepGrouping | null>(null);
  const deepWantNow = useRef<DeepGrouping | null>(null);
  const deepHold = useRef<(() => void) | null>(null);
  /* The tail: where the rows' own grouping (a step of several ticks) ends at its twenty levels a side, a coarser one is
     held too and laid past them — the rows under the last real level never stand as prices with nothing beside them. */
  const [tailWant, setTailWant] = useState<DeepGrouping | null>(null);
  const tailRef = useRef<DeepGrouping | null>(null);
  const tailWantNow = useRef<DeepGrouping | null>(null);
  const tailHold = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!tailWant) {
      tailHold.current?.();
      tailHold.current = null;
      tailRef.current = null;
      return;
    }
    tailHold.current = holdOver(tailHold.current, () => feeds.holdDeep(market.coin, tailWant, market.kind, market.szDecimals));
    tailRef.current = tailWant;
  }, [tailWant, feeds, market.coin, market.kind, market.szDecimals]);
  useEffect(
    () => () => {
      tailHold.current?.();
      tailHold.current = null;
    },
    [],
  );
  const fullSeen = useRef(false);
  /** The rows the deeper book alone stands on now: the line under the book says so over them. */
  const deepKeys = useRef<ReadonlySet<number>>(new Set());
  /* The coarser book beside the own one: a new grouping held before the old is let go; let go when the window closes. */
  useEffect(() => {
    if (!deepWant) {
      deepHold.current?.();
      deepHold.current = null;
      deepRef.current = null;
      return;
    }
    deepHold.current = holdOver(deepHold.current, () => feeds.holdDeep(market.coin, deepWant, market.kind, market.szDecimals));
    deepRef.current = deepWant;
  }, [deepWant, feeds, market.coin, market.kind, market.szDecimals]);
  useEffect(
    () => () => {
      deepHold.current?.();
      deepHold.current = null;
    },
    [],
  );

  const lastPress = useRef<DomPress | null>(null);
  const latest = useRef<{ step: Step | null; bid: number | null; ask: number | null; bidKey: number | null; askKey: number | null }>({ step: null, bid: null, ask: null, bidKey: null, askKey: null });

  const say = useCallback((text: string, tone: Said['tone'] = 'bad') => setSaid({ text, tone, at: Date.now() }), []);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid((now) => (now === said ? null : now)), SAID_MS);
    return () => clearTimeout(timer);
  }, [said]);

  // The book's freshness, read a few times a second for the head.
  useEffect(() => {
    const timer = setInterval(() => setFreshNow(feeds.fresh(market.coin)), 250);
    return () => clearInterval(timer);
  }, [feeds, market.coin]);

  // Anything the frame shows that is not the feed's: drawn again.
  useEffect(() => {
    dirty.current = true;
  }, [columns, rows, settings, holding, bodyH, bodyW, hover, coinLevels, palette]);

  /* ------------------------------------------------------------------ the frame -- */

  const figures = useRef('ui-monospace, monospace');
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const css = getComputedStyle(el);
    const fig = css.getPropertyValue('--font-figures').trim();
    const ui = css.getPropertyValue('--font-ui').trim();
    figures.current = [fig, ui, 'system-ui', 'sans-serif'].filter(Boolean).join(', ');
    dirty.current = true;
  }, []);

  /** The row under the pointer's distance from the market, in the window's words: drawn on the row itself. */
  const hoverTag = useRef<string | null>(null);
  /* When the rows last came back to the price under the pointer: a press right after it is not taken. */
  const jumpedAt = useRef(-Infinity);
  /* A column's edge under the pointer, px from the canvas's left: lit, so a person sees it can be dragged. */
  const edgeX = useRef<number | null>(null);
  /* The keys a scalper holds while pressing (CScalp's, MetaScalp's): V — the press sets a stop at the row; Alt — the
     press sends the whole position's size, not the working one. Read by the press and by the cursor's hint. */
  const mods = useRef({ stop: false, bracket: false, scale: false, alt: false });
  const [, redrawMods] = useState(0);
  /* What each mouse button will send from the row under the pointer: the cursor's hint, drawn by the frame. */
  const hoverActs = useRef<readonly HoverAct[]>([]);
  const lastVersion = useRef(-1);
  const holdingRef = useRef(holding);
  holdingRef.current = holding;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(bodyW * dpr);
    el.height = Math.round(bodyH * dpr);
    const ctx = el.getContext('2d', { alpha: false });
    if (!ctx) return;
    let raf = 0;
    let lastPrintKey: number | null = null;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const s = settingsRef.current;
      const feed = feeds.read(market.coin, s.clusterMin * 60_000, s.deep ? deepRef.current : null);
      if (!feed) return;
      const now = Date.now();
      const printAgo = feed.last ? now - feed.last.time : Infinity;
      for (const [k, at] of signalRows.current) if (now - at > SIGNAL_MS) signalRows.current.delete(k);
      const flashing = [...flashes.current.values()].some((x) => x.until > now) || signalRows.current.size > 0;
      /* Drawn when anything changed, and while the newest print's mark fades. */
      if (!dirty.current && feed.version === lastVersion.current && printAgo > 2_600 && !flashing) return;
      dirty.current = false;
      lastVersion.current = feed.version;

      const bid = feed.bids[0]?.price ?? null;
      const ask = feed.asks[0]?.price ?? null;
      const ref = bid !== null && ask !== null ? (bid + ask) / 2 : (bid ?? ask ?? feed.last?.price ?? null);
      if (ref === null) return;
      /* The step stands while the price stays at its level: a new level of ten, a new step. */
      const step = stepAt(ref, market.kind, market.szDecimals, s.group);
      if (!step) return;
      if (!view.current.step || view.current.step.units !== step.units || view.current.step.decimals !== step.decimals) {
        /* Keep the price at the same height: the rows are counted again at the new step. */
        if (view.current.step && view.current.topKey !== null) {
          const topPrice = rowPrice(view.current.topKey, view.current.step);
          const centrePrice = topPrice - (stepSize(view.current.step) * rows) / 2;
          view.current.topKey = rowOf(centrePrice, step) + Math.floor(rows / 2);
        }
        view.current.step = step;
        dens.current = NO_TRACK;
        pullStackRef.current = EMPTY_PULL_STACK;
        wallTrackerRef.current = EMPTY_WALLS;
        heatmapRef.current = [];
        seedDens.current = true;
        called.current.clear();
        calledAt.current.clear();
        signalRows.current.clear();
      }
      const bids = groupSide(feed.bids, step, 'buy');
      const asks = groupSide(feed.asks, step, 'sell');
      /* The deeper book: seamlessly stitched across primary + coarse tail so BOTH bids and asks fill every visible row. */
      const deepNow = s.deep ? deepRef.current : null;
      let deepSpan = deepNow ? Math.max(1, Math.round(deepStep(ref, deepNow, market.kind, market.szDecimals) / stepSize(step))) : 1;
      const deepBids = groupSide(feed.deepBids, step, 'buy');
      const deepAsks = groupSide(feed.deepAsks, step, 'sell');
      deepKeys.current = new Set([...deepBids.keys(), ...deepAsks.keys()]);
      for (const [k, v] of [...deepBids]) if (deepSpan === 1 || bids.has(k)) (bids.set(k, (bids.get(k) ?? 0) + v), deepBids.delete(k));
      for (const [k, v] of [...deepAsks]) if (deepSpan === 1 || asks.has(k)) (asks.set(k, (asks.get(k) ?? 0) + v), deepAsks.delete(k));
      /* Cascade into a coarser tail whenever primary's 20 levels end short of the visible ladder — works for ×1 and ×N! */
      const tailNow = s.deep && deepNow ? tailRef.current : null;
      if (tailNow) {
        const tail = feeds.read(market.coin, s.clusterMin * 60_000, tailNow);
        const span = Math.max(1, Math.round(deepStep(ref, tailNow, market.kind, market.szDecimals) / stepSize(step)));
        if (tail && span > 1) {
          const allBidKeys = [...bids.keys(), ...deepBids.keys()];
          const allAskKeys = [...asks.keys(), ...deepAsks.keys()];
          const lowest = allBidKeys.length ? Math.min(...allBidKeys) : null;
          const highest = allAskKeys.length ? Math.max(...allAskKeys) : null;
          const rest = (v: number, own: ReadonlyMap<number, number>, coarse: ReadonlyMap<number, number>, from: number, to: number) => {
            let left = v;
            for (let j = from; j <= to; j += 1) left -= (own.get(j) ?? 0) + (coarse.get(j) ?? 0);
            return left;
          };
          for (const [k, v] of groupSide(tail.deepBids, step, 'buy')) {
            if (lowest === null || k >= lowest) continue;
            const left = k + span - 1 < lowest ? v : rest(v, bids, deepBids, lowest, k + span - 1);
            if (left > 0) deepBids.set(k, left);
          }
          for (const [k, v] of groupSide(tail.deepAsks, step, 'sell')) {
            if (highest === null || k <= highest) continue;
            const left = k - span + 1 > highest ? v : rest(v, asks, deepAsks, k - span + 1, highest);
            if (left > 0) deepAsks.set(k, left);
          }
          if (deepSpan === 1) deepSpan = span;
          deepKeys.current = new Set([...deepKeys.current, ...deepBids.keys(), ...deepAsks.keys()]);
        }
      }
      const bidKey = bid !== null ? rowOf(bid, step, 'buy') : null;
      const askKey = ask !== null ? rowOf(ask, step, 'sell') : null;
      latest.current = { step, bid, ask, bidKey, askKey };
      const priceRow = bidKey !== null && askKey !== null ? Math.round((bidKey + askKey) / 2) : (bidKey ?? askKey);
      const centre = view.current.topKey === null ? null : view.current.topKey - Math.floor(rows / 2);
      /* The rows come back to the price by themselves — under the pointer too: a scalper keeps the mouse on the ladder,
         and rows that stood still under it let the price run off the window. Only a drag, or rows the person scrolled
         away, hold them. A press just after such a move is not taken ('JUMP_GUARD_MS'): the row under the pointer changed. */
      const still = drag.current !== null || view.current.manual;
      if (priceRow !== null && (centre === null || shouldRecentre({ centre, priceRow, rows, still, auto: s.autoCenter, share: s.recentreShare ?? RECENTRE_SHARE }))) {
        if (centre !== null && pointer.current.inside) jumpedAt.current = performance.now();
        view.current.topKey = priceRow + Math.floor(rows / 2);
        /* The hint by the cursor speaks of the row now under it, not the one before the rows moved. */
        if (pointer.current.inside) {
          const under = rowAt(view.current.topKey, pointer.current.y, s.rowHeight);
          setHover((was) => (was && was.key !== under ? { ...was, key: under } : was));
        }
      }
      const topKey = view.current.topKey ?? 0;
      const off = priceRow === null ? null : priceRow > topKey ? 'up' : priceRow <= topKey - rows ? 'down' : null;
      setOffPrice((was) => (was === off ? was : off));
      /* Which grouping the rows call for beside the own book: once either side is full/cut, while deep is on. */
      fullSeen.current ||= feed.cutBids || feed.cutAsks || feed.bids.length >= BOOK_DEPTH || feed.asks.length >= BOOK_DEPTH;
      const farRows = view.current.manual && priceRow !== null ? Math.max(Math.abs(topKey - priceRow), Math.abs(priceRow - (topKey - rows + 1))) * 1.1 : rows * DEEP_REACH;
      const reachNow = Math.max(1, farRows) * stepSize(step);
      const want = s.deep && fullSeen.current ? rowGrouping({ price: ref, rowStep: stepSize(step), reach: reachNow, kind: market.kind, szDecimals: market.szDecimals }) : null;
      const tailNext = want ? tailGrouping({ price: ref, primary: want, reach: reachNow, kind: market.kind, szDecimals: market.szDecimals }) : null;
      if (tailNext !== tailWantNow.current) {
        tailWantNow.current = tailNext;
        setTailWant(tailNext);
      }
      if (want !== deepWantNow.current) {
        deepWantNow.current = want;
        setDeepWant(want);
      }

      const usd = s.volumeUnit === 'usd';
      const worth = (coins: number, k: number) => (usd ? coins * rowPrice(k, step) : coins);
      /* The market's own scale in view: a size cell is full at what all but the largest twentieth of the rows hold. */
      const inView: number[] = [];
      for (let k = topKey; k > topKey - rows; k -= 1) {
        const b = bids.get(k);
        const a = asks.get(k);
        if (b !== undefined) inView.push(worth(b, k));
        if (a !== undefined) inView.push(worth(a, k));
      }
      const fullBook =
        s.fullBookUsd !== null && s.fullBookUsd > 0
          ? Math.max(1e-12, usd ? s.fullBookUsd : s.fullBookUsd / Math.max(1e-9, ref))
          : Math.max(1e-12, quantile(inView, 0.95));
      const session = tradedRows(feed.session, feed.decimals, step);
      const cluster = tradedRows(feed.cluster, feed.decimals, step);
      /* The cluster columns: the last candles of the frame, each regrouped at the row's step by the one rule of a print's
         row (`engine/tick.ts`) — the volume column and the clusters windows put a print on the same row. */
      const heard = columns.some((c) => c.key === 'clusters') ? feeds.candles(market.coin, s.clusterMin * 60_000, s.clusterCount) : [];
      /* From the first candle that traded to the newest: the candles before it hold nothing the page has heard. */
      const firstTraded = heard.findIndex((c) => c.rows.size > 0);
      const liveCandles = heard.length === 0 ? 1 : Math.max(1, heard.length - (firstTraded < 0 ? heard.length - 1 : firstTraded));
      if (heard.length > 0 && liveCandles !== clusterLiveRef.current) {
        clusterLiveRef.current = liveCandles;
        setClusterLive(liveCandles);
      }
      const candles = heard.slice(Math.max(0, heard.length - liveCandles));
      const clusterCols = candles.map((c) => tradedRows(c.rows, feed.decimals, step));
      const clusterStarts = candles.map((c) => c.start);
      const clusterEstimated = candles.map((c) => c.estimated === true);
      /* Pull & Stack liquidity delta + Mini DOM Heatmap history. */
      pullStackRef.current = trackPullStack(pullStackRef.current, bids, asks, now);
      if (s.heatmap) heatmapRef.current = pushHeatmapSlice(heatmapRef.current, bids, asks, now);
      const soundVol = s.soundVolume ?? 75;
      /* Web Audio trade-tape synth on fresh live prints when enabled. */
      if (s.tapeSound && feed.last && feed.last.time > lastSoundTimeRef.current) {
        lastSoundTimeRef.current = feed.last.time;
        const wLast = usd ? feed.last.size * feed.last.price : feed.last.size;
        const scale = Math.max(1e-12, fullBook * 0.5);
        tapeTone(feed.last.side, Math.min(1, Math.sqrt(wLast / scale)), soundVol);
      }
      /* Signal level cross alert. */
      const activeLevels = coinLevelsRef.current;
      if (activeLevels && activeLevels.length > 0) {
        const prevMid = lastMidForLevelRef.current;
        if (prevMid !== null) {
          for (const lvl of activeLevels) {
            const crossed = (prevMid < lvl.price && ref >= lvl.price) || (prevMid > lvl.price && ref <= lvl.price);
            if (crossed && (!lvl.triggeredAt || now - lvl.triggeredAt > 15_000)) {
              useSignalLevels.getState().markTriggered(market.coin, lvl.id, now);
              if (s.levelSound) levelTone(false, soundVol);
            }
          }
        }
        lastMidForLevelRef.current = ref;
      }
      /* The tape: the newest prints, oldest first, each on the row of the level it took; prints of one side within the
         configured merge window merged into one sweep bubble. */
      const mergeMs = s.tapeMergeMs ?? TAPE_MERGE_MS;
      const tape: { key: number; side: DomSide; worth: number; time: number }[] = [];
      if (columns.some((c) => c.key === 'tape'))
        for (const p of feed.recent.slice(-TAPE_MOST)) {
          const w = usd ? p.size * p.price : p.size;
          const was = tape[tape.length - 1];
          if (was && mergeMs > 0 && was.side === p.side && Math.abs(p.time - was.time) <= mergeMs) {
            was.worth += w;
            was.key = printRow(p.price, step, p.side);
          } else tape.push({ key: printRow(p.price, step, p.side), side: p.side, worth: w, time: p.time });
        }
      /* The tape's own scale (or user's explicit USD thresholds): a print under hidePrint is a dot or hidden; >= bigPrint is ringed. */
      const tapeWorths = tape.slice(-400).map((d) => d.worth);
      const autoHide = quantile(tapeWorths, 0.3);
      const hidePrint = s.tapeMinUsd !== null && s.tapeMinUsd > 0 ? (usd ? s.tapeMinUsd : s.tapeMinUsd / Math.max(1e-9, ref)) : autoHide;
      const autoBig = Math.max(hidePrint * 10, quantile(tapeWorths, 0.97)) || Infinity;
      const bigPrint = s.tapeBigUsd !== null && s.tapeBigUsd > 0 ? (usd ? s.tapeBigUsd : s.tapeBigUsd / Math.max(1e-9, ref)) : autoBig;
      let maxSession = 0;
      let maxDelta = 0;
      for (let k = topKey; k > topKey - rows; k -= 1) {
        const v = session.get(k);
        if (v) maxSession = Math.max(maxSession, worth(v.buy + v.sell, k));
        const c = cluster.get(k);
        if (c) maxDelta = Math.max(maxDelta, Math.abs(worth(c.buy - c.sell, k)));
      }

      /* Densities on both sides, by the rule. The signal calls out a new one near the price, worth its dollars — its row lit,
         the window's line, and a tone only with the sound on; a called one gone sounds lower. The walls already there as the
         window opens or its step changes are taken as they stand: no news. */
      /* A large order is large beside the rows it stands among: the rule's average is the rows' own, at the step shown —
         at a step of ten ticks a row holds ten levels, and the average of single levels would light every one. */
      const rowLevels: { price: number; size: number }[] = [];
      for (const [k, v] of bids) rowLevels.push({ price: rowPrice(k, step), size: v });
      for (const [k, v] of asks) rowLevels.push({ price: rowPrice(k, step), size: v });
      const threshold = densityThreshold(rowLevels, s.density);
      const wallUpdated = updateWallTracker(wallTrackerRef.current, bids, asks, step, threshold, now);
      wallTrackerRef.current = wallUpdated.tracker;
      const wallInfo: ReadonlyMap<number, WallInfo> = wallUpdated.info;
      const densBid = densityRows(bids, step, threshold);
      const densAsk = densityRows(asks, step, threshold);
      const densNow = new Set([...densBid, ...densAsk]);
      /* Taken as they stand once the book is there: a book that has not come yet holds no walls to be news later. */
      if (seedDens.current && (feed.bids.length > 0 || feed.asks.length > 0)) {
        dens.current = { announced: densNow, since: new Map([...densNow].map((k) => [k, now])), away: new Map() };
        seedDens.current = false;
      }
      const tracked = seedDens.current ? { track: dens.current, appeared: [] as number[], gone: [] as number[] } : trackDensities(dens.current, densNow, now);
      dens.current = tracked.track;
      const calls = densityCalls({ appeared: tracked.appeared, bids, asks, step, mid: ref, signal: s.signal, threshold }).filter((c) => now - (calledAt.current.get(c.key) ?? -Infinity) >= SIGNAL_AGAIN_MS);
      for (const c of calls) {
        signalRows.current.set(c.key, now);
        called.current.add(c.key);
        calledAt.current.set(c.key, now);
      }
      if (calledAt.current.size > 200) for (const [k, at] of calledAt.current) if (now - at >= SIGNAL_AGAIN_MS) calledAt.current.delete(k);
      /* A lit row stays lit only while its large order still stands there. */
      for (const k of signalRows.current.keys()) if (!densNow.has(k)) signalRows.current.delete(k);
      const goneCalled = tracked.gone.filter((k) => called.current.delete(k));
      if (s.sound && calls.length) densityTone('appeared', false, soundVol);
      else if (s.sound && goneCalled.length) densityTone('gone', false, soundVol);
      if (calls[0]) signalSay.current(calls[0].key, calls[0].side, calls[0].usd, calls[0].pct);

      const held = holdingRef.current;
      const mine = mineRows(held.orders, step);
      const stops = new Map<number, StopMark[]>();
      for (const stop of held.stops) {
        const k = rowOf(stop.trigger, step, stop.side === 'buy' ? 'sell' : 'buy');
        stops.set(k, [...(stops.get(k) ?? []), { side: stop.side, kind: stop.kind, oid: stop.oid }]);
      }
      const position = held.position;
      const p = pointer.current;
      const hoverKey = p.inside ? rowAt(topKey, p.y, s.rowHeight) : null;
      const hoverColumn = p.inside ? columnAt(columns, p.x) : null;
      const dr = drag.current;
      const dropKeyNow = dr?.moved && p.inside ? rowAt(topKey, p.y, s.rowHeight) : null;
      if (feed.last) lastPrintKey = rowOf(feed.last.price, step, feed.last.side);
      for (const [k, x] of flashes.current) if (x.until <= now) flashes.current.delete(k);

      const spreadTag =
        bid !== null && ask !== null && ask > bid
          ? `${shortNumber(ask - bid)} · ${(((ask - bid) / ref) * 10_000).toFixed(1)}bp`
          : null;
      const signalLevels: SignalLevelMark[] = (coinLevelsRef.current ?? []).map((lvl) => {
        const lk = rowOf(lvl.price, step);
        const draggingThis = dr?.kind === 'level' && dr.levelId === lvl.id && dr.moved;
        const hoveredThis = !dr && hoverKey === lk && (hoverColumn === 'orders' || hoverColumn === 'price' || hoverColumn === 'book');
        return {
          id: lvl.id,
          key: draggingThis && dropKeyNow !== null ? dropKeyNow : lk,
          label: lvl.label,
          color: lvl.color,
          push: lvl.push,
          hovered: hoveredThis,
          dragging: draggingThis,
        };
      });

      /* Live drag preview ghost with target price, %/ticks distance, and projected PnL when a position is open. */
      let dragGhost: DragGhost | null = null;
      if (dr?.moved && dropKeyNow !== null) {
        const dropPrice = rowPrice(dropKeyNow, step);
        const stepTick = tickAt(ref, market.kind, market.szDecimals);
        const away = stepTick ? distance(dropPrice, ref, stepTick) : null;
        const distPart = away ? `${away.pct >= 0 ? '+' : ''}${away.pct.toFixed(2)}%` : '';
        const pnlPart = (() => {
          if (!position || !position.entry || position.size === 0 || dr.kind === 'level') return '';
          const preview = dragPnlPreview({ positionSize: position.size, entryPrice: position.entry, targetPrice: dropPrice });
          if (!preview) return '';
          const sign = preview.usd >= 0 ? '+' : '-';
          return `${sign}$${Math.abs(preview.usd) >= 100 ? Math.round(Math.abs(preview.usd)) : Math.abs(preview.usd).toFixed(2)}`;
        })();
        const P = paletteRef.current;
        if (dr.kind === 'level') {
          dragGhost = {
            kind: 'level',
            fromKey: dr.fromKey,
            dropKey: dropKeyNow,
            badge: dr.label || 'LVL',
            detail: `${rowText(dropKeyNow, step)}${distPart ? ` · ${distPart}` : ''}`,
            color: dr.color || P.signalLevel,
          };
        } else if (dr.kind === 'bracket') {
          const isTp = position ? (position.size > 0 ? dropPrice > ref : dropPrice < ref) : false;
          dragGhost = {
            kind: isTp ? 'bracket-tp' : 'bracket-sl',
            fromKey: dr.fromKey,
            dropKey: dropKeyNow,
            badge: isTp ? 'TP' : 'SL',
            detail: [rowText(dropKeyNow, step), pnlPart || distPart].filter(Boolean).join(' · '),
            color: isTp ? P.buy : P.sell,
          };
        } else if (dr.kind === 'stop') {
          const gKind = dr.stopKind;
          dragGhost = {
            kind: gKind,
            fromKey: dr.fromKey,
            dropKey: dropKeyNow,
            badge: gKind === 'tp' ? 'TP' : gKind === 'sl' ? 'SL' : 'STOP',
            detail: [rowText(dropKeyNow, step), pnlPart || distPart].filter(Boolean).join(' · '),
            color: gKind === 'tp' ? P.buy : gKind === 'sl' ? P.sell : P.position,
          };
        } else {
          dragGhost = {
            kind: 'limit',
            fromKey: dr.fromKey,
            dropKey: dropKeyNow,
            badge: dr.side === 'buy' ? 'BUY' : 'SELL',
            detail: [rowText(dropKeyNow, step), distPart].filter(Boolean).join(' · '),
            color: dr.side === 'buy' ? P.buy : P.sell,
          };
        }
      }

      const tiers = wallTierThresholds({ baseThresholdUsd: threshold, densityTwoUsd: s.densityTwoUsd, unit: s.volumeUnit, refPrice: ref });
      const frameNow: Frame = {
        width: bodyW,
        height: bodyH,
        dpr,
        rowHeight: s.rowHeight,
        fontScale: s.fontScale,
        showGrid: s.showGrid,
        showSpread: s.showSpread,
        showPoc: s.showPoc,
        imbalanceRatio: s.imbalanceRatio,
        tapeHideSmall: s.tapeHideSmall,
        watchOnly: s.watchOnly,
        topKey,
        rows,
        step,
        columns,
        bids,
        asks,
        fullBook,
        bigOne: tiers.bigOne,
        bigTwo: tiers.bigTwo,
        bidKey,
        askKey,
        spreadTag,
        session,
        maxSession,
        cluster,
        maxDelta,
        tape: tape as readonly TapeDot[],
        hidePrint,
        bigPrint,
        clusterCols,
        clusterStarts,
        clusterEstimated,
        clusterCell: s.clusterCell,
        deepBids,
        deepAsks,
        deepSpan,
        signals: new Map([...signalRows.current].map(([k, at]) => [k, now - at])),
        signalMs: SIGNAL_MS,
        pullStack: pullStackRef.current.events,
        walls: wallInfo,
        wallMeta: s.wallMeta,
        heatmapSlices: s.heatmap ? heatmapRef.current : undefined,
        signalLevels,
        nowMs: now,
        mine,
        stops,
        entryKey: position?.entry ? rowOf(position.entry, step) : null,
        entryPrice: position?.entry ?? null,
        positionSize: position?.size ?? 0,
        liquidationKey: position?.liquidation ? rowOf(position.liquidation, step) : null,
        hoverKey,
        hoverColumn,
        hoverTag: hoverTag.current,
        hoverActs: hoverActs.current,
        edgeX: p.inside ? edgeX.current : null,
        dragFrom: dr?.moved ? dr.fromKey : null,
        dropKey: dropKeyNow,
        dragSide: dr?.moved ? (dr.kind === 'level' ? null : dr.side) : null,
        dragGhost,
        lastKey: lastPrintKey,
        lastSide: feed.last?.side ?? null,
        lastAgoMs: printAgo,
        flashes: new Map([...flashes.current].map(([k, x]) => [k, x.ok])),
        unit: s.volumeUnit,
        faded: feeds.fresh(market.coin).state !== 'live',
        figures: figures.current,
        size: s.shortSizes ? compactSize : ladderNumber,
        number: shortNumber,
        palette: paletteRef.current,
      };
      drawFrame(ctx, frameNow);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [feeds, market, bodyW, bodyH, rows, columns]);

  /* ------------------------------------------------------------------ nothing goes silently -- */

  /* Position transition watch: notify partial fills, position changes, and trigger Auto-SL / Auto-TP brackets on fresh open. */
  const heldBefore = useRef<{ holding: ProHolding; demo: boolean } | null>(null);
  useEffect(() => {
    const before = heldBefore.current;
    heldBefore.current = { holding, demo };
    if (!before || before.demo !== demo) return;
    const was = before.holding;
    const coins = (n: number) => f.number(n, { maximumFractionDigits: 8 });
    const s = settingsRef.current;
    let filledAny = false;
    for (const o of holding.orders) {
      const old = was.orders.find((x) => x.oid === o.oid);
      if (old && o.size < old.size - 1e-12) {
        filledAny = true;
        say(t('fill.part', { side: o.side, size: coins(old.size - o.size), price: fmtPrice(o.price) }), 'good');
      }
    }
    const a = was.position?.size ?? 0;
    const b = holding.position?.size ?? 0;
    const posChanged = Math.abs(a - b) > 1e-12;
    if (posChanged) say(t('fill.position', { now: coins(b), was: coins(a) }), 'info');
    if (s.fillSound && (filledAny || posChanged)) fillTone(a !== 0 && b === 0 ? 'close' : 'fill', false, s.soundVolume ?? 75);
    /* The position closed: its automatic exits are its own, the next one gets them again (`lib/prodom/auto-marks.ts`). */
    if (a !== 0 && b === 0) autoMarks().clear(demo ? 'paper' : 'live', market.coin);
    /* Cancel remaining resting limit orders on this coin automatically when the position closes (Vataga safety). */
    if (s.cancelOnClose && a !== 0 && b === 0 && hand && holding.orders.length > 0) {
      const rest = restingOidsToCancelOnClose(holding.orders);
      if (rest.length > 0) void hand.cancel(target(), rest);
    }
    /* Auto-SL / Auto-TP on fresh perpetual entry (Vataga / CScalp style): from a book that trades, once a position — the
       first book of the market that claims it sets them; a watch-only book never does. */
    const entryNow = holding.position?.entry ?? null;
    if (
      a === 0 &&
      b !== 0 &&
      market.kind === 'perp' &&
      hand &&
      !s.watchOnly &&
      entryNow !== null &&
      (s.autoSlPct !== null || s.autoTpPct !== null) &&
      holding.stops.length === 0 &&
      autoMarks().claim('bracket', demo ? 'paper' : 'live', market.coin, entryNow)
    ) {
      const plans = autoBracketPlans({
        position: holding.position,
        book: book(),
        market: { kind: market.kind, szDecimals: market.szDecimals },
        slPct: s.autoSlPct,
        tpPct: s.autoTpPct,
      });
      for (const p of plans) {
        noteExit(riskMode, p, market.kind);
        void hand.place(target(), p).then((ans) => {
          if (ans?.ms != null) setLastRttMs(Math.round(ans.ms));
        });
      }
      if (plans.length) say(t('brackets.placed', { n: plans.length }), 'info');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding, demo]);

  /* Auto-Breakeven watch: when autoBePct is set and price reaches profit threshold, move stop to fee-adjusted BE once. */
  useEffect(() => {
    if (!settings.autoBePct || market.kind !== 'perp') return;
    const timer = setInterval(() => {
      const pos = holdingRef.current.position;
      if (!pos || pos.size === 0 || !pos.entry) return;
      autoBe.current();
    }, 600);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.autoBePct, market.kind]);

  /* ------------------------------------------------------------------ pressing -- */

  const target = (): ProTarget => ({ kind: market.kind, coin: market.coin, szDecimals: market.szDecimals, asset: market.asset, perp: market.perp, base: market.base, quote: market.quote, bid: latest.current.bid, ask: latest.current.ask });
  const book = (): ProBook | null => {
    const { bid, ask } = latest.current;
    return { bid, ask, fresh: feeds.fresh(market.coin) };
  };
  const quick = settings.quick[settings.quickIndex] ?? settings.quick[0]!;
  const fmtPrice = (price: number | string) => {
    const n = Number(price);
    const dec = latest.current.step?.decimals ?? market.decimals;
    return f.number(n, { minimumFractionDigits: Math.min(dec, 8), maximumFractionDigits: 8 });
  };
  /** An entry: an average, a decimal finer than the row's step at most. */
  const fmtEntry = (price: number) => {
    const dec = latest.current.step?.decimals ?? market.decimals;
    return f.number(price, { minimumFractionDigits: dec, maximumFractionDigits: Math.min(8, dec + 1) });
  };
  const fmtUsd = (usd: number) => f.usd(usd, { maximumFractionDigits: usd >= 100 ? 0 : 2 });

  /* The desk's risk limits: the mode traded, the limits and where the desk stands — every order asks them first. */
  const riskMode: RiskMode = demo ? 'paper' : 'live';
  const { limits: riskLimits, state: risk } = useRisk(riskMode);
  /* What a new position goes with — its leverage — and what backs an order: the ticket's own, set from the book's panel. */
  const terms = useDeskTerms(demo, market.coin, market.kind === 'perp');
  /** Why the limits stopped an order, in words. */
  const riskSaid = (why: DeskRiskWhy): string => riskWords(t, fmtUsd, why, riskLimits);
  /** The limits asked about a plan on this market now: null — it may go. */
  const riskOf = (plan: Exclude<ProPlan, { kind: 'refuse' }>): DeskRiskWhy | null => riskWhy(riskMode, plan, market.kind, holdingRef.current);

  const refusal = (reason: ProRefusal | 'REPEAT'): string => {
    if (reason === 'STALE' || reason === 'DOWN') {
      const age = feeds.fresh(market.coin).ageMs;
      return t(`refused.${reason}`, { age: age === null ? '—' : f.number(age / 1_000, { maximumFractionDigits: 1 }) });
    }
    return t(`refused.${reason}`);
  };
  /** A plan said in words: what it is, its size and price, roughly what it is worth. */
  const words = (plan: Exclude<ProPlan, { kind: 'refuse' }>): string => {
    const base = { side: plan.side, size: plan.size, coin: market.base, usd: fmtUsd(plan.usd) };
    if (plan.kind === 'limit') return t('plan.limit', { ...base, price: fmtPrice(plan.price) });
    if (plan.kind === 'market') return t(plan.reduceOnly ? 'plan.close' : 'plan.market', base);
    return t(plan.reduceOnly ? 'plan.stopLoss' : 'plan.stop', { ...base, price: fmtPrice(plan.trigger) });
  };
  /** Why an order did not go, in words: the hand's codes said in the person's language, never an empty reason. */
  const whyOf = (said: string | null): string => {
    const text = (said ?? '').trim();
    if (!text) return t('why.UNKNOWN');
    if (text.startsWith('why:')) return t(`why.${text.slice(4)}` as 'why.UNKNOWN', { market: market.label, coin: market.base });
    if (text.startsWith('paper:')) return t(`paper.${text.slice(6)}` as 'paper.THIN');
    if (text.startsWith('refused:')) return refusal(text.slice(8) as ProRefusal);
    if (text.startsWith('lost:')) return t('lost', { why: whyOf(text.slice(5)) });
    return text;
  };
  const answerSaid = (answer: ProAnswer | null, done: string): void => {
    if (!answer) return;
    if (answer.ms !== null && Number.isFinite(answer.ms)) setLastRttMs(Math.round(answer.ms));
    if (answer.ok) {
      const went = answer.ms !== null ? `${done} · ${t('ms', { ms: f.number(Math.round(answer.ms)) })}` : done;
      return answer.warn ? say(`${went} · ${answer.warn}`, 'info') : say(went, 'good');
    }
    say(t('notSent', { why: whyOf(answer.said) }), 'bad');
  };
  const flash = (row: number, ok: boolean) => {
    flashes.current.set(row, { ok, until: Date.now() + FLASH_MS });
    dirty.current = true;
  };
  const blockedWhy = (): string | null => {
    if (!hand) return demo ? t('loadingDemo') : t('noLive');
    const why = hand.blocked(target());
    return why === 'elsewhere' ? t('paper.elsewhere') : why;
  };

  /** Sends a plan the engine allowed: asked first when the settings say so; the risk limits asked again as it goes. */
  const send = (plan: Exclude<ProPlan, { kind: 'refuse' }>, row: number, pressed: string) => {
    if (!hand) return say(blockedWhy() ?? t('loadingDemo'), 'info');
    const risky = riskOf(plan);
    if (risky) {
      flash(row, false);
      return say(riskSaid(risky));
    }
    flying.current.add(pressed);
    setTimeout(() => flying.current.delete(pressed), FLYING_MS);
    const done = words(plan);
    /* On its way from now, for the trades limit: a way out here, an order that adds risk where the page's gate lets it go. */
    noteExit(riskMode, plan, market.kind);
    void hand.place(target(), plan).then((answer) => {
      flying.current.delete(pressed);
      if (answer) flash(row, answer.ok);
      answerSaid(answer, done);
    });
  };
  const offer = (plan: Exclude<ProPlan, { kind: 'refuse' }>, row: number, pressed: string) => {
    const why = blockedWhy();
    if (why) return say(why, 'info');
    /* At a risk limit the desk sends only the way out: nothing else is even asked about. */
    const risky = riskOf(plan);
    if (risky) {
      flash(row, false);
      return say(riskSaid(risky));
    }
    /* A press sends at once — unless the person asked to be asked, or this is the device's very first order. */
    const asks = asksNow(settingsRef.current.askFirst, firstSeen());
    if (asks) return setPending({ act: 'place', plan, text: words(plan), key: row, first: asks === 'first', demo });
    send(plan, row, pressed);
  };
  /** The person's yes to what waited: the order placed, or the position closed or reversed — only in the mode it was asked in. */
  const go = (now: Pending) => {
    setPending(null);
    if (!yesStands(now, demo)) return say(t('confirm.modeChanged'), 'info');
    /* A question asked before the book turned watch-only is answered by nothing. */
    if (settingsRef.current.watchOnly) return say(t('watch.blocked'), 'info');
    /* The first order's notice is answered once a device, whichever button answered it. */
    if (now.first) markFirstSeen();
    if (now.act === 'place') return send(now.plan, now.key, `confirm:${now.key}:${Date.now()}`);
    runClose(now.act === 'reverse', now.plan);
  };

  /** A press on a row: the engine decides by the button and the keys held, then the hand sends. */
  /* The size a press sends: the working size — or, with Alt held and a position standing, the whole of that position. */
  const sizeHeld = (): typeof quick => (mods.current.alt && holding.position && holding.position.size !== 0 ? { value: Math.abs(holding.position.size), unit: 'coin' } : quick);

  const press = (button: 'left' | 'middle' | 'right', row: number, column: Column | null, shift: boolean) => {
    if (settingsRef.current.watchOnly) return say(t('watch.blocked'), 'info');
    const step = latest.current.step;
    if (!step) return;
    /* The rows moved under the pointer a moment ago: the row pressed may not be the one the person aimed at. */
    if (performance.now() - jumpedAt.current < JUMP_GUARD_MS) {
      flash(row, false);
      return say(t('moved'), 'info');
    }
    const price = rowPrice(row, step);
    const marketNow = { kind: market.kind, szDecimals: market.szDecimals };
    const pressedColumn = column === 'tape' || column === 'clusters' ? 'price' : (column ?? 'price');
    /* The left and the right button mean what the person's scheme says (`engine/prodom-mouse.ts`): the left buys and the
       right sells on any row, or the left places on the row's own side and the right cancels the row. */
    const bracketMode = mods.current.bracket && holding.position && holding.position.size !== 0 && market.kind === 'perp';
    const stopMode = button === 'middle' || mods.current.stop;
    const sized = sizeHeld();
    if (bracketMode) {
      const br = holdBracketPlan({ price, position: holding.position, book: book(), market: marketNow });
      if (br.kind === 'refuse') {
        flash(row, false);
        return say(br.reason === 'WRONG_SIDE' ? t('refused.NO_SIDE') : refusal(br.reason as ProRefusal), 'info');
      }
      const pressed = pressKey(br.side, price, br.kind === 'stop' ? 'stop' : 'limit');
      const at = performance.now();
      if (isRepeat(lastPress.current, pressed, at, flying.current)) return say(refusal('REPEAT'), 'info');
      lastPress.current = { key: pressed, at };
      return offer(br, row, pressed);
    }
    const means = stopMode ? null : mouseMeans({ scheme: settings.mouse, button, price, column: pressedColumn, shift, book: book(), quick: sized, market: marketNow });
    if (means?.act === 'cancel') return cancelAt(row);
    const plan = means ? means.plan : stopPlan({ price, book: book(), quick: sized, market: marketNow, position: holding.position });
    /* A stop (the middle button), an order at the market and a limit are three gestures with three keys: a stop in
       flight never holds back the market order on the same side, nor the other way round. */
    const side = plan.kind === 'refuse' ? (price <= (latest.current.bid ?? 0) ? 'buy' : 'sell') : plan.side;
    const pressed = pressKey(side, price, stopMode ? 'stop' : plan.kind === 'market' || shift ? 'market' : 'limit');
    const at = performance.now();
    if (isRepeat(lastPress.current, pressed, at, flying.current)) return say(refusal('REPEAT'), 'info');
    lastPress.current = { key: pressed, at };
    if (plan.kind === 'refuse') {
      flash(row, false);
      return say(refusal(plan.reason));
    }
    offer(plan, row, pressed);
  };

  /** The person's stops on a row of the step, in their order: what its chip shows and a press on it acts on. */
  const stopsAt = (row: number, step: Step) =>
    holding.stops.filter((s) => rowOf(s.trigger, step, s.side === 'buy' ? 'sell' : 'buy') === row).map((s) => ({ oid: s.oid, kind: s.kind, side: s.side }));

  /** A right press on a row: its limits on both sides — never a stop, which goes only by a click on its own chip. */
  const cancelAt = (row: number) => {
    const step = latest.current.step;
    if (!step) return;
    cancelThese(row, cancelOids(mineRows(holding.orders, step).get(row), null));
  };
  /** Exactly these orders cancelled, the row flashing its answer. */
  const cancelThese = (row: number, oids: readonly number[]) => {
    if (oids.length === 0) return say(refusal('NOTHING'), 'info');
    if (!hand) return say(blockedWhy() ?? t('loadingDemo'), 'info');
    void hand.cancel(target(), oids).then((answer) => {
      if (answer) flash(row, answer.ok);
      answerSaid(answer, t('done.cancelled', { n: oids.length }));
    });
  };

  /** Orders cancelled from the panel or a key: one cancel of every order named, never asked. */
  const cancelList = (oids: readonly number[]) => {
    if (oids.length === 0) return say(refusal('NOTHING'), 'info');
    if (!hand) return say(blockedWhy() ?? t('loadingDemo'), 'info');
    void hand.cancel(target(), oids).then((answer) => answerSaid(answer, t('done.cancelled', { n: oids.length })));
  };
  /** Watch-only: this book places, moves and closes nothing — it says so, and the eye turns it back on. Cancels still go. */
  const watching = (): boolean => {
    if (!settingsRef.current.watchOnly) return false;
    say(t('watch.blocked'), 'info');
    return true;
  };
  /** The round trip of fees a breakeven covers: the closing rate both ways, at least 0.1 %. */
  const roundTrip = () => Math.max(0.001, (holdingRef.current.exitRate || 0.00065) * 2);
  /**
   * B, the head's BE and the auto-breakeven: a stop of the whole position at the entry past the fees both ways
   * (`breakevenPlan`). A stop-loss already standing at it or better is left as it is; the stop-losses behind it go once
   * the new one stands — a take-profit never (`breakevenAgainst`). Settles true once the stop stands (or one already
   * did), false when nothing was placed; `quiet` — the watch's own try, which says nothing when it waits.
   */
  const moveToBreakeven = async (quiet = false): Promise<boolean> => {
    if (quiet ? settingsRef.current.watchOnly : watching()) return false;
    const res = breakevenPlan({
      position: holdingRef.current.position,
      book: book(),
      market: { kind: market.kind, szDecimals: market.szDecimals },
      roundTripRate: roundTrip(),
    });
    if (res.kind === 'refuse') {
      if (!quiet) say(res.reason === 'NOT_IN_PROFIT' ? t('brackets.notInProfit') : refusal(res.reason as ProRefusal), 'info');
      return false;
    }
    const against = breakevenAgainst({ position: holdingRef.current.position, stops: holdingRef.current.stops, triggerPrice: res.triggerPrice });
    if (against.covered) {
      if (!quiet) say(t('brackets.beCovered'), 'info');
      return true;
    }
    const why = blockedWhy();
    if (why || !hand) {
      if (!quiet) say(why ?? t('loadingDemo'), 'info');
      return false;
    }
    const st = latest.current.step;
    const row = st ? rowOf(res.triggerPrice, st, res.side === 'buy' ? 'sell' : 'buy') : (latest.current.bidKey ?? 0);
    noteExit(riskMode, res, market.kind);
    const ans = await hand.place(target(), res);
    if (ans) flash(row, ans.ok);
    if (ans?.ok && against.replace.length > 0) void hand.cancel(target(), against.replace);
    answerSaid(ans, t('brackets.beDone', { price: fmtPrice(res.triggerPrice) }));
    return ans?.ok === true;
  };

  autoBe.current = () => {
    const pos = holdingRef.current.position;
    if (!pos || pos.size === 0 || !pos.entry || autoBeBusy.current) return;
    if (settingsRef.current.watchOnly || !hand || blockedWhy()) return;
    if (!shouldAutoBreakeven(pos, book(), settingsRef.current.autoBePct, roundTrip())) return;
    /* Once a position, in this browser, whichever book and whatever reload: marked when taken, given back when it was
       not placed — the next beat tries again. */
    const mode = demo ? 'paper' : 'live';
    const entry = pos.entry;
    if (!autoMarks().claim('be', mode, market.coin, entry)) return;
    autoBeBusy.current = true;
    void moveToBreakeven(true)
      .then((ok) => {
        if (!ok) autoMarks().release('be', mode, market.coin, entry);
      })
      .catch(() => autoMarks().release('be', mode, market.coin, entry))
      .finally(() => {
        autoBeBusy.current = false;
      });
  };
  /** Toggle a horizontal synced Chart ↔ DOM signal level at the row under the pointer (KeyZ). */
  const toggleLevelAtHover = () => {
    const st = latest.current.step;
    const h = hover;
    if (!st || !h) return;
    const price = rowPrice(h.key, st);
    const tol = stepSize(st) * 0.6;
    const res = useSignalLevels.getState().toggle(market.coin, price, tol);
    say(t(res === 'added' ? 'level.added' : 'level.removed', { price: fmtPrice(price) }), 'info');
    dirty.current = true;
  };

  const cancelAll = () => cancelList(panelCancelOids(holding.orders, holding.stops, null));

  const dropAt = (from: Extract<Drag, { kind: 'limit' }>, row: number) => {
    const step = latest.current.step;
    if (!step || watching()) return;
    const plan = movePlan({ order: { oid: from.oids[0] ?? 0, side: from.side, price: from.fromPrice }, to: rowPrice(row, step), step, book: book(), market: { kind: market.kind, szDecimals: market.szDecimals } });
    if (plan.kind === 'refuse') {
      if (plan.reason !== 'SAME') say(refusal(plan.reason));
      return;
    }
    const why = blockedWhy();
    if (why || !hand) return say(why ?? t('loadingDemo'), 'info');
    void hand.move(target(), from.oids, plan.price).then((answer) => {
      if (answer) flash(row, answer.ok);
      answerSaid(answer, t('done.moved', { price: fmtPrice(plan.price) }));
    });
  };

  /**
   * A stop, SL or TP dragged to another row:
   * - Live TP uses atomic `hand.move` (Hyperliquid modify updates the trigger directly).
   * - Demo TP uses `hand.place` with `plan.exit === 'tp'` (paper engine updates TP while keeping SL intact).
   * - SL / entry stops place the new stop first and only cancel the old one once the new one stands — never leaving the position unprotected.
   */
  const dropStopAt = (from: Extract<Drag, { kind: 'stop' }>, row: number) => {
    const step = latest.current.step;
    const old = holdingRef.current.stops.find((s) => s.oid === from.oids[0]);
    if (!step || !old || watching()) return;
    const plan = stopMovePlan({ stop: old, to: rowPrice(row, step), step, book: book(), market: { kind: market.kind, szDecimals: market.szDecimals } });
    if (plan.kind === 'refuse') {
      if (plan.reason !== 'SAME') say(refusal(plan.reason));
      return;
    }
    const why = blockedWhy();
    if (why || !hand) return say(why ?? t('loadingDemo'), 'info');
    const risky = riskOf(plan);
    if (risky) {
      flash(row, false);
      return say(riskSaid(risky));
    }
    const targetPrice = plan.kind === 'stop' ? plan.trigger : '';
    const done = t('done.moved', { price: fmtPrice(targetPrice) });
    if (old.kind === 'tp' && !demo) {
      void hand.move(target(), [old.oid], targetPrice).then((moved) => {
        if (moved) flash(row, moved.ok);
        answerSaid(moved, done);
      });
      return;
    }
    noteExit(riskMode, plan, market.kind);
    const stands = () => ((demo ? useProHand.getState().paperHoldings : useProHand.getState().liveHoldings)[key]?.stops ?? []).some((s) => s.oid === old.oid);
    void hand.place(target(), plan).then((placed) => {
      if (!placed?.ok) {
        flash(row, false);
        return answerSaid(placed, done);
      }
      flash(row, true);
      if (old.kind === 'tp' || !stands()) return answerSaid(placed, done);
      void hand.cancel(target(), [old.oid]).then((gone) => {
        /* The new stop stands either way; an old one the venue kept is said, so two stops never stand unknown. */
        if (gone?.ok || !stands()) return answerSaid(placed, done);
        say(`${done} · ${t('notSent', { why: whyOf(gone?.said ?? null) })}`, 'bad');
      });
    });
  };

  /** Dragging directly out of the Entry badge spawns a Take-Profit or Stop-Loss bracket at the dropped row. */
  const dropBracketAt = (row: number) => {
    const step = latest.current.step;
    if (!step || !holdingRef.current.position || market.kind !== 'perp') return;
    const price = rowPrice(row, step);
    const br = holdBracketPlan({ price, position: holdingRef.current.position, book: book(), market: { kind: market.kind, szDecimals: market.szDecimals } });
    if (br.kind === 'refuse') {
      flash(row, false);
      return say(br.reason === 'WRONG_SIDE' ? t('refused.NO_SIDE') : refusal(br.reason as ProRefusal), 'info');
    }
    offer(br, row, `bracket:${br.role}:${price}:${Date.now()}`);
  };

  /** Signal level mapped onto a ladder row (first match). */
  const levelAtRow = (row: number, st: Step) => (coinLevelsRef.current ?? []).find((l) => rowOf(l.price, st) === row) ?? null;

  const openLevelEditor = (lvl: NonNullable<ReturnType<typeof levelAtRow>>, clientY: number) => {
    const rect = bodyRef.current?.getBoundingClientRect();
    const relY = rect ? Math.max(8, Math.min(rect.height - 150, clientY - rect.top - 24)) : 40;
    setLevelEdit({
      id: lvl.id,
      price: String(lvl.price),
      label: lvl.label ?? '',
      color: lvl.color ?? LEVEL_COLORS[0],
      push: lvl.push === true,
      y: relY,
    });
  };

  /**
   * Close or Reverse as the hand does it — after the person's yes when the settings ask before each order. Reverse opens
   * the other side: the risk limits are asked again as it goes; a close is the way out and never stopped.
   */
  const runClose = (reverse: boolean, plan: Exclude<ProPlan, { kind: 'refuse' }>) => {
    if (!hand) return say(blockedWhy() ?? t('loadingDemo'), 'info');
    if (reverse) {
      const risky = riskOf(plan);
      if (risky) return say(riskSaid(risky));
    }
    const act = reverse ? hand.reverse : hand.close;
    noteExit(riskMode, plan, market.kind);
    void act(target()).then((answer) => {
      answerSaid(answer, reverse ? t('done.reversed') : t('done.closed'));
      if (!reverse && answer?.ok && settingsRef.current.cancelOnClose) {
        const rest = restingOidsToCancelOnClose(holdingRef.current.orders);
        if (rest.length > 0) void hand.cancel(target(), rest);
      }
    });
  };
  const closeNow = (reverse: boolean) => {
    if (watching()) return;
    const marketNow = { kind: market.kind, szDecimals: market.szDecimals };
    const plan = reverse ? reversePlan(holding.position, book(), marketNow) : closePlan(holding.position, book(), marketNow);
    if (plan.kind === 'refuse') return say(refusal(plan.reason), 'info');
    const why = blockedWhy();
    if (why || !hand) return say(why ?? t('loadingDemo'), 'info');
    if (reverse) {
      const risky = riskOf(plan);
      if (risky) return say(riskSaid(risky));
    }
    const text = reverse ? t('plan.reverse', { side: plan.side, size: plan.size, coin: market.base, usd: fmtUsd(plan.usd) }) : words(plan);
    const asks = asksNow(settingsRef.current.askFirst, firstSeen());
    if (asks) return setPending({ act: reverse ? 'reverse' : 'close', plan, text, key: latest.current.bidKey ?? 0, first: asks === 'first', demo });
    runClose(reverse, plan);
  };

  /**
   * A press on the trade panel: the engine's plan for that button (`lib/prodom/panel.ts`), then the book's own way — an
   * order offered as a row's click is (asked first when the settings say so, weighed by the risk limits, one press one
   * order), a cancel at once, Close and Reverse as the head's buttons do them: one order each.
   */
  const onPanel = (button: PanelButton) => {
    const marketNow = { kind: market.kind, szDecimals: market.szDecimals };
    const next = panelStep(button, { book: book(), quick, market: marketNow, holding });
    if (next.do === 'refuse') return say(refusal(next.reason), next.reason === 'NOTHING' || next.reason === 'NO_POSITION' ? 'info' : 'bad');
    if (next.do === 'cancel') return cancelList(next.oids);
    if (settingsRef.current.watchOnly) return say(t('watch.blocked'), 'info');
    if (next.do === 'close' || next.do === 'reverse') return closeNow(next.do === 'reverse');
    const plan = next.plan;
    const price = plan.kind === 'limit' ? Number(plan.price) : plan.kind === 'market' ? plan.price : Number(plan.trigger);
    /* The button's own key: a second press while the best price moved is the same press, never a second order. */
    const pressed = panelPressKey(button);
    const at = performance.now();
    if (isRepeat(lastPress.current, pressed, at, flying.current)) return say(refusal('REPEAT'), 'info');
    lastPress.current = { key: pressed, at };
    const st = latest.current.step;
    const row = st ? rowOf(price, st, plan.side) : (latest.current.bidKey ?? 0);
    offer(plan, row, pressed);
  };
  const setMode = (wantDemo: boolean) => {
    if (wantDemo === demo) return;
    if (wantDemo) void startPractice();
    else stopPractice();
  };

  const centre = useCallback(() => {
    view.current.manual = false;
    view.current.topKey = null;
    dirty.current = true;
  }, []);

  /* «Space» centers every DOM across the whole desk simultaneously. */
  useEffect(() => {
    const onCenterAll = () => centre();
    window.addEventListener(CENTER_ALL_EVENT, onCenterAll);
    return () => window.removeEventListener(CENTER_ALL_EVENT, onCenterAll);
  }, [centre]);

  const regroup = useCallback(
    (direction: 1 | -1) => {
      const next = nextGroup(settings.group, direction);
      if (next !== settings.group) set({ group: next });
    },
    [settings.group, set],
  );
  const pickQuick = useCallback((index: number) => set({ quickIndex: Math.max(0, Math.min(settings.quick.length - 1, index)) }), [set, settings.quick.length]);
  /* A working size written in place: a double click opens its field, Enter keeps it, Escape leaves it as it was. */
  const [editing, setEditing] = useState<{ index: number; draft: string; big?: true } | null>(null);
  /* A size past the line is kept only on a second Enter: a slip of the keys («50000» for «500») never becomes a click's size. */
  const keepSize = (index: number, draft: string, sure = false) => {
    const was = settings.quick[index];
    const value = Number(draft.replace(/[^0-9.]/g, ''));
    if (!was || !(value > 0) || (was.unit === 'usd' && value > QUICK_MAX_USD)) return setEditing(null);
    if (was.unit === 'usd' && value > SIZE_ASK_USD && !sure) {
      setEditing({ index, draft, big: true });
      return say(t('size.big', { usd: fmtUsd(value) }), 'info');
    }
    setEditing(null);
    const next = quickOf({ ...was, value });
    if (next) set({ quick: settings.quick.map((q, i) => (i === index ? next : q)) });
  };

  /* ------------------------------------------------------------------ the mouse -- */

  const locate = (event: { clientX: number; clientY: number }) => {
    const rect = canvas.current!.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const top = view.current.topKey ?? 0;
    return { x, y, row: rowAt(top, y, settings.rowHeight), column: columnAt(columns, x) };
  };
  const onMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = resizing.current;
    if (r && event.pointerId === r.pointer) {
      setLiveWidths(widen(r.base, r.key, (event.clientX - r.x) * r.sign));
      return;
    }
    const at = locate(event);
    /* Over a column's edge the pointer says it can be dragged; over a chip/level/entry badge it shows grab. */
    const edge = edgeAt(columns, at.x);
    const stepNow = latest.current.step;
    const dr = drag.current;
    if (canvas.current) {
      if (dr?.moved) {
        canvas.current.style.cursor = 'grabbing';
      } else if (edge) {
        canvas.current.style.cursor = 'col-resize';
      } else if (stepNow && at.column === 'orders') {
        const hasChip = rowChip(mineRows(holding.orders, stepNow).get(at.row), stopsAt(at.row, stepNow)) !== null;
        const hasLvl = levelAtRow(at.row, stepNow) !== null;
        const hasEntry =
          !settings.watchOnly &&
          market.kind === 'perp' &&
          holding.position &&
          holding.position.size !== 0 &&
          holding.position.entry &&
          rowOf(holding.position.entry, stepNow) === at.row;
        canvas.current.style.cursor = hasChip || hasLvl || hasEntry ? 'grab' : '';
      } else {
        canvas.current.style.cursor = '';
      }
    }
    const edged = edge ? columns.find((c) => c.key === edge.key) : undefined;
    edgeX.current = edged ? (edge!.sign < 0 ? edged.x : edged.x + edged.w) : null;
    pointer.current = { x: at.x, y: at.y, inside: true, shift: event.shiftKey };
    dirty.current = true;
    if (dr && event.pointerId === dr.pointer && !dr.moved && Math.hypot(event.clientX - dr.x, event.clientY - dr.y) >= DRAG_PX) dr.moved = true;
    setHover((was) => (was && was.key === at.row && was.column === at.column && was.shift === event.shiftKey ? was : { key: at.row, column: at.column, shift: event.shiftKey }));
  };
  const onLeave = () => {
    pointer.current = { ...pointer.current, inside: false };
    dirty.current = true;
    setHover(null);
  };
  const onDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const at = locate(event);
    canvas.current?.focus({ preventScroll: true });
    setLevelEdit(null);
    /* A press trades only on the ladder itself — the size, the price, the orders' margin: on the tape, the clusters, the
       volume or the delta it sends nothing (a column's edge there is still dragged). */
    const onLadder = at.column === 'book' || at.column === 'price' || at.column === 'orders';
    if (event.button === 1) {
      /* The middle button: a stop — and no autoscroll. */
      event.preventDefault();
      if (!onLadder) return;
      return press('middle', at.row, at.column, false);
    }
    if (event.button === 2) {
      /* Right button: on own order/stop cancels; on a signal level in the margin deletes it; elsewhere follows mouse scheme. */
      const stepNow = latest.current.step;
      if (!onLadder) return;
      if (at.column === 'orders' && stepNow) {
        if (rowChip(mineRows(holding.orders, stepNow).get(at.row), stopsAt(at.row, stepNow))) return cancelAt(at.row);
        const lvl = levelAtRow(at.row, stepNow);
        if (lvl) {
          useSignalLevels.getState().remove(market.coin, lvl.id);
          say(t('level.removed', { price: fmtPrice(lvl.price) }), 'info');
          dirty.current = true;
          return;
        }
      }
      return press('right', at.row, at.column, event.shiftKey);
    }
    if (event.button !== 0) return;
    /* A column's edge: a drag there sets its width. */
    const edge = edgeAt(columns, at.x);
    if (edge) {
      resizing.current = { key: edge.key, sign: edge.sign, x: event.clientX, base: liveWidths ?? settings.columns, pointer: event.pointerId };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return;
    }
    const step = latest.current.step;
    if (!step) return;
    /* A press in the orders margin:
       1) Existing order / SL / TP chip → drag moves, click cancels.
       2) Synced Signal Level badge → drag moves across Chart & DOM, click edits label/color/price.
       3) Position Entry row → drag up/down spawns TP or SL bracket cleanly! */
    if (at.column === 'orders') {
      const chip = rowChip(mineRows(holding.orders, step).get(at.row), stopsAt(at.row, step));
      if (chip) {
        if (chip.kind === 'limit') {
          const order = holding.orders.find((o) => o.oid === chip.oids[0]);
          drag.current = {
            kind: 'limit',
            side: chip.side,
            fromKey: at.row,
            fromPrice: order?.price ?? rowPrice(at.row, step),
            oids: chip.oids,
            x: event.clientX,
            y: event.clientY,
            moved: false,
            pointer: event.pointerId,
          };
        } else {
          drag.current = {
            kind: 'stop',
            side: chip.stop.side,
            stopKind: chip.stop.kind,
            fromKey: at.row,
            fromPrice: rowPrice(at.row, step),
            oids: [chip.stop.oid],
            x: event.clientX,
            y: event.clientY,
            moved: false,
            pointer: event.pointerId,
          };
        }
        event.currentTarget.setPointerCapture?.(event.pointerId);
        return;
      }
      const lvl = levelAtRow(at.row, step);
      if (lvl) {
        drag.current = {
          kind: 'level',
          levelId: lvl.id,
          label: lvl.label,
          color: lvl.color ?? paletteRef.current.signalLevel,
          fromKey: at.row,
          fromPrice: lvl.price,
          x: event.clientX,
          y: event.clientY,
          moved: false,
          pointer: event.pointerId,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        return;
      }
      const pos = holding.position;
      if (!settings.watchOnly && market.kind === 'perp' && pos && pos.size !== 0 && pos.entry && rowOf(pos.entry, step) === at.row) {
        drag.current = {
          kind: 'bracket',
          side: pos.size > 0 ? 'buy' : 'sell',
          fromKey: at.row,
          fromPrice: pos.entry,
          x: event.clientX,
          y: event.clientY,
          moved: false,
          pointer: event.pointerId,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        return;
      }
    }
    if (!onLadder) return;
    press('left', at.row, at.column, event.shiftKey);
  };
  const onUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = resizing.current;
    if (r && event.pointerId === r.pointer) {
      resizing.current = null;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      const next = widen(r.base, r.key, (event.clientX - r.x) * r.sign);
      setLiveWidths(null);
      set({ columns: next });
      return;
    }
    const dr = drag.current;
    if (!dr || event.pointerId !== dr.pointer) return;
    drag.current = null;
    dirty.current = true;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    const at = locate(event);
    if (dr.kind === 'level') {
      const step = latest.current.step;
      if (dr.moved && step) {
        const nextPrice = rowPrice(at.row, step);
        if (nextPrice > 0 && Math.abs(nextPrice - dr.fromPrice) > 1e-12) {
          useSignalLevels.getState().update(market.coin, dr.levelId, { price: nextPrice });
          say(t('level.moved', { price: fmtPrice(nextPrice) }), 'good');
        }
      } else {
        const lvl = (coinLevelsRef.current ?? []).find((l) => l.id === dr.levelId);
        if (lvl) openLevelEditor(lvl, event.clientY);
      }
      return;
    }
    if (dr.kind === 'bracket') {
      if (dr.moved && at.row !== dr.fromKey) dropBracketAt(at.row);
      return;
    }
    /* Dragged, a stop/TP or limits go to the dropped row; not moved, the press cancels them. */
    if (dr.moved) return dr.kind === 'stop' ? dropStopAt(dr, at.row) : dropAt(dr, at.row);
    cancelThese(dr.fromKey, dr.oids);
  };
  const onDoubleClick = (event: ReactMouseEvent<HTMLCanvasElement>) => {
    const step = latest.current.step;
    if (!step) return;
    const at = locate(event);
    const lvl = levelAtRow(at.row, step);
    if (lvl) openLevelEditor(lvl, event.clientY);
  };

  // The wheel: rows, Ctrl the step, Shift the size — a listener of its own, so the page neither scrolls nor zooms.
  const wheelRef = useRef({ regroup, pickQuick, quickIndex: settings.quickIndex, count: settings.quick.length, autoCenter: settings.autoCenter });
  wheelRef.current = { regroup, pickQuick, quickIndex: settings.quickIndex, count: settings.quick.length, autoCenter: settings.autoCenter };
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY !== 0 ? event.deltaY : event.deltaX;
      const w = wheelRef.current;
      if (event.ctrlKey || event.metaKey || mods.current.scale) return w.regroup(delta > 0 ? 1 : -1);
      if (event.shiftKey) return w.pickQuick(nextQuick(w.quickIndex, delta > 0 ? -1 : 1, w.count));
      view.current.wheel += event.deltaMode === 1 ? delta * WHEEL_ROW_PX : delta;
      const steps = Math.trunc(view.current.wheel / WHEEL_ROW_PX);
      if (steps === 0 || view.current.topKey === null) return;
      view.current.wheel -= steps * WHEEL_ROW_PX;
      view.current.topKey -= steps;
      view.current.manual = true;
      dirty.current = true;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* ------------------------------------------------------------------ the keys -- */

  const rootRef = useRef<HTMLElement | null>(null);
  /** This book as the page's owner of the books' keys knows it. */
  const me = useRef<object>({});
  const keys = bookKeys();
  useEffect(() => {
    const book = me.current;
    return () => keys.leave(book);
  }, [keys]);
  const keysRef = useRef<(event: KeyboardEvent) => void>(() => {});
  keysRef.current = (event: KeyboardEvent) => {
    /* V held: stop mode; E held: Vataga SL/TP bracket mode; H held: wheel zooms DOM step (when unbound). */
    if (event.code === 'KeyV' && !event.ctrlKey && !event.metaKey && !event.altKey && !keyAction(settings.keys, { code: 'KeyV', ctrl: false, alt: false, meta: false, repeat: false })) {
      event.preventDefault();
      if (!mods.current.stop) {
        mods.current = { ...mods.current, stop: true };
        redrawMods((n) => n + 1);
      }
      return;
    }
    if (event.code === 'KeyE' && !event.ctrlKey && !event.metaKey && !event.altKey && !keyAction(settings.keys, { code: 'KeyE', ctrl: false, alt: false, meta: false, repeat: false })) {
      event.preventDefault();
      if (!mods.current.bracket) {
        mods.current = { ...mods.current, bracket: true };
        redrawMods((n) => n + 1);
      }
      return;
    }
    if (event.code === 'KeyH' && !event.ctrlKey && !event.metaKey && !event.altKey && !keyAction(settings.keys, { code: 'KeyH', ctrl: false, alt: false, meta: false, repeat: false })) {
      event.preventDefault();
      if (!mods.current.scale) {
        mods.current = { ...mods.current, scale: true };
        redrawMods((n) => n + 1);
      }
      return;
    }
    if (pending) {
      if (event.key === 'Enter') {
        event.preventDefault();
        go(pending);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setPending(null);
      }
      return;
    }
    const action = keyAction(settings.keys, { code: event.code, ctrl: event.ctrlKey, alt: event.altKey, meta: event.metaKey, repeat: event.repeat });
    if (!action) return;
    event.preventDefault();
    if (action === 'center') return centre();
    if (action === 'centerAll') {
      window.dispatchEvent(new CustomEvent(CENTER_ALL_EVENT));
      return;
    }
    if (action === 'groupUp') return regroup(1);
    if (action === 'groupDown') return regroup(-1);
    if (action === 'cancelAll') return cancelAll();
    if (action === 'cancelBuys') return cancelList(panelCancelOids(holding.orders, holding.stops, 'buy'));
    if (action === 'cancelSells') return cancelList(panelCancelOids(holding.orders, holding.stops, 'sell'));
    if (action === 'close') return closeNow(false);
    if (action === 'reverse') return closeNow(true);
    if (action === 'breakeven') return void moveToBreakeven();
    if (action === 'level') return toggleLevelAtHover();
    if (action === 'buyMarket') return onPanel('buyMarket');
    if (action === 'sellMarket') return onPanel('sellMarket');
    if (action === 'buyBest') return onPanel('buyLimit');
    if (action === 'sellBest') return onPanel('sellLimit');
    if (action === 'toggleClusters') return set({ columns: settings.columns.map((c) => (c.key === 'clusters' ? { ...c, on: !c.on } : c)) });
    if (action === 'toggleWatch') {
      const nextWatch = !settings.watchOnly;
      set({ watchOnly: nextWatch });
      say(t(nextWatch ? 'watch.on' : 'watch.off'), 'info');
      return;
    }
    if (action === 'openSettings') {
      setGearStart('view');
      setPanel((v) => !v);
      return;
    }
    pickQuick(Number(action.slice(4)) - 1);
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (typing(event.target)) return;
      /* A modal window open over the desk — the book's own settings among them, where a key is pressed to bind it — takes
         every key: the book acts on none (F there binds «Close», it never closes). */
      if (document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]')) return;
      /* The book under the pointer; the one holding the focus only while the pointer is over no book — never two at once. */
      if (!keys.owns(me.current, root.contains(document.activeElement))) return;
      keysRef.current(event);
    };
    const onShift = (event: KeyboardEvent) => {
      if (pointer.current.shift !== event.shiftKey) {
        pointer.current.shift = event.shiftKey;
        setHover((was) => (was ? { ...was, shift: event.shiftKey } : was));
      }
      /* Alt, read off every key event; over the book the browser's own use of a lone Alt (its menu) is kept away. */
      if (event.key === 'Alt' && pointer.current.inside) event.preventDefault();
      const stop = event.code === 'KeyV' ? (event.type === 'keydown' ? mods.current.stop : false) : mods.current.stop;
      const bracket = event.code === 'KeyE' ? (event.type === 'keydown' ? mods.current.bracket : false) : mods.current.bracket;
      const scale = event.code === 'KeyH' ? (event.type === 'keydown' ? mods.current.scale : false) : mods.current.scale;
      if (mods.current.alt !== event.altKey || mods.current.stop !== stop || mods.current.bracket !== bracket || mods.current.scale !== scale) {
        mods.current = { stop, bracket, scale, alt: event.altKey };
        redrawMods((n) => n + 1);
      }
    };
    const onBlur = () => {
      if (!mods.current.stop && !mods.current.bracket && !mods.current.scale && !mods.current.alt) return;
      mods.current = { stop: false, bracket: false, scale: false, alt: false };
      redrawMods((n) => n + 1);
    };
    /* Before the desk's own keys (a letter starts the ticker): a key this book is bound to is the book's while it owns
       the keys — it says so (`preventDefault`), and the desk leaves the key alone. */
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keydown', onShift);
    window.addEventListener('keyup', onShift);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keydown', onShift);
      window.removeEventListener('keyup', onShift);
      window.removeEventListener('blur', onBlur);
    };
  }, [keys]);

  /* ------------------------------------------------------------------ what the window says -- */

  /* The signal's line: the newest words and figures, read by the frame as it calls a large order out. */
  signalSay.current = (key, side, usd, pct) => {
    const st = latest.current.step;
    const text = t('signal.wall', { side, usd: fmtUsd(usd), price: st ? rowText(key, st) : '—', pct: f.number(pct, { maximumFractionDigits: 2 }) });
    /* The signal never covers a fresh word of the window's own — an answer, a refusal, a fill: what an order did is said first. */
    setSaid((now) => (now && !now.signal && Date.now() - now.at < SAID_MS ? now : { text, tone: 'info', at: Date.now(), signal: true }));
  };
  const riskChip = (() => {
    if (!deskRiskSet(riskLimits)) return null;
    if (risk.block) return { tone: 'bad' as const, text: risk.block === 'UNREAD' && risk.unread === 'LEDGER' ? t('risk.chip.LEDGER') : t(`risk.chip.${risk.block}`), title: t('risk.chip.about', { at: f.date(risk.resetsAt, { timeStyle: 'short', timeZone: undefined }) }) };
    const parts: string[] = [];
    if (risk.lossLeft !== null) parts.push(t('risk.chip.loss', { usd: fmtUsd(risk.lossLeft) }));
    if (risk.tradesLeft !== null) parts.push(t('risk.chip.trades', { n: risk.tradesLeft }));
    if (riskLimits.maxPositionUsd !== null) parts.push(t('risk.chip.max', { usd: fmtUsd(riskLimits.maxPositionUsd) }));
    return { tone: 'ok' as const, text: parts.join(' · '), title: t('risk.chip.about', { at: f.date(risk.resetsAt, { timeStyle: 'short', timeZone: undefined }) }) };
  })();

  const step = latest.current.step;
  const lastNow = feeds.read(market.coin, clusterMs)?.last ?? null;
  const lastPrice = lastNow?.price ?? (latest.current.bid !== null && latest.current.ask !== null ? (latest.current.bid + latest.current.ask) / 2 : null);
  const lastSide = lastNow?.side ?? null;
  const tick = latest.current.bid !== null || latest.current.ask !== null ? tickAt((latest.current.bid ?? latest.current.ask)!, market.kind, market.szDecimals) : null;
  const mid = latest.current.bid !== null && latest.current.ask !== null ? (latest.current.bid + latest.current.ask) / 2 : null;
  const hoverLine = (() => {
    if (!hover || !step || drag.current) {
      hoverTag.current = null;
      hoverActs.current = [];
      return null;
    }
    const price = rowPrice(hover.key, step);
    const onLadder = hover.column === 'book' || hover.column === 'price' || hover.column === 'orders';
    /* The cursor's hint: each button's order from this row, in a word or two — «Buy Limit», «Sell Market», «Cancel». Over
       the person's own order in the margin the buttons act on that order, and the hint keeps out of its way. */
    const own = hover.column === 'orders' && rowChip(mineRows(holding.orders, step).get(hover.key), stopsAt(hover.key, step)) !== null;
    const acts: HoverAct[] = [];
    /* With Alt held and a position standing the press sends the whole of it: the chip says the coins. */
    const whole = mods.current.alt && holding.position && holding.position.size !== 0 ? ` · ${f.number(Math.abs(holding.position.size), { maximumFractionDigits: 8 })}` : '';
    if (!onLadder || settings.watchOnly) {
      /* Off the ladder or in Watch-only mode a press sends nothing: keep distance ruler only. */
    } else if (settings.mouseHints && !own && mods.current.bracket && holding.position && holding.position.size !== 0 && market.kind === 'perp') {
      /* E held: click places TP limit in profit direction or SL stop against position. */
      const br = holdBracketPlan({ price, position: holding.position, book: book(), market: { kind: market.kind, szDecimals: market.szDecimals } });
      if (br.kind !== 'refuse') acts.push({ button: 'left', tone: br.role === 'tp' ? 'buy' : 'sell', text: br.role === 'tp' ? 'TP' : 'SL' });
      else acts.push({ button: 'left', tone: 'quiet', text: 'SL/TP —' });
    } else if (settings.mouseHints && !own && mods.current.stop) {
      /* V held: either button sets a stop at the row — over the ask a buy stop, under the bid a sale stop. */
      const stop = stopPlan({ price, book: book(), quick: sizeHeld(), market: { kind: market.kind, szDecimals: market.szDecimals }, position: holding.position });
      if (stop.kind === 'stop') acts.push({ button: 'left', tone: stop.side, text: `${t(stop.side === 'buy' ? 'trade.buy' : 'trade.sell')} STOP${whole}` });
      else acts.push({ button: 'left', tone: 'quiet', text: 'STOP —' });
    } else if (settings.mouseHints && !own) {
      for (const button of ['left', 'right'] as const satisfies readonly MouseButton[]) {
        const means = mouseMeans({ scheme: settings.mouse, button, price, column: hover.column === 'tape' || hover.column === 'clusters' ? 'price' : (hover.column ?? 'price'), shift: hover.shift, book: book(), quick: sizeHeld(), market: { kind: market.kind, szDecimals: market.szDecimals } });
        if (means.act === 'cancel') {
          if (mineRows(holding.orders, step).has(hover.key)) acts.push({ button, tone: 'quiet', text: t('trade.cancel') });
        } else if (means.plan.kind === 'limit' || means.plan.kind === 'market') {
          acts.push({ button, tone: means.plan.side, text: `${t(means.plan.side === 'buy' ? 'trade.buy' : 'trade.sell')} ${t(means.plan.kind === 'limit' ? 'trade.lmt' : 'trade.mkt')}${whole}` });
        }
      }
    }
    hoverActs.current = acts;
    const away = tick ? distance(price, mid, tick) : null;
    const dist = away ? t('distance', { pct: f.number(away.pct, { maximumFractionDigits: 3, signDisplay: 'exceptZero' }), ticks: f.number(away.ticks, { signDisplay: 'exceptZero' }) }) : '';
    hoverTag.current = onLadder ? dist || null : null;
    const plan = clickPlan({ price, column: hover.column ?? 'price', shift: hover.shift, book: book(), quick, market: { kind: market.kind, szDecimals: market.szDecimals } });
    const what = plan.kind === 'refuse' ? (plan.reason === 'NO_SIDE' ? t('refused.NO_SIDE') : '') : words(plan);
    return `${rowText(hover.key, step)} · ${dist}${what ? ` · ${what}` : ''}${deepKeys.current.has(hover.key) ? ` · ${t('deepRow')}` : ''}`;
  })();
  const result = holding.position && tick ? positionResult(holding.position, { bid: latest.current.bid, ask: latest.current.ask }, tick, holding.exitRate) : null;
  const fresh = freshNow;
  const freshText = fresh.state === 'live' ? t('fresh.live') : fresh.state === 'none' ? t('fresh.none') : fresh.state === 'down' ? t('fresh.down') : t('fresh.stale', { s: f.number((fresh.ageMs ?? 0) / 1_000, { maximumFractionDigits: 0 }) });
  const quickText = (q: (typeof settings.quick)[number]) => (q.unit === 'usd' ? f.usd(q.value, { minimumFractionDigits: 0, maximumFractionDigits: Number.isInteger(q.value) ? 0 : 2 }) : `${f.number(q.value, { maximumFractionDigits: 8 })} ${market.base}`);
  const sizedNow = latest.current.ask ? sizeAt(quick, latest.current.ask, market.szDecimals) : null;
  const refusedOld = bookRefusal(book());
  /* Where the corner controls stand: the tape's top and bottom left, only when tape is wide enough (>= 74px) so
     compact 5–8 DOM layouts stay crisp with zero overlap; narrow books keep compact size/step in head and keys/gear. */
  const tapeAt = columns.find((c) => c.key === 'tape');
  const narrow = !tapeAt || tapeAt.w < 74;
  const cornerX = (tapeAt?.x ?? 0) + 4;
  const stripAt = columns.find((c) => c.key === 'orders') ?? columns.find((c) => c.key === 'book') ?? columns.find((c) => c.key === 'price');
  const stripX = stripAt?.x ?? bodyW;
  const backX = narrow ? bodyW / 2 : (cornerX + stripX) / 2;
  /* The trade panel at the right edge, in a window wide enough for it and the ladder: the position, the buttons, the
     sizes and the mode move there from the head and the tape's corners. */
  const canPanel = size.w >= PANEL_FROM;
  const showPanel = settings.panel && canPanel;
  const posBox = positionBox(holding.position, { bid: latest.current.bid, ask: latest.current.ask }, holding.exitRate);
  /* The day on the desk in this mode, every fee off; null while the hand has not read its account. */
  const dayResult = risk.day ? risk.day.result : null;
  const signedUsd = (n: number) => f.usd(n, { signDisplay: 'exceptZero', maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const bidsMine = panelCancelOids(holding.orders, holding.stops, 'buy').length;
  const asksMine = panelCancelOids(holding.orders, holding.stops, 'sell').length;
  /* The cluster frame is a control of the columns it sets: with neither the clusters nor the delta shown, it is not there. */
  const framed = columns.some((c) => c.key === 'clusters' || c.key === 'delta');
  const toolsJsx = (
    <>
      {framed ? (
        <button
          type="button"
          onClick={() => set({ clusterMin: CLUSTER_SPANS[(CLUSTER_SPANS.indexOf(settings.clusterMin) + 1) % CLUSTER_SPANS.length]! })}
          title={t('frame.about')}
          aria-label={t('frame.label')}
          data-testid="prodom-frame"
        >
          {settings.clusterMin === 60 ? t('frame.hour') : t('frame.minutes', { n: settings.clusterMin })}
        </button>
      ) : null}
      <button
        type="button"
        onClick={(e) => regroup(e.shiftKey ? -1 : 1)}
        onContextMenu={(e) => {
          e.preventDefault();
          regroup(-1);
        }}
        onWheel={(e) => regroup(e.deltaY < 0 ? 1 : -1)}
        title={`${t('step.label')}${step ? ` · ${f.number(stepSize(step), { maximumFractionDigits: 10 })}` : ''} — ${t('step.about')}`}
        aria-label={t('step.label')}
        data-testid="prodom-step"
      >
        ×{settings.group}
      </button>
      <button type="button" onClick={centre} title={t('centre')} aria-label={t('centre')} data-testid="prodom-centre">
        ⊙
      </button>
    </>
  );
  const sizesJsx = settings.quick.map((q, i) =>
    editing?.index === i ? (
      <input
        key={i}
        className={d.sizeEdit}
        autoFocus
        inputMode="decimal"
        value={editing.draft}
        aria-label={t('size.one', { n: i + 1 })}
        onChange={(e) => setEditing({ index: i, draft: e.target.value })}
        onBlur={() => (editing.big ? setEditing(null) : keepSize(i, editing.draft))}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') keepSize(i, editing.draft, editing.big === true);
          if (e.key === 'Escape') setEditing(null);
        }}
        data-testid={`prodom-size-edit-${i}`}
      />
    ) : (
      <button
        key={i}
        type="button"
        className={i === settings.quickIndex ? d.on : ''}
        aria-pressed={i === settings.quickIndex}
        onClick={() => pickQuick(i)}
        onDoubleClick={() => setEditing({ index: i, draft: String(q.value) })}
        title={`${t('size.one', { n: i + 1 })} · ${t('size.edit')}`}
        data-testid={`prodom-size-${i}`}
      >
        {quickText(q)}
      </button>
    ),
  );

  const shareSetup = (tag: SetupTag, toTelegram = false) => {
    const lvls = (coinLevelsRef.current ?? []).map((l) => l.price);
    const prices = lvls.length > 0 ? lvls : lastPrice !== null ? [lastPrice] : [];
    const color = coinLevelsRef.current?.[0]?.color ?? null;
    const href = encodeSetupUrl({
      origin: window.location.origin,
      path: window.location.pathname,
      coin: market.coin,
      tag,
      levels: prices,
      color,
    });
    setShoutOpen(false);
    if (toTelegram) {
      const text = `${market.base} · ${t(`shout.tags.${tag}`)}${prices.length ? ` (${prices.map(fmtPrice).join(', ')})` : ''}`;
      window.open(`https://t.me/share/url?url=${encodeURIComponent(href)}&text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      say(t('shout.copied', { coin: market.base, n: prices.length }), 'good');
      return;
    }
    void navigator.clipboard?.writeText(href).catch(() => undefined);
    say(t('shout.copied', { coin: market.base, n: prices.length }), 'good');
  };

  return (
    <section
      ref={(el) => {
        rootRef.current = el;
      }}
      className={`${d.window} ${palette.light ? d.lightTheme : ''} ${settings.watchOnly ? d.watchWindow : ''}`}
      style={{ ...style, ...paletteCssVars(palette) }}
      onPointerEnter={() => keys.enter(me.current)}
      onPointerMove={() => keys.enter(me.current)}
      onPointerLeave={() => keys.leave(me.current)}
      data-testid="prodom"
      data-theme={settings.theme}
      data-watch={settings.watchOnly ? 'on' : 'off'}
      data-coin={market.coin}
      data-kind={market.kind}
      data-fresh={fresh.state}
      data-row-height={settings.rowHeight}
      aria-label={t('label', { market: market.label })}
    >
      <header className={d.head}>
        {link ? <span className={d.link} aria-hidden="true" /> : null}
        <span className={`${d.fresh} ${d[`fresh_${fresh.state}`] ?? ''}`} title={`${freshText} · ${market.label} · ${t('freshAbout')}`} data-testid="prodom-fresh">
          <i aria-hidden="true" />
        </span>
        <strong className={`${d.last} ${lastSide === 'buy' ? d.long : lastSide === 'sell' ? d.short : ''}`} data-testid="prodom-last">
          {lastPrice !== null ? fmtPrice(lastPrice) : '—'}
        </strong>
        {settings.watchOnly ? (
          <span className={d.watchBadge} title={t('watch.about')} data-testid="prodom-watch-badge">
            {t('watch.short')}
          </span>
        ) : null}
        {!showPanel && hasPosition(holding) && holding.position ? (
          <span className={d.plate} data-testid="prodom-position" title={holding.position.entry ? t('position.at', { price: fmtEntry(holding.position.entry) }) : undefined}>
            <span className={holding.position.size > 0 ? d.long : d.short}>{t(holding.position.size > 0 ? 'position.long' : 'position.short', { size: f.number(Math.abs(holding.position.size), { maximumFractionDigits: 8 }) })}</span>
            {result ? (
              <span className={result.usd >= 0 ? d.long : d.short} data-testid="prodom-pnl">
                {t('position.result', { ticks: f.number(result.ticks, { signDisplay: 'exceptZero' }), usd: f.usd(result.usd, { signDisplay: 'exceptZero', maximumFractionDigits: 2 }) })}
              </span>
            ) : null}
            {market.kind === 'perp' ? (
              <button type="button" className={`${d.plateBtn} ${d.plateBe}`} onClick={() => void moveToBreakeven()} title={t('keys.breakeven')} aria-label={t('keys.breakeven')} data-testid="prodom-be">
                BE
              </button>
            ) : null}
            <button type="button" className={d.plateBtn} disabled={market.kind === 'spot'} onClick={() => closeNow(true)} title={market.kind === 'spot' ? t('refused.SPOT_REVERSE') : t('reverse')} aria-label={t('reverse')} data-testid="prodom-reverse">
              ⇄
            </button>
            <button type="button" className={`${d.plateBtn} ${d.plateClose}`} disabled={!hasPosition(holding)} onClick={() => closeNow(false)} title={t('close')} aria-label={t('close')} data-testid="prodom-close">
              ×
            </button>
          </span>
        ) : null}
        <span className={d.grow} />
        {lastRttMs !== null ? (
          <span
            className={`${d.rtt} ${speedOf({ ok: true, ms: lastRttMs }) === 'good' ? d.rttFast : speedOf({ ok: true, ms: lastRttMs }) === 'fair' ? d.rttMid : d.rttSlow}`}
            title={t('rttAbout', { ms: String(lastRttMs) })}
            aria-label={t('rttAbout', { ms: String(lastRttMs) })}
            role="img"
            data-testid="prodom-rtt"
            data-ms={lastRttMs}
          />
        ) : null}
        {narrow && !showPanel ? (
          <>
            <button
              type="button"
              className={d.stepChip}
              onClick={() => regroup(1)}
              onContextMenu={(e) => {
                e.preventDefault();
                regroup(-1);
              }}
              title={`${t('step.label')} — ${t('step.about')}`}
              data-testid="prodom-step-chip"
            >
              ×{settings.group}
            </button>
            {!settings.watchOnly ? (
              <button
                type="button"
                className={d.sizeChip}
                onClick={() => pickQuick((settings.quickIndex + 1) % settings.quick.length)}
                title={sizedNow ? `${t('size.label')} · ${sizedNow.size} ${market.base}` : t('size.label')}
                data-testid="prodom-size-chip"
              >
                {quickText(quick)}
              </button>
            ) : null}
          </>
        ) : null}
        {riskChip ? (
          <button
            type="button"
            className={`${d.risk} ${riskChip.tone === 'bad' ? d.riskHit : ''} ${size.w < RISK_WORDS_PX ? d.riskIcon : ''}`}
            title={`${riskChip.text} — ${riskChip.title}`}
            aria-label={riskChip.text}
            onClick={() => {
              setGearStart('orders');
              setPanel(true);
            }}
            data-testid="prodom-risk"
            data-state={risk.block ?? 'ok'}
          >
            {/* A narrow book's head has room for the shield alone: the words are its title and its name. */}
            {size.w < RISK_WORDS_PX ? (
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 1.5 2.5 3.6v4.1c0 3.2 2.3 5.6 5.5 6.8 3.2-1.2 5.5-3.6 5.5-6.8V3.6Z" />
              </svg>
            ) : (
              riskChip.text
            )}
          </button>
        ) : null}
        {showPanel ? null : demo ? (
          <button
            type="button"
            className={`${d.mode} ${d.modeDemo}`}
            aria-label={t('mode.label')}
            title={t('mode.demoAbout')}
            onClick={() => stopPractice()}
            data-testid="prodom-demo"
          >
            {t('mode.demo')} ×
          </button>
        ) : (
          <span
            className={d.mode}
            title={t('mode.liveAbout')}
            data-testid="prodom-live"
          >
            {t('mode.live')}
          </span>
        )}
        <button
          type="button"
          className={`${d.icon} ${d.watchBtn} ${settings.watchOnly ? d.on : ''}`}
          onClick={() => {
            const nextWatch = !settings.watchOnly;
            set({ watchOnly: nextWatch });
            say(t(nextWatch ? 'watch.on' : 'watch.off'), 'info');
          }}
          aria-label={t('watch.label')}
          aria-pressed={settings.watchOnly}
          title={t('watch.about')}
          data-testid="prodom-watch"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4Z" />
            <circle cx="8" cy="8" r="1.9" />
          </svg>
        </button>
        {canPanel ? (
          <button type="button" className={`${d.icon} ${showPanel ? d.on : ''}`} onClick={() => set({ panel: !settings.panel })} aria-label={showPanel ? t('trade.hide') : t('trade.show')} aria-pressed={showPanel} title={showPanel ? t('trade.hide') : t('trade.show')} data-testid="prodom-panel-toggle">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
              <path d="M10 2.5v11" />
            </svg>
          </button>
        ) : null}
        <span className={d.shoutWrap}>
          <button
            type="button"
            className={`${d.icon} ${shoutOpen ? d.on : ''}`}
            onClick={() => setShoutOpen((v) => !v)}
            aria-label={t('shout.button')}
            aria-expanded={shoutOpen}
            title={t('shout.hint')}
            data-testid="prodom-shout"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.5 6.5h2.4l6.6-3.3v9.6L4.9 9.5H2.5a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1Z" />
              <path d="M5 9.5 6 13h1.6l-.8-3.2M13.2 5.7a3.2 3.2 0 0 1 0 4.6" />
            </svg>
          </button>
          {shoutOpen ? (
            <div className={d.shoutPop} role="menu" data-testid="prodom-shout-menu" onMouseLeave={() => setShoutOpen(false)}>
              <div className={d.shoutHead}>
                <strong>{t('shout.title', { coin: market.base })}</strong>
                <span>{t('shout.levelsCount', { n: coinLevels?.length ?? 0 })}</span>
              </div>
              <div className={d.shoutTags}>
                {SETUP_TAGS.map((tag) => (
                  <div key={tag} className={d.shoutRow}>
                    <button type="button" className={d.shoutPick} onClick={() => shareSetup(tag, false)} data-testid={`prodom-shout-${tag}`}>
                      {t(`shout.tags.${tag}`)}
                    </button>
                    <button type="button" className={d.shoutTg} title="Telegram" aria-label={`Telegram · ${t(`shout.tags.${tag}`)}`} onClick={() => shareSetup(tag, true)}>
                      TG
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </span>
        <button
          type="button"
          className={`${d.icon} ${panel ? d.on : ''}`}
          onClick={() => {
            setGearStart('view');
            setPanel((v) => !v);
          }}
          aria-label={t('settings')}
          aria-expanded={panel}
          title={t('settings')}
          data-testid="prodom-gear"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z" />
            <path d="M6.9 1.5h2.2l.4 1.8 1.4.8 1.8-.6 1.1 1.9-1.4 1.3v1.6l1.4 1.3-1.1 1.9-1.8-.6-1.4.8-.4 1.8H6.9l-.4-1.8-1.4-.8-1.8.6-1.1-1.9 1.4-1.3V7.1L2.2 5.8l1.1-1.9 1.8.6 1.4-.8Z" />
          </svg>
        </button>
      </header>

      <div className={d.frame}>
      <div className={d.col}>
      <div className={d.body} ref={bodyRef}>
        <canvas
          ref={canvas}
          className={d.canvas}
          style={{ width: bodyW, height: bodyH }}
          tabIndex={0}
          role="img"
          aria-label={t('canvas', { market: market.label })}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          onPointerDown={onDown}
          onPointerUp={onUp}
          onDoubleClick={onDoubleClick}
          onPointerCancel={() => {
            drag.current = null;
            resizing.current = null;
            setLiveWidths(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
          onAuxClick={(e) => e.preventDefault()}
          onKeyDown={(e: ReactKeyboardEvent) => {
            if (e.key === ' ') e.preventDefault();
          }}
          data-testid="prodom-canvas"
        />
        {!narrow && !showPanel ? (
          <div className={d.quick} style={{ left: cornerX }} data-testid="prodom-quick">
            {toolsJsx}
            {holding.orders.length > 0 ? (
              <button type="button" onClick={cancelAll} title={t('cancelAll')} aria-label={t('cancelAll')} data-testid="prodom-cancel-all">
                ✕
              </button>
            ) : null}
          </div>
        ) : null}
        {!narrow && !showPanel && !settings.watchOnly ? (
          <div className={d.sizes} style={{ left: cornerX }} role="group" aria-label={t('size.label')} data-testid="prodom-sizes">
            {sizesJsx}
          </div>
        ) : null}
        {offPrice ? (
          <button type="button" className={`${d.back} ${offPrice === 'up' ? d.backUp : d.backDown}`} style={{ left: backX }} onClick={centre} data-testid="prodom-back">
            {offPrice === 'up' ? t('priceAbove') : t('priceBelow')}
          </button>
        ) : null}
        {said ? (
          <p className={`${d.said} ${d[`tone_${said.tone}`] ?? ''} ${said.signal ? d.saidQuiet : ''}`} role="status" aria-live="polite" style={{ left: narrow || showPanel ? 4 : cornerX + 64, right: narrow ? 4 : Math.max(4, bodyW - stripX + 4) }} data-testid="prodom-status">
            {said.text}
          </p>
        ) : null}
        {refusedOld && fresh.state !== 'none' ? <p className={d.stale}>{refusal(refusedOld)}</p> : null}
        {pending ? (
          <div className={d.ask} role="dialog" aria-label={t('confirm.title')} data-testid="prodom-confirm">
            <p>{pending.text}</p>
            {pending.first ? <p className={d.askNote}>{t('confirm.first')}</p> : null}
            <div>
              <button
                type="button"
                className={d.go}
                autoFocus
                onClick={() => go(pending)}
                data-testid="prodom-confirm-go"
              >
                {t('confirm.place')}
              </button>
              {pending.first ? (
                <button
                  type="button"
                  onClick={() => {
                    set({ askFirst: true });
                    go(pending);
                  }}
                  data-testid="prodom-confirm-always"
                >
                  {t('confirm.always')}
                </button>
              ) : null}
              <button type="button" onClick={() => setPending(null)}>
                {t('confirm.back')}
              </button>
            </div>
          </div>
        ) : null}
        {levelEdit ? (
          <div className={d.levelPop} style={{ top: levelEdit.y }} role="dialog" aria-label={t('level.editTitle')} data-testid="prodom-level-edit">
            <div className={d.levelPopHead}>
              <strong>{t('level.editTitle')}</strong>
              <button type="button" className={d.icon} onClick={() => setLevelEdit(null)} aria-label={t('confirm.back')}>
                ×
              </button>
            </div>
            <div className={d.levelPopFields}>
              <input
                type="number"
                step="any"
                className={d.num}
                value={levelEdit.price}
                aria-label={t('level.price')}
                onChange={(e) => setLevelEdit({ ...levelEdit, price: e.target.value })}
                data-testid="prodom-level-edit-price"
              />
              <input
                type="text"
                maxLength={32}
                className={d.num}
                placeholder={t('level.labelPlaceholder')}
                value={levelEdit.label}
                aria-label={t('level.label')}
                onChange={(e) => setLevelEdit({ ...levelEdit, label: e.target.value })}
                data-testid="prodom-level-edit-label"
              />
            </div>
            <div className={d.levelPopBar}>
              <div className={d.swatches}>
                {LEVEL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    style={{ background: c }}
                    className={levelEdit.color === c ? d.on : ''}
                    aria-label={c}
                    onClick={() => setLevelEdit({ ...levelEdit, color: c })}
                  />
                ))}
              </div>
              <label className={d.check}>
                <input type="checkbox" checked={levelEdit.push} onChange={() => setLevelEdit({ ...levelEdit, push: !levelEdit.push })} />
                <span>{t('level.push')}</span>
              </label>
            </div>
            <div className={d.levelPopActs}>
              <button
                type="button"
                className={d.levelSave}
                onClick={() => {
                  const p = Number(levelEdit.price);
                  useSignalLevels.getState().update(market.coin, levelEdit.id, {
                    ...(p > 0 && Number.isFinite(p) ? { price: p } : {}),
                    label: levelEdit.label,
                    color: levelEdit.color,
                    push: levelEdit.push,
                  });
                  /* A level that pushes needs the browser's notifications: asked for here, as in the settings. */
                  if (levelEdit.push && !useAlerts.getState().on) void useAlerts.getState().turnOn();
                  setLevelEdit(null);
                  dirty.current = true;
                }}
                data-testid="prodom-level-edit-save"
              >
                {t('level.save')}
              </button>
              <button
                type="button"
                className={d.levelDel}
                onClick={() => {
                  useSignalLevels.getState().remove(market.coin, levelEdit.id);
                  setLevelEdit(null);
                  dirty.current = true;
                }}
                data-testid="prodom-level-edit-delete"
              >
                {t('level.delete')}
              </button>
            </div>
          </div>
        ) : null}
        {panel ? (
          <ProDomSettingsPanel
            settings={settings}
            coin={market.coin}
            base={market.base}
            midPrice={mid}
            own={ownFields(own).length}
            start={gearStart}
            onChange={set}
            onChangeAll={setAll}
            onResetOwn={() => onSettings({})}
            onClose={() => setPanel(false)}
            onReset={() => feeds.resetSession(market.coin)}
            risk={riskLimits}
            onRisk={(patch) => useDeskRisk.getState().set(patch)}
          />
        ) : null}
      </div>
      {/* Under the rows, as a scalper's terminal keeps it: what the position makes now — large, in its colour — and the day. */}
      <div className={d.foot} data-testid="prodom-foot">
        <span className={d.footDay}>
          {t('trade.day')}
          <b className={dayResult !== null ? (dayResult > 0 ? d.long : dayResult < 0 ? d.short : '') : ''} data-testid="prodom-foot-day">
            {dayResult !== null ? signedUsd(dayResult) : '—'}
          </b>
        </span>
        <strong className={`${d.footPnl} ${posBox ? (posBox.pnl > 0 ? d.long : posBox.pnl < 0 ? d.short : '') : d.footFlat}`} data-testid="prodom-foot-pnl">
          {posBox ? `${signedUsd(posBox.pnl)} · ${f.number(posBox.pct, { maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: 'exceptZero' })}%` : t('trade.flat')}
        </strong>
      </div>
      </div>
      {showPanel ? (
        <TradePanel
          demo={demo}
          mouse={settings.mouse}
          onMode={setMode}
          base={market.base}
          box={posBox}
          held={hasPosition(holding)}
          spot={market.kind === 'spot'}
          bid={latest.current.bid !== null ? fmtPrice(latest.current.bid) : null}
          ask={latest.current.ask !== null ? fmtPrice(latest.current.ask) : null}
          bids={bidsMine}
          asks={asksMine}
          sizes={sizesJsx}
          tools={toolsJsx}
          keys={settings.keys}
          onButton={onPanel}
          fmtPrice={fmtEntry}
          day={dayResult}
          trades={dayClosed(riskMode)}
          order={sizedNow ? { usd: sizedNow.usd, size: sizedNow.size } : null}
          terms={terms}
          width={settings.panelWidth}
          onWidth={(px) => set({ panelWidth: px })}
        />
      ) : null}
      </div>
    </section>
  );
}
