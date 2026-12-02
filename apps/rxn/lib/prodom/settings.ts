import { DENSITY_DEFAULT, QUICK_COUNT, QUICK_SIZES, SIGNAL_DEFAULT, SIGNAL_MAX_USD, SIGNAL_WITHIN, isGroup, quickOf, type Column, type DensityRule, type DensitySignal, type Group, type QuickSize } from '../../engine/prodom.ts';
import { MOUSE_DEFAULT, isMouseScheme, type MouseScheme } from '../../engine/prodom-mouse.ts';
import { customColorsOf, resolveThemeId, type CustomDomColors, type DomThemeId } from './themes.ts';

/**
 * A pro order book window's own settings (RXN Pro Desk v3): columns & widths, cluster columns (with imbalance ratio
 * & POC), Pull & Stack column, Mini DOM Heatmap, wall lifetime & eating progress, 7 distinct themes + 7 custom color
 * overrides, tape filters/merge window, fixed/auto depth bar fill, font scale, auto-center sensitivity, watch-only
 * lock (for Spot reference DOMs), auto-SL/TP/BE brackets, master sound volume + per-event audio, deeper book, quick
 * sizes, mouse scheme and comprehensive scalper hotkeys.
 * Whatever a window hands back is sanitized through `settingsOf`.
 *
 * Pure: relative imports only, so `node --test` imports it directly.
 */

export const COLUMNS: readonly Column[] = ['clusters', 'volume', 'delta', 'tape', 'pullStack', 'orders', 'book', 'price'];

/** Each column's width at first, px (the clusters' is all their candles together; the tape's is the room left). */
export const COLUMN_WIDTH: Readonly<Record<Column, number>> = { clusters: 126, tape: 200, pullStack: 44, book: 82, price: 72, orders: 42, volume: 52, delta: 52 };
/** The columns a new book shows: clusters, tape, Pull & Stack and the ladder; session volume & delta wait in settings. */
const COLUMN_ON: ReadonlySet<Column> = new Set(['clusters', 'tape', 'pullStack', 'orders', 'book', 'price']);
export const COLUMN_MIN = 20;
export const COLUMN_MAX = 360;

/** How many candles the cluster columns show side by side, and the most. */
export const CLUSTER_COUNT = 3;
export const CLUSTER_COUNT_MAX = 6;

export const CLUSTER_CELLS = ['bidAsk', 'volume', 'delta', 'imbalance'] as const;
export type ClusterCell = (typeof CLUSTER_CELLS)[number];

export type ColumnSet = Readonly<{ key: Column; on: boolean; width: number }>;

export const ROW_HEIGHT = 16;
export const ROW_MIN = 10;
export const ROW_MAX = 28;

export const FONT_SCALE_MIN = 0.85;
export const FONT_SCALE_MAX = 1.25;

/** The cluster frame's choices, minutes: the cluster columns' candle, and the delta column's span. */
export const CLUSTER_SPANS = [1, 5, 15, 30, 60] as const;
export type ClusterSpan = (typeof CLUSTER_SPANS)[number];

/** Tape sweep merge window choices, ms (0 = unmerged raw prints). */
export const TAPE_MERGE_CHOICES = [0, 25, 40, 100, 250] as const;
export type TapeMergeMs = (typeof TAPE_MERGE_CHOICES)[number];

/** Diagonal cluster imbalance ratio choices (2×..5×). */
export const IMBALANCE_RATIOS = [2, 3, 4, 5] as const;
export type ImbalanceRatio = (typeof IMBALANCE_RATIOS)[number];

/** Auto-center band shares: tight (12%), balanced (18%), relaxed (30%). */
export const RECENTRE_SHARES = [0.12, 0.18, 0.3] as const;
export type RecentreShare = (typeof RECENTRE_SHARES)[number];

/** The keys a person may give an action: letters, digits, arrows, Space, Tab, Escape and a few signs, F1–F12 — never a modifier alone. */
const KEY_CODE = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Space|Tab|Escape|Backquote|Minus|Equal|BracketLeft|BracketRight|Semicolon|Quote|Comma|Period|Slash|Backslash|F([1-9]|1[0-2]))$/;

export function isKeyCode(value: unknown): value is string {
  return typeof value === 'string' && KEY_CODE.test(value);
}

