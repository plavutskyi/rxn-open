import { create } from 'zustand';
import type { ViewId } from '../blocks.ts';
import { readShow, SHOW_ALL, type LayerShow } from './layers.ts';

/**
 * How the chart opens in each view, and what the person last chose there: candles everywhere — on Scalp the scalper's
 * chart, with the buying and selling under each bar and bars of a count of trades beside the intervals — the tick line
 * one chip away; the interval of the candles, and the intervals pinned as chips. And the chart's look, one for the
 * device: the volume, funding and open interest, the grid, the colours, the time zone. Kept on this device only, a
 * convenience — a private window starts from the defaults. The phone has its own place, as its chart is the page's, not
 * a block's.
 */

export type ChartMode = 'candles' | 'ticks';
export type ChartPlace = ViewId | 'phone';

export const DEFAULT_MODE: Readonly<Record<ChartPlace, ChartMode>> = { trade: 'candles', simple: 'candles', scalp: 'candles', multichart: 'candles', screener: 'candles', research: 'candles', phone: 'candles' };
/** The interval each place opens on, as the core writes it (`resolutionKey`). */
export const DEFAULT_FRAME: Readonly<Record<ChartPlace, string>> = { trade: '1h', simple: '15m', scalp: '1m', multichart: '15m', screener: '15m', research: '4h', phone: '1h' };
/** The intervals each place shows as chips until the person pins their own: the rest wait in the list beside them. */
export const DEFAULT_PINNED: Readonly<Record<ChartPlace, readonly string[]>> = {
  trade: ['1m', '5m', '15m', '1h', '4h', '1D'],
  simple: ['5m', '15m', '1h', '4h', '1D'],
  scalp: ['1s', '5s', '15s', '1m', '5m', '15m'],
  multichart: ['5m', '15m', '1h', '4h'],
  screener: ['5m', '15m', '1h', '4h'],
  research: ['15m', '1h', '4h', '12h', '1D'],
  phone: ['15m', '1h', '4h', '1D'],
};
/** As many chips as the bar holds without crowding it; a pin past these takes the oldest pin's place. */
export const MAX_PINNED = 8;

export const CHART_KEY = 'rxn.chart.v1';
export const LOOK_KEY = 'rxn.chart.look.v1';

type Choice = Readonly<{ mode?: ChartMode; frame?: string; pinned?: readonly string[] }>;
type Choices = Readonly<Partial<Record<ChartPlace, Choice>>>;

const PLACES: readonly ChartPlace[] = ['trade', 'simple', 'scalp', 'multichart', 'screener', 'research', 'phone'];
const FRAME = /^\d{1,2}[smhDWM]$/;
/** A bar of a count of trades, as the core writes it (`100T`): only Scalp's chart has them, built from the desk's trades. */
const TICKS = /^[1-9]\d{0,4}T$/;

/** The trades in a bar of a count of trades (`100T` → 100); null for any other key. */
export function tickCount(key: string): number | null {
  return TICKS.test(key) ? Number(key.slice(0, -1)) : null;
}

const frameFits = (place: ChartPlace, frame: unknown): frame is string => typeof frame === 'string' && (FRAME.test(frame) || (place === 'scalp' && TICKS.test(frame)));

/** What the device kept, checked field by field; anything else is forgotten. */
export function readChoices(text: string | null): Choices {
  if (!text) return {};
  try {
    const raw = JSON.parse(text) as unknown;
    if (!raw || typeof raw !== 'object') return {};
    const out: Partial<Record<ChartPlace, Choice>> = {};
    for (const place of PLACES) {
      const c = (raw as Record<string, unknown>)[place];
      if (!c || typeof c !== 'object') continue;
      const { mode, frame, pinned } = c as Record<string, unknown>;
      out[place] = {
        ...(mode === 'candles' || mode === 'ticks' ? { mode } : {}),
        ...(frameFits(place, frame) ? { frame } : {}),
        ...(Array.isArray(pinned) ? { pinned: [...new Set(pinned.filter((f) => frameFits(place, f)))].slice(0, MAX_PINNED) as string[] } : {}),
      };
    }
    return out;
  } catch {
    return {};
  }
}

/** The candles' colours: the core chart reads them as tokens from a frame around it, by this name (`chart.module.css`). */
export const CANDLE_COLORS = ['mint', 'classic', 'contrast', 'mono'] as const;
export type CandleColors = (typeof CANDLE_COLORS)[number];

export const CANDLE_STYLES = ['candles', 'hollow', 'bars', 'line'] as const;
export type CandleStyle = (typeof CANDLE_STYLES)[number];

export const SCALE_STYLES = ['linear', 'log', 'percent'] as const;
export type ScaleStyle = (typeof SCALE_STYLES)[number];

/**
 * The time zones the menu offers, by the market hours a trader keeps; the device's own stands first (`zone: null`). Each
 * with the key of its name among the page's words (`i18n/messages/en/chart.ts`: `settings.zones`).
 */
export const ZONES = [
  ['UTC', 'utc'],
  ['America/New_York', 'newYork'],
  ['America/Chicago', 'chicago'],
  ['Europe/London', 'london'],
  ['Europe/Kyiv', 'kyiv'],
  ['Asia/Dubai', 'dubai'],
  ['Asia/Singapore', 'singapore'],
  ['Asia/Hong_Kong', 'hongKong'],
  ['Asia/Tokyo', 'tokyo'],
  ['Australia/Sydney', 'sydney'],
] as const;

