import { create } from 'zustand';
import { useFavourites } from './favourites.ts';

/**
 * The thin strip of the person's favourite markets under the desk's market row. Not chosen yet, it stands only once a
 * market is starred: it never shows coins nobody picked, and never takes its 28 px from the chart for nothing.
 * Switched on or off in the layout menu, that choice holds, kept on this device; switched on with no star yet, it shows
 * the most traded markets to start from.
 */
export const FAVBAR_KEY = 'rxn.favourites.bar.v1';
export const FAVBAR_HEIGHT = 28;

/** The person's own choice: on, off — or none yet. */
export type FavBarChoice = 'on' | 'off' | null;

export function choiceOf(raw: string | null | undefined): FavBarChoice {
  return raw === '1' ? 'on' : raw === '0' ? 'off' : null;
}

/** Whether the strip stands: as chosen; with no choice, once at least one market is starred. Pure. */
export function favBarShown(choice: FavBarChoice, starred: number): boolean {
  return choice === 'on' || (choice === null && starred > 0);
}

function read(): FavBarChoice {
  try {
    return choiceOf(globalThis.localStorage?.getItem(FAVBAR_KEY));
  } catch {
    return null;
  }
}

function write(choice: Exclude<FavBarChoice, null>): void {
  try {
    globalThis.localStorage?.setItem(FAVBAR_KEY, choice === 'on' ? '1' : '0');
  } catch {
    /* private mode */
  }
}

type State = {
  /** Whether the strip stands now. */
  on: boolean;
  choice: FavBarChoice;
  loaded: boolean;
  load: () => void;
  set: (on: boolean) => void;
};

export const useFavBar = create<State>((set, get) => ({
  on: false,
  choice: null,
  loaded: false,
  load: () => {
    if (get().loaded) return;
    const choice = read();
    set({ choice, loaded: true, on: favBarShown(choice, useFavourites.getState().coins.size) });
    /* A star given or taken back moves the strip while no choice was made. */
    useFavourites.subscribe((st) => {
      const on = favBarShown(get().choice, st.coins.size);
      if (on !== get().on) set({ on });
    });
  },
  set: (on) => {
    const choice = on ? 'on' : 'off';
    write(choice);
    set({ choice, on, loaded: true });
  },
}));