/** The actions a key may do on a DOM window. */
export const KEY_ACTIONS = [
  'center',
  'centerAll',
  'groupUp',
  'groupDown',
  'cancelAll',
  'cancelBuys',
  'cancelSells',
  'close',
  'reverse',
  'breakeven',
  'level',
  'buyMarket',
  'sellMarket',
  'buyBest',
  'sellBest',
  'toggleClusters',
  'toggleWatch',
  'openSettings',
  'size1',
  'size2',
  'size3',
  'size4',
  'size5',
] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
export type Keys = Readonly<Partial<Record<KeyAction, string>>>;

export const KEYS: Keys = {
  center: 'KeyC',
  centerAll: 'Space',
  groupUp: 'Equal',
  groupDown: 'Minus',
  cancelAll: 'KeyX',
  close: 'KeyF',
  reverse: 'KeyR',
  breakeven: 'KeyB',
  level: 'KeyZ',
  toggleClusters: 'KeyK',
  toggleWatch: 'KeyL',
  openSettings: 'F4',
  size1: 'Digit1',
  size2: 'Digit2',
  size3: 'Digit3',
  size4: 'Digit4',
  size5: 'Digit5',
};

/** The trade panel's width: as it opens, and how narrow and wide a drag may make it, px. */
export const PANEL_WIDTH = 168;
export const PANEL_WIDTH_MIN = 150;
export const PANEL_WIDTH_MAX = 340;

export type ProDomSettings = Readonly<{
  group: Group;
  /** The rows follow the price; off, they stand until the person returns to it. */
  autoCenter: boolean;
  /** How far price may move from center before auto-centering (0.12 tight, 0.18 normal, 0.30 loose). */
  recentreShare: RecentreShare;
  columns: readonly ColumnSet[];
  rowHeight: number;
  /** Typography scale multiplier for ladder figures (0.85..1.25). */
  fontScale: number;
  /** Show subtle 10/50-tick horizontal price gridlines. */
  showGrid: boolean;
  /** Show live spread badge between best bid and best ask. */
  showSpread: boolean;
  /** Volumes in coins or their worth in dollars. */
  volumeUnit: 'coin' | 'usd';
  /** Optional fixed USD volume that fills 100% of a depth bar (null = adaptive 95th percentile). */
  fullBookUsd: number | null;
  /** Optional minimum USD trade print filter for the tape (null = auto 30th percentile). */
  tapeMinUsd: number | null;
  /** Hide prints below `tapeMinUsd` completely instead of drawing small dots. */
  tapeHideSmall: boolean;
  /** Optional whale-halo threshold in USD on the tape (null = auto 97th percentile). */
  tapeBigUsd: number | null;
  /** Sweep merge window for consecutive same-side tape prints, ms. */
  tapeMergeMs: TapeMergeMs;
  density: DensityRule;
  /** Optional Tier-2 mega-wall USD threshold (e.g. $800K on top of $500K Tier-1; null = 2.5× Tier-1). */
  densityTwoUsd: number | null;
  /** Wall alert sound. */
  sound: boolean;
  /** Distinct chime on order fill / position change. */
  fillSound: boolean;
  /** Distinct chime when price touches a horizontal signal level. */
  levelSound: boolean;
  /** Web Audio percussive trade-tape synth, off by default. */
  tapeSound: boolean;
  /** Master synthesizer volume (0–100%). */
  soundVolume: number;
  /** Automatically cancel remaining resting limit orders on this coin when closing the position. */
  cancelOnClose: boolean;
  /** View-only safety lock: disables click/hotkey order placement on this DOM (ideal for Spot reference books). */
  watchOnly: boolean;
  quick: readonly QuickSize[];
  quickIndex: number;
  keys: Keys;
  askFirst: boolean;
  clusterMin: ClusterSpan;
  clusterCount: number;
  clusterCell: ClusterCell;
  /** Diagonal imbalance ratio for Imbalance cluster mode (2..5). */
  imbalanceRatio: ImbalanceRatio;
  /** Highlight Point of Control (highest-volume row) in each cluster candle. */
  showPoc: boolean;
  signal: DensitySignal;
  deep: boolean;
  /** Optional trade panel drawer at the right edge — off by default so the scalper ladder gets full width. */
  panel: boolean;
  mouse: MouseScheme;
  mouseHints: boolean;
  shortSizes: boolean;
  panelWidth: number;
  /** Visual palette preset (Obsidian, Amber, Cobalt, Graphite, Emerald, Arctic, Daylight). */
  theme: DomThemeId;
  /** Optional user hex overrides on top of the active theme. */
  customColors: CustomDomColors;
  /** Rolling DOM liquidity heatmap behind the tape. */
  heatmap: boolean;
  /** Wall lifetime badge («42s») and bottom eating progress meter on large density rows. */
  wallMeta: boolean;
  /** Auto stop-loss % from entry upon opening a perpetual position (null = off). */
  autoSlPct: number | null;
  /** Auto take-profit % from entry upon opening a perpetual position (null = off). */
  autoTpPct: number | null;
  /** Auto breakeven trigger % in profit (null = off). */
  autoBePct: number | null;
}>;

