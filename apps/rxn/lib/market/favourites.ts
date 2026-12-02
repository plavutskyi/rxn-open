import { create } from 'zustand';
import { isCoin } from './hyperliquid.ts';

/**
 * The person's favourite markets: a star in the list, kept on this device only. Nothing about them leaves the browser;
 * a browser that keeps nothing (a private window, blocked storage) simply starts with none.
 */

export const FAVOURITES_KEY = 'rxn.favourites.v1';
const MOST = 200;

/** What a browser kept, checked: plain coins only, each once, at most 200. */
export function sanitizeFavourites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(isCoin))].slice(0, MOST);
}

function read(): string[] {
  try {
    return sanitizeFavourites(JSON.parse(localStorage.getItem(FAVOURITES_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

function write(coins: readonly string[]): void {
  try {
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(coins));
  } catch {
    // Kept for this visit only.
  }
}

type State = {
  coins: ReadonlySet<string>;
  /** Reads what this device kept; the page calls it once it runs in the browser. */
  load: () => void;
  toggle: (coin: string) => void;
};

export const useFavourites = create<State>((set, get) => ({
  coins: new Set(),
  load: () => set({ coins: new Set(read()) }),
  toggle: (coin) => {
    if (!isCoin(coin)) return;
    const coins = new Set(get().coins);
    if (coins.has(coin)) coins.delete(coin);
    else if (coins.size < MOST) coins.add(coin);
    write([...coins]);
    set({ coins });
  },
}));
