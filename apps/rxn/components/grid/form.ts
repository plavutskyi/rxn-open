import { create } from 'zustand';
import { tabStore, takeHandoff } from '../../lib/bots/handoff.ts';
import { GRID_LEVERAGE_DEFAULT, GRID_LINES_DEFAULT, GRID_PER_ORDER_DEFAULT, type GridSpacing } from '../../lib/trading/algo/grid.ts';

/**
 * The grid's form, as typed: kept across the ticket's tabs, the range forgotten when the market changes — a
 * price belongs to the market it was typed on. Practice's grid and the live one share it: one form, one way to read it.
 */
export type GridForm = Readonly<{
  coin: string | null;
  lower: string;
  upper: string;
  lines: number;
  spacing: GridSpacing;
  perOrder: string;
  leverage: number;
  maxLoss: string;
  floor: string;
  cap: string;
  /** The stops' fields open. */
  stops: boolean;
}>;

export const GRID_FORM: GridForm = { coin: null, lower: '', upper: '', lines: GRID_LINES_DEFAULT, spacing: 'arithmetic', perOrder: String(GRID_PER_ORDER_DEFAULT), leverage: GRID_LEVERAGE_DEFAULT, maxLoss: '', floor: '', cap: '', stops: false };

/**
 * What the bots page decided for the grid it handed over and the ticket would otherwise decide itself: its side
 * — the ticket's Long or Short — and whether its range moves with the price. Held for its market until the market changes;
 * `side` goes once the ticket's own switch says the same (`GridPanel`), so the person can still turn it there.
 */
export type GridHanded = Readonly<{ coin: string; side: 'long' | 'short' | null; follow: boolean }>;

type State = {
  form: GridForm;
  handed: GridHanded | null;
  /** The ticket's switch now says the handed side: from here it is the switch's. */
  sided(): void;
  /** The ticket shows the grid's tab: practice's, the live one's. */
  shown: Readonly<{ practice: boolean; live: boolean }>;
  set(patch: Partial<GridForm>): void;
  on(coin: string): void;
  show(where: 'practice' | 'live', on: boolean): void;
};

/**
 * A grid or a start the bots page handed over (`lib/bots/handoff.ts`): its fields on its market, and the
 * ticket's grid tab shown where it goes on — Demo's or the live one, where the person confirms it on the panel.
 */
function handed(): Pick<State, 'form' | 'shown' | 'handed'> {
  const note = takeHandoff(tabStore(), Date.now());
  if (!note) return { form: GRID_FORM, shown: { practice: false, live: false }, handed: null };
  const g = note.grid;
  const form: GridForm = g ? { ...GRID_FORM, coin: g.coin, lower: g.lower, upper: g.upper, lines: g.lines, spacing: g.spacing, perOrder: g.perOrder, leverage: g.leverage, maxLoss: g.maxLoss, stops: g.stops } : GRID_FORM;
  return { form, shown: { practice: note.where === 'practice', live: note.where === 'live' }, handed: g ? { coin: g.coin, side: g.side, follow: g.follow } : null };
}

export const useGridForm = create<State>((set, get) => ({
  ...handed(),
  set: (patch) => set({ form: { ...get().form, ...patch } }),
  show: (where, on) => set({ shown: { ...get().shown, [where]: on } }),
  sided: () => {
    const h = get().handed;
    if (h && h.side !== null) set({ handed: { ...h, side: null } });
  },
  /** The form on a market: another market's range and cap go — and what the bots page decided for the one before. */
  on: (coin) => {
    if (get().handed && get().handed!.coin !== coin) set({ handed: null });
    if (get().form.coin === coin) return;
    set({ form: { ...get().form, coin, lower: '', upper: '', cap: '', maxLoss: '' } });
  },
}));

/** A typed number, or null while it is not one (`picture.ts`, the one way to read the grid's form). */
export { typedNumber } from './picture.ts';