export const DEFAULT_SETTINGS: ProDomSettings = {
  group: 1,
  autoCenter: true,
  recentreShare: 0.18,
  columns: COLUMNS.map((key) => ({ key, on: COLUMN_ON.has(key), width: COLUMN_WIDTH[key] })),
  rowHeight: ROW_HEIGHT,
  fontScale: 1,
  showGrid: true,
  showSpread: true,
  volumeUnit: 'usd',
  fullBookUsd: null,
  tapeMinUsd: null,
  tapeHideSmall: false,
  tapeBigUsd: null,
  tapeMergeMs: 40,
  density: DENSITY_DEFAULT,
  densityTwoUsd: null,
  sound: false,
  fillSound: true,
  levelSound: true,
  tapeSound: false,
  soundVolume: 75,
  cancelOnClose: true,
  watchOnly: false,
  quick: QUICK_SIZES,
  quickIndex: 0,
  keys: KEYS,
  askFirst: false,
  clusterMin: 5,
  clusterCount: CLUSTER_COUNT,
  clusterCell: 'volume',
  imbalanceRatio: 3,
  showPoc: true,
  signal: SIGNAL_DEFAULT,
  deep: true,
  panel: false,
  mouse: MOUSE_DEFAULT,
  mouseHints: true,
  shortSizes: true,
  panelWidth: PANEL_WIDTH,
  theme: 'obsidian',
  customColors: {},
  heatmap: true,
  wallMeta: true,
  autoSlPct: null,
  autoTpPct: null,
  autoBePct: null,
};

const record = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function columnsOf(raw: unknown): readonly ColumnSet[] {
  const given = Array.isArray(raw) ? raw.map(record) : [];
  return COLUMNS.map((key) => {
    const kept = given.find((c) => c.key === key);
    const width = isNumber(kept?.width) ? Math.round(clamp(kept.width, COLUMN_MIN, COLUMN_MAX)) : COLUMN_WIDTH[key];
    /* The price column always stands: a book without prices is no book. */
    const on = key === 'price' ? true : typeof kept?.on === 'boolean' ? kept.on : COLUMN_ON.has(key);
    return { key, on, width };
  });
}

function densityOf(raw: unknown): DensityRule {
  const given = record(raw);
  if (given.mode === 'usd' && isNumber(given.usd) && given.usd >= 1 && given.usd <= 1e9) return { mode: 'usd', usd: Math.round(given.usd) };
  if (given.mode === 'avg' && isNumber(given.times) && given.times >= 1.5 && given.times <= 100) return { mode: 'avg', times: Math.round(given.times * 10) / 10 };
  return DENSITY_DEFAULT;
}

export function signalOf(raw: unknown): DensitySignal {
  const given = record(raw);
  const on = typeof given.on === 'boolean' ? given.on : SIGNAL_DEFAULT.on;
  const usd = isNumber(given.usd) && given.usd >= 1 ? Math.round(Math.min(SIGNAL_MAX_USD, given.usd)) : null;
  const withinPct = (SIGNAL_WITHIN as readonly number[]).includes(given.withinPct as number) ? (given.withinPct as number) : SIGNAL_DEFAULT.withinPct;
  return { on, usd, withinPct };
}

function quickListOf(raw: unknown): readonly QuickSize[] {
  const given = Array.isArray(raw) ? raw : [];
  return Array.from({ length: QUICK_COUNT }, (_, i) => quickOf(given[i]) ?? QUICK_SIZES[i]!);
}

