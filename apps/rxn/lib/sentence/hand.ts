/**
 * Where «Start in Demo» leaves its draft for the terminal: the tab's own `sessionStorage`, under Demo's own
 * prefix (`rxn.practice.*`, the Cookie Policy's «Demo» row) — every way between pages of the site is a page load
 * (`tests/csp.test.mjs`), so the page's memory does not reach the terminal. One draft, taken once and removed as it is
 * read; never `localStorage`, never the address: a link, another tab or a later visit finds nothing here.
 *
 * Imports nothing. The terminal's first code looks under this key by itself (`components/sentence/door.tsx` writes the
 * key out, so a build without the switch carries no module of the feature) before it asks for anything of the bots.
 */

export const HAND_KEY = 'rxn.practice.sentence';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function leave(store: Store, draft: unknown, now: number): void {
  store.setItem(HAND_KEY, JSON.stringify({ draft, at: now }));
}

/** The draft left, once — and when it was left; gone from the store whatever stood there. */
export function take(store: Store): Readonly<{ draft: unknown; at: number }> | null {
  try {
    const raw = store.getItem(HAND_KEY);
    if (raw === null) return null;
    store.removeItem(HAND_KEY);
    const kept = JSON.parse(raw) as { draft?: unknown; at?: unknown };
    return typeof kept === 'object' && kept !== null && typeof kept.at === 'number' ? { draft: kept.draft, at: kept.at } : null;
  } catch {
    return null;
  }
}
