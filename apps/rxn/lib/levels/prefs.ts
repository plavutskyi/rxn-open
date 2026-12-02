import { create } from 'zustand';

/**
 * What of the levels a person wants on the terminal's chart, kept on this device: the levels on or off — off
 * until the person turns them on — and each of the four kinds on its own, so a chart carries only what its person reads:
 * the levels with their touches, the day's high and low, the trend lines, the big orders. Every chart of the device
 * follows: another tab, a block on another monitor.
 *
 * Relative imports only (`zustand` aside): `node --test` imports `readLevelPrefs` from here.
 */

export const LEVEL_KINDS = ['levels', 'day', 'lines', 'big'] as const;
export type LevelKind = (typeof LEVEL_KINDS)[number];

export type LevelPrefs = Readonly<{ on: boolean; show: Readonly<Record<LevelKind, boolean>> }>;

export const DEFAULT_LEVEL_PREFS: LevelPrefs = { on: false, show: { levels: true, day: true, lines: true, big: true } };

export const LEVELS_KEY = 'rxn.chart.levels.v1';

/** The prefs as kept; anything unreadable is the defaults, a kind not named is on. */
export function readLevelPrefs(text: string | null): LevelPrefs {
  if (!text) return DEFAULT_LEVEL_PREFS;
  try {
    const raw = JSON.parse(text) as { on?: unknown; show?: Record<string, unknown> } | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_LEVEL_PREFS;
    const show = Object.fromEntries(LEVEL_KINDS.map((kind) => [kind, raw.show?.[kind] !== false])) as Record<LevelKind, boolean>;
    return { on: raw.on === true, show };
  } catch {
    return DEFAULT_LEVEL_PREFS;
  }
}

const loadPrefs = (): LevelPrefs => {
  try {
    return readLevelPrefs(globalThis.localStorage?.getItem(LEVELS_KEY) ?? null);
  } catch {
    return DEFAULT_LEVEL_PREFS;
  }
};

type State = {
  prefs: LevelPrefs;
  loaded: boolean;
  load: () => void;
  set: (change: Partial<Omit<LevelPrefs, 'show'>> & { show?: Partial<Record<LevelKind, boolean>> }) => void;
};

export const useLevelPrefs = create<State>((set, get) => ({
  prefs: DEFAULT_LEVEL_PREFS,
  loaded: false,
  load: () => {
    if (get().loaded) return;
    set({ prefs: loadPrefs(), loaded: true });
    globalThis.addEventListener?.('storage', (event) => {
      if (event.key === LEVELS_KEY) set({ prefs: loadPrefs() });
    });
  },
  set: (change) => {
    const was = get().prefs;
    const prefs: LevelPrefs = { on: change.on ?? was.on, show: { ...was.show, ...change.show } };
    set({ prefs });
    try {
      globalThis.localStorage?.setItem(LEVELS_KEY, JSON.stringify(prefs));
    } catch {
      /* A private window keeps nothing: the choice stands for this visit. */
    }
  },
}));