/** A person's keys: known actions, allowed keys, one action a key — the first keeps it. An action unbound on purpose (null) stays so; any other without a key takes its default unless that key is taken. */
export function keysOf(raw: unknown): Keys {
  const given = record(raw);
  const out: Partial<Record<KeyAction, string>> = {};
  const taken = new Set<string>();
  for (const action of KEY_ACTIONS) {
    const code = given[action];
    if (code === null) continue;
    if (isKeyCode(code) && !taken.has(code)) {
      out[action] = code;
      taken.add(code);
    }
  }
  for (const action of KEY_ACTIONS) {
    if (given[action] === null || out[action]) continue;
    const code = KEYS[action];
    if (code && !taken.has(code)) {
      out[action] = code;
      taken.add(code);
    }
  }
  return out;
}

/** The action a key press does on a window, or null; a press with Ctrl, Alt or Meta, or a held key's repeat, does none. */
export function keyAction(keys: Keys, press: Readonly<{ code: string; ctrl: boolean; alt: boolean; meta: boolean; repeat: boolean }>): KeyAction | null {
  if (press.ctrl || press.alt || press.meta || press.repeat) return null;
  for (const action of KEY_ACTIONS) if (keys[action] === press.code) return action;
  return null;
}

/** A key bound to an action: another action holding that key lets it go; null unbinds. */
export function bindKey(keys: Keys, action: KeyAction, code: string | null): Keys {
  const out: Partial<Record<KeyAction, string | null>> = { ...keys };
  if (code !== null) {
    if (!isKeyCode(code)) return keys;
    for (const other of KEY_ACTIONS) if (out[other] === code) out[other] = null;
  }
  out[action] = code;
  return keysOf(out);
}

const pctOrNull = (value: unknown, max: number): number | null =>
  isNumber(value) && value >= 0.05 && value <= max ? Math.round(value * 100) / 100 : null;

const usdOrNull = (value: unknown, max = 1e9): number | null =>
  isNumber(value) && value >= 1 && value <= max ? Math.round(value) : null;

