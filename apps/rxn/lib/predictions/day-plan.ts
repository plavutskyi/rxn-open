import { create } from 'zustand';

/**
 * Predictions Day Plan (Focus Strip): pin up to 5 events to track across every Predictions board
 * (Events, Fast, Screener, Ladder, Radar, Journal) with live chance delta vs pinned snapshot and a short personal note.
 * Persisted locally in `localStorage` (`rxn.predictions.dayplan.v1`); hydrated client-side after mount.
 */

export const DAY_PLAN_KEY = 'rxn.predictions.dayplan.v1';
export const DAY_PLAN_MAX = 5;

export type DayPlanPin = Readonly<{
  eventId: string;
  coin: string;
  title: string;
  side: 0 | 1;
  sideLabel: string;
  refChance: number | null;
  note: string;
  pinnedAt: number;
}>;

type PinInput = Omit<DayPlanPin, 'note' | 'pinnedAt'> & { note?: string };

type DayPlanState = {
  pins: readonly DayPlanPin[];
  hydrated: boolean;
  hydrate(): void;
  togglePin(pin: PinInput): void;
  updateNote(eventId: string, note: string): void;
  removePin(eventId: string): void;
  clearPins(): void;
};

function savePins(pins: readonly DayPlanPin[]): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(DAY_PLAN_KEY, JSON.stringify(pins));
  } catch {
    /* ignore storage limits */
  }
}

function readPins(): readonly DayPlanPin[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(DAY_PLAN_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: DayPlanPin[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      if (typeof p.eventId !== 'string' || typeof p.title !== 'string') continue;
      out.push({
        eventId: p.eventId.slice(0, 64),
        coin: typeof p.coin === 'string' ? p.coin.slice(0, 32) : '',
        title: p.title.slice(0, 140),
        side: p.side === 1 ? 1 : 0,
        sideLabel: typeof p.sideLabel === 'string' ? p.sideLabel.slice(0, 48) : 'Yes',
        refChance: typeof p.refChance === 'number' && Number.isFinite(p.refChance) ? p.refChance : null,
        note: typeof p.note === 'string' ? p.note.slice(0, 120) : '',
        pinnedAt: typeof p.pinnedAt === 'number' && Number.isFinite(p.pinnedAt) ? p.pinnedAt : Date.now(),
      });
      if (out.length >= DAY_PLAN_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

export const usePredictDayPlan = create<DayPlanState>((set, get) => ({
  pins: [],
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    set({ pins: readPins(), hydrated: true });
  },
  togglePin: (input) => {
    const cur = get().pins;
    const exists = cur.some((p) => p.eventId === input.eventId);
    const next = exists
      ? cur.filter((p) => p.eventId !== input.eventId)
      : [
          {
            eventId: input.eventId,
            coin: input.coin,
            title: input.title,
            side: input.side,
            sideLabel: input.sideLabel,
            refChance: input.refChance,
            note: (input.note ?? '').slice(0, 120),
            pinnedAt: Date.now(),
          },
          ...cur,
        ].slice(0, DAY_PLAN_MAX);
    savePins(next);
    set({ pins: next, hydrated: true });
  },
  updateNote: (eventId, note) => {
    const clean = note.slice(0, 120);
    const next = get().pins.map((p) => (p.eventId === eventId ? { ...p, note: clean } : p));
    savePins(next);
    set({ pins: next });
  },
  removePin: (eventId) => {
    const next = get().pins.filter((p) => p.eventId !== eventId);
    savePins(next);
    set({ pins: next });
  },
  clearPins: () => {
    savePins([]);
    set({ pins: [] });
  },
}));
