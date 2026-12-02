import { create } from 'zustand';
import { PREDICTIONS } from './network.ts';

/**
 * The desk's sections: Trade — the blocks — Markets — every market by class on one page — and, where the build opens it
 * (`RXN_PREDICTIONS`), Predictions — Hyperliquid's outcome markets — and Bots: what runs by itself and
 * what can be started. The link says which (`?tab=markets`, `?tab=predictions`, `?tab=bots`), so a shared link opens the
 * same section and Back returns to the last one. A link to Predictions on a build that keeps the tab «soon» opens Trade.
 */

export type Section = 'trade' | 'markets' | 'predictions' | 'bots';

export const SECTION_PARAM = 'tab';

export const sectionOf = (value: string | null, predictions: boolean = PREDICTIONS !== 'off'): Section =>
  value === 'markets' ? 'markets' : value === 'bots' ? 'bots' : value === 'predictions' && predictions ? 'predictions' : 'trade';

export const useSection = create<{ section: Section; go: (section: Section) => void }>((set, get) => ({
  section: 'trade',
  go: (section) => {
    if (section !== get().section) set({ section });
  },
}));