/** A window's settings read back: every field checked, defaults where missing or broken. */
export function settingsOf(raw: unknown): ProDomSettings {
  const given = record(raw);
  const quick = quickListOf(given.quick);
  return {
    group: isGroup(given.group) ? given.group : DEFAULT_SETTINGS.group,
    autoCenter: typeof given.autoCenter === 'boolean' ? given.autoCenter : DEFAULT_SETTINGS.autoCenter,
    recentreShare: (RECENTRE_SHARES as readonly number[]).includes(given.recentreShare as number) ? (given.recentreShare as RecentreShare) : DEFAULT_SETTINGS.recentreShare,
    columns: columnsOf(given.columns),
    rowHeight: isNumber(given.rowHeight) ? Math.round(clamp(given.rowHeight, ROW_MIN, ROW_MAX)) : ROW_HEIGHT,
    fontScale: isNumber(given.fontScale) ? Math.round(clamp(given.fontScale, FONT_SCALE_MIN, FONT_SCALE_MAX) * 20) / 20 : DEFAULT_SETTINGS.fontScale,
    showGrid: typeof given.showGrid === 'boolean' ? given.showGrid : DEFAULT_SETTINGS.showGrid,
    showSpread: typeof given.showSpread === 'boolean' ? given.showSpread : DEFAULT_SETTINGS.showSpread,
    volumeUnit: given.volumeUnit === 'coin' ? 'coin' : 'usd',
    fullBookUsd: usdOrNull(given.fullBookUsd),
    tapeMinUsd: usdOrNull(given.tapeMinUsd),
    tapeHideSmall: typeof given.tapeHideSmall === 'boolean' ? given.tapeHideSmall : DEFAULT_SETTINGS.tapeHideSmall,
    tapeBigUsd: usdOrNull(given.tapeBigUsd),
    tapeMergeMs: (TAPE_MERGE_CHOICES as readonly number[]).includes(given.tapeMergeMs as number) ? (given.tapeMergeMs as TapeMergeMs) : DEFAULT_SETTINGS.tapeMergeMs,
    density: densityOf(given.density),
    densityTwoUsd: usdOrNull(given.densityTwoUsd),
    sound: typeof given.sound === 'boolean' ? given.sound : DEFAULT_SETTINGS.sound,
    fillSound: typeof given.fillSound === 'boolean' ? given.fillSound : DEFAULT_SETTINGS.fillSound,
    levelSound: typeof given.levelSound === 'boolean' ? given.levelSound : DEFAULT_SETTINGS.levelSound,
    tapeSound: typeof given.tapeSound === 'boolean' ? given.tapeSound : DEFAULT_SETTINGS.tapeSound,
    soundVolume: isNumber(given.soundVolume) ? Math.round(clamp(given.soundVolume, 0, 100)) : DEFAULT_SETTINGS.soundVolume,
    cancelOnClose: typeof given.cancelOnClose === 'boolean' ? given.cancelOnClose : DEFAULT_SETTINGS.cancelOnClose,
    watchOnly: typeof given.watchOnly === 'boolean' ? given.watchOnly : DEFAULT_SETTINGS.watchOnly,
    quick,
    quickIndex: isNumber(given.quickIndex) && Number.isInteger(given.quickIndex) ? clamp(given.quickIndex, 0, quick.length - 1) : DEFAULT_SETTINGS.quickIndex,
    keys: 'keys' in given ? keysOf(given.keys) : KEYS,
    askFirst: typeof given.askFirst === 'boolean' ? given.askFirst : DEFAULT_SETTINGS.askFirst,
    clusterMin: (CLUSTER_SPANS as readonly number[]).includes(given.clusterMin as number) ? (given.clusterMin as ClusterSpan) : DEFAULT_SETTINGS.clusterMin,
    clusterCount: isNumber(given.clusterCount) && Number.isInteger(given.clusterCount) ? clamp(given.clusterCount, 1, CLUSTER_COUNT_MAX) : CLUSTER_COUNT,
    clusterCell: (CLUSTER_CELLS as readonly unknown[]).includes(given.clusterCell) ? (given.clusterCell as ClusterCell) : DEFAULT_SETTINGS.clusterCell,
    imbalanceRatio: (IMBALANCE_RATIOS as readonly number[]).includes(given.imbalanceRatio as number) ? (given.imbalanceRatio as ImbalanceRatio) : DEFAULT_SETTINGS.imbalanceRatio,
    showPoc: typeof given.showPoc === 'boolean' ? given.showPoc : DEFAULT_SETTINGS.showPoc,
    signal: signalOf(given.signal),
    deep: typeof given.deep === 'boolean' ? given.deep : DEFAULT_SETTINGS.deep,
    panel: typeof given.panel === 'boolean' ? given.panel : DEFAULT_SETTINGS.panel,
    mouse: isMouseScheme(given.mouse) ? given.mouse : DEFAULT_SETTINGS.mouse,
    mouseHints: typeof given.mouseHints === 'boolean' ? given.mouseHints : DEFAULT_SETTINGS.mouseHints,
    shortSizes: typeof given.shortSizes === 'boolean' ? given.shortSizes : DEFAULT_SETTINGS.shortSizes,
    panelWidth: typeof given.panelWidth === 'number' && Number.isFinite(given.panelWidth) ? clamp(Math.round(given.panelWidth), PANEL_WIDTH_MIN, PANEL_WIDTH_MAX) : DEFAULT_SETTINGS.panelWidth,
    theme: resolveThemeId(given.theme),
    customColors: customColorsOf(given.customColors),
    heatmap: typeof given.heatmap === 'boolean' ? given.heatmap : DEFAULT_SETTINGS.heatmap,
    wallMeta: typeof given.wallMeta === 'boolean' ? given.wallMeta : DEFAULT_SETTINGS.wallMeta,
    autoSlPct: pctOrNull(given.autoSlPct, 50),
    autoTpPct: pctOrNull(given.autoTpPct, 500),
    autoBePct: pctOrNull(given.autoBePct, 50),
  };
}

/* ------------------------------------------------------------------ global and own -- */

export function effectiveSettings(global: unknown, own: unknown): ProDomSettings {
  return settingsOf({ ...record(global), ...record(own) });
}

export function ownFields(own: unknown): readonly string[] {
  return Object.keys(record(own)).filter((key) => key in DEFAULT_SETTINGS);
}

export function ownWith(own: unknown, patch: Readonly<Record<string, unknown>>, drop: readonly string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = { ...record(own), ...patch };
  for (const key of drop) delete out[key];
  for (const key of Object.keys(out)) if (!(key in DEFAULT_SETTINGS)) delete out[key];
  return out;
}

export function widen(columns: readonly ColumnSet[], key: Column, dx: number): readonly ColumnSet[] {
  return columns.map((c) => (c.key === key ? { ...c, width: Math.round(clamp(c.width + dx, COLUMN_MIN, COLUMN_MAX)) } : c));
}
