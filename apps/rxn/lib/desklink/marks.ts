import { create } from 'zustand';
import { isSpotCoin } from '../market/hyperliquid.ts';

/**
 * Two marks the desk's lists show beside a market: the star of a spot pair — a perp's star is the site's own
 * (`../market/favourites.ts`, shared with the Markets page) — kept on this device only; and the markets the person
 * holds a position in, told by the desk from the account its order books show (`components/workspace/DeskLinks.tsx`),
 * drawn in the desk's colour of a position (`lib/workspace/colors.ts`). Nothing about either leaves the browser.
 */

export const SPOT_STARS_KEY = 'rxn.desk.spotStars.v1';
const MOST = 200;

/** What a browser kept, checked: spot pairs only, each once, at most 200. */
export function sanitizeSpotStars(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((c): c is string => typeof c === 'string' && isSpotCoin(c)))].slice(0, MOST);
}

type State = {
  spotStars: ReadonlySet<string>;
  /** The coins of the markets the person holds a position in. */
  held: ReadonlySet<string>;
  load: () => void;
  toggleSpot: (coin: string) => void;
  setHeld: (coins: readonly string[]) => void;
};

export const useDeskMarks = create<State>((set, get) => ({
  spotStars: new Set(),
  held: new Set(),
  load: () => {
    try {
      set({ spotStars: new Set(sanitizeSpotStars(JSON.parse(localStorage.getItem(SPOT_STARS_KEY) ?? '[]'))) });
    } catch {
      // A browser that keeps nothing starts with none.
    }
  },
  toggleSpot: (coin) => {
    if (!isSpotCoin(coin)) return;
    const stars = new Set(get().spotStars);
    if (stars.has(coin)) stars.delete(coin);
    else if (stars.size < MOST) stars.add(coin);
    try {
      localStorage.setItem(SPOT_STARS_KEY, JSON.stringify([...stars]));
    } catch {
      // Kept for this visit only.
    }
    set({ spotStars: stars });
  },
  setHeld: (coins) => {
    const now = get().held;
    if (coins.length === now.size && coins.every((c) => now.has(c))) return;
    set({ held: new Set(coins) });
  },
}));
