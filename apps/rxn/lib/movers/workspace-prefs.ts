'use client';

import { create } from 'zustand';
import {
  DEFAULT_WORKSPACE_PREFS,
  prefsForLens,
  sanitizeWorkspacePrefs,
  type AutoScanMinutes,
  type BlockKey,
  type ColKey,
  type TradingLens,
  type WorkspacePrefs,
} from '@/engine/workspace-day';

const STORAGE_KEY = 'rxn.screener.workspace.v1';

/**
 * A first visit's table, Day plan style: the market, its curve, price, 1h and 24h, volume, what it is doing and how
 * active it is. RS vs BTC, funding and the level stay one tick away in «Layout»; the other styles keep their own.
 */
const CLEAN_PLAN_COLS = { rsBtc: false, funding: false, level: false } as const;

/** A style's starting setup, with the Day plan's table kept to its few columns. */
function cleanFor(lens: TradingLens, autoScanMin?: AutoScanMinutes): WorkspacePrefs {
  const base = prefsForLens(lens, autoScanMin ?? DEFAULT_WORKSPACE_PREFS.autoScanMin, false);
  return lens === 'plan' ? { ...base, cols: { ...base.cols, ...CLEAN_PLAN_COLS } } : base;
}

const FIRST_VISIT: WorkspacePrefs = cleanFor(DEFAULT_WORKSPACE_PREFS.lens);

function readStored(): WorkspacePrefs {
  if (typeof window === 'undefined') return FIRST_VISIT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return FIRST_VISIT;
    return sanitizeWorkspacePrefs(JSON.parse(raw));
  } catch {
    return FIRST_VISIT;
  }
}

function writeStored(prefs: WorkspacePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* Private mode or full storage keeps choices for this visit only. */
  }
}

type State = {
  loaded: boolean;
  prefs: WorkspacePrefs;
  load: () => void;
  setLens: (lens: TradingLens) => void;
  setAutoScan: (min: AutoScanMinutes) => void;
  toggleBriefCompact: () => void;
  toggleBlock: (key: BlockKey) => void;
  toggleCol: (key: ColKey) => void;
  resetLens: () => void;
};

export const useWorkspacePrefs = create<State>((set, get) => ({
  loaded: false,
  prefs: FIRST_VISIT,
  load: () => {
    if (get().loaded) return;
    set({ loaded: true, prefs: readStored() });
  },
  setLens: (lens) => {
    const cur = get().prefs;
    const next = { ...cleanFor(lens, cur.autoScanMin), briefCompact: cur.briefCompact };
    writeStored(next);
    set({ prefs: next, loaded: true });
  },
  setAutoScan: (autoScanMin) => {
    const next: WorkspacePrefs = { ...get().prefs, autoScanMin };
    writeStored(next);
    set({ prefs: next, loaded: true });
  },
  toggleBriefCompact: () => {
    const cur = get().prefs;
    const next: WorkspacePrefs = { ...cur, briefCompact: !cur.briefCompact };
    writeStored(next);
    set({ prefs: next, loaded: true });
  },
  toggleBlock: (key) => {
    const cur = get().prefs;
    const next: WorkspacePrefs = { ...cur, blocks: { ...cur.blocks, [key]: !cur.blocks[key] } };
    writeStored(next);
    set({ prefs: next, loaded: true });
  },
  toggleCol: (key) => {
    const cur = get().prefs;
    const next: WorkspacePrefs = { ...cur, cols: { ...cur.cols, [key]: !cur.cols[key] } };
    writeStored(next);
    set({ prefs: next, loaded: true });
  },
  resetLens: () => {
    const cur = get().prefs;
    const next = cleanFor(cur.lens, cur.autoScanMin);
    writeStored(next);
    set({ prefs: next, loaded: true });
  },
}));