/** The tags of the account's lines: full, or small and quiet beside the price axis. */
export const TAG_STYLES = ['compact', 'full'] as const;
export type TagStyle = (typeof TAG_STYLES)[number];

export type ChartLook = Readonly<{
  volume: boolean;
  funding: boolean;
  interest: boolean;
  grid: boolean;
  /** The spot's level across a perp's candles: off until asked — one more label on the price. */
  spot: boolean;
  colors: CandleColors;
  /** An IANA zone from `ZONES`; null — the device's own. */
  zone: string | null;
  candle: CandleStyle;
  scale: ScaleStyle;
  /** The account over the candles — the position, its liquidation, the orders, the Guard — each shown or hidden by the eye. */
  show: LayerShow;
  tags: TagStyle;
  /** The price or the market cap in the market's header, where its supply is known (`lib/market/cap.ts`). */
  measure: 'price' | 'cap';
}>;

/**
 * Funding and open interest start off. The header already says both, Hyperliquid keeps no history of open interest, so
 * its panel would open blank, and each panel takes its height from the candles; the person turns them on from the
 * chart's menu when they want the history. Volume starts on: a trader reads it with the price, and it costs at most a
 * sixth of the height.
 */
export const DEFAULT_LOOK: ChartLook = { volume: true, funding: false, interest: false, grid: true, spot: false, colors: 'mint', zone: null, candle: 'candles', scale: 'linear', show: SHOW_ALL, tags: 'compact', measure: 'price' };

const one = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);
const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

/** The look the device kept, checked field by field: a field that is not one stands at its default. */
export function readLook(text: string | null): ChartLook {
  if (!text) return DEFAULT_LOOK;
  try {
    const raw = JSON.parse(text) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_LOOK;
    return {
      volume: flag(raw.volume, DEFAULT_LOOK.volume),
      funding: flag(raw.funding, DEFAULT_LOOK.funding),
      interest: flag(raw.interest, DEFAULT_LOOK.interest),
      grid: flag(raw.grid, DEFAULT_LOOK.grid),
      spot: flag(raw.spot, DEFAULT_LOOK.spot),
      colors: one(CANDLE_COLORS, raw.colors, DEFAULT_LOOK.colors),
      zone: ZONES.some(([zone]) => zone === raw.zone) ? (raw.zone as string) : null,
      candle: one(CANDLE_STYLES, raw.candle, DEFAULT_LOOK.candle),
      scale: one(SCALE_STYLES, raw.scale, DEFAULT_LOOK.scale),
      show: readShow(raw.show),
      tags: one(TAG_STYLES, raw.tags, DEFAULT_LOOK.tags),
      measure: raw.measure === 'cap' ? 'cap' : 'price',
    };
  } catch {
    return DEFAULT_LOOK;
  }
}

const load = (): Choices => {
  try {
    return readChoices(globalThis.localStorage?.getItem(CHART_KEY) ?? null);
  } catch {
    return {};
  }
};

const loadLook = (): ChartLook => {
  try {
    return readLook(globalThis.localStorage?.getItem(LOOK_KEY) ?? null);
  } catch {
    return DEFAULT_LOOK;
  }
};

const save = (key: string, value: unknown) => {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    /* A private window keeps nothing: the defaults stand. */
  }
};

type State = {
  choices: Choices;
  look: ChartLook;
  loaded: boolean;
  load: () => void;
  choose: (place: ChartPlace, choice: Choice) => void;
  setLook: (change: Partial<ChartLook>) => void;
};

export const useChartPrefs = create<State>((set, get) => ({
  choices: {},
  look: DEFAULT_LOOK,
  loaded: false,
  load: () => {
    if (get().loaded) return;
    set({ choices: load(), look: loadLook(), loaded: true });
    // Another tab, or a block out on another monitor, chose: every chart of this device follows.
    globalThis.addEventListener?.('storage', (event) => {
      if (event.key === CHART_KEY) set({ choices: load() });
      if (event.key === LOOK_KEY) set({ look: loadLook() });
    });
  },
  choose: (place, choice) => {
    const choices = { ...get().choices, [place]: { ...get().choices[place], ...choice } };
    set({ choices });
    save(CHART_KEY, choices);
  },
  setLook: (change) => {
    const look = { ...get().look, ...change };
    set({ look });
    save(LOOK_KEY, look);
  },
}));

export const modeAt = (choices: Choices, place: ChartPlace): ChartMode => choices[place]?.mode ?? DEFAULT_MODE[place];
export const frameAt = (choices: Choices, place: ChartPlace): string => choices[place]?.frame ?? DEFAULT_FRAME[place];
export const pinnedAt = (choices: Choices, place: ChartPlace): readonly string[] => choices[place]?.pinned ?? DEFAULT_PINNED[place];

/** A pin on or off: a new one takes its place at the end, and past the most the bar holds the oldest gives way. */
export function togglePin(pinned: readonly string[], key: string): readonly string[] {
  if (pinned.includes(key)) return pinned.filter((p) => p !== key);
  return [...pinned, key].slice(-MAX_PINNED);
}
