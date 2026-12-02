/**
 * The Demo path's plan handed to rxn.gg/autopilot as a sentence: the words go with the person in the tab's
 * own `sessionStorage`, under Demo's own prefix (`rxn.practice.*`, the Cookie Policy's «Demo» row) — one use, two
 * minutes — and stand in the sentence's field to read and send. Never the address: the plan's prices are the person's
 * own and do not belong in a link, a history or a server's log. Nothing goes by itself: the field is filled, no more.
 *
 * Imports nothing. Relative imports only: `node --test` imports this module directly.
 */

export const SAID_KEY = 'rxn.practice.sentence.said';
export const SAID_MS = 120_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The sentence left for the next page of this tab; false — the browser keeps nothing, and the field will be empty. */
export function leaveSaid(store: Store, text: string, now: number): boolean {
  try {
    store.setItem(SAID_KEY, JSON.stringify({ text, at: now }));
    return true;
  } catch {
    return false;
  }
}

/** The sentence left, once and fresh, at most `max` letters; gone from the store whatever stood there. Null — nothing. */
export function takeSaid(store: Store, now: number, max: number): string | null {
  try {
    const raw = store.getItem(SAID_KEY);
    if (raw === null) return null;
    store.removeItem(SAID_KEY);
    const kept = JSON.parse(raw) as { text?: unknown; at?: unknown } | null;
    if (!kept || typeof kept.text !== 'string' || typeof kept.at !== 'number') return null;
    if (now - kept.at > SAID_MS || now < kept.at - 5_000) return null;
    const text = kept.text.trim().slice(0, Math.max(0, max));
    return text || null;
  } catch {
    return null;
  }
}
