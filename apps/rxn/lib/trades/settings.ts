import { CLUSTER_FRAMES, GROUP_MULTIPLES, JOIN_BY, JOIN_MS, isClusterFrame, isGroupMultiple, type ClusterFrame, type GroupMultiple, type JoinBy } from '../../engine/cluster.ts';
import { DESK_COLORS } from '../workspace/colors.ts';

/**
 * The settings of the tape and the footprint windows: each window keeps its own as JSON, and whatever comes back — an
 * old version, a hand-edited layout, nothing — reads as settings it can draw with. Pure: tested by `settings.test.mjs`.
 */

/**
 * The sides in the desk's one language of colour (`lib/workspace/colors.ts`): a buyer green, a seller red — the same in
 * every window of the desk, so no tape or footprint keeps colours of its own (an old layout's are read as these).
 */
export const BUY_COLOR = DESK_COLORS.buy;
export const SELL_COLOR = DESK_COLORS.sell;
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);
const within = (value: unknown, lo: number, hi: number, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : fallback);
const oneOf = <T extends string | number>(value: unknown, list: readonly T[], fallback: T): T => ((list as readonly unknown[]).includes(value) ? (value as T) : fallback);

/* --------------------------------------------------------------- tape -- */

/** Quick picks of the smallest trade the tape shows, in dollars; any other amount may be typed. */
export const MIN_USD_PICKS = [0, 1_000, 5_000, 10_000, 50_000, 100_000] as const;
/** The circles' sizes: the radius of the smallest and of the largest, px. */
export const BUBBLE_SIZES = ['s', 'm', 'l'] as const;
export type BubbleSize = (typeof BUBBLE_SIZES)[number];
/** How many seconds the circles' axis shows: from a fast close look to a quarter of an hour. */
export const SPAN_SECONDS = [5, 900] as const;
export const LIST_WIDTH = [150, 360] as const;
export const MAX_USD = 1_000_000_000;

export type TapeSettings = Readonly<{
  /** Trades worth less are not drawn, in dollars; 0 — every one. */
  minUsd: number;
  /** Trades worth this much or more carry their sum and stand out in the list; 0 — the market's own, from its trades. */
  bigUsd: number;
  join: JoinBy;
  joinMs: number;
  /** The list's size column: dollars or coins. */
  units: 'usd' | 'coin';
  list: boolean;
  listWidth: number;
  /** Seconds across the circles' axis. */
  span: number;
  bubble: BubbleSize;
  /** A thin line through the prices, behind the circles. */
  trace: boolean;
  buy: string;
  sell: string;
}>;

export const TAPE_DEFAULTS: TapeSettings = {
  minUsd: 0,
  bigUsd: 0,
  join: 'order',
  joinMs: 100,
  units: 'usd',
  list: true,
  listWidth: 220,
  span: 60,
  bubble: 'm',
  trace: true,
  buy: BUY_COLOR,
  sell: SELL_COLOR,
};

export function tapeSettings(raw: unknown): TapeSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = TAPE_DEFAULTS;
  return {
    minUsd: within(r.minUsd, 0, MAX_USD, d.minUsd),
    bigUsd: within(r.bigUsd, 0, MAX_USD, d.bigUsd),
    join: oneOf(r.join, JOIN_BY, d.join),
    joinMs: oneOf(r.joinMs, JOIN_MS, d.joinMs),
    units: oneOf(r.units, ['usd', 'coin'] as const, d.units),
    list: flag(r.list, d.list),
    listWidth: Math.round(within(r.listWidth, LIST_WIDTH[0], LIST_WIDTH[1], d.listWidth)),
    span: within(r.span, SPAN_SECONDS[0], SPAN_SECONDS[1], d.span),
    bubble: oneOf(r.bubble, BUBBLE_SIZES, d.bubble),
    trace: flag(r.trace, d.trace),
    buy: d.buy,
    sell: d.sell,
  };
}

/* ----------------------------------------------------------- clusters -- */

/** What a cell of the footprint says: sellers × buyers, their difference, or the whole volume. */
export const CLUSTER_MODES = ['bidask', 'delta', 'volume'] as const;
export type ClusterMode = (typeof CLUSTER_MODES)[number];
/** Quick picks of the imbalance ratio; 1.5 to 10 may be typed. */
export const RATIO_PICKS = [1.5, 2, 3, 4, 5] as const;
export const RATIO_RANGE = [1.1, 10] as const;
/** The grouping: 0 — fitted to the candles (`autoGroup`), or one of the multiples of the market's step. */
export const GROUPS = [0, ...GROUP_MULTIPLES] as const;
export type ClusterGroup = 0 | GroupMultiple;
export const COL_WIDTH = [12, 260] as const;
export const ROW_HEIGHT = [6, 40] as const;

export type ClusterSettings = Readonly<{
  frame: ClusterFrame;
  group: ClusterGroup;
  mode: ClusterMode;
  /** A side is in imbalance from this many times the other, diagonally. */
  ratio: number;
  /** …and from this size in coins; 0 — any. */
  minImbalance: number;
  /** The volume profile of the visible candles, at the right edge. */
  profile: boolean;
  /** The venue's candles before the page heard any trade (from a minute up), drawn without prices inside. */
  history: boolean;
  /** The cells' sizes: coins or dollars. */
  units: 'coin' | 'usd';
  /** A candle's width and a level's height, px — the time and price zoom. */
  colWidth: number;
  rowHeight: number;
  buy: string;
  sell: string;
}>;

export const CLUSTER_DEFAULTS: ClusterSettings = {
  frame: '1m',
  group: 0,
  mode: 'bidask',
  ratio: 3,
  minImbalance: 0,
  profile: true,
  history: true,
  /* Dollars by default, as the order book counts its volumes. */
  units: 'usd',
  colWidth: 96,
  rowHeight: 16,
  buy: BUY_COLOR,
  sell: SELL_COLOR,
};

export function clusterSettings(raw: unknown): ClusterSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = CLUSTER_DEFAULTS;
  return {
    frame: isClusterFrame(r.frame) ? r.frame : d.frame,
    group: r.group === 0 || isGroupMultiple(r.group) ? (r.group as ClusterGroup) : d.group,
    mode: oneOf(r.mode, CLUSTER_MODES, d.mode),
    ratio: Math.round(within(r.ratio, RATIO_RANGE[0], RATIO_RANGE[1], d.ratio) * 10) / 10,
    minImbalance: within(r.minImbalance, 0, MAX_USD, d.minImbalance),
    profile: flag(r.profile, d.profile),
    history: flag(r.history, d.history),
    units: oneOf(r.units, ['usd', 'coin'] as const, d.units),
    colWidth: Math.round(within(r.colWidth, COL_WIDTH[0], COL_WIDTH[1], d.colWidth)),
    rowHeight: Math.round(within(r.rowHeight, ROW_HEIGHT[0], ROW_HEIGHT[1], d.rowHeight)),
    buy: d.buy,
    sell: d.sell,
  };
}

export { CLUSTER_FRAMES, GROUP_MULTIPLES, JOIN_BY, JOIN_MS };
